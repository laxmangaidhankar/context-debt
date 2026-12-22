<p align="center">
  <strong style="font-size: 2.5em;">◈ ContextDebt</strong>
</p>

<h3 align="center">Jira Context Intelligence for Engineering Teams</h3>

<p align="center">
  Find missing context before it becomes rework: analyze Jira issues, understand the gaps, and give teams a clear place to start.
</p>

<p align="center">
  Built for <strong>Codegeist 2026</strong> · Atlassian Forge · Jira Cloud
</p>

<p align="center">
  <a href="https://github.com/laxmangaidhankar/context-debt"><img alt="Repository" src="https://img.shields.io/badge/Repository-context--debt-263238?style=flat-square&logo=github" /></a>
  <img alt="Atlassian Forge" src="https://img.shields.io/badge/Platform-Atlassian_Forge-1868DB?style=flat-square&logo=atlassian" />
  <img alt="React 16" src="https://img.shields.io/badge/Frontend-React_16-61DAFB?style=flat-square&logo=react&logoColor=20232A" />
  <img alt="JavaScript" src="https://img.shields.io/badge/Language-JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=20232A" />
  <img alt="Jira Cloud" src="https://img.shields.io/badge/Data-Jira_Cloud-1868DB?style=flat-square&logo=jira" />
</p>

<p align="center">
  <a href="#1-the-context-problem">1. The Context Problem</a> ·
  <a href="#2-the-solution">2. The Solution</a> ·
  <a href="#3-how-it-works">3. How It Works</a> ·
  <a href="#4-setup-and-run">4. Setup &amp; Run</a> ·
  <a href="#5-project-structure">5. Project Structure</a> ·
  <a href="#6-scoring-and-risk-model">6. Scoring Model</a> ·
  <a href="#7-deployment-and-permissions">7. Deployment</a> ·
  <a href="#8-scope-and-roadmap">8. Scope &amp; Roadmap</a>
</p>

> **Project status:** ContextDebt is a Forge Custom UI app for Jira Cloud. It reads live Jira data using the current user's permissions. A public demo deployment is not linked here; try it in a Jira site you administer by following the setup steps below.

---

## 1. The Context Problem

A Jira issue can be assigned, prioritized, and moved across a board while still leaving the team to guess what “done” means. An unclear summary, missing acceptance criteria, an undocumented blocker, or a bug without reproduction steps can lead to avoidable hand-offs and rework.

ContextDebt makes those gaps visible at the issue and project level. It is an engineering aid—not a quality gate—and its transparent checks are intended to help a team decide what to improve first.

## 2. The Solution

ContextDebt connects to Jira Cloud and turns project issues into explainable context signals.

| Capability | What it does |
| :--- | :--- |
| **Project overview** | Select an accessible Jira project and see analyzed issue count, average context completeness, context debt, and high-risk issues. |
| **Issue analysis** | Search by issue key or summary; filter by type, priority, assignee, status, risk, and detected context gap; sort by debt. |
| **Actionable recommendations** | Read why a check failed and a deterministic suggestion for what information to add. |
| **Remediation tracking** | Mark a recommendation resolved or reopen it. Status is stored by the Forge app and does not edit the Jira issue. |
| **Project insights** | Compare risk and context gaps, and view snapshots from completed analyses. Historical comparisons appear only after actual analysis runs have been recorded. |
| **Scoring method** | Inspect the checks, weights, applicability rules, and risk bands used by the analyzer. |
| **Responsive interface** | Use a compact engineering dashboard with loading, empty, and error states, designed for the Jira Custom UI environment. |

The recommendation engine is deterministic. **No AI model is connected**, and ContextDebt does not claim that an LLM generated its findings.

## 3. How It Works

### Analysis flow

```mermaid
flowchart LR
    A[User selects a Jira project] --> B[Forge resolver validates project access]
    B --> C[Jira REST API: project and issue search]
    C --> D[Up to 100 issues per page]
    D --> E[Deterministic, issue-type-aware checks]
    E --> F[Completeness, context debt, and risk]
    F --> G[Overview, issue analysis, and recommendations]
    G --> H[Optional recommendation status in Forge KVS]
    E --> I[Snapshot after the final page]
    I --> J[Project history and cross-project insights]
```

1. The Custom UI invokes Forge resolver functions through `@forge/bridge`.
2. The resolver requests accessible Jira projects and issues as the signed-in user. Jira permissions continue to apply.
3. Issue searches request a bounded page of up to 100 issues. The user can load further pages; a complete history snapshot is saved only after the final page.
4. The scoring engine evaluates issue fields and description text. Optional checks run only when their issue type, summary, or text makes them relevant.
5. The UI explains each detected gap and offers an actionable suggestion. Marking it resolved changes only ContextDebt's Forge storage, never Jira fields.

### App architecture

```text
Jira Cloud
   │  Jira REST API · signed-in user's access
   ▼
Forge resolver (Node.js)
   ├── Project discovery and access validation
   ├── Paginated issue retrieval
   ├── Deterministic scoring engine
   └── Forge KVS · recommendation status and completed snapshots
          │
          │ @forge/bridge invoke()
          ▼
Forge Custom UI · React 16
   ├── Overview
   ├── Issue analysis and filters
   ├── Recommendations
   ├── Insights
   └── Scoring method
```

## 4. Setup and Run

### Prerequisites

- Node.js and npm compatible with the installed project dependencies.
- An Atlassian account and Jira Cloud site where you can install Forge apps.
- The Atlassian Forge CLI. Authenticate with `forge login` before running Forge CLI commands.

The app package and `manifest.yml` are in the `ContextDebt` directory. If your checkout opens at a parent workspace directory, enter that folder first:

