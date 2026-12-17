# AI Factory Capability Roadmap

Last reviewed: 2026-12-17

## Purpose

Turn the current Production Manager from a planning-and-chat interface into a reliable, owner-controlled factory that can delegate and complete real work. Build capabilities incrementally, and show the owner what is genuinely connected at every stage.

This roadmap is an implementation plan, not a claim that the listed future capabilities already exist.

## Current verified baseline in the code

- The Worker has a Production Manager system prompt and a `/api/chat` route backed by Cloudflare Workers AI (`@cf/google/gemma-4-26b-a4b-it`).
- The Manager can plan and discuss work. The prompt explicitly says it cannot approve jobs, run arbitrary code, or edit notebook files.
- A video-generation request can create a pending Wan 2.1 job proposal. The proposal is not a completed render; the owner must approve it and the Kaggle runner must report success.
- Kaggle job/bridge handlers already exist.
- A scheduled creative cycle can research the What If topic and save three original ideas, but it requires configured D1 and AI bindings plus a working scheduled trigger. Code presence alone does not prove the schedule is configured or has run.
- The current visible active agent is the Production Manager. Other department rooms are not evidence of connected specialist agents.
- The media library is browser-local; it is not yet a shared, durable cloud asset store.

Before extending these systems, verify production bindings, migrations, scheduled triggers, the Kaggle runner, and the existing approval/job lifecycle.

## Product principles (non-negotiable)

1. **Owner remains in control.** The Manager may plan and prepare work, but consequential actions require a clear proposal and explicit owner approval.
2. **No fake agents or fake progress.** A department is shown as connected only when it has a real capability adapter, health state, and observable task execution.
3. **Truthful status.** Distinguish proposed, awaiting approval, queued, running, succeeded, failed, and cancelled. Never label a proposal as execution or a generated asset as complete before it exists and is verified.
4. **Least privilege.** Agents receive only the tools and data required for their assigned task. Do not give an LLM arbitrary shell, unrestricted network, or unrestricted file access.
5. **Recoverability.** Tasks must survive refreshes/restarts, have timeouts, retry limits, and a visible failure path.
6. **Budget-aware by default.** Prefer existing free-tier services, display estimated usage/cost before paid or quota-consuming actions, and never spend without approval.
7. **Human-readable.** Every task has an owner-facing explanation, expected output, dependencies, and next action.

## Target architecture

- **Production Manager (orchestrator):** converts the owner's request into a task plan, checks dependencies, requests approvals, delegates eligible tasks, and summarizes results.
- **Capability registry:** the authoritative list of tools that are actually connected, their permissions, health, limits, and supported inputs/outputs.
- **Task coordinator:** persists tasks and dependencies, dispatches approved work, tracks attempts, handles retries/timeouts, and records outputs.
- **Specialist agents:** role prompts and scoped tool permissions for Command, Intelligence, Production, and Infrastructure. Start as lightweight task workers behind the same coordinator; do not create four always-running agents until there is a real need.
- **Execution adapters:** narrow, typed integrations for Cloudflare AI, Kaggle, storage, research, and media processing. Each adapter validates inputs and returns structured results.
- **Approval service:** stores the exact action, scope, impact, estimated cost, expiry, and owner decision. Approval is bound to that exact action; material changes require a new approval.
- **Activity and observability:** durable task events, worker health, error details safe for the owner, and logs for debugging.

## Build phases and acceptance criteria

### Phase 0 — Verify and harden the existing foundation

- Confirm production Worker version and environment bindings (AI, D1, secrets, scheduled trigger).
- Confirm D1 schema migrations are applied, including task/job and creative tables.
- Exercise health, chat, owner authentication, pending-job listing, approval, cancellation, and Kaggle callback paths in a non-production test environment.
- Verify the Kaggle runner can receive an approved job, report progress, and return a real artifact.
- Add automated tests for approval enforcement, invalid payloads, duplicate callbacks, missing bindings, and failed runner responses.

**Done when:** the existing system's real operational state is documented, critical routes are tested, and no UI claims a capability that has not passed a live check.

### Phase 1 — Durable task and capability foundation (first implementation milestone)

