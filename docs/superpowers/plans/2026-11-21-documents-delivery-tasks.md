# Documents、Delivery、Tasks Implementation Plan

> **Execution boundary:** 本文件是后续实现任务包，不代表已派发或已实现。执行者必须遵守当时 runtime/Agent 协作规则，按 task 顺序提交真实代码与测试证据。当前开发激活数为 0。

**Goal:** 在不改变既有模块化单体、数据所有权和 v1 字节级契约的前提下，实现 Documents、Delivery、Tasks、Workbench 与必要的 Identity v2 消费契约。

**Architecture:** API/Worker 同版本的 NestJS/Fastify 模块化单体；Documents 使用独立领域模块和 `documents` schema，Delivery/Tasks 属于 Operations 模块和 `operations` schema；跨模块通过 application port 与 transactional outbox 协作；PostgreSQL 为事实源，Files Service 管理私有对象。

**Tech Stack:** Node.js 22.22.3、TypeScript、NestJS/Fastify、PostgreSQL 16、Vitest、OpenAPI 3、现有 runtime validator、S3 兼容私有对象存储 adapter。

**Spec:** `docs/design/joyho-40-documents-delivery-tasks-backend-design.md`

## Global Constraints

- 起始 revision、最终联合契约 digest 必须在任务启动时重新记录；migration 编号只从当时 integration HEAD 连续领取，不预占固定编号。
- 不修改 `packages/contracts/openapi/openapi.yaml` 或其 v1 baseline；v1 Documents/Tasks 只能做 transport adapter。
- 不修改任何历史 migration；Documents/Operations 只新增本域两个连续 migration，Files schema 不属于本任务。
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
- Files 关联只能经过 Files application port；所有权已裁决为复用 `files.file_link`，禁止第二套关联表和调用方直写。每次 link/unlink/download 都必须做 live authorization。

## C-01～C-11 实施门禁映射

| 门禁（原编号/标题） | 真实实施 Task | Machine assertion / 必须提交的证据 |
| --- | --- | --- |
| C-01 — ETag 格式破坏现行 v2 | Task 1、12 | `IfMatchHeader`/`ETag` regex 精确为 `^"v[1-9][0-9]*"$`；header matrix exact gate；v1 三个 SHA-256 字节不变 |
| C-02 — Problem 字段不兼容 | Task 1、11、12 | `ValidationMeta` 与 `BusinessValidationMetaV2` typed `violations[]`；stale 仅 412；candidate gate exact 检查 400/409/412/422 |
| C-03 — v2 operationId 未遵循现有命名及 recovery 绑定 | Task 1、4、6、8、12 | 所有新增 operationId 以 `V2` 结尾；每个 mutation 与 `CommandOperationIdV2`、success/failure branch、`X-Command-Operation` exact correlation |
| C-04 — capability/allowedTransitions 仍不是可生成 schema | Task 1、3、4、6、8、10、12 | generated types/client/runtime validator；closed capability/transition/readonly schema；服务端重新校验测试 |
| C-05 — 列表契约仍是自然语言 | Task 1、4、6、8、10、12 | closed repeated filters/sorts、page envelope、cursor binding；Task dueBucket 固定四值；未知/重复 query 负测 |
| C-06 — Documents 缺普通业务用户可消费的 activity 与关系/文件契约 | Task 1、3～5、11、12 | versions/activity/relations/render；`DocumentRenderedFileReferenceV2` 固定 `DOCUMENT/RENDERED_OUTPUT`；tuple 反例；v1 adapter tests |
| C-07 — Delivery 缺 activity、reassign 与 reference 命令面 | Task 1、6、7、11、12 | reassign/activity/evidence/correct/reopen；MILESTONE/EXCEPTION file tuple discriminator；race/rollback tests |
| C-08 — Tasks response 与 UI 所需权威字段不闭合 | Task 1、8、9、11、12 | `MANUAL_ACTION\|SOURCE_EVENT`、create 禁止 dependencyIds、VISIBLE/REDACTED dependency union、`ActivityPageV2`、detach `TaskCommentV2` 与 runtime反例 |
| C-09 — Workbench 原子摘要与局部失败需明确选择 | Task 1、10、12 | `WorkbenchSummaryV2` exact top/section/bucket fields；单一原子页面级失败；capability omission、全空 section fixtures；每 bucket N=20 |
| C-10 — Users/Organization 管理页仍不可开发 | Task 1、10、12 | v2 三个 read；管理写/Audit 精确 v1；roles/groups/dataScopes catalog；grantable/denialReason union；no-fallback tests |
| C-11 — Cache/联调 缺 mutation effect inventory | Task 1、3、4、6、8、10～12 | `consumer-inventory.json` operation/mutation correlation 与每 mutation 权威响应/resultHref/失效 family；成功后 refetch failure 不改 command outcome |

