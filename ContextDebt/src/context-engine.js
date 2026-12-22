const ACCEPTANCE_PATTERN = /acceptance criteria|success criteria|definition of done|\bgiven\b.+\bwhen\b.+\bthen\b/i;
const OUTCOME_PATTERN = /expected outcome|expected result|should (?:allow|display|return|create|update|show)|so that/i;
const TEST_PATTERN = /\b(test|testing|qa|verify|verification|validation|regression)\b/i;
const TECHNICAL_PATTERN = /\b(api|endpoint|database|component|service|schema|field|integration|performance|security|interface|migration)\b/i;
const DEPENDENCY_PATTERN = /\b(depends on|blocked by|blocks|requires issue|related issue)\b/i;

function toText(value) {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(' ');
    if (typeof value === 'object') {
        if (value.type === 'text' && value.text) return value.text;
        return Object.keys(value).map((key) => toText(value[key])).filter(Boolean).join(' ');
    }
    return '';
}

function hasLinkedIssues(fields) {
    return Array.isArray(fields.issuelinks) && fields.issuelinks.length > 0;
}

function analyzeIssue(issue) {
    const fields = issue.fields || {};
    const summary = (fields.summary || '').trim();
    const description = toText(fields.description).trim();
    const type = ((fields.issuetype && fields.issuetype.name) || 'Unknown').toLowerCase();
    const isBug = type === 'bug';
    const needsAcceptanceCriteria = /story|task|bug|epic/.test(type);
    const needsOutcome = /story|task|bug|epic/.test(type);
    const needsTesting = /story|task|bug/.test(type);
    const needsTechnicalDetail = /story|task|bug/.test(type) && /\b(implement|create|add|update|change|refactor|integrat)\w*\b/i.test(summary);
    const linkedIssues = hasLinkedIssues(fields);
    const issueText = `${summary} ${description}`;
    const explicitlyNoDeadline = /\bno (?:specific )?(?:delivery )?(?:deadline|due date|release date)\b|\bdeadline (?:is )?(?:not required|not set|not applicable)\b/i.test(issueText);
    const deadlineSignal = !explicitlyNoDeadline && /\b(deadline|due date|release date|must be completed by)\b/i.test(issueText);
    const checks = [
        {
            category: 'description',
            label: 'Description',
            weight: 25,
            applies: true,
            present: description.length >= 40,
            explanation: description ? 'The description is too short to establish useful context.' : 'The issue has no description.',
            suggestion: 'Describe the problem or request, relevant context, and the intended scope.'
        },
        {
            category: 'summary',
            label: 'Clear summary',
            weight: 8,
            applies: true,
            present: summary.length >= 12 && !/^(fix|update|change|work|task|bug)$/i.test(summary),
            explanation: 'The summary is too short or generic to explain the work.',
            suggestion: 'Use a concise, specific summary that names the behavior or outcome.'
        },
        {
            category: 'assignee',
            label: 'Assignee',
            weight: 5,
            applies: true,
            present: Boolean(fields.assignee),
            explanation: 'No owner is assigned to this issue.',
            suggestion: 'Assign an owner if the team expects this issue to be actively worked.'
        },
        {
            category: 'due-date',
            label: 'Due date',
            weight: 5,
            applies: deadlineSignal,
            present: Boolean(fields.duedate),
            explanation: 'The issue text establishes a deadline, but Jira has no due date.',
            suggestion: 'Set the agreed due date in Jira, or clarify the expected timing in the issue.'
        },
        {
            category: 'acceptance-criteria',
            label: 'Acceptance criteria',
            weight: 20,
            applies: needsAcceptanceCriteria,
            present: ACCEPTANCE_PATTERN.test(description),
            explanation: 'No acceptance criteria or definition of done was found in the description.',
            suggestion: 'Add observable acceptance criteria, ideally as a short checklist or Given/When/Then scenarios.'
        },
        {
            category: 'expected-outcome',
            label: 'Expected outcome',
            weight: 15,
            applies: needsOutcome,
            present: OUTCOME_PATTERN.test(description),
            explanation: 'The desired result is not explicit in the description.',
            suggestion: 'State what should change and how users or systems should behave when the work is complete.'
        },
        {
            category: 'testing',
            label: 'Testing information',
            weight: 12,
            applies: needsTesting,
            present: TEST_PATTERN.test(description),
            explanation: 'No testing, verification, or QA approach was found.',
            suggestion: 'Add the checks, test cases, or regression coverage needed to verify the change.'
        },
        {
            category: 'technical-detail',
            label: 'Technical detail',
            weight: 10,
            applies: needsTechnicalDetail,
            present: TECHNICAL_PATTERN.test(description),
            explanation: 'The summary implies implementation work, but no relevant technical area or constraint is mentioned.',
            suggestion: 'Name the affected component, API, data, or constraint when it is already known.'
        },
        {
            category: 'reproduction-steps',
            label: 'Reproduction steps',
            weight: 15,
            applies: isBug,
            present: /steps to reproduce|reproduction steps|actual result|expected result/i.test(description),
            explanation: 'The bug report does not include reproduction steps or observed-versus-expected behavior.',
            suggestion: 'Document the steps to reproduce, actual behavior, and expected behavior.'
        },
        {
            category: 'dependencies',
            label: 'Dependencies',
            weight: 10,
            applies: DEPENDENCY_PATTERN.test(`${summary} ${description}`),
            present: linkedIssues || /\b(no dependencies|no blockers|independent of)\b/i.test(description),
            explanation: 'The text signals a dependency or blocker, but no linked issue or explicit resolution was found.',
            suggestion: 'Link the blocking or related Jira issue, or clarify that no dependency remains.'
        }
    ];
    const applicableChecks = checks.filter((check) => check.applies);
    const totalWeight = applicableChecks.reduce((sum, check) => sum + check.weight, 0);
    const earnedWeight = applicableChecks.reduce((sum, check) => sum + (check.present ? check.weight : 0), 0);
    const completeness = totalWeight ? Math.round((earnedWeight / totalWeight) * 100) : 100;
    const missing = applicableChecks.filter((check) => !check.present);
    const priority = ((fields.priority && fields.priority.name) || '').toLowerCase();
    const highPriority = /highest|blocker|critical|high/.test(priority);
    const risk = completeness < 45 || (completeness < 60 && highPriority)
        ? 'High'
        : completeness < 75 || highPriority ? 'Medium' : 'Low';

    return {
        key: issue.key,
        summary,
        issueType: (fields.issuetype && fields.issuetype.name) || 'Unknown',
        priority: (fields.priority && fields.priority.name) || 'Unprioritized',
        assignee: (fields.assignee && (fields.assignee.displayName || fields.assignee.accountId)) || 'Unassigned',
        status: (fields.status && fields.status.name) || 'Unknown',
        completeness,
        debt: 100 - completeness,
        risk,
        missing: missing.map(({ category, label, explanation, suggestion }) => ({ category, label, explanation, suggestion })),
        checks: applicableChecks.map(({ category, label, present }) => ({ category, label, present })),
        description
    };
}

module.exports = { analyzeIssue };
