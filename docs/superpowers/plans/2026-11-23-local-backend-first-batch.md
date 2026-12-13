# JOYHO-40 首批本地后端 Implementation Plan

> **Execution method:** 由 Leader 激活真实的专业 Web 后端开发工程师，在其 runtime 指定分支逐项实施；后端架构师只交付本任务包并独立评审代码/migration。使用现有工程流程，无需额外安装 skill 或另选执行方法。

**Goal:** 首先交付可通过真实 PostgreSQL 持久化验证的手工 Tasks 生命周期，再交付 Workbench 原子摘要；本地开发不等待 GitHub carrier、root、H-23 或发布条件。

**Architecture:** 复用现有 NestJS/Fastify、Identity、Postgres idempotency、audit/outbox 和 v2 安全管线。Tasks 使用已接受的 Operations 模块；Workbench 通过只读、带 scope 的 projection port 查询。候选 DTO、权限与错误语义保持已接受内容。

**Tech Stack:** Node 22.22.3、npm 11.6.2、TypeScript、PostgreSQL 16、Vitest、现有 OpenAPI/runtime validator。

**Spec:** `docs/design/joyho-40-documents-delivery-tasks-backend-design.md`；完整任务映射见 `docs/superpowers/plans/2026-11-21-documents-delivery-tasks.md`。本文件仅覆盖首批激活顺序、基线和本地执行边界。

## Global Constraints

- `READY FOR LOCAL BACKEND IMPLEMENTATION` 适用于本文件 LB-01；LB-02 的 schema/共享装配依赖见下文。实际激活由 Leader 发出，不由本计划自动启动 Agent。
- 冻结输入：candidate commit `4a6786f189f5a67a94a8c610b0c97c24ca9e21d4`；OpenAPI SHA-256 `1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3`；bundle SHA-256 `a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67`。
- F-01～F-06 已接受：前端复审 `01a1fd3a-70df-7860-a275-b8287fece0e4`、Leader 接受 `01a1fd3c-7868-70b9-a5a2-1fc55dc8b81e`。不重新评审原候选。
- 最新本地激活裁决：`01a204c9-ad0e-7eec-a5e1-82528052b15b`。Stage 8 source `00464628aa28b7a39212d6ea11b537c9916f9398` 为 `ACCEPTED_LOCAL_BUSINESS_BASELINE`；该状态不代表真实集成、发布或最终验收。
- 原 candidate manifest 保留作为接受时的历史记录；其 `NOT_ACCEPTED/PENDING` 不覆盖上述后续本地裁决。本新增计划不在旧 bundle 的 hash 输入集合内，不改旧设计、任务包、source/artifact/inventory/fixture/manifest，故旧 digest 和接受结论均有效。本计划的复核范围仅为本地基线组合、任务拆分和启用边界。
- 任一候选 hash 输入变化必须另出新 digest 并说明针对变化的复核范围。不得静默把 `REVIEW_CANDIDATE` 改为 formal FROZEN；通用 comparator 局限仍是 `NOT VERIFIED`。
- v1 三个 artifact 字节不变；formal v2 `2.1.1-review` 文件字节不变。首批本地 profile 使用已接受候选校验，不做全量 formal promotion。
- 不修改 `apps/web`、历史 migration、生产配置、依赖版本或 lockfile；不推送、绕过 GitHub 权限或操作共享/生产环境。
- 数据库代码编写、隔离库执行、共享/生产 migration 分开记录。未通过隔离库门禁时继续编码/纯测试，只将受影响 DB 验证记为 `NOT VERIFIED`。

## Review Focus

- Stage 8 session startup、库存/收款页面与旧 39 个 v2 operation 必须保持回归；本地 profile 不能漏掉现有认证或响应校验。
- 仅持有 `task.update` 的 actor 不能 start；scope 变化、空 GROUP_SET、未分派 OWN、跨组织/越范围详情必须 fail closed。
- ETag、幂等 replay、重试与断线恢复不能重复写 Task/activity/audit/outbox，也不能将成功后的 refetch 失败改成 command 失败。
- 反序 dueAt、NULL dueAt、同优先级以及 DST 跨日必须保持稳定排序/分页；重复 filter 数组与未知 query 不得混用旧 scalar 解析。
- Workbench 的已授权 section 查询失败必须使整页失败；没有 capability 才可省略，授权空 section 必须包含全部空 bucket。