### F-05 已裁决权限与 seed-role 实施矩阵

| operation | 唯一 functional permission | 实施 Task |
| --- | --- | --- |
| start/completeMilestone/skip Delivery | `delivery.progress` | Task 1、6、11、12 |
| attach/detach Delivery evidence | `delivery.evidence` | Task 1、6、11、12 |
| start Task | `task.start` | Task 1、8、11、12 |
| add/remove Task dependency | `task.dependency` | Task 1、8、11、12 |
| organization tree | `organization.tree.read` | Task 1、10～12 |
| organization users | `user.list` | Task 1、10～12 |
| grantable catalog | `access.grantable.read` | Task 1、10～12 |

四个 coarse code `delivery.update`、`task.update`、`identity.user.read`、`identity.role.read` 不得成为上述 operation 的 alias、OR guard 或 fallback。Task 2 未来实现 additive seed 时使用以下精确矩阵；本设计任务不创建或执行 migration：

| 角色 | 新增七项默认 grant | scope/backfill |
| --- | --- | --- |
| `SUPER_ADMIN` | 七项全部 | active 主体补 `DELIVERY/ALL_ORG` |
| `GROUP_LEADER` | `organization.tree.read`、`user.list` | 沿用既有 USER/ORGANIZATION scope |
| `SALES` | `organization.tree.read`、`user.list` | 沿用既有 USER/ORGANIZATION scope |
| 自定义角色 | 无 | 不按角色名推断；只接受后续批准的 additive grant |

---

## Task 1: 冻结并生成 v2 `2.2.0-review` 契约

**Files:**

- Review candidate: `packages/contracts/openapi/v2/review/2.2.0-review/{openapi.yaml,document.json,header-matrix.json,manifest.json,consumer-inventory.json,approved-diff.json}`
- Review candidate generated: `packages/contracts/openapi/v2/review/2.2.0-review/{types.ts,client.ts,client.mjs,runtime-validator.ts,runtime-validator.mjs}`
- Source: `packages/contracts/openapi/v2/review/2.2.0-review/joyho-40-components.yaml`
- Source: `packages/contracts/openapi/v2/review/2.2.0-review/joyho-40-operations.json`
- Build: `packages/contracts/openapi/v2/review/2.2.0-review/build-joyho-40-review.mjs`
- Validate: `packages/contracts/openapi/v2/review/2.2.0-review/validate-joyho-40-review.mjs`
- Preserve unchanged: `packages/contracts/openapi/v2/openapi.yaml` and all formal `2.1.1-review` generated artifacts
- Test: `tests/contract/documents-operations-v2.contract.test.ts`
- Test: `tests/contract/v1-content-identity.contract.test.ts`

- [x] **Step 0: Generate architecture-review candidate**

  The design revision already supplies a deterministic 54-operation additive catalog (93 total v2 operations), components, examples/fixtures, client/types/runtime validator, header matrix, consumer/mutation-effect inventory, approved diff and manifest. Rebuild with pinned Node 22:

  `node packages/contracts/openapi/v2/review/2.2.0-review/build-joyho-40-review.mjs`

  Validate with:

  `node packages/contracts/openapi/v2/review/2.2.0-review/validate-joyho-40-review.mjs`

  This is `REVIEW_CANDIDATE`, not joint `FROZEN` and not runtime implementation.

- [ ] **Step 1: Add failing runtime/adapter contract tests**

  Assert every operationId/path/schema from spec sections 7–10, closed request/response schemas, Problem codes, ETag/header matrix, 202 recovery, and unchanged v1 content digest. Candidate-specific exact gate must also reject the three illegal Files response tuples, reject a REDACTED dependency that leaks taskId/title/status, reject createTask dependency bypass, validate capability-omitted and authorized-empty Workbench responses, enforce grantable/denialReason branches, prove inventory keys correlate one-to-one with the operation catalog, and match all 11 F-05 operation permissions across catalog/OpenAPI/inventory with no coarse alias.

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

  Expected: candidate exact validator PASS; root v1 lint/breaking PASS; any accepted additive union classification present in `approved-diff.json`; v1 digest remains identical. The repository generic v2 comparator may remain `NOT VERIFIED` if it cannot prove exact operationId-discriminated `oneOf` additions; do not relabel that limitation as PASS or a proven breaking change.

