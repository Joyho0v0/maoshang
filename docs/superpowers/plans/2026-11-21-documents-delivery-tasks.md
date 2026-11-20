# Documents、Delivery、Tasks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改变既有模块化单体、数据所有权和 v1 字节级契约的前提下，实现 Documents、Delivery、Tasks、Workbench 与必要的 Identity v2 消费契约。

**Architecture:** API/Worker 同版本的 NestJS/Fastify 模块化单体；Documents 使用独立领域模块和 `documents` schema，Delivery/Tasks 属于 Operations 模块和 `operations` schema；跨模块通过 application port 与 transactional outbox 协作；PostgreSQL 为事实源，Files Service 管理私有对象。

**Tech Stack:** Node.js 22.22.3、TypeScript、NestJS/Fastify、PostgreSQL 16、Vitest、OpenAPI 3、现有 runtime validator、S3 兼容私有对象存储 adapter。

**Spec:** `docs/design/joyho-40-documents-delivery-tasks-backend-design.md`

## Global Constraints

- 起始 revision、最终联合契约 digest 和 migration 序号必须在任务启动时重新记录。
- 不修改 `packages/contracts/openapi/openapi.yaml` 或其 v1 baseline；v1 Documents/Tasks 只能做 transport adapter。
- 不修改历史 migration 001–016；候选 017/018 若已占用，顺延而不是覆盖。
- 不修改 `apps/web`；前端工作由前端架构/开发链路负责。
- 不直接写其他模块的表；Documents/Operations 只能调用 Orders、CRM、Catalog、Receivables、Files、Identity 的公开 port 或批准的只读 projection。
- mutation 统一复用现有认证、CSRF、If-Match、Idempotency-Key、command recovery、Problem Details 与 request/trace 管线。
- 生产模板、发送 provider、任务阈值未批准时 fail closed；禁止用 fake 配置进入生产路径。
- 每个任务都先写失败测试，再实现最小行为；每个 commit 只包含当前任务范围。

## Review Focus

- 文号/不可变快照、状态机和 v1 投影不能互相污染。
- organization/data scope 必须进入 SQL；空 GROUP_SET 为零行，详情跨范围返回 hidden 404。
- 所有外键有索引，cursor 是稳定 keyset，锁序固定，事务内无外部 I/O。
- outbox/Worker/幂等必须证明重复事件不产生重复外部副作用。
- Files 关联只能经过 Files application port，直到共享关联所有权得到系统裁决。

---

## Task 1: 冻结并生成 v2 `2.2.0-review` 契约

**Files:**

- Modify: `packages/contracts/openapi/v2/openapi.yaml`
- Modify: `packages/contracts/openapi/v2/document.json`
- Modify: `packages/contracts/openapi/v2/header-matrix.json`
- Modify: `packages/contracts/openapi/v2/manifest.json`
- Modify: `packages/contracts/openapi/v2/consumer-inventory.json`
- Modify: `packages/contracts/openapi/v2/approved-diff.json`
- Modify/Generate: `packages/contracts/openapi/v2/types.ts`
- Modify/Generate: `packages/contracts/openapi/v2/client.ts`
- Modify/Generate: `packages/contracts/openapi/v2/client.mjs`
- Modify/Generate: `packages/contracts/openapi/v2/runtime-validator.ts`
- Modify/Generate: `packages/contracts/openapi/v2/runtime-validator.mjs`
- Test: `tests/contract/documents-operations-v2.contract.test.ts`
- Test: `tests/contract/v1-content-identity.contract.test.ts`

- [ ] **Step 1: Add failing contract tests**

  Assert every operationId/path/schema from spec sections 7–10, closed request/response schemas, Problem codes, ETag/header matrix, 202 recovery, and unchanged v1 content digest.

- [ ] **Step 2: Run the targeted tests and confirm failure**

  Run: `npm run test:contract -- --run tests/contract/documents-operations-v2.contract.test.ts tests/contract/v1-content-identity.contract.test.ts`

  Expected: FAIL because v2 Documents/Operations paths are absent.

- [ ] **Step 3: Update the source OpenAPI and metadata**

  Add the exact operationIds, cursor/filter/sort schemas, capability/transition fields and error responses approved by the joint review. Do not edit v1.

- [ ] **Step 4: Generate derived artifacts**

  Use the repository's v2 generator and record source/derived digests in `manifest.json`. Do not hand-edit generated files after generation.