## 1. 本地基线核验与第一棒命令

本轮代码事实（2026-11-23 本地核验）：

| 项 | 精确结果 |
| --- | --- |
| candidate / Stage 8 | 两个 commit 均可被 `git cat-file` 读取 |
| merge base | `a02b7d3b42e8dcd266931b649f3540d409b5633a` |
| Stage 8 相对 merge base | 61 files；只含 `apps/web/**` 和 `.gitignore` |
| candidate 相对 merge base | 两份已接受文档及 `packages/contracts/openapi/v2/review/2.2.0-review/**` |
| Stage 8 后端差异 | `apps/api`、`apps/worker`、`packages/contracts`、`packages/database`、root package/lock 无差异 |
| 临时 index 三方合成 | 无 unmerged entries；tree `0fd1fe396e9da7d98c4e53900e64ba6341db1cd2` |
| migration | 两个输入均有 001～016；最新为 `016_inventory_lifecycle_observability_delivery_attempts.sql`；全部本地 refs 的 migration 对象路径未发现 017+ |
| 本轮 Node/npm | `/home/dongli911/.nvm/versions/node/v22.22.3/bin` 提供 22.22.3 / 11.6.2；shell 默认 Node 18 不符合要求 |
| runtime/人员 | 专业后端开发工程师、后端架构 Reviewer、主 QA 均未归档且 runtime 已绑定；开发工程师检查时 idle |

开发者在 runtime 指定的私有任务分支执行以下命令；保留该任务起点和任何既有工作，不 checkout/switch、不 reset/rebase、不把过期 `origin/main` 当业务基线。若任务分支已有额外业务变更，先报告其精确 diff，再合并；不得覆盖。

```bash
git status --short --branch
git cat-file -e 4a6786f189f5a67a94a8c610b0c97c24ca9e21d4^{commit}
git cat-file -e 00464628aa28b7a39212d6ea11b537c9916f9398^{commit}
git merge --no-ff --no-edit 4a6786f189f5a67a94a8c610b0c97c24ca9e21d4
git merge --no-ff --no-edit 00464628aa28b7a39212d6ea11b537c9916f9398
git merge-base --is-ancestor 4a6786f189f5a67a94a8c610b0c97c24ca9e21d4 HEAD
git merge-base --is-ancestor 00464628aa28b7a39212d6ea11b537c9916f9398 HEAD
git diff --exit-code 0fd1fe396e9da7d98c4e53900e64ba6341db1cd2 HEAD -- apps/api apps/worker apps/web packages package.json package-lock.json .gitignore
export PATH=/home/dongli911/.nvm/versions/node/v22.22.3/bin:$PATH
node --version
npm --version
npm ci
npm --prefix apps/web ci
```

第一笔源码修改前记录合成后的 `git rev-parse HEAD`、tree 和任务强制起点祖先检查结果。合成 tree 是输入兼容证据，不是已创建的 integration commit；本轮架构师没有把 Stage 8 合并进自己的交付分支。Leader 在派发中附上本计划所在的精确 commit，开发者可合入该文档 commit，但不改业务输入组合。

## 2. 首批切分与共享文件所有权

| 任务 | 原计划映射 | 可交付结果 | 启动依赖 |
| --- | --- | --- | --- |
| LB-01 手工 Tasks 纵切 | Task 1 runtime 接线、Task 2、Task 8 子集、Task 11/12 | PostgreSQL 中 create→read/list→start→update→complete/cancel/reopen/reassign，带 activity、安全与 command recovery | 可立即派发本地编码 |
| LB-02 Workbench 原子摘要 | Task 10 summary 子集、Task 11/12 | 一次授权快照内返回真实持久化计数/卡片，完整 3/3/4 bucket | domain/查询测试可独立编写；Store 集成依赖 LB-01 的 schema commit；装配在 LB-01 精确 commit 评审后接入 |

唯一实施负责人为专业 Web 后端开发工程师。可并行的含义是文件/接口隔离，不表示已有第二位开发者或已派发两个并发 run；Leader 激活同一执行者时按 LB-01→LB-02 串行。Documents/Delivery 的后续业务实现不被本批条件阻塞，仍沿用已接受原 Task 3～7；其渲染/发送/Files 扩展/外部副作用分别在对应纵切激活，不要求先完成它们才能测试手工 Tasks。