```bash
cd ContextDebt
```

### Install, test, and build

```bash
npm install
npm --prefix static/hello-world install
npm test
npm run build
```

The `npm test` command checks backend JavaScript syntax and runs the focused scoring-engine tests. The build creates the Custom UI bundle at `static/hello-world/build`, the resource path configured in `manifest.yml`.

### Run locally

```bash
npm --prefix static/hello-world start
```

The React development server is useful for frontend work, but Forge bridge calls require the app to run in a Forge/Jira context. A local browser by itself does not provide live Jira data or resolver execution.

## 5. Project Structure

```text
ContextDebt/
├── manifest.yml                         # Jira admin page, resolver, UI resource, and scopes
├── package.json                         # Forge backend dependencies and test/build scripts
├── src/
│   ├── index.js                          # Forge resolver, Jira REST API, KVS, and pagination
│   ├── context-engine.js                 # Independent deterministic scoring rules
│   └── context-engine.test.js            # Focused scoring behavior tests
└── static/hello-world/
    ├── package.json                      # React 16, Forge bridge, and Custom UI scripts
    ├── public/index.html
    └── src/
        ├── index.js                      # React entry point and Atlaskit CSS reset
        ├── App.js                        # Dashboard pages and interactive workflows
        └── App.css                       # Responsive dashboard styles
```

## 6. Scoring and Risk Model

### Issue completeness

For each issue, completeness is the weighted percentage of **applicable** checks passed:

```text
completeness = round(100 × passed applicable weight / total applicable weight)
context debt = 100 − completeness
```

The project score shown on the overview is the rounded average context debt across the issues currently analyzed. The UI paginates large projects so that analysis can be loaded in batches.

| Check | Weight | Applies when | Evidence checked |
| :--- | :---: | :--- | :--- |
| Description quality | 25 | Every issue | Description contains at least 40 characters of readable text. |
| Acceptance criteria | 20 | Story, task, bug, or epic | Acceptance/success criteria, definition of done, or a Given/When/Then pattern appears in the description. |
| Expected outcome | 15 | Story, task, bug, or epic | An expected outcome/result, specified behavior, or “so that” statement appears. |
| Bug reproduction | 15 | Bug | Description mentions reproduction steps, actual result, or expected result. |
| Testing information | 12 | Story, task, or bug | Description mentions testing, QA, verification, validation, or regression. |
| Technical detail | 10 | Implementation-oriented story, task, or bug summary | Description names a recognized technical area, component, or constraint. |
| Summary clarity | 8 | Every issue | Summary is at least 12 characters and is not a generic one-word work label. |
| Assignee | 5 | Every issue | Jira has an assignee. |
| Due date | 5 | Issue text signals a deadline | Jira has a due date. |
| Dependencies | 10 | Summary or description signals a dependency/blocker | Jira has a linked issue or the description explicitly clarifies that no dependency remains. |

Checks are conditional; their weights are not all included in every issue's denominator. Text matching is deliberately deterministic and explainable, but it can miss wording that does not match the current rules. Treat findings as prompts for review, not ground truth.

### Risk bands

| Risk | Rule |
| :--- | :--- |
| **High** | Completeness below 45%, or below 60% when Jira priority is high, critical, highest, or blocker. |
| **Medium** | Completeness below 75%, or the issue has a high/critical priority. |
| **Low** | All other issues. |

### Historical insights

Snapshots are recorded in Forge storage after an analysis reaches the last page. The app keeps up to 30 project snapshots and uses the actual recorded values for historical and cross-project comparisons. Before enough completed runs exist, the UI says that history is unavailable rather than drawing a fabricated trend.

## 7. Deployment and Permissions

From the app directory, build the Custom UI and validate the Forge app:

```bash
npm run build
forge lint
```

Deploy and install on your Jira Cloud site:

```bash
forge deploy
forge install
```

During installation, grant the scopes declared in [`manifest.yml`](./manifest.yml):

| Scope | Why it is requested |
| :--- | :--- |
| `read:jira-work` | Read accessible Jira projects, issues, and issue fields used by analysis. |
| `read:jira-user` | Read Jira user information needed to display accessible projects and issue assignees. |
| `storage:app` | Persist remediation status and actual completed-analysis snapshots in Forge KVS. |

The app uses authenticated Forge product requests; it does not send Jira credentials to the browser. Project and issue access is subject to the signed-in user's Jira permissions. The current remediation workflow is read-only with respect to Jira: it does not automatically rewrite issue descriptions, due dates, or other Jira fields.

## 8. Scope and Roadmap

### Included in this MVP

- Live Jira project discovery and issue retrieval.
- Paginated project analysis, weighted context checks, explainable risk, and issue-level recommendations.
- Search, risk/context-gap filters, issue-type/priority/assignee/status filters, and debt sorting.
- Forge KVS remediation tracking and actual completed-run history.
- Responsive Overview, Issue Analysis, Recommendations, Insights, and Scoring Method pages.

### Not connected or not enabled

- No live public demo URL is provided in this repository.
- No external AI provider is configured; recommendations are rule-based.
- No Jira issue updates are performed. Any future write workflow should require explicit user review and confirmation.
- Scores are signals derived from issue text and fields, not an organizational benchmark or a substitute for team judgment.

### Useful next steps

1. Validate the app in a Jira Cloud test site and capture a real end-to-end demo.
2. Add opt-in, user-confirmed Jira edits for selected recommendations.
3. Expand and tune deterministic checks using feedback from real project teams.
4. Add further analysis coverage and performance safeguards for very large projects.

---

<p align="center">
  <strong>ContextDebt</strong> · Make missing context visible. Help teams fix it earlier.
</p>