- [ ] **Step 5: Run contract quality gates**

  Run: `npm run lint:openapi`

  Run: `npm run contract:breaking`

  Run: `npm run test:contract -- --run tests/contract/documents-operations-v2.contract.test.ts tests/contract/v1-content-identity.contract.test.ts`

  Expected: PASS; any accepted breaking classification must be present in `approved-diff.json`; v1 digest remains identical.

- [ ] **Step 6: Commit**

  `git commit -m "contracts: add Documents and Operations v2 API"`

## Task 2: Add Documents/Operations schema by expand then integrity

**Files:**

- Create: `packages/database/migrations/017_documents_operations_expand.sql`
- Create: `packages/database/migrations/017_documents_operations_expand.down.sql`
- Create: `packages/database/migrations/018_documents_operations_integrity.sql`
- Create: `packages/database/migrations/018_documents_operations_integrity.down.sql`
- Modify: `packages/database/migrations/validate.ts`
- Test: `tests/migration/documents-operations.migration.test.ts`
- Test: `tests/migration/documents-operations-concurrency.test.ts`

- [ ] **Step 1: Recheck and reserve migration numbers**

  Verify 017/018 are still free. If not, rename both forward/down files consistently and update this task record; never renumber history.

- [ ] **Step 2: Add failing migration assertions**

  Cover fresh 001→latest, upgrade 016→latest, N-1 compatibility, all tables/constraints/indexes, FK-index coverage, invalid states, cross-organization references, auto-task dedupe and pre-data down completeness.

- [ ] **Step 3: Add failing concurrency harnesses**

  Test simultaneous number allocation, Delivery ensure, automatic Task creation, Task dependency cycle attempts and Worker claim semantics.

- [ ] **Step 4: Implement expand migration**

  Create lowercase schemas/tables, UUID keys, `timestamptz`, fixed precision numeric fields, text+check status constraints, unique keys, indexed foreign keys and partial/keyset indexes. Add permissions without guessing role grants.

- [ ] **Step 5: Implement integrity migration**

  Add validated composite organization constraints, immutability protections and least-privilege helper functions with fixed `search_path`. Keep migrations bounded by lock/statement timeout.

- [ ] **Step 6: Run migration gates**

  Run: `npm run test:migration -- --run tests/migration/documents-operations.migration.test.ts tests/migration/documents-operations-concurrency.test.ts`

  Run: `npm run test:integration`

  Expected: PASS on isolated PostgreSQL 16; record skipped production execution explicitly.

- [ ] **Step 7: Commit**

  `git commit -m "db: add Documents and Operations schemas"`

## Task 3: Implement Documents domain and application services

**Files:**

- Create: `apps/api/src/modules/documents/domain/document.ts`
- Create: `apps/api/src/modules/documents/domain/document-state-machine.ts`
- Create: `apps/api/src/modules/documents/application/documents.service.ts`
- Create: `apps/api/src/modules/documents/application/document-snapshot.builder.ts`
- Create: `apps/api/src/modules/documents/application/documents.ports.ts`
- Test: `tests/unit/documents/document-state-machine.test.ts`
- Test: `tests/unit/documents/document-snapshot.test.ts`
- Test: `tests/unit/documents/documents.service.test.ts`

- [ ] **Step 1: Write failing state-machine tests**

  Test DRAFT→REVIEW_PENDING→APPROVED→FINALIZED→ISSUED, rejection to DRAFT/new-version requirement, void, PL disabled, render state independence and allowedTransitions/capabilities.

- [ ] **Step 2: Implement the pure domain model**

  Keep NestJS/SQL out of the domain. Return typed domain errors that map to the approved Problem codes.

- [ ] **Step 3: Write failing snapshot tests**

  Assert deterministic ordering, decimal normalization, source version checks, type-specific required fields, controlled overrides and stable content hash.

- [ ] **Step 4: Implement snapshot builder and application ports**

  Define read-only ports for Orders/CRM/Catalog/Receivables/Delivery and Files linking; fail closed on missing legal/template configuration.

- [ ] **Step 5: Implement application command/query orchestration**

  Include actor/scope/state checks, optimistic version expectations and outbox intent; do not call external adapters inside transactions.

- [ ] **Step 6: Run unit tests**

  Run: `npm run test:unit -- --run tests/unit/documents`

  Expected: PASS.

- [ ] **Step 7: Commit**

  `git commit -m "api: add Documents domain services"`

## Task 4: Implement Documents PostgreSQL store, v2 transport and v1 adapter

**Files:**