- LB-01 独占共享写点：`apps/api/src/app.module.ts`、`apps/api/src/main.ts`、`apps/api/src/modules/v2/v2-contract.ts`、`tests/integration/run-isolated.ts` 和全部新 migration。`request-safety.guard.ts`、`contract-response.interceptor.ts`、`problem.filter.ts` 仅在本地候选 registry 类型接线确有需要时修改。
- LB-02 独占 `apps/api/src/modules/workbench/**` 及对应测试。LB-02 不改上述共享写点，由同一开发者在 LB-01 合入后顺序追加最小装配。
- 两者均不重构 `v2.controller.ts`；如复用其 private command 逻辑所需提取不可避免，先提交精确提取 diff，由后端架构师单独检查旧行为等价，不扩大为 v2 controller 重写。
- 整个候选目录、旧两份设计/任务包为只读输入；测试导入其 generated types、client 和 validator。既有模块通过公开 port 复用，不直写其他域表。

## 3. Migration 单一 ownership 与当前可用编号

唯一作者为 LB-01 实施工程师，唯一代码/migration Reviewer 为高级 Web 后端架构师；本轮未创建、预占或执行 migration。

目前可用候选文件名如下，沿用已接受 Task 2 的 expand/integrity 两段，不重新设计 schema：

- `packages/database/migrations/017_documents_operations_expand.sql`
- `packages/database/migrations/017_documents_operations_expand.down.sql`
- `packages/database/migrations/018_documents_operations_integrity.sql`
- `packages/database/migrations/018_documents_operations_integrity.down.sql`

落笔前由同一作者重新读实现分支 HEAD、全部本地 refs 和 issue 活动 run，并在实施线程登记实际编号。若 017/018 已被新提交占用，仅暂停 schema 合入，领取最新 HEAD 后连续未用的一对；不抢占、不覆盖、不移动已有编号。其他纯 domain/测试工作可继续。

新 migration 的允许范围仅为已接受设计 §12、§16：Documents/Operations 自有表/约束/索引，以及已批准 IAM additive permission/scope/role 变化。不得新增 Files 表、修改历史 002/003 或给生产/共享库执行 SQL。依赖/comment 表和 Documents/Delivery 空表由同一 schema lane 创建，业务命令仍按激活清单逐步交付。

F-05 七项 seed/default role/DELIVERY scope backfill/authzVersion rollout 必须完全遵循裁决。Task 基础 permission code（如 `task.read/create/update/complete/cancel/reopen/reassign`）在现有 002 中缺失，需按候选 operation catalog additive 建立缺失 permission row；不得据角色名称推测其他默认 grants，不得借此重算旧 role matrix。首批测试显式创建最小 test role/scope grants；它们是隔离测试数据，不是生产角色政策。未获批准的业务角色授权不阻止实现与测试，部署启用前另核验。

`packages/database/migrations/validate.ts` 当前只检查 foundation 001，不能把它的 PASS 当 017/018 PASS。新测试负责 fresh 001→018、016 upgrade、up/up、pre-data down/up、N-1 旧应用兼容、FK/index/非法状态及隔离性。`tests/integration/run-isolated.ts` 当前 bootstrap 到 016；仅 LB-01 作者扩展白名单及新文件 bootstrap，保持旧测试所需迁移集合。

## 4. LB-01：手工 Tasks 持久化纵切

**用户价值：** 一个业务用户可创建、分派、启动并完成手工任务，重试/刷新后结果仍可从数据库读取和审计。

**Files — Create:**

- `apps/api/src/modules/operations/tasks/domain/task.ts`：纯状态机、进度与可编辑字段不变量。
- `apps/api/src/modules/operations/tasks/application/tasks.ports.ts`：transaction/store 与组织时区读取接口。
- `apps/api/src/modules/operations/tasks/application/tasks.service.ts`：授权后用例与权威投影。
- `apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.ts`：scope SQL、keyset、短事务、activity/audit/outbox。
- `apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.ts`：下表十个 operation。
- `apps/api/src/modules/v2/local-business-contract.ts`：本地候选 contract/profile 和明确的已实现 operation allowlist。
- `tests/unit/operations/task.test.ts`、`tests/unit/operations/tasks.service.test.ts`。
- `tests/migration/documents-operations.migration.test.ts`、`tests/migration/documents-operations-concurrency.test.ts`。
- `tests/integration/tasks-api.integration.test.ts`、`tests/contract/tasks-local-v2.contract.test.ts`。