- Define a versioned task schema: ID, title, description, department, status, priority, inputs, outputs, dependencies, created/updated timestamps, attempt count, timeout, and error summary.
- Define explicit statuses: `draft`, `awaiting_approval`, `approved`, `queued`, `running`, `succeeded`, `failed`, `cancelled`.
- Create a capability registry with capability ID, description, adapter, required permissions, input/output schema, health, limits, and whether owner approval is required.
- Persist task state and event history in D1. Make dispatch idempotent so refreshes or duplicate requests cannot start the same task twice.
- Add authenticated APIs to list task plans, inspect a task, and view its event history.
- Show the Manager only capabilities that pass health checks; label unconnected departments as planned/offline.

**Done when:** the Manager can create a durable plan, show dependencies and statuses, and accurately report which tools are available—without executing any new consequential action.

### Phase 2 — Approval-gated execution coordinator

- Convert an approved task into a typed execution request for one registered adapter.
- Show an approval screen with exact action, files/data affected, destination, estimated time and cost/quota, risks, and rollback/cancellation limits.
- Bind approval to a hash/version of the exact request, user, and expiry. Any material edit invalidates approval.
- Dispatch only approved tasks; enforce adapter allowlists, timeouts, retry caps, concurrency limits, and cancellation.
- Record every approval, dispatch, callback, output, and failure in an append-only activity history.
- Require owner approval for publishing, sending messages, account connections, external sharing, destructive changes, and any paid/quota-consuming action.

**Done when:** a task cannot execute without valid approval, and the owner can see exactly what happened and stop eligible work.

### Phase 3 — First real specialist workers

Build one worker at a time, based on the current What If video workflow:

1. **Intelligence worker:** research topics and summarize sourced findings, clearly separating facts from hypotheses.
2. **Creative/Production worker:** produce original concepts, scripts, shot lists, and storyboards from approved briefs.
3. **Infrastructure worker:** validate project files, check job configuration, and prepare safe runner requests.
4. **Command/quality review:** check deliverables against the brief and report issues to the Manager.

Each worker is a scoped role plus registered tools, not an unrestricted autonomous process. The Manager delegates through the coordinator and receives structured results.

**Done when:** at least one specialist completes a real assigned task through the coordinator, returns a verifiable artifact/result, and its activity is visible in the UI.

### Phase 4 — End-to-end video production

- Turn an approved video brief into a dependency graph: research, concept, script, storyboard, asset generation, assembly, audio, quality checks, and final export.
- Connect the existing Wan 2.1/Kaggle path as one adapter only after runner health and artifact callbacks are verified.
- Store generated assets in durable owner-controlled storage; keep local browser media clearly marked as local-only.
- Track per-step progress and surface partial failures; allow safe retry of only failed steps.
- Add preview/review checkpoints. Require explicit owner approval before publishing or sending any video externally.
- Do not claim long-form processing, editing, or publishing is supported until each stage is implemented and tested.

**Done when:** one short original video can be produced from brief to downloadable final file with a complete task history and owner-controlled approval checkpoints.

### Phase 5 — Monitoring and controlled autonomy

- Add worker heartbeat/health, queue depth, task latency, failure rate, and quota monitoring.
- Allow scheduled, low-risk research/brainstorming only when configured and observable.
- Require owner-configured budgets, schedules, allowed sources, and stop conditions.
- Keep all external-impact actions approval-gated; autonomy may prepare proposals but must not silently publish, spend, message, or modify important data.
- Add a pause-all control and a clear way to revoke a capability.

**Done when:** scheduled work is observable, budget-limited, reversible where possible, and cannot bypass owner approval.

## Immediate priority order

1. Verify production configuration and current Kaggle runner/job lifecycle.
2. Implement Phase 1 durable task + capability registry and status APIs.
3. Build the approval-bound execution coordinator (Phase 2).
4. Connect the first specialist worker to one real, narrow task.
5. Expand to the video pipeline only after that first worker is reliable.

## Explicitly out of scope for the first milestone

- Four fully autonomous always-on agents.
- Unrestricted shell/terminal access or arbitrary code execution by an LLM.
- Automatic publishing, spending, messaging, or account connections.
- Claiming a department is active based only on its room, avatar, or role description.
- Replacing the existing model or adding paid services without a separate owner-approved decision.

## Definition of done for the factory

The factory is operational when a real request can be planned, approved, delegated to a connected capability, executed, monitored, and returned as a verifiable result—with durable history and owner control at every consequential boundary.