- Create: `apps/api/src/modules/documents/infrastructure/postgres-documents.store.ts`
- Create: `apps/api/src/modules/documents/transport/documents-v2.controller.ts`
- Create: `apps/api/src/modules/documents/transport/documents-v1.controller.ts`
- Create: `apps/api/src/modules/documents/transport/document-presenter.ts`
- Modify: `apps/api/src/app.module.ts`
- Test: `tests/integration/documents-api.integration.test.ts`
- Test: `tests/contract/documents-v1-compat.contract.test.ts`

- [ ] **Step 1: Add failing integration tests**

  Cover list/detail/create/version/submit/approve/reject/finalize/issue/void, cursor ordering, hidden 404, empty GROUP_SET, 403, stale ETag, missing preconditions, idempotent replay and command recovery.

- [ ] **Step 2: Implement store transactions**

  Use fixed lock order `number_series -> document -> document_version`; write transition/outbox atomically; use keyset SQL with organization/data-scope predicates.

- [ ] **Step 3: Implement v2 controller/presenter**

  Keep controller thin, validate through generated runtime contract, return server-computed capabilities/allowedTransitions and exact header matrix.

- [ ] **Step 4: Implement v1 compatibility adapter**

  Project only v1 fields/enums and map rejection history without changing v2 domain state. Use a separate versioned idempotency namespace.

- [ ] **Step 5: Run focused gates**

  Run: `npm run test:integration -- --run tests/integration/documents-api.integration.test.ts`

  Run: `npm run test:contract -- --run tests/contract/documents-v1-compat.contract.test.ts`

  Expected: PASS.

- [ ] **Step 6: Commit**

  `git commit -m "api: expose Documents API and v1 adapter"`

## Task 5: Implement document render and issue workers

**Files:**

- Create: `apps/worker/src/documents/document-job-source.ts`
- Create: `apps/worker/src/documents/document-render.processor.ts`
- Create: `apps/worker/src/documents/document-issue.processor.ts`
- Create: `apps/worker/src/documents/document-adapters.ts`
- Modify: `apps/worker/src/combined-outbox-source.ts`
- Modify: `apps/worker/src/worker.ts`
- Test: `tests/unit/documents/document-workers.test.ts`
- Test: `tests/integration/document-workers.integration.test.ts`

- [ ] **Step 1: Add failing worker tests**

  Cover claim/lease, duplicate delivery, rendering timeout, scan failure, retryable vs deterministic errors, max attempts, dead-letter, provider message id and no fake production adapter.

- [ ] **Step 2: Implement bounded job claiming**

  Use small `FOR UPDATE SKIP LOCKED` batches, lease expiry and short transactions. Release the transaction before render/storage/email I/O.

- [ ] **Step 3: Implement render result persistence**

  Link a scanned file through Files Service and update attempt/version in a new short transaction; never mutate the finalized snapshot.

- [ ] **Step 4: Implement issue adapter boundary**

  Mask recipients in logs, enforce allow policy, timeout and bounded retry. Production without an approved provider must fail closed.

- [ ] **Step 5: Run worker tests**

  Run: `npm run test:unit -- --run tests/unit/documents/document-workers.test.ts`

  Run: `npm run test:integration -- --run tests/integration/document-workers.integration.test.ts`

  Expected: PASS.

- [ ] **Step 6: Commit**

  `git commit -m "worker: render and issue finalized documents"`

## Task 6: Implement Delivery aggregate and API

**Files:**

- Create: `apps/api/src/modules/operations/delivery/domain/delivery.ts`
- Create: `apps/api/src/modules/operations/delivery/application/delivery.service.ts`
- Create: `apps/api/src/modules/operations/delivery/infrastructure/postgres-delivery.store.ts`
- Create: `apps/api/src/modules/operations/delivery/transport/delivery.controller.ts`
- Test: `tests/unit/operations/delivery.test.ts`
- Test: `tests/integration/delivery-api.integration.test.ts`

- [ ] **Step 1: Add failing domain tests**

  Cover PLANNED/IN_PROGRESS/BLOCKED/COMPLETED/CANCELLED, standard milestone order, open exception blocking, skip policy, correction/reopen guards and downstream fact conflicts.

- [ ] **Step 2: Implement the aggregate/application service**

  Keep Order stage independent; accept source references rather than copying ownership. Emit events for follow-up tasks.

- [ ] **Step 3: Add failing integration tests**

  Cover all spec 8.3 endpoints, If-Match/idempotency, cursor/scope, file authorization, concurrent completion and append-only event history.