**Files — Modify:** §2 共享装配文件、§3 新迁移；`tests/unit/integration-runner.test.ts` 与 `tests/unit/app-module.test.ts` 对应接线断言。

| operationId | 方法/路径（前缀 `/api/v2`） | 唯一 permission |
| --- | --- | --- |
| `createTaskV2` | POST `/tasks` | `task.create` |
| `listTasksV2` | GET `/tasks` | `task.read` |
| `getTaskV2` | GET `/tasks/{taskId}` | `task.read` |
| `updateTaskV2` | PATCH `/tasks/{taskId}` | `task.update` |
| `listTaskActivityV2` | GET `/tasks/{taskId}/activity` | `task.read` |
| `startTaskV2` | POST `/tasks/{taskId}/start` | `task.start` |
| `completeTaskV2` | POST `/tasks/{taskId}/complete` | `task.complete` |
| `cancelTaskV2` | POST `/tasks/{taskId}/cancel` | `task.cancel` |
| `reopenTaskV2` | POST `/tasks/{taskId}/reopen` | `task.reopen` |
| `reassignTaskV2` | POST `/tasks/{taskId}/reassign` | `task.reassign` |

**Interfaces:** 请求/响应直接使用 candidate `client.ts` 导出的 `OperationInputMap` / `OperationResponseMap` 中上述 operation 的类型；资源为 candidate `types.ts` 的 `components['schemas']['TaskV2']`，activity 为 `ActivityPageV2`。`TasksStore.withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T>` 是唯一聚合写事务入口；service 的 `create/list/get/update/start/complete/cancel/reopen/reassign/listActivity` 与上表一一对应。controller 负责 HTTP/header，service 负责 permission/scope/state，store 只接收已解析的受信 SQL 查询条件。

本地接线使用 `createApp` 的显式 `localBusinessContract: 'JOYHO40_LOCAL'` 选项，默认仍用当前 formal v2；只在 test/development 环境允许本地 profile，production 请求该 profile 必须拒绝启动。registry 校验整个已接受 candidate，但只注册上表十个业务 routes；现有 `getCommandStatusV2` 使用 candidate 对应 recovery union。旧 routes 的 metadata/DTO 必须与 formal v2 identity 相等。未交付的 dependency/comment/Files/worker 不注册 route、不返回对应 capability；这是本地已实现 operation allowlist，不改候选 API 或安全语义。禁止以路由未注册为由跳过任一已注册 route 的 request/response 校验。

首批 create 固定 MANUAL/MANUAL_ACTION，source=null，且禁止 `dependencyIds`/source/任意额外字段。时区不接受客户端额外字段：`TaskTimePolicy.timeZoneForOrganization(organizationId: string): Promise<string>` 由本地 composition 显式提供有效 IANA 时区，测试分别使用 Asia/Shanghai 与 America/New_York；创建时持久化该值。生产组织设置 adapter 留给后续装配门禁，不使用服务器默认时区或推测生产配置。

