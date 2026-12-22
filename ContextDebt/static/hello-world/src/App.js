import React, { useEffect, useMemo, useRef, useState } from 'react';
import { invoke, view } from '@forge/bridge';
import './App.css';

const PAGES = [
    { id: 'overview', label: 'Overview', icon: '◫' },
    { id: 'issues', label: 'Issue analysis', icon: '⌕' },
    { id: 'recommendations', label: 'Recommendations', icon: '✓' },
    { id: 'insights', label: 'Insights', icon: '↗' },
    { id: 'settings', label: 'Scoring method', icon: '⚙' }
];

function SelectFilter({ label, value, options, onChange }) {
    return (
        <label className="filter-control">
            <span>{label}</span>
            <select value={value} onChange={(event) => onChange(event.target.value)}>
                <option value="">All {label.toLowerCase()}s</option>
                {options.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
        </label>
    );
}

function EmptyState({ title, message, action }) {
    return (
        <div className="empty-state">
            <div className="empty-mark">✓</div>
            <h3>{title}</h3>
            <p>{message}</p>
            {action}
        </div>
    );
}

function Skeletons() {
    return (
        <div className="skeleton-grid" aria-label="Loading project analysis">
            {[1, 2, 3, 4].map((item) => <div className="skeleton-card" key={item} />)}
            <div className="skeleton-wide" />
        </div>
    );
}

function MetricCard({ label, value, detail, accent }) {
    return (
        <article className={`metric-card ${accent || ''}`}>
            <div className="metric-label">{label}</div>
            <div className="metric-value">{value}</div>
            <div className="metric-detail">{detail}</div>
        </article>
    );
}

function BarChart({ title, items, emptyLabel, showCounts, subtitle }) {
    const max = Math.max(1, ...items.map((item) => item.value));
    return (
        <section className="panel chart-panel">
            <div className="panel-heading">
                <div><h2>{title}</h2><p>{subtitle || 'Based on issues analyzed in this project'}</p></div>
            </div>
            {items.length === 0 || items.every((item) => item.value === 0) ? (
                <div className="chart-empty">{emptyLabel || 'No matching issues in the analyzed set.'}</div>
            ) : (
                <div className="bar-list">
                    {items.map((item) => (
                        <div className="bar-row" key={item.label}>
                            <span className="bar-label" title={item.label}>{item.label}</span>
                            <div className="bar-track"><div className={`bar-fill ${item.tone || ''}`} style={{ width: `${Math.max(3, (item.value / max) * 100)}%` }} /></div>
                            <span className="bar-value">{showCounts ? item.value : `${item.value}%`}</span>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}

function RiskBadge({ risk }) {
    return <span className={`risk-badge risk-${(risk || 'low').toLowerCase()}`}>{risk || 'Low'} risk</span>;
}

function IssueTable({ issues, siteUrl, onSelect }) {
    return (
        <div className="table-scroll">
            <table className="issue-table">
                <thead>
                    <tr><th>Issue</th><th>Type</th><th>Priority</th><th>Owner</th><th>Context</th><th>Risk</th><th /></tr>
                </thead>
                <tbody>
                    {issues.map((issue) => (
                        <tr key={issue.key} onClick={() => onSelect(issue.key)}>
                            <td>
                                <a className="issue-key" href={`${siteUrl}/browse/${issue.key}`} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>{issue.key}</a>
                                <div className="issue-summary">{issue.summary}</div>
                            </td>
                            <td>{issue.issueType}</td>
                            <td>{issue.priority}</td>
                            <td>{issue.assignee}</td>
                            <td><div className="table-score"><span>{issue.completeness}%</span><div className="mini-track"><i style={{ width: `${issue.completeness}%` }} /></div></div></td>
                            <td><RiskBadge risk={issue.risk} /></td>
                            <td><button type="button" className="row-open" aria-label={`View ${issue.key}`}>›</button></td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function IssueDetail({ issue, siteUrl, onResolve, busyCategory }) {
    if (!issue) return null;
    return (
        <aside className="detail-panel">
            <div className="detail-topline">
                <span className="eyebrow">ISSUE INTELLIGENCE</span>
                <a className="text-link" href={`${siteUrl}/browse/${issue.key}`} target="_blank" rel="noreferrer">Open in Jira ↗</a>
            </div>
            <h2>{issue.key} <span className="detail-title">{issue.summary}</span></h2>
            <div className="detail-meta"><RiskBadge risk={issue.risk} /><span>{issue.issueType}</span><span>{issue.priority}</span><span>{issue.assignee}</span></div>
            <div className="detail-score"><strong>{issue.completeness}%</strong><span>context completeness</span><div className="mini-track"><i style={{ width: `${issue.completeness}%` }} /></div></div>
            <h3>Context gaps &amp; next steps</h3>
            {issue.missing.length === 0 ? <p className="all-clear">No context gaps detected by the current checks.</p> : (
                <div className="recommendation-list">
                    {issue.missing.map((item) => (
                        <article className={`recommendation-card ${item.resolved ? 'is-resolved' : ''}`} key={item.category}>
                            <div className="recommendation-head"><strong>{item.label}</strong><span>{item.resolved ? 'Resolved' : 'Needs attention'}</span></div>
                            <p>{item.explanation}</p>
                            <div className="suggestion-label">SUGGESTED NEXT STEP</div>
                            <p className="suggestion-copy">{item.suggestion}</p>
                            <button type="button" className="resolve-button" disabled={busyCategory === `${issue.key}:${item.category}`} onClick={() => onResolve(issue, item, !item.resolved)}>
                                {busyCategory === `${issue.key}:${item.category}` ? 'Saving…' : item.resolved ? 'Reopen recommendation' : 'Mark as resolved'}
                            </button>
                        </article>
                    ))}
                </div>
            )}
        </aside>
    );
}

function App() {
    const [projects, setProjects] = useState([]);
    const [projectKey, setProjectKey] = useState('');
    const [projectLoading, setProjectLoading] = useState(true);
    const [projectError, setProjectError] = useState('');
    const [projectRetry, setProjectRetry] = useState(0);
    const [projectInsights, setProjectInsights] = useState([]);
    const [issues, setIssues] = useState([]);
    const [history, setHistory] = useState([]);
    const [nextPageToken, setNextPageToken] = useState(null);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [analysisError, setAnalysisError] = useState('');
    const [insightsError, setInsightsError] = useState('');
    const [refreshCount, setRefreshCount] = useState(0);
    const [activePage, setActivePage] = useState('overview');
    const [search, setSearch] = useState('');
    const [riskFilter, setRiskFilter] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('');
    const [typeFilter, setTypeFilter] = useState('');
    const [priorityFilter, setPriorityFilter] = useState('');
    const [assigneeFilter, setAssigneeFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [selectedKey, setSelectedKey] = useState('');
    const [busyCategory, setBusyCategory] = useState('');
    const [siteUrl, setSiteUrl] = useState('');
    const currentProjectRef = useRef('');

    useEffect(() => {
        let active = true;
        Promise.all([invoke('getProjects'), view.getContext()])
            .then(([availableProjects, context]) => {
                if (!active) return;
                const orderedProjects = availableProjects.slice().sort((a, b) => a.name.localeCompare(b.name));
                setProjects(orderedProjects);
                setProjectKey((current) => current || (orderedProjects[0] && orderedProjects[0].key) || '');
                setSiteUrl(context.siteUrl || '');
                if (orderedProjects.length === 0) setProjectError('No accessible Jira projects were found for your account.');
                invoke('getProjectInsights')
                    .then((insights) => { if (active) setProjectInsights(insights); })
                    .catch((error) => { if (active) setInsightsError(error.message || 'Unable to load saved project insights.'); });
            })
            .catch((error) => {
                if (active) setProjectError(error.message || 'Unable to load Jira projects.');
            })
            .finally(() => { if (active) setProjectLoading(false); });
        return () => { active = false; };
    }, [projectRetry]);

    useEffect(() => {
        if (!projectKey) return undefined;
        let active = true;
        currentProjectRef.current = projectKey;
        setLoading(true);
        setLoadingMore(false);
        setAnalysisError('');
        setIssues([]);
        setHistory([]);
        setNextPageToken(null);
        setSelectedKey('');
        invoke('analyzeProject', { projectKey })
            .then((result) => {
                if (!active) return;
                setIssues(result.issues);
                setHistory(result.history || []);
                setNextPageToken(result.nextPageToken);
                if (!result.nextPageToken) {
                    invoke('getProjectInsights')
                        .then((insights) => { if (active) setProjectInsights(insights); })
                        .catch((error) => { if (active) setInsightsError(error.message || 'Unable to refresh saved project insights.'); });
                }
            })
            .catch((error) => {
                if (active) setAnalysisError(error.message || 'Unable to analyze this Jira project.');
            })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [projectKey, refreshCount]);

    const selectedProject = projects.find((project) => project.key === projectKey);
    const selectedIssue = issues.find((issue) => issue.key === selectedKey);
    const metrics = useMemo(() => {
        const count = issues.length;
        const averageCompleteness = count
            ? Math.round(issues.reduce((sum, issue) => sum + issue.completeness, 0) / count)
            : 0;
        const categories = {};
        issues.forEach((issue) => issue.missing.forEach((item) => {
            if (!item.resolved) categories[item.category] = (categories[item.category] || 0) + 1;
        }));
        return {
            count,
            completeness: averageCompleteness,
            debt: 100 - averageCompleteness,
            missingDescriptions: issues.filter((issue) => issue.missing.some((item) => item.category === 'description')).length,
            missingAcceptance: issues.filter((issue) => issue.missing.some((item) => item.category === 'acceptance-criteria')).length,
            missingDependencies: issues.filter((issue) => issue.missing.some((item) => item.category === 'dependencies')).length,
            highRisk: issues.filter((issue) => issue.risk === 'High').length,
            categories
        };
    }, [issues]);

    const filteredIssues = useMemo(() => issues.filter((issue) => {
        const matchesSearch = !search || `${issue.key} ${issue.summary}`.toLowerCase().includes(search.toLowerCase());
        const matchesCategory = !categoryFilter || issue.missing.some((item) => item.category === categoryFilter && !item.resolved);
        return matchesSearch
            && matchesCategory
            && (!riskFilter || issue.risk === riskFilter)
            && (!typeFilter || issue.issueType === typeFilter)
            && (!priorityFilter || issue.priority === priorityFilter)
            && (!assigneeFilter || issue.assignee === assigneeFilter)
            && (!statusFilter || issue.status === statusFilter);
    }).sort((a, b) => b.debt - a.debt), [issues, search, categoryFilter, riskFilter, typeFilter, priorityFilter, assigneeFilter, statusFilter]);

    const uniqueValues = (key) => Array.from(new Set(issues.map((issue) => issue[key]).filter(Boolean))).sort();
    const missingCategories = useMemo(() => {
        const labels = {};
        issues.forEach((issue) => issue.missing.forEach((item) => { labels[item.category] = item.label; }));
        return labels;
    }, [issues]);

    const loadMore = () => {
        if (!nextPageToken || loadingMore) return;
        setLoadingMore(true);
        invoke('analyzeProject', { projectKey, nextPageToken })
            .then((result) => {
                if (currentProjectRef.current !== projectKey) return;
                setIssues((current) => current.concat(result.issues));
                setHistory(result.history || []);
                setNextPageToken(result.nextPageToken);
                if (!result.nextPageToken) {
                    invoke('getProjectInsights')
                        .then(setProjectInsights)
                        .catch((error) => setInsightsError(error.message || 'Unable to refresh saved project insights.'));
                }
            })
            .catch((error) => {
                if (currentProjectRef.current === projectKey) setAnalysisError(error.message || 'Unable to load the next Jira results page.');
            })
            .finally(() => {
                if (currentProjectRef.current === projectKey) setLoadingMore(false);
            });
    };

    const resolveRecommendation = (issue, recommendation, resolved) => {
        const requestKey = `${issue.key}:${recommendation.category}`;
        setBusyCategory(requestKey);
        invoke('setRecommendationResolved', {
            projectKey,
            issueKey: issue.key,
            category: recommendation.category,
            resolved
        }).then(() => {
            setIssues((current) => current.map((entry) => entry.key !== issue.key ? entry : ({
                ...entry,
                missing: entry.missing.map((item) => item.category === recommendation.category ? { ...item, resolved } : item)
            })));
        }).catch((error) => setAnalysisError(error.message || 'Unable to save recommendation status.'))
            .finally(() => setBusyCategory(''));
    };

    const unresolvedRecommendations = issues.flatMap((issue) => issue.missing
        .filter((item) => !item.resolved)
        .map((item) => ({ issue, item })));
    const riskCounts = ['High', 'Medium', 'Low'].map((risk) => ({
        label: `${risk} risk`,
        value: issues.filter((issue) => issue.risk === risk).length,
        tone: `tone-${risk.toLowerCase()}`
    }));
    const debtDistribution = [
        { label: 'Low · 0–20', value: issues.filter((issue) => issue.debt <= 20).length, tone: 'tone-good' },
        { label: 'Moderate · 21–40', value: issues.filter((issue) => issue.debt > 20 && issue.debt <= 40).length, tone: 'tone-medium' },
        { label: 'High · 41–60', value: issues.filter((issue) => issue.debt > 40 && issue.debt <= 60).length, tone: 'tone-high' },
        { label: 'Severe · 61–100', value: issues.filter((issue) => issue.debt > 60).length, tone: 'tone-high' }
    ];
    const qualityCounts = [
        { label: 'Strong · 80–100', value: issues.filter((issue) => issue.completeness >= 80).length, tone: 'tone-good' },
        { label: 'Fair · 60–79', value: issues.filter((issue) => issue.completeness >= 60 && issue.completeness < 80).length, tone: 'tone-medium' },
        { label: 'Needs work · 0–59', value: issues.filter((issue) => issue.completeness < 60).length, tone: 'tone-high' }
    ];
    const priorityDebt = Array.from(new Set(issues.map((issue) => issue.priority))).map((priority) => ({
        label: priority,
        value: issues.filter((issue) => issue.priority === priority).length
            ? Math.round(issues.filter((issue) => issue.priority === priority).reduce((sum, issue) => sum + issue.debt, 0)
                / issues.filter((issue) => issue.priority === priority).length)
            : 0,
        tone: 'tone-accent'
    })).sort((a, b) => b.value - a.value);
    const categoryCounts = Object.keys(metrics.categories).map((category) => ({
        label: missingCategories[category] || category,
        value: metrics.categories[category],
        tone: 'tone-accent'
    })).sort((a, b) => b.value - a.value).slice(0, 6);

    const pageTitle = PAGES.find((page) => page.id === activePage);
    const pageDescription = {
        overview: 'A clear view of where project context is slowing work down.',
        issues: 'Search, filter, and prioritize the issues that need more context.',
        recommendations: 'Turn deterministic context checks into trackable next steps.',
        insights: 'Understand the patterns behind context quality in this project.',
        settings: 'See exactly how ContextDebt evaluates and scores an issue.'
    }[activePage];
    const selectProject = (key) => {
        currentProjectRef.current = key;
        setProjectKey(key);
    };

    if (projectLoading) {
        return <div className="app-shell"><div className="loading-screen"><span className="brand-mark">C</span><p>Connecting to Jira…</p></div></div>;
    }

    return (
        <div className="app-shell">
            <aside className="sidebar">
                <div className="brand"><span className="brand-mark">C</span><span>context<span className="brand-light">debt</span></span></div>
                <div className="workspace-label">WORKSPACE</div>
                <nav className="side-nav" aria-label="Main navigation">
                    {PAGES.map((page) => (
                        <button type="button" className={`nav-item ${activePage === page.id ? 'active' : ''}`} key={page.id} onClick={() => setActivePage(page.id)}>
                            <span className="nav-icon">{page.icon}</span>{page.label}
                            {page.id === 'recommendations' && unresolvedRecommendations.length > 0 && <span className="nav-count">{unresolvedRecommendations.length}</span>}
                        </button>
                    ))}
                </nav>
                <div className="sidebar-bottom">
                    <div className="deterministic-note"><span className="status-dot" />Deterministic analysis<br /><small>No AI provider connected</small></div>
                    <div className="user-chip"><span className="avatar">JD</span><span><strong>Jira workspace</strong><small>Project intelligence</small></span></div>
                </div>
            </aside>

            <main className="main-area">
                <header className="topbar">
                    <div className="breadcrumb"><span>Projects</span><b>/</b><strong>{selectedProject ? selectedProject.name : 'No project selected'}</strong></div>
                    <div className="topbar-actions">
                        <label className="project-picker">
                            <span>PROJECT</span>
                            <select value={projectKey} onChange={(event) => selectProject(event.target.value)} aria-label="Select Jira project">
                                {projects.map((project) => <option key={project.key} value={project.key}>{project.name} · {project.key}</option>)}
                            </select>
                        </label>
                        <button type="button" className="refresh-button" disabled={!projectKey || loading || loadingMore} onClick={() => setRefreshCount((count) => count + 1)}>
                            <span className={loading ? 'spin' : ''}>↻</span> Refresh
                        </button>
                    </div>
                </header>

                <div className="page-content">
                    <div className="page-heading">
                        <div><div className="eyebrow">CONTEXT INTELLIGENCE</div><h1>{pageTitle.label}</h1><p>{pageDescription}</p></div>
                        <div className="scan-status"><span className={loading ? 'status-dot is-loading' : 'status-dot'} />{loading ? 'Analyzing project' : `${issues.length} issues analyzed`}</div>
                    </div>

                    {(projectError || analysisError || insightsError) && (
                        <div className="error-banner" role="alert">
                            <span>{projectError || analysisError || insightsError}</span>
                            <button type="button" onClick={() => {
                                setProjectError('');
                                setAnalysisError('');
                                setInsightsError('');
                                if (projectKey) setRefreshCount((count) => count + 1);
                                else { setProjectLoading(true); setProjectRetry((count) => count + 1); }
                            }}>Try again</button>
                        </div>
                    )}

                    {loading && issues.length === 0 ? <Skeletons /> : null}

                    {!loading && !projectError && !analysisError && projects.length > 0 && issues.length === 0 && (
                        <EmptyState title="No issues found" message="This project has no issues available to analyze, or your Jira access does not include them." />
                    )}

                    {issues.length > 0 && (
                        <>
                            {activePage === 'overview' && (
                                <>
                                    <section className="metrics-grid">
                                        <MetricCard label="Context debt score" value={`${metrics.debt}`} detail="Out of 100 · lower is better" accent="metric-primary" />
                                        <MetricCard label="Issues analyzed" value={metrics.count} detail={nextPageToken ? 'More issues available below' : 'All project issues in this run'} />
                                        <MetricCard label="Context completeness" value={`${metrics.completeness}%`} detail="Average across analyzed issues" accent="metric-positive" />
                                        <MetricCard label="High-risk issues" value={metrics.highRisk} detail="Needs attention first" accent="metric-warning" />
                                    </section>
                                    <section className="metrics-grid secondary-metrics">
                                        <MetricCard label="Missing descriptions" value={metrics.missingDescriptions} detail="No useful description found" />
                                        <MetricCard label="Missing acceptance criteria" value={metrics.missingAcceptance} detail="Story, task, bug, and epic checks" />
                                        <MetricCard label="Unclear dependencies" value={metrics.missingDependencies} detail="Dependency signaled, no link found" />
                                        <MetricCard label="Open recommendations" value={unresolvedRecommendations.length} detail="Deterministic improvement steps" />
                                    </section>
                                    <section className="chart-grid">
                                        <BarChart title="Risk distribution" items={riskCounts} showCounts />
                                        <BarChart title="Context debt distribution" items={debtDistribution} showCounts />
                                        <BarChart title="Issue quality" items={qualityCounts} showCounts />
                                        <BarChart title="Context debt by priority" items={priorityDebt} emptyLabel="Priority context will appear when issues are analyzed." />
                                        <BarChart title="Common context gaps" items={categoryCounts} showCounts emptyLabel="No unresolved context gaps found." />
                                    </section>
                                    <section className="panel recent-panel">
                                        <div className="panel-heading"><div><h2>Highest context debt</h2><p>Issues with the most missing context, ranked first</p></div><button type="button" className="text-link-button" onClick={() => setActivePage('issues')}>View all issues →</button></div>
                                        <IssueTable issues={issues.slice().sort((a, b) => b.debt - a.debt).slice(0, 5)} siteUrl={siteUrl} onSelect={(key) => { setSelectedKey(key); setActivePage('issues'); }} />
                                    </section>
                                </>
                            )}

                            {activePage === 'issues' && (
                                <>
                                    <div className="panel filters-panel">
                                        <div className="filter-top">
                                            <label className="search-box"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search issue key or summary" /></label>
                                            <span className="result-count">{filteredIssues.length} of {issues.length} issues</span>
                                        </div>
                                        <div className="filter-row">
                                            <SelectFilter label="Risk" value={riskFilter} options={['High', 'Medium', 'Low']} onChange={setRiskFilter} />
                                            <SelectFilter label="Issue type" value={typeFilter} options={uniqueValues('issueType')} onChange={setTypeFilter} />
                                            <SelectFilter label="Priority" value={priorityFilter} options={uniqueValues('priority')} onChange={setPriorityFilter} />
                                            <SelectFilter label="Assignee" value={assigneeFilter} options={uniqueValues('assignee')} onChange={setAssigneeFilter} />
                                            <SelectFilter label="Status" value={statusFilter} options={uniqueValues('status')} onChange={setStatusFilter} />
                                            <SelectFilter label="Context gap" value={categoryFilter} options={Object.keys(missingCategories).map((key) => missingCategories[key])} onChange={(label) => setCategoryFilter(Object.keys(missingCategories).find((key) => missingCategories[key] === label) || '')} />
                                        </div>
                                    </div>
                                    <section className="panel issue-list-panel">
                                        {filteredIssues.length > 0 ? <IssueTable issues={filteredIssues} siteUrl={siteUrl} onSelect={setSelectedKey} /> : <EmptyState title="No matching issues" message="Try changing or clearing one or more filters." action={<button type="button" className="text-link-button" onClick={() => { setSearch(''); setRiskFilter(''); setCategoryFilter(''); setTypeFilter(''); setPriorityFilter(''); setAssigneeFilter(''); setStatusFilter(''); }}>Clear filters</button>} />}
                                    </section>
                                    {selectedIssue && <IssueDetail issue={selectedIssue} siteUrl={siteUrl} onResolve={resolveRecommendation} busyCategory={busyCategory} />}
                                </>
                            )}

                            {activePage === 'recommendations' && (
                                <section className="panel page-panel">
                                    <div className="panel-heading"><div><h2>Remediation queue</h2><p>Recommendations are saved in Forge storage for this Jira project.</p></div><span className="queue-count">{unresolvedRecommendations.length} open</span></div>
                                    {unresolvedRecommendations.length === 0 ? <EmptyState title="You’re all caught up" message="No open recommendations remain in the analyzed issues." /> : (
                                        <div className="recommendation-queue">
                                            {unresolvedRecommendations.map(({ issue, item }) => (
                                                <article className="queue-item" key={`${issue.key}-${item.category}`}>
                                                    <span className="queue-icon">!</span>
                                                    <div className="queue-copy"><div><a href={`${siteUrl}/browse/${issue.key}`} target="_blank" rel="noreferrer">{issue.key}</a><span className="queue-category">{item.label}</span></div><strong>{item.explanation}</strong><p>{item.suggestion}</p></div>
                                                    <button type="button" className="resolve-button" disabled={busyCategory === `${issue.key}:${item.category}`} onClick={() => resolveRecommendation(issue, item, true)}>Mark resolved</button>
                                                </article>
                                            ))}
                                        </div>
                                    )}
                                    {issues.some((issue) => issue.missing.some((item) => item.resolved)) && (
                                        <div className="resolved-section">
                                            <h3>Resolved recommendations</h3>
                                            <div className="recommendation-queue">
                                                {issues.flatMap((issue) => issue.missing.filter((item) => item.resolved).map((item) => (
                                                    <article className="queue-item resolved-queue-item" key={`${issue.key}-${item.category}`}>
                                                        <span className="queue-icon">✓</span>
                                                        <div className="queue-copy"><div><a href={`${siteUrl}/browse/${issue.key}`} target="_blank" rel="noreferrer">{issue.key}</a><span className="queue-category">{item.label}</span></div><strong>{item.explanation}</strong><p>{item.suggestion}</p></div>
                                                        <button type="button" className="resolve-button" disabled={busyCategory === `${issue.key}:${item.category}`} onClick={() => resolveRecommendation(issue, item, false)}>Reopen</button>
                                                    </article>
                                                )))}
                                            </div>
                                        </div>
                                    )}
                                </section>
                            )}

                            {activePage === 'insights' && (
                                <>
                                    <section className="metrics-grid insight-metrics">
                                        <MetricCard label="Highest-risk issues" value={metrics.highRisk} detail={`${metrics.count ? Math.round((metrics.highRisk / metrics.count) * 100) : 0}% of analyzed issues`} accent="metric-warning" />
                                        <MetricCard label="Most common gap" value={categoryCounts[0] ? categoryCounts[0].label : 'None'} detail={categoryCounts[0] ? `${categoryCounts[0].value} unresolved issues` : 'No open recommendations'} />
                                        <MetricCard label="Recommendations resolved" value={issues.reduce((count, issue) => count + issue.missing.filter((item) => item.resolved).length, 0)} detail="Tracked in Forge storage" accent="metric-positive" />
                                        <MetricCard label="Analysis coverage" value={nextPageToken ? 'In progress' : 'Complete'} detail={`${issues.length} issues included in this run`} />
                                    </section>
                                    <section className="chart-grid insight-grid">
                                        <BarChart title="Highest-risk issues" items={issues.filter((issue) => issue.risk === 'High').sort((a, b) => b.debt - a.debt).slice(0, 8).map((issue) => ({ label: `${issue.key} · ${issue.summary}`, value: issue.debt, tone: 'tone-high' }))} emptyLabel="No high-risk issues in the analyzed set." />
                                        <BarChart title="Most common context gaps" items={categoryCounts} showCounts emptyLabel="No unresolved context gaps found." />
                                        <BarChart title="Projects with highest context debt" items={projectInsights.slice(0, 8).map((project) => ({ label: `${project.name} · ${project.key}`, value: project.latest.debt, tone: 'tone-accent' }))} subtitle="Latest completed snapshots from projects you can access" emptyLabel="No completed project snapshots are available yet. Complete a full analysis to enable cross-project comparisons." />
                                        <section className="panel history-panel">
                                            <div className="panel-heading"><div><h2>Context debt history</h2><p>Snapshots captured after complete analysis runs</p></div></div>
                                            {history.length < 2 ? <div className="chart-empty">Historical trend is not available yet. Complete this project analysis, then run it again to compare actual snapshots.</div> : (
                                                <div className="history-list">{history.slice(-8).map((snapshot) => (
                                                    <div className="history-row" key={snapshot.capturedAt}>
                                                        <span>{new Date(snapshot.capturedAt).toLocaleDateString()}</span>
                                                        <div className="bar-track"><div className="bar-fill tone-accent" style={{ width: `${snapshot.debt}%` }} /></div>
                                                        <strong>{snapshot.debt}% debt</strong><small>{snapshot.analyzed} issues</small>
                                                    </div>
                                                ))}</div>
                                            )}
                                        </section>
                                    </section>
                                </>
                            )}

                            {activePage === 'settings' && (
                                <section className="panel page-panel settings-panel">
                                    <div className="panel-heading"><div><h2>Transparent, deterministic scoring</h2><p>Scores are computed from Jira issue fields and description text. No AI provider is connected.</p></div><span className="method-badge">v1.0 · rule-based</span></div>
                                    <div className="scoring-intro"><strong>Context completeness = weighted checks passed ÷ applicable check weights.</strong><p>Each issue is scored only against checks relevant to its Jira issue type and summary. Context debt is 100 minus completeness; project debt is the average issue debt across the analyzed set.</p></div>
                                    <div className="weight-table">
                                        <div className="weight-row weight-header"><span>Check</span><span>Weight</span><span>When it applies</span><span>Evidence required</span></div>
                                        <div className="weight-row"><strong>Description quality</strong><b>25</b><span>Every issue</span><span>At least 40 characters of description text</span></div>
                                        <div className="weight-row"><strong>Acceptance criteria</strong><b>20</b><span>Stories, tasks, bugs, epics</span><span>Acceptance/success criteria, DoD, or Given/When/Then</span></div>
                                        <div className="weight-row"><strong>Expected outcome</strong><b>15</b><span>Stories, tasks, bugs, epics</span><span>Explicit outcome/result or “so that” statement</span></div>
                                        <div className="weight-row"><strong>Reproduction steps</strong><b>15</b><span>Bugs</span><span>Reproduction steps, actual result, or expected result</span></div>
                                        <div className="weight-row"><strong>Testing information</strong><b>12</b><span>Stories, tasks, bugs</span><span>Test, QA, verification, validation, or regression mention</span></div>
                                        <div className="weight-row"><strong>Technical detail</strong><b>10</b><span>Implementation-oriented story/task/bug summaries</span><span>Relevant technical area or constraint in the description</span></div>
                                        <div className="weight-row"><strong>Summary clarity</strong><b>8</b><span>Every issue</span><span>Specific summary of at least 12 characters</span></div>
                                        <div className="weight-row"><strong>Assignee</strong><b>5</b><span>Every issue</span><span>An assigned Jira user</span></div>
                                        <div className="weight-row"><strong>Due date</strong><b>5</b><span>Text establishes a deadline</span><span>A Jira due date is set</span></div>
                                        <div className="weight-row"><strong>Dependencies</strong><b>10</b><span>Text signals a dependency or blocker</span><span>Linked issue or explicit no-dependency clarification</span></div>
                                    </div>
                                    <div className="risk-guide"><h3>Risk bands</h3><p><RiskBadge risk="High" /> Completeness below 45%, or below 60% with high/critical priority.</p><p><RiskBadge risk="Medium" /> Completeness below 75%, or high/critical priority.</p><p><RiskBadge risk="Low" /> All other issues.</p></div>
                                    <div className="privacy-note"><strong>Scope note</strong><p>The current analyzer uses Jira issue text and standard Jira fields. Optional fields (such as due dates) are checked only when the issue text establishes they are relevant, and it never changes Jira issues. Recommendation status is kept in Forge storage.</p></div>
                                </section>
                            )}
                        </>
                    )}

                    {issues.length > 0 && nextPageToken && (
                        <div className="load-more-wrap"><p>Analysis is paginated to keep Jira requests responsive. Load the next page to include more issues and complete the project snapshot.</p><button type="button" className="primary-button" disabled={loadingMore} onClick={loadMore}>{loadingMore ? 'Analyzing next page…' : 'Analyze next 100 issues'}</button></div>
                    )}
                    {issues.length > 0 && !nextPageToken && history.length > 0 && <div className="snapshot-note">Complete project snapshot saved · {history.length} recorded run{history.length === 1 ? '' : 's'}</div>}
                    <footer className="page-footer"><span>ContextDebt · Jira project intelligence</span><span>Analysis runs with your Jira account permissions</span></footer>
                </div>
            </main>
        </div>
    );
}

export default App;