- [ ] **Step 4: Implement Store/Controller**

  Lock `delivery` before milestone/exception rows. Use unique source-event and order constraints for ensure semantics.

- [ ] **Step 5: Run focused tests**

  Run: `npm run test:unit -- --run tests/unit/operations/delivery.test.ts`

  Run: `npm run test:integration -- --run tests/integration/delivery-api.integration.test.ts`

  Expected: PASS.

- [ ] **Step 6: Commit**

  `git commit -m "api: add Delivery lifecycle"`

## Task 7: Consume Order/Delivery events idempotently

**Files:**

- Create: `apps/worker/src/operations/delivery-event.processor.ts`
- Modify: `apps/worker/src/combined-outbox-source.ts`
- Test: `tests/integration/delivery-events.integration.test.ts`

- [ ] **Step 1: Add failing duplicate/out-of-order event tests**

  Assert repeated FOB events create one Delivery, stale events do not regress milestones, and invalid source versions create a diagnosable dead-letter/alert rather than silent mutation.

- [ ] **Step 2: Implement event consumer**

  Persist consumer/source-event id atomically with ensure/update and emitted follow-up outbox records.

- [ ] **Step 3: Run tests**

  Run: `npm run test:integration -- --run tests/integration/delivery-events.integration.test.ts`

  Expected: PASS.

- [ ] **Step 4: Commit**

  `git commit -m "worker: synchronize Delivery source events"`

## Task 8: Implement Tasks domain, dependencies, comments and API

**Files:**

- Create: `apps/api/src/modules/operations/tasks/domain/task.ts`
- Create: `apps/api/src/modules/operations/tasks/application/tasks.service.ts`
- Create: `apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.ts`
- Create: `apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.ts`
- Create: `apps/api/src/modules/operations/tasks/transport/tasks-v1.controller.ts`
- Test: `tests/unit/operations/task.test.ts`
- Test: `tests/integration/tasks-api.integration.test.ts`
- Test: `tests/contract/tasks-v1-compat.contract.test.ts`

- [ ] **Step 1: Add failing domain tests**

  Cover status/progress invariants, SYSTEM readonly fields, manual vs source-event completion, reassign, cancel/reopen and dependency blocking.

- [ ] **Step 2: Add failing dependency concurrency tests**

  Prove self/duplicate/cross-org/cyclic edges fail, including two concurrent inserts that would form a cycle. Prove reopening a consumed prerequisite fails.

- [ ] **Step 3: Implement domain/application/store**

  Use stable UUID advisory-lock order plus recursive CTE for cycle detection. Keep comments/activity append-only and every mutation in one short transaction.

- [ ] **Step 4: Implement v2 controller and v1 adapter**

  Return `readonlyFields`, capabilities and transitions. v1 only exposes its four historical operations and declared fields.

- [ ] **Step 5: Run focused tests**

  Run: `npm run test:unit -- --run tests/unit/operations/task.test.ts`

  Run: `npm run test:integration -- --run tests/integration/tasks-api.integration.test.ts`

  Run: `npm run test:contract -- --run tests/contract/tasks-v1-compat.contract.test.ts`

  Expected: PASS.

- [ ] **Step 6: Commit**

  `git commit -m "api: add Tasks lifecycle and dependencies"`

## Task 9: Implement rule manifest and scheduled-task worker

**Files:**

- Create: `apps/api/src/modules/operations/tasks/application/task-rule-manifest.ts`
- Create: `apps/worker/src/operations/scheduled-task.processor.ts`
- Create: `apps/worker/src/operations/task-event.processor.ts`
- Test: `tests/unit/operations/task-rules.test.ts`
- Test: `tests/integration/task-scheduler.integration.test.ts`

- [ ] **Step 1: Add failing rule/timezone tests**

  Cover every approved rule key, IANA timezone/DST boundaries, occurrence key determinism, dueAt calculation, editable-field policy and production-disabled missing config.

- [ ] **Step 2: Add failing Worker recovery tests**

  Cover bounded batches, lease expiry, duplicate events, source-event completion, exponential retry, max attempt/dead-letter and lag metrics.

- [ ] **Step 3: Implement versioned manifest and processors**

  Keep executable behavior in code; database payload carries typed data and manifest version. Use unique automatic-task keys and source-event IDs.

- [ ] **Step 4: Run tests**

  Run: `npm run test:unit -- --run tests/unit/operations/task-rules.test.ts`

  Run: `npm run test:integration -- --run tests/integration/task-scheduler.integration.test.ts`

  Expected: PASS.