- [ ] **Step 1 — 写失败测试。** `task.test.ts` 断言 TODO/0→IN_PROGRESS/1→COMPLETED/100，CANCELLED 保留小于 100 的进度，reopen 回 TODO/0；SOURCE_EVENT complete 拒绝；readonly 字段拒绝。`tasks-local-v2.contract.test.ts` 对十个 operation 的 request/response/header、permission 和 recovery branch 与 candidate 一一匹配，并拒绝 create dependency bypass。
- [ ] **Step 2 — 确认 RED。** 运行 `npx vitest run tests/unit/operations/task.test.ts tests/contract/tasks-local-v2.contract.test.ts`；预期因尚无 domain/controller/local registry 失败，保存真实输出。
- [ ] **Step 3 — 实现最小持久化闭环。** 按 §3 同一作者实现 schema；实现 domain/service/store/controller 与本地 profile。所有 Task mutation 在同一事务中写 aggregate/version/activity/audit/outbox 和终态幂等结果；外部 I/O 不入事务。依赖/评论响应从真实表读取，不能恒定伪造空数组/0；新增手工任务自然为空，但测试需覆盖预置的真实 dependency 记录与 VISIBLE/REDACTED 投影。
- [ ] **Step 4 — 安全与失败测试。** `tasks-api.integration.test.ts` 验证 401、permission 403、hidden 404、CSRF、428、stale 412、state/idempotency 409、typed violations；仅 coarse task.update 不能 start。覆盖 OWN/空与非空 GROUP_SET/ALL_ORG、跨组织、未分派 OWN、改派后旧 scope、来源事件只读边界与依赖阻塞。正确 ETag 为 `"v{version}"`。
- [ ] **Step 5 — 重试与分页测试。** 并发同 key 只生成一个 Task/activity/audit/outbox；不同请求 hash 冲突；pending 202→同 operation recovery→终态 response/resultHref；事务失败无部分事实。重复数组 filters 按 candidate form/explode 解析，scalar 重复和未知 query 拒绝；scope/authzVersion/filter/sort/pageSize 纳入 cursor；dueAt NULL 顺序、priority LOW<MEDIUM<HIGH<URGENT 的稳定排序及同值 id tie-break 有断言。dueBucket 使用四值 OVERDUE/TODAY/UPCOMING/NO_DUE，固定 clock 和组织 IANA 时区覆盖 DST。
- [ ] **Step 6 — 运行 §6 gates，提交并回传。** 小提交可按 schema、domain/store、transport/tests 分组，最后交付必须为整条纵切。附精确 HEAD、允许文件 diff、已启用 routes、migration 编写/执行状态、测试命令/输出和 NOT VERIFIED 项。建议最终 commit subject：`feat: add local manual Tasks vertical slice`。

## 5. LB-02：Workbench 原子摘要

**用户价值：** 在一个一致数据库快照中看到有权读取的文档、交付、任务数量与最多 20 条卡片。

**Files — Create:** `apps/api/src/modules/workbench/application/workbench-query.service.ts`、`apps/api/src/modules/workbench/application/workbench.ports.ts`、`apps/api/src/modules/workbench/infrastructure/postgres-workbench.store.ts`、`apps/api/src/modules/workbench/transport/workbench-v2.controller.ts`；`tests/unit/workbench/workbench-summary.test.ts`、`tests/integration/workbench-summary.integration.test.ts`、`tests/contract/workbench-local-v2.contract.test.ts`。

**Interfaces:** `WorkbenchQueryService.getSummary(principal: AuthorizationPrincipal, query: OperationInputMap['getWorkbenchSummaryV2']['query']): Promise<components['schemas']['WorkbenchSummaryV2']>`。Store 通过同一 read-only REPEATABLE READ transaction 读取已接受 §12 的 domain projection，不调用私有 mutation service，不修改任何业务表。输入为真实 principal、asOf/timeZone 和显式固定 clock；输出只用 candidate schema。route 为 `GET /api/v2/workbench/summary`，唯一 permission `workbench.read`。

- [ ] **Step 1 — 写并运行失败测试。** `workbench-summary.test.ts` 断言顶层 generatedAt/asOf/timeZone/appliedScope，documents 的 reviewPending/renderFailed/recentlyIssued、deliveries 的 blocked/milestonesDue/openExceptions、tasks 的 today/upcoming/overdue/unassigned，bucket 精确 `{count,items}`、items≤20。预期首次因 service 不存在失败。
- [ ] **Step 2 — 实现真实查询。** 对 document.read/delivery.read/task.read 分别结合对应 data scope 计算 section 是否授权；同一 DB snapshot 内完成有限查询，SQL 内 scope 剪裁、稳定排序、limit 20，count 不因 top-20 截断。缺 capability 省略 section；有 capability 的真实零结果返回完整空 section。不存在底表/查询失败不能当空数据，也不能用“尚无业务 routes”省略已授权 section。
- [ ] **Step 3 — 验证持久化与 failure model。** 在一次性数据库中 seed 精确领域记录后查询，验证每个 bucket、跨 scope 计数、同日期/DST、超过 20 条、全部 section 被省略、全部授权为空；故障注入任一已授权 projection 失败时整页为 Problem，不能返回局部 error 或 partial success。测试 seed 只用于构造输入，响应必须由真实 Store 读取。
- [ ] **Step 4 — 顺序接入共享文件。** 依赖 LB-01 已评审精确 commit 与 017/018 schema；在同一 local profile allowlist 追加 getWorkbenchSummaryV2。执行 §6 gates，回传 HEAD 与相对 LB-01 diff；建议 commit subject：`feat: add local atomic Workbench summary`。