- [ ] **Step 6: Commit**

  `git commit -m "contracts: add Documents and Operations v2 API"`

## Task 2: Add Documents/Operations schema by expand then integrity

**Files:**

- Create: `packages/database/migrations/<N>_documents_operations_expand.sql`
- Create: `packages/database/migrations/<N>_documents_operations_expand.down.sql`
- Create: `packages/database/migrations/<N+1>_documents_operations_integrity.sql`
- Create: `packages/database/migrations/<N+1>_documents_operations_integrity.down.sql`
- Modify: `packages/database/migrations/validate.ts`
- Test: `tests/migration/documents-operations.migration.test.ts`
- Test: `tests/migration/documents-operations-concurrency.test.ts`

- [ ] **Step 1: Recheck and reserve migration numbers**

  Read integration HEAD immediately before implementation and allocate its next two consecutive numbers. Record the resolved names in the implementation issue; never infer availability from this design revision, never renumber history, and never add a Files migration.

- [ ] **Step 2: Add failing migration assertions**

  Cover fresh 001→implementation HEAD, upgrade from the immediately preceding integration revision, N-1 compatibility, all tables/constraints/indexes, FK-index coverage, invalid states, cross-organization references, auto-task dedupe and pre-data down completeness.

- [ ] **Step 3: Add failing concurrency harnesses**

  Test simultaneous number allocation, Delivery ensure, automatic Task creation, Task dependency cycle attempts and Worker claim semantics.

- [ ] **Step 4: Implement expand migration**

  Create lowercase schemas/tables, UUID keys, `timestamptz`, fixed precision numeric fields, text+check status constraints, unique keys, indexed foreign keys and partial/keyset indexes. Add exactly seven permissions (`delivery.progress`, `delivery.evidence`, `task.start`, `task.dependency`, `organization.tree.read`, `user.list`, `access.grantable.read`), add DELIVERY to the data-scope resource closed set, map SUPER_ADMIN/GROUP_LEADER/SALES exactly per design §11.1, backfill active SUPER_ADMIN DELIVERY/ALL_ORG and bump authzVersion. Do not edit historical `002_identity_authorization.sql`, infer custom-role grants, or use coarse/fine dual authorization.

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

  Cover PLANNED/IN_PROGRESS/BLOCKED/COMPLETED/CANCELLED, standard milestone order, open exception blocking, skip policy, explicit reassign, correction/reopen guards and downstream fact conflicts.

- [ ] **Step 2: Implement the aggregate/application service**

  Keep Order stage independent; accept source references rather than copying ownership. Emit events for follow-up tasks.

- [ ] **Step 3: Add failing integration tests**

  Cover all spec 8.3 endpoints including activity/reassign/evidence attach+detach, If-Match/idempotency, cursor/scope, concurrent completion and append-only event history. Prove start/complete/skip require only `delivery.progress`, evidence attach/detach require only `delivery.evidence`, and `delivery.update` alone returns 403 and suppresses those capabilities. Cover Delivery OWN/GROUP_SET/empty GROUP_SET/ALL_ORG/cross-org. For Files, cover closed `DELIVERY/MILESTONE_EVIDENCE|EXCEPTION_EVIDENCE`, FILE scope plus live resolver, hidden 404, `FILE_NOT_READY`, link/download racing reassignment, reason-bearing unlink audit and rollback with resolver retained.

- [ ] **Step 4: Implement Store/Controller**

  Lock `delivery` before milestone/exception rows. Use unique source-event and order constraints for ensure semantics. Route all evidence changes through Files `linkFile/unlinkFile`; never write `files.file_link` directly.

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

  Cover TODO/progress invariants, required `completionMode=MANUAL_ACTION|SOURCE_EVENT`, SYSTEM readonly fields, manual vs source-event completion, reassign, cancel/reopen and dependency blocking. Prove start requires `task.start`; add/remove dependency require `task.dependency`; `task.update` alone returns 403 and suppresses those capabilities. Assert create rejects `dependencyIds`; dependency edges only change through the separately authorized commands. The response returns the complete dependency list up to 100 entries as a closed union where VISIBLE carries taskId/title/status/blocking and REDACTED carries only visibility/blocking.

