# AI team architecture (ريال+ admin)

The public site is unchanged; everything below lives behind `/admin` (web) and
`/api/admin/*` (API, `requireAdmin`). PostgreSQL is the single source of truth.

## Golden rules (enforced in code, not by prompt)

1. **No AI output becomes trusted data without approval.** Agents only create
   `change_requests`; `applyChangeRequest()` (admin approve) is the only writer
   to public tables from the AI side. SEO drafts stay `draft_needs_approval`.
2. **No invented numbers.** Extraction requires a verbatim `evidenceQuote` that
   exists in the fetched page and contains every number in the value
   (`ai/research/extract.ts`). Content/SEO text is checked with
   `unsupportedNumbers()` (`ai/llm.ts`): any number not present in the input
   record is rejected and the text is regenerated or flagged.
3. **Missing data stays missing** — never fill with a guess; UI shows «غير معلن».
4. **Every financial value carries a source** — catalog freshness uses
   `updatedAt`; `field_history` keeps the previous value, source and who/what
   changed it.
5. **Expired offers are archived, never deleted** (`archivedAt`, status `expired`).
6. **Agents never call each other.** They communicate only through
   `ai_tasks` (status + `agentKey` hand-over) and `change_requests`.
7. **Everything is logged** in plain Arabic: `ai_task_logs` (per task),
   `ai_agent_logs` (activity feed), `admin_audit_logs` (admin actions).
8. **Schedules are disabled by default**; nothing fetches the web until the
   owner enables a schedule or presses «تشغيل الآن». Fetching is polite
   (robots.txt, 4 s/host, 20 s timeout, size caps, no headless browsers).

## Pipeline

```
research task (cards/offers/investment agent)
  new → researching → [creates change requests + child verify tasks] → ready_for_verification
verify task (verification agent, one per change request, parentTaskId = research task)
  ready_for_verification → verifying → ready_for_approval | needs_human_review | conflict
admin approves change request → applyChangeRequest → task published
content task (content agent)   new/verified → content_generation → ready_for_approval (CR on summaryAr/prosAr/consAr)
comparison task                new → published (writes nothing public; stores rankings in task.result)
seo task                       new → ready_for_approval (seo_drafts row)
manager orchestrate task       new → published (creates tasks for stale records, retries, releases stuck, daily summary)
```

Task statuses: `new, researching, ready_for_verification, verifying, verified,
content_generation, ready_for_approval, approved, published, rejected, error,
needs_human_review, conflict, expired, archived` (`TASK_STATUS_LABELS` in
`ai/registry.ts`). A research run that finds nothing ends `archived` with
«لم يتم رصد أي تغييرات».

Dedupe rules (`ai/tasks.ts createTask`): no duplicate open task for the same
(type, entity); no research/content task while another research/content task is
open on the same record (`entity_busy`); entity-less tasks are one-open per
(agent, type).

Retries: `failTask()` retries transient errors (network / 429 / 5xx / model
output) up to `maxAttempts` (default 3) by returning the task to `new`;
otherwise the task goes to `error` with a human sentence. Locks older than 20
minutes are released by housekeeping.

## Change requests

`proposeChange()` (`ai/change-requests.ts`) diffs proposed values against the
live record, drops no-ops, computes `fieldDiffs` (old/new/label/quote/confidence),
sets `isMajor` from `MAJOR_FIELDS`, and merges into an existing pending request
from the same agent on the same record. Approval (`applyChangeRequest`)
validates with the admin `Update*Body` / `Create*Body` Zod schemas, patches the
record, writes `field_history`,
supersedes other pending requests touching the same fields, and moves the task
to `published`. «تعديل ثم موافقة» = approve with `overrideData`.

Source priority (verification): official_website 1 > official_terms 2 >
regulator 3 > press_release 4 > trusted_secondary 5 > other 6.

## Code layout (`artifacts/api-server/src/ai/`)

| file | purpose |
| --- | --- |
| `registry.ts` | agent definitions (Arabic names/roles/responsibilities), labels, `MAJOR_FIELDS`, `RESEARCHABLE_FIELDS`, `CONTENT_FIELDS`, models |
| `llm.ts` | `structuredCompletion({schema, system, user, purpose})`, digit guards |
| `tasks.ts` | `createTask`, `claimNextTask`, `transition`, `failTask`, `logTask`, `logAgent`, stuck-lock release |
| `change-requests.ts` | `proposeChange`, `applyChangeRequest`, `rejectChangeRequest`, `validatePatch` |
| `entities.ts` | `loadEntity`, `entityDisplayName`, `valuesEqual`, `toPlain` |
| `research/fetch.ts` | `fetchPage`, `fetchSourceRow` (robots, rate limit, html→text, hash) |
| `research/extract.ts` | `extractFields`, `discoverEntities` with evidence validation |
| `types.ts` | `AgentModule { key, plan, handleTask }`, `PlanInput/Result`, `TaskContext` |
| `runtime.ts` | worker loop, scheduler, `runAgent`, `ensureAgentRows`, `kick` |
| `agents/*.ts` | one module per employee; `agents/index.ts` exports `AGENT_MODULES` |

Admin API routes: `routes/admin.ts` (existing CRUD + stats), `routes/admin-data.ts`
(lists, record view, detail lines, archive/restore/delete, sources, logs, SEO
drafts, comparison rules), `routes/admin-ai.ts` (dashboard, agents, tasks,
change requests). Contract: `lib/api-spec/openapi.yaml`; Zod in
`@workspace/api-zod` (PascalCase: `ListAiTasksQueryParams`, `ApproveChangeRequestBody`,
`ListAiTasksResponse`…); hooks in `@workspace/api-client-react` (`useListAiTasks`…).

## Admin web routes (`artifacts/qaren`)

`/admin/dashboard`, `/admin/ai-team`, `/admin/ai-team/:agentKey` (cards-agent,
offers-agent, investment-agent, verification-agent, content-agent,
comparison-agent, seo-agent, manager-agent), `/admin/ai-tasks`, `/admin/ai-tasks/:id`,
`/admin/change-requests`, `/admin/change-requests/:id`, `/admin/cards`,
`/admin/offers`, `/admin/investment-platforms`, `/admin/companies`, `/admin/banks`,
`/admin/records/:entityType/:id`, `/admin/sources`, `/admin/seo-drafts`,
`/admin/comparison-rules`, `/admin/logs`. Redirects: `/admin` → dashboard,
`/admin/platforms` → investment-platforms, `/admin/ai-updates` → change-requests.