## 6. 验证命令、独立评审与停止条件

依赖安装与 pinned PATH 见 §1。下列命令由实现者在对应文件存在后执行；本次设计任务没有声称新测试已通过。

```bash
npx vitest run tests/unit/operations/task.test.ts tests/unit/operations/tasks.service.test.ts
npx vitest run tests/contract/tasks-local-v2.contract.test.ts
npm run test:migration
npm run test:contract
npm run lint:openapi
npm run contract:breaking
npm run lint
npm run typecheck
npm run build
npm --prefix apps/web run test -- src/core/app-startup.test.ts src/core/production-equivalent-startup.test.ts src/core/v2-adapter.test.ts src/core/v2-session-runtime.test.ts src/pages/write-only-receipts.test.ts
git diff --check
```

LB-02 追加 `npx vitest run tests/unit/workbench/workbench-summary.test.ts tests/contract/workbench-local-v2.contract.test.ts`。每棒均运行 candidate exact validator：`node packages/contracts/openapi/v2/review/2.2.0-review/validate-joyho-40-review.mjs`，并核对原 bundle、OpenAPI、v1 三 artifact 和 formal-v2 identity。不得因为旧测试锁定 formal-v2 hash 而放宽/删除它；本地 profile 与 formal profile 分别测试。

**隔离 DB 执行门禁：** PostgreSQL 16；明确获准的一次性本地数据库/账号；检查连接目标为 localhost/127.0.0.1/::1，既有 runner 会拒绝远端；schema/测试 seed 无真实数据。满足后由实现者使用已配置的 `DATABASE_URL` 运行 `npm run test:integration`，该 runner 为每文件新建/清理数据库，不能直接用 `vitest tests/integration` 绕过隔离。当前 runner 不支持 `--run <file>` 过滤，旧计划中此写法不能当成功的定向执行证据。未满足门禁只暂停真实 DB 执行；不要创建未知数据库、输出凭证、使用共享/生产 URL，或把缺 DB 扩大为纯代码实施 BLOCKED。

验收必须包含 fresh/016-upgrade/N-1 regression、并发和 scope SQL 证据；`migration:validate` 的 foundation 结果不能替代新 migration 验证。新 routes 的端到端 DB 验证未运行时，准确交付代码和 `NOT VERIFIED`，不宣布纵切运行验收通过。

**独立评审链：** 作者为专业 Web 后端开发工程师（本次实时 ID `905fed10-8b4a-4070-8867-b5a6d40657da`）；代码/migration Reviewer 为高级 Web 后端架构师（`f5faa6eb-38d9-4792-9454-caf8220c5741`）；独立 QA 为专业 Web 软件测试工程师（`dd4dd4ca-1685-4fab-97b9-391039f95718`）。派发时重新查询实时花名册；作者交付后由 Leader 路由代码/migration 评审，再交 QA。作者不得自判评审/QA PASS；前端架构师仅在候选内容实际改变时复核改变范围。

局部停止条件：基线对象不可读/业务 diff 不符时停基线合成；migration 号冲突时停 schema 写入；必须变更候选 DTO/权限/文件所有权时停该命令并回传设计偏差；缺 DB 门禁时停 DB 执行；缺生产模板/provider/部署/root/GitHub carrier 只停对应功能或外部交付。其他不依赖项继续。整个批次不以 root/H-23/远端推送权限为停止条件。

本轮架构师验证限于 Git 对象/合成/迁移编号/路径/工具链/候选 hash identity 与计划自查；真实 LB-01/LB-02 业务实现、DB/migration 执行、独立 QA、远端交付均未执行。当前交付是可派发任务包，不是实现完成。