- [ ] **Step 5: Commit**

  `git commit -m "worker: schedule idempotent system tasks"`

## Task 10: Implement Workbench and Identity v2 consumption queries

**Files:**

- Create: `apps/api/src/modules/workbench/application/workbench-query.service.ts`
- Create: `apps/api/src/modules/workbench/infrastructure/postgres-workbench-query.store.ts`
- Create: `apps/api/src/modules/workbench/transport/workbench.controller.ts`
- Create: `apps/api/src/modules/identity/transport/identity-v2.controller.ts`
- Modify: `apps/api/src/modules/identity/infrastructure/postgres-identity.store.ts`
- Test: `tests/integration/workbench.integration.test.ts`
- Test: `tests/integration/identity-v2.integration.test.ts`

- [ ] **Step 1: Add failing scope/query tests**

  Cover OWN/GROUP_SET/ALL_ORG, empty group set, organization isolation, stable cursor, summary buckets in requested timezone and no sensitive user/audit leakage.

- [ ] **Step 2: Implement Workbench read model**

  Use bounded CTE/projection queries with shared authorization predicates. Do not persist duplicated business facts or add cache without measured need.

- [ ] **Step 3: Implement organization tree and user list**

  Add scope-pruned tree and cursor user list. Reuse existing Identity commands for any jointly approved v2 write wrappers.

- [ ] **Step 4: Capture query plans**

  Run representative `EXPLAIN (ANALYZE, BUFFERS)` fixtures and assert indexes support scoped filters/cursors without unbounded sequential scans.

- [ ] **Step 5: Run tests**

  Run: `npm run test:integration -- --run tests/integration/workbench.integration.test.ts tests/integration/identity-v2.integration.test.ts`

  Expected: PASS.

- [ ] **Step 6: Commit**

  `git commit -m "api: add Workbench and Identity v2 queries"`

## Task 11: Integrate modules and prove security/observability

**Files:**

- Modify: `apps/api/src/app.module.ts`
- Modify: `apps/worker/src/main.ts`
- Modify: `apps/worker/src/worker.ts`
- Modify: `apps/api/src/config/runtime-config.ts`
- Test: `tests/integration/documents-operations-security.integration.test.ts`
- Test: `tests/integration/documents-operations-observability.integration.test.ts`

- [ ] **Step 1: Add failing security matrix tests**

  Assert 401, functional 403, scoped hidden 404, stale 412, state/dependency 409, business 422, missing-precondition 428, cross-org Files references and masked Problem/log output.

- [ ] **Step 2: Add failing observability tests**

  Assert request/trace propagation, high-value audit, operation metrics, queue age/dead-letter signals and redaction.

- [ ] **Step 3: Wire modules and production-safe config**

  Keep fake render/storage/email adapters disabled in production. Fail startup or disable capabilities for missing required production config according to the approved manifest.

- [ ] **Step 4: Run focused tests**

  Run: `npm run test:integration -- --run tests/integration/documents-operations-security.integration.test.ts tests/integration/documents-operations-observability.integration.test.ts`

  Expected: PASS.

- [ ] **Step 5: Commit**

  `git commit -m "api: integrate Documents and Operations modules"`

## Task 12: Run full gates and prepare independent review/test handoff

**Files:**

- Modify: implementation task/PR evidence only; do not change behavior merely to silence tests.

- [ ] **Step 1: Run static gates**

  Run: `npm run typecheck`

  Run: `npm run lint`

- [ ] **Step 2: Run all tests**

  Run: `npm test`

  Run: `npm run test:integration`

  Run: `npm run test:migration`

  Run: `npm run lint:openapi`

  Run: `npm run contract:breaking`

  Expected: all PASS under the repository-pinned Node/npm and PostgreSQL 16 environment.

- [ ] **Step 3: Recheck invariants**

  Record v1/v2 artifact digests, migration object manifest, exact revision, query-plan evidence, configuration-disabled capabilities and every unexecuted production action.

- [ ] **Step 4: Request backend architecture review**

  Provide diff, OpenAPI, migration SQL, transaction/lock notes, test logs and deviations. Do not mark implementation accepted until P0/P1 are closed and P2 is fixed or explicitly deferred.

- [ ] **Step 5: Handoff to independent QA after review**

  Provide runtime/startup, DB state, contracts, auth/scope, accounts/data, known limits and regression impact. QA independently executes API/business/database/integration/E2E/regression tests.

- [ ] **Step 6: Final focused commit if evidence docs changed**

  `git commit -m "test: verify Documents and Operations delivery"`