- [ ] **Step 2: Add failing dependency concurrency tests**

  Prove self/duplicate/cross-org/cyclic edges fail, including two concurrent inserts that would form a cycle. Prove target Task additionally requires same organization, `task.read` and live TASK scope; out-of-scope targets are hidden 404 without identity leakage. Prove reopening a consumed prerequisite fails.

- [ ] **Step 3: Implement domain/application/store**

  Use stable UUID advisory-lock order plus recursive CTE for cycle detection. Keep comments/activity append-only, support reason-bearing comment-attachment detach through Files port, and keep every mutation in one short transaction.

- [ ] **Step 4: Implement v2 controller and v1 adapter**

  Return `completionMode`, full dependencies, `readonlyFields`, closed capabilities and transitions. `listTaskActivityV2` returns shared `ActivityPageV2`; attachment detach returns authoritative `TaskCommentV2` with the owning Task aggregate version, and task-comment file tuples are fixed to `TASK/COMMENT_ATTACHMENT`. v1 only exposes its four historical operations and declared fields.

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

  Cover OWN/GROUP_SET/ALL_ORG, empty group set, organization isolation, stable cursor, summary buckets in requested timezone and no sensitive user leakage. Prove the three Identity reads require only `organization.tree.read`, `user.list`, `access.grantable.read` respectively; the former coarse read codes return 403. Assert exact top-level `generatedAt/asOf/timeZone/appliedScope`; exact documents `reviewPending/renderFailed/recentlyIssued`, deliveries `blocked/milestonesDue/openExceptions`, and tasks `today/upcoming/overdue/unassigned` sections; every bucket is `{count,items<=20}`. Any included Workbench dependency failure produces a page-level Problem, no partial section error; unauthorized sections are omitted while authorized empty sections include every bucket with count 0/items [].

- [ ] **Step 2: Implement Workbench read model**

  Use a single database snapshot with bounded CTE/projection queries and shared authorization predicates. Do not persist duplicated business facts, return partial success, or add cache without measured need.

- [ ] **Step 3: Implement the three v2 Identity reads only**

  Add scope-pruned, topologically ordered flat organization nodes; cursor user list; and a `roles/groups/dataScopes` grantable access catalog with exact v1 management routes. Enforce `grantable=true => denialReason=null` and `grantable=false => denialReason required from the closed enum`. A role is grantable only with `identity.role.grant`, actor-effective permission subset and target USER scope; group/dataScope is grantable only with `identity.scope.grant` and full scope containment. `access.grantable.read` alone must never authorize a write, and v1 writes reauthorize on submission. Identity management writes and Audit remain at the existing v1 paths. Do not add a permissions collection, v2 write/Audit wrappers or fallback probing.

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

  Assert 401, functional 403, scoped hidden 404, stale 412, state/dependency/`FILE_NOT_READY` 409, business 422, missing-precondition 428, cross-org/empty-scope Files references, upload-does-not-grant, fresh download intent, reassign race and masked Problem/log output.

- [ ] **Step 2: Add failing observability tests**

  Assert request/trace propagation, high-value audit including Files unlink tuple/reason/result, audit fail-closed, operation metrics, queue age/dead-letter signals and redaction.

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

  Expected: all implemented gates PASS under the repository-pinned Node/npm and PostgreSQL 16 environment. If a gate/tool is absent or conservative, report `NOT VERIFIED` with the exact command/output; never fabricate PASS.

- [ ] **Step 3: Recheck invariants**

  Rebuild and validate the candidate from source; record v1/v2 artifact digests, exact `2.2.0-review` bundle digest, mutation-effect inventory, migration object manifest, exact revision, query-plan evidence, configuration-disabled capabilities and every unexecuted production action. Any source/artifact drift invalidates the prior frontend review.

- [ ] **Step 4: Request backend architecture review**

  Provide diff, OpenAPI, migration SQL, transaction/lock notes, test logs and deviations. Do not mark implementation accepted until P0/P1 are closed and P2 is fixed or explicitly deferred.

- [ ] **Step 5: Handoff to independent QA after review**

  Provide runtime/startup, DB state, contracts, auth/scope, accounts/data, known limits and regression impact. QA independently executes API/business/database/integration/E2E/regression tests.

- [ ] **Step 6: Final focused commit if evidence docs changed**

  `git commit -m "test: verify Documents and Operations delivery"`
