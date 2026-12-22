# ContextDebt

ContextDebt is a Jira Cloud Forge app that analyzes project issues for actionable context gaps. It uses the signed-in Jira user's project access, paginates issue searches in batches of up to 100, and displays real issue data, deterministic scores, risk bands, and remediation status.

## Development

Install the Forge function dependencies from this directory, install the Custom UI dependencies, then build:

```sh
npm install
npm --prefix static/hello-world install
npm test
npm run build
```

Deploy and install with the Forge CLI:

```sh
forge lint
forge deploy
forge install
```

During installation, grant the app the `read:jira-work`, `read:jira-user`, and `storage:app` scopes in `manifest.yml`. Users can analyze only projects and issues their Jira account can access. No Jira credentials or tokens are sent to the Custom UI.

## Scoring and remediation

Issue completeness is a weighted average of checks applicable to the issue type and summary. The app checks description quality, acceptance criteria, expected outcomes, testing, bug reproduction steps, implementation-oriented technical detail, summary clarity, assignee, deadline signals, and dependency signals. The exact rules and weights appear in the Scoring method page. Context debt is `100 - completeness`; a project's score is the average debt of issues analyzed.

Issue searches are paginated. A full historical snapshot is recorded in Forge storage only after the final page is analyzed; insights distinguish unavailable history from actual snapshots. Recommendation resolution status is stored in Forge storage, shared across app users for the project, and does not change Jira issues. Jira field updates require an explicit user-approved workflow and are not enabled in this MVP.

Recommendations are deterministic; no AI model or external provider is configured. The Jira project selector and all dashboard metrics use live Jira data.
