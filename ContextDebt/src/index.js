import api, { route } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import Resolver from '@forge/resolver';
import { analyzeIssue } from './context-engine';

const resolver = new Resolver();
const MAX_ISSUES_PER_PAGE = 100;
const ISSUE_FIELDS = [
    'summary',
    'description',
    'issuetype',
    'priority',
    'assignee',
    'status',
    'duedate',
    'issuelinks',
    'created',
    'updated',
    'labels'
];
const RECOMMENDATION_CATEGORIES = new Set([
    'description',
    'summary',
    'assignee',
    'due-date',
    'acceptance-criteria',
    'expected-outcome',
    'testing',
    'technical-detail',
    'reproduction-steps',
    'dependencies'
]);

function remediationKey(projectKey, issueKey, category) {
    return `contextdebt:remediation:${projectKey}:${issueKey}:${category}`;
}

async function getResolvedRecommendations(projectKey) {
    const prefix = `contextdebt:remediation:${projectKey}:`;
    const resolved = new Set();
    let cursor;
    do {
        let query = kvs.query()
            .where('key', WhereConditions.beginsWith(prefix))
            .limit(100);
        if (cursor) query = query.cursor(cursor);
        const page = await query.getMany();
        page.results.forEach((entry) => {
            if (entry.value === true) resolved.add(entry.key);
        });
        cursor = page.nextCursor;
    } while (cursor);
    return resolved;
}

async function readJiraResponse(response) {
    if (response.ok) return response.json();
    const details = await response.text();
    if (response.status === 429) {
        throw new Error('Jira is rate limiting requests. Wait a moment, then try again.');
    }
    if (response.status === 401 || response.status === 403) {
        throw new Error('Jira denied access. Confirm that you can browse this project and that the app has been granted its Jira read permissions.');
    }
    throw new Error(`Jira request failed (${response.status}). ${details.slice(0, 300)}`);
}

function requireProjectKey(value) {
    if (typeof value !== 'string' || !/^[A-Z][A-Z0-9_]{0,49}$/.test(value)) {
        throw new Error('Select a valid Jira project before analyzing issues.');
    }
    return value;
}

async function fetchAccessibleProjects() {
    const projects = [];
    let startAt = 0;
    let isLast = false;
    while (!isLast) {
       const response = await api.asUser().requestJira(
    route`/rest/api/3/project/search?startAt=${startAt}&maxResults=50&orderBy=name`
);
        const page = await readJiraResponse(response);
        projects.push(...(page.values || []).map((project) => ({
            key: project.key,
            name: project.name,
            projectType: project.projectTypeKey || ''
        })));
        isLast = Boolean(page.isLast);
        startAt += page.maxResults || 50;
    }
    return projects;
}

resolver.define('getProjects', async () => {
    return fetchAccessibleProjects();
});

resolver.define('getProjectInsights', async () => {
    const projects = await fetchAccessibleProjects();
    const accessibleProjects = new Map(projects.map((project) => [project.key, project]));
    const prefix = 'contextdebt:history:';
    const insights = [];
    let cursor;
    do {
        let query = kvs.query()
            .where('key', WhereConditions.beginsWith(prefix))
            .limit(100);
        if (cursor) query = query.cursor(cursor);
        const page = await query.getMany();
        page.results.forEach((entry) => {
            const projectKey = entry.key.slice(prefix.length);
            const project = accessibleProjects.get(projectKey);
            const snapshots = entry.value;
            if (project && Array.isArray(snapshots) && snapshots.length > 0) {
                insights.push({
                    key: project.key,
                    name: project.name,
                    latest: snapshots[snapshots.length - 1]
                });
            }
        });
        cursor = page.nextCursor;
    } while (cursor);
    return insights.sort((a, b) => b.latest.debt - a.latest.debt);
});

resolver.define('analyzeProject', async ({ payload, context }) => {
    const projectKey = requireProjectKey(payload && payload.projectKey);
    const nextPageToken = payload && payload.nextPageToken;
    if (nextPageToken !== undefined && (typeof nextPageToken !== 'string' || nextPageToken.length > 4096)) {
        throw new Error('The Jira results page token is invalid. Refresh the project analysis and try again.');
    }

const projectResponse = await api.asUser().requestJira(
    route`/rest/api/3/project/${projectKey}`
);    const project = await readJiraResponse(projectResponse);
    const requestBody = {
        jql: `project = "${project.key}" ORDER BY created DESC`,
        fields: ISSUE_FIELDS,
        maxResults: MAX_ISSUES_PER_PAGE
    };
    if (nextPageToken) requestBody.nextPageToken = nextPageToken;

   const searchResponse = await api.asUser().requestJira(
    route`/rest/api/3/search/jql`,
     {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
    });
    const search = await readJiraResponse(searchResponse);
    const analyses = (search.issues || []).map(analyzeIssue);
    const resolvedRecommendations = await getResolvedRecommendations(projectKey);
    analyses.forEach((analysis) => {
        analysis.missing = analysis.missing.map((item) => ({
            ...item,
            resolved: resolvedRecommendations.has(remediationKey(projectKey, analysis.key, item.category))
        }));
    });

    const accountId = (context && context.accountId) || 'unknown-user';
    const runKey = `contextdebt:run:${accountId}:${projectKey}`;
    const run = nextPageToken
        ? ((await kvs.get(runKey)) || { count: 0, totalCompleteness: 0, risks: { High: 0, Medium: 0, Low: 0 } })
        : { count: 0, totalCompleteness: 0, risks: { High: 0, Medium: 0, Low: 0 } };
    analyses.forEach((analysis) => {
        run.count += 1;
        run.totalCompleteness += analysis.completeness;
        run.risks[analysis.risk] += 1;
    });

    const isLast = Boolean(search.isLast) || !search.nextPageToken;
    if (isLast && run.count > 0) {
        const historyKey = `contextdebt:history:${projectKey}`;
        const history = (await kvs.get(historyKey)) || [];
        history.push({
            capturedAt: new Date().toISOString(),
            analyzed: run.count,
            debt: Math.round(100 - (run.totalCompleteness / run.count)),
            risks: run.risks
        });
        await kvs.set(historyKey, history.slice(-30));
    } else {
        await kvs.set(runKey, run);
    }

    return {
        project: { key: project.key, name: project.name },
        issues: analyses,
        analyzedInRun: run.count,
        nextPageToken: isLast ? null : search.nextPageToken,
        history: (await kvs.get(`contextdebt:history:${projectKey}`)) || []
    };
});

resolver.define('setRecommendationResolved', async ({ payload }) => {
    const projectKey = requireProjectKey(payload && payload.projectKey);
    const issueKey = payload && payload.issueKey;
    const category = payload && payload.category;
    if (typeof issueKey !== 'string' || !/^[A-Z][A-Z0-9_]*-\d+$/.test(issueKey)) {
        throw new Error('The Jira issue key is invalid.');
    }
    if (!issueKey.startsWith(`${projectKey}-`)) {
        throw new Error('The Jira issue does not belong to the selected project.');
    }
    if (!RECOMMENDATION_CATEGORIES.has(category) || typeof payload.resolved !== 'boolean') {
        throw new Error('The recommendation update is invalid.');
    }
const projectResponse = await api.asUser().requestJira(
    route`/rest/api/3/project/${projectKey}`
);    await readJiraResponse(projectResponse);
    const key = remediationKey(projectKey, issueKey, category);
    if (payload.resolved) await kvs.set(key, true);
    else await kvs.delete(key);
    return { issueKey, category, resolved: payload.resolved };
});

export const handler = resolver.getDefinitions();
