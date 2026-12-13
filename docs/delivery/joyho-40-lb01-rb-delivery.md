# JOYHO-40 LB3 R-B 小批作者交付

状态：`AUTHOR_VALIDATED_PENDING_INDEPENDENT_REVIEW`

本交付只覆盖 Leader `669721e` 交接的 LB3-02 原回执快照和 LB3-03 引用 fine 权限。它建立在已接受的 R-B0 累计基线之上，没有切换 profile、修改 candidate/formal/v1、改变 DTO/枚举、修改 migration 或执行数据库/部署操作。

## 精确对象与范围

- 分支：`agent/web/joyho-40-1c3ef0adc935`
- 强制基线：`fa81a2d921c2231994e77124f3f2f57ca7e4fa7c`，tree `2f21eefbeadb3f07b58bf81e3aefc64fc693e214`
- 首条正确 RED 测试提交：`d4dbd0518414e7404d995d74f749dacca722a06a`
- 实现提交：`8e289ae4269a154a6c721319b4b37070886c6c36`，tree `4bf17bb0f45ec6c5ebb8c6c6b98d895cb3d223ef`
- 实现提交 parent：`d4dbd0518414e7404d995d74f749dacca722a06a`
- `fa81a2d` 仍是 `HEAD` 祖先；最终文档提交将在实现提交之上追加，不改写上述历史。
- 工具链：Node `22.22.3`、npm `11.6.2`，原 lock；本次没有 `DATABASE_URL`、`NODE_OPTIONS`。

实现提交相对 `fa81a2d` 的允许路径为：

```text
apps/api/src/modules/operations/tasks/application/tasks.ports.ts
apps/api/src/modules/operations/tasks/application/tasks.service.ts
apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.ts
apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.ts
apps/api/src/modules/v2/v2.controller.ts
tests/unit/operations/task-reference-policy.test.ts
tests/unit/operations/tasks-replay-safety.test.ts
tests/unit/operations/tasks.remediation.test.ts
```

候选 artifact、manifest、contracts、历史 migration、Web、Worker、lockfile 和既有报告/probe 均不在本次 diff 中。

## 正确 RED 与修复

在未修复的 `fa81a2d` 上执行：

```text
env -u DATABASE_URL -u NODE_OPTIONS PATH=/home/dongli911/.nvm/versions/node/v22.22.3/bin:$PATH ./node_modules/.bin/vitest run tests/unit/operations/tasks-replay-safety.test.ts tests/unit/operations/task-reference-policy.test.ts --pool=threads
```

基线结果为 `2 failed` 文件、`3 failed` 测试，且失败均命中约定行为：

1. terminal successful replay 将原始 TODO/版本 1 回执替换为当前 COMPLETED/版本 4 任务；原始 body、ETag 和 Location 预期失败。
2. 已知 TASK command status 在当前授权撤销后仍返回成功状态，而不是隐藏为 `404 RESOURCE_NOT_FOUND`。
3. `organization.tree.read + TASK` scope 以及 `organization.read + ORGANIZATION` scope 被错误视为可读 group。

随后在 `8e289ae` 实现：

- `TasksService` 以命令 mutation permission 和 TASK scope 做 replay/status live re-authorization；专用 `getTaskForReplay` 使用同一 TASK scope 读取，不要求 `task.read`。
- `PostgresTasksStore.projectReplayTask` 保持存储的标题、描述、状态、进度、版本、依赖事实、审计时间以及存储 response headers/resource href；只对当前授权撤销的 source、assignee、group、audit actor、dependency 做 REDACTED，能力取 stored/current 交集，allowedTransitions 取交集，readonlyFields 取并集。
- `PostgresTaskReferencePolicy.canReadGroup` 仅接受 active principal、`organization.tree.read` 和 `ORGANIZATION` scope；不接受 `organization.read`、TASK fallback、空/不匹配 group set。
- successful replay 不重写原始 ETag/Location/resource version；FAILED replay 的直接 HTTP Problem 使用当前 requestId，200 内层失败 Problem 保留原 command requestId。
- shared `V2Controller` 的 status live gate 只在显式 `JOYHO40_LOCAL` profile 启用；隐藏的已知 TASK resource 映射为 `404 RESOURCE_NOT_FOUND`，无记录仍保持 `404 COMMAND_NOT_FOUND`，formal/v1 不接入该 gate。
- malformed stored TASK receipt 在授权和当前任务读取前返回稳定 `500 INTERNAL_ERROR`，不使用当前任务补造回执。

## 回归覆盖与结果

新增/调整路径和当前结果：

- `tests/unit/operations/tasks-replay-safety.test.ts`：真实 `PostgresIdempotencyRepository.execute` terminal replay、原始 v1 body/ETag/Location 保持、current capability narrowing、JOYHO40_LOCAL command status 隐藏、malformed snapshot 500；5/5 PASS。
- `tests/unit/operations/task-reference-policy.test.ts`：fine permission + ORGANIZATION scope 三态矩阵，以及真实 `PostgresTasksStore.projectReplayTask` 的 source/user/group/dependency/audit REDACTED、原字段保持、能力/readonly 投影；2/2 PASS。
- `tests/unit/operations/tasks.remediation.test.ts`：既有 live replay authorization fixture 改为合法最小 Task receipt，保留错误边界；13/13 通过。
- 受影响既有发送/服务回归：`tasks-conflict-send.test.ts`、`tasks.service.test.ts` 与上述 remediation 均包含在完整 unit 门禁中；新增当前定向集合 5/5 通过。

最新已执行工程门禁（均在 Node 22.22.3/npm 11.6.2、无数据库环境）：

```text
npm run typecheck:node       PASS
npm run test:unit            PASS: 52 files / 290 tests
npm run test:contract        PASS: 15 files / 141 tests
npm run test:migration       PASS: 7 files / 13 tests; 1 file / 23 tests skipped by DB gate
npm test                     PASS: 77 files / 454 tests; 17 files / 97 tests skipped
npm run build:node           PASS
npm run lint                 PASS (8 GB single ESLint command)
npm run typecheck            PASS: node and apps/web
npm run build                PASS: node and apps/web; Vite emitted only existing chunk-size warnings
git diff --check             PASS
```

`npm run typecheck` 第一次因 `apps/web/node_modules` 未安装而出现 `vue-tsc: not found`；按原 `apps/web/package-lock.json` 使用 `npm ci --prefix apps/web` 后重新执行已通过。该安装没有修改任何 lockfile。

冻结 2.2.3 review artifact 的只读控制也在当前树执行并通过：

```text
validate-joyho-40-review.mjs  PASS: 93 operations, positive 15, negative 9, bundle SHA 290f81d816a00da786c004e19e2aca1085d276879e5659a969d9df1f29bbb14c
diagnose-status.mjs           PASS: 91 checks/fetches
diagnose-g03.mjs              PASS_LOCATION_REGRESSION: 38 checks/fetches
diagnose-document.mjs         PASS: 26 bounded registered-schema checks
```

上述脚本均为 generated client/validator controlled fetch 或注册 schema 控制；脚本自身明确标识 HTTP/database 为未执行，不作为真实 HTTP/PG 通过证据。

## 未验证与保护边界

- 本次没有获准的 localhost PostgreSQL 16 `DATABASE_URL`，没有执行 `npm run test:integration`，没有创建/探测数据库，没有运行 migration。真实 HTTP app/session、PG catalog、持久 idempotency facts、双连接并发、防重写入、真实 group/user/source 读取和 status 端到端均为 `NOT VERIFIED`。
- 单元回归使用真实生产 controller/service/Store/repository 代码和 2.2.3 local runtime validator；受控 client/policy 仅用于隔离逻辑路径，不冒称真实 PG 或 HTTP 证据。
- R-B 仅在 `JOYHO40_LOCAL` 采用；没有 formal promotion、candidate 重生、完整 R-B/S-01 业务修复、R-C/D、QA 或 LB02 放行。
- 作者没有自行宣布独立 Review 通过，也没有派发下游。交付应由 Leader 核验本精确 commit 后安排既定独立后端 Review。

## 原范围补齐（fdd01d2 之后）

本节修正并补充原交付账本，不改写上面的历史事实。原 `fdd01d2` 说明中的 `replay 5/5` 与 `reference 2/2` 是交接统计错误；该 source 的精确文件实际分别只有 3 与 2 个 `it`。原先记录的 `npm test 454` 也是旧运行账本，不能替代本节的最终前台出口。

精确累计链与提交如下：

- 补齐基线：`fdd01d2d54b4702ffb529709a2ab2cbb8aef2b9e`，tree `e69e3ac839d6827dc7cff32c1bf6bd4b8d9029d7`；`fa81a2d`、`5e96c1e`、`6726a6e` 仍为祖先。
- 正确 RED 测试提交：`c2dac43`。在未改 `fdd01d2` 上，合法 local create 请求已经先经过 `v2OperationForRequest → validateV2Request`（request-id、Idempotency-Key、CSRF header、合法 body），随后实际调用 `PostgresIdempotencyRepository.execute(FAILED)` 与 Tasks service/store；隐藏当前 Task 仍发送原 409，预期 404，单项断言 RED。该结果不是 403、缺方法、非法 fixture 或旧 probe 的 RED。
- 生产最小修复与发送回归：`d35df5f`。`TasksV2Controller` 对带 TASK 原资源身份的 FAILED replay 先通过 `TasksService.authorizeCommandStatus` 重验当前 permission/live TASK scope；资源不可见只发送当前 requestId 的 404，资源可见才保留原 Problem。无资源 locator 的 FAILED 不虚构 Task，非 Tasks/formal/v1 路径不改变。
- 最终代码/测试提交：`856cf00`，包含 `6025e46` 的 Node 22 类型修正及其后 replay fixture 的 lint 收口；本节文档随后作为独立 docs commit 追加，仍不改写历史提交。

本次新增/调整的真实生产调用链回归账本（均为受控 executor，不是实际 HTTP/PG）：

| 路径 | 最终 case | 结果与边界 |
| --- | ---: | --- |
| `tasks-replay-safety.test.ts` | 6/6 | 实际 repository terminal SUCCEEDED、实际 Tasks store replay projection、合法 v2 request validator/CSRF header、原业务字段/依赖/audit/version 与 ETag/Location 保持；能力允许交集收窄、group 允许 REDACTED；实际 repository FAILED 两次同 key，安全公开保留原 Problem、隐藏当前目标返回 404、当前 requestId/no-store/replay header、无 INSERT/UPDATE/DELETE；IN_PROGRESS/RECOVERY_REQUIRED/无 locator FAILED 与 COMMAND_NOT_FOUND/已知隐藏 Task status 分开断言；损坏 snapshot 仍 500。 |
| `task-reference-policy.test.ts` | 3/3 | 直接使用生产 `PostgresTaskReferencePolicy` 与 `PostgresTasksStore.projectReplayTask`，分别命中 fine `organization.tree.read + TASK`（REDACTED）、coarse `organization.read + ORGANIZATION`（REDACTED）及合法 `organization.tree.read + ORGANIZATION`（VISIBLE）；合法组策略实际执行 SQL 分支。另保留原全引用 REDACTED 控制。 |
| `tasks-conflict-send.test.ts` | 9/9 | 原 local 409/422/终态回归保持；FAILED 同 key 控制改用真实 `TasksService + PostgresTasksStore` 授权入口，并先做合法 request 校验。 |
| `tasks-problem-filter.test.ts` | 4/4 | formal 409、local 412、v1 400 envelope、非法 typed meta 控制保持。 |

最终本轮实际前台结果：

```text
Node v22.22.3 / npm 11.6.2
targeted replay/reference/conflict/filter: 4 files / 22 tests PASS
npm run test:unit: 52 files / 294 tests PASS
npm run test:contract: 15 files / 141 tests PASS
npm run typecheck:node: PASS
npm run build:node: PASS
npm run lint: PASS (approved single ESLint command, 8192 MB heap)
git diff --check: PASS
```

完成 delta 中明确未验证或未新增覆盖的项目：

- 以上 `validateV2Request` 是生产 registry/YAML/TS validator 的代码级请求校验，不是 Fastify 真实 HTTP、session 或 CSRF service 运行；真实 HTTP/session/CSRF 仍 `NOT VERIFIED`。
- 受控 pool 没有替代真实 PostgreSQL；持久 FAILED facts、同 key 跨连接防重、真实 audit/outbox/DML 零写入、PG catalog 与 status 查询身份绑定仍 `NOT VERIFIED`。没有 `DATABASE_URL`，本轮未探测或创建数据库。
- replay 的安全 current target/引用能力、group fine/coarse、无 task.read 的成功 replay、旧 snapshot 及原 headers 已有代码级断言；真实 GET 当前 v4、stale If-Match/hash、跨 actor/org/session 和真实 scope 投影仍需独立/数据库环境验证，不能由本节 22 个纯测试关闭。
- 既有 G03、artifact、candidate/formal/v1、migration、Web、Worker、lockfile、旧报告/probe 和历史 manifest 未改；R-B 仍仅 `JOYHO40_LOCAL`，状态仍 `AUTHOR_VALIDATED_PENDING_INDEPENDENT_REVIEW`，不得据此宣布 LB3-02/03 或整体交付已被独立 Review 接受。

## R-B 首次独立不通过后的六项整改（9c92629 之后）

本节是本次 `d9d2faa:docs/delivery/joyho-40-lb01-rb-correction.md` 的作者交付记录。它不改写前述历史记录，也不把作者自测当作独立 Review 接受。

### 精确累计对象与保护

- 业务基线：`9c9262975158f88f2677c15e555d20887f4db20d`，tree `26aec0b67e590c48ccdae93b9bbc6c92a9e78a67`。
- 首轮测试回归提交：`8603c12`（完整对象为 `8603c12`，提交时 HEAD 仍为上述基线）。
- 生产修复提交：`9be1b6ec5b36f5333d098357673e593bed1d6f3f`。
- fixture 收口提交：`b7fbce13503318325d9d2cf5332f3c1209a56348`，文档提交前实现/测试 tree `2aa5cfea989d59959219f37aea7cb59cb2a297c9`，parent `9be1b6ec5b36f5333d098357673e593bed1d6f3f`；`9c92629`、`fa81a2d`、`fdd01d2`、`5e96c1e`、`6726a6e` 均为祖先。
- 当前相对 `9c92629` 的 diff 为 10 个允许路径、373 insertions/39 deletions：Tasks service/Store/controller、local v2 status/controller/filter projection，以及 `task-reference-policy.test.ts`、`tasks-conflict-send.test.ts`、`tasks-replay-safety.test.ts`、`tasks.remediation.test.ts`。没有 candidate/formal/v1、142 契约、manifest/PENDING、历史报告/probe、migration、Web、Worker、package/lock 或生产配置 diff。
- 2.2.3 identity 保持：OpenAPI `5b0a6596af0feabb40f1892bf8259e6f0191e71b84fb7905d42ae93093547419`、bundle `290f81d816a00da786c004e19e2aca1085d276879e5659a969d9df1f29bbb14c`、manifest `dca2b3ba2352ad0dba32a3dd63cb31d797954d069512b24595187fca9a4d57ed`。

### 首条 RED 与实现

在未修改的 `9c92629` 上先加入 `8603c12` 测试 oracle。使用 Node 22.22.3/npm 11.6.2、原 lock、无 `DATABASE_URL`/`NODE_OPTIONS` 的定向命令为：

```text
PATH=/home/dongli911/.nvm/versions/node/v22.22.3/bin:$PATH npm exec -- vitest run tests/unit/operations/tasks-replay-safety.test.ts tests/unit/operations/tasks-conflict-send.test.ts tests/unit/operations/task-reference-policy.test.ts
```

首轮前台出口为 3 files / 25 tests、7 failed；其中可计为未修生产目标 RED 的是：`resourceHref` FAILED status 仍返回 200、无 locator 且撤销 mutation permission 仍返回 200，以及 default group policy 仍返回 VISIBLE。RB-03 的首轮 case 暴露了测试缺少 `V2Controller` import，RB-04 的三项 case 暴露了 synthetic key hash 装配问题，另有 status reply header 的测试准备修正；这些不是产品 RED，修正后未在当前强制分支上重新制造一个“9c 生产源码 + 修正测试”的基线运行，因此不声称它们有独立的 9c RED exit。修正后的测试在最终生产树上覆盖并通过了对应预期。RB-06 的正常源 oracle 预期为 GREEN，同时会对 Reviewer 的额外 `transitionTask` 内存变体失败，这是“识别变体”的正确控制而非把产品缺陷制造为 RED。

实现保持最小范围：

- `TasksService.authorizeCommandStatus` 先执行 ACTIVE、operation mutation permission 和 TASK scope，再从结构化 `TASK resourceType/resourceId` 或严格 canonical `/api/v2/tasks/<UUID>` `resourceHref` 解析目标；不扫描任意字符串、不补当前 Task。Tasks controller 的 FAILED catch 与 status route 共用该检查，真实 `55P03` bounded-wait 后 `readCurrentOutcome` 也走同一路径；无 locator 的合法 create failure 仍可在有权限时 200，撤权的 known status 隐藏为 404。
- local `V2Controller` 在 `JOYHO40_LOCAL` 缺 Tasks security provider 时返回稳定 500，不跳过授权；formal、非 Tasks、v1 不接入。FAILED status 仅在 local Tasks 边界使用抽出的纯 `toV2Problem`，把 legacy 顶层 violations 投影到 typed `meta.violations`，不改 repository 存储 bytes、producer、DTO、validator 或 v1 filter 语义。
- Tasks replay 在授权/投影前绑定 stored body 的 id、当前 principal organization、resource version、canonical href、resultHref、Location、ETag；任何故障存储不一致均返回稳定 500，不读取 current Task 来修补回执。
- 默认 reference policy 没有 live group read port 时始终 REDACTED；显式 `PostgresTaskReferencePolicy` 的 fine `organization.tree.read + ORGANIZATION` 正向及 coarse/TASK/空组/跨组织负向保留。
- replay safety test 继续使用真实 `PostgresIdempotencyRepository`、Tasks service/store 和授权查询，观测业务 service callback、auth/live executor DML/SAVEPOINT、终态 row JSON；同 key 两次 callback 均为 0，`create/update/transition/reassign` 均未被调用。测试目标会识别额外 transition callback，即使该变体不产生 SQL。

### 本轮验证账本

最终精确 tree `2aa5cfea989d59959219f37aea7cb59cb2a297c9` 的实际前台结果：

```text
targeted replay/reference/conflict: 3 files / 27 tests PASS
npm run test:unit: 52 files / 303 tests PASS
npm run test:contract: 15 files / 141 tests PASS
npm run typecheck:node: PASS
npm run build:node: PASS
npm run lint: PASS (approved single ESLint command, 8192 MB heap)
git diff --check: PASS
```

`npm ci --no-audit --no-fund` 使用 Node 22/npm 11、原 lock 安装 285 packages，未改 lock。此前错误地由 Node 18 调用 npm 11 的准备失败（`EBADDEVENGINES`）和缺失 `node_modules` 的 npx 临时安装失败均不计本轮业务测试结果；随后按 Node 22 原 lock 安装并重新执行了上列命令。Node build 生成的 `dist/` 已清理，未进入提交。

### RB-01～RB-06 矩阵与未知

| 项目 | 本轮实现/测试路径 | 作者验证结果与边界 |
| --- | --- | --- |
| RB-01 | `tasks.service.ts` canonical href/直接 meta 目标；`tasks-replay-safety.test.ts` safe FAILED、resourceHref hidden status、真实 `55P03 → readCurrentOutcome → FAILED`、无 DML | 纯生产链/受控 executor PASS；真实 HTTP、session、PG lock、持久 facts NOT VERIFIED |
| RB-02 | `authorizeCommandStatus` 先 require；`v2.controller.ts` local provider fail-closed；无 locator 撤权和缺 provider tests | PASS；无目标有权限仍不虚构 Task；formal/v1/非 Tasks 未改变 |
| RB-03 | `v2-problem-projection.ts` 被 filter 与 local Tasks FAILED status 共用；实际 `TaskService → repository.fail` 捕获 SOURCE_EVENT 422，再 status validator/client 通过；legacy violations、原内层 requestId 保留 | 代码级 producer/repository/status/validator PASS；真实 HTTP 与 PostgreSQL 持久读取 NOT VERIFIED；非法 typed kind/extra fields 的既有 closed filter control 保留 |
| RB-04 | `isConsistentTaskReceipt` 检查 body id/org/version、resource/result href、Location、ETag；三类损坏回执 test 500、无业务 DML | 受控存储故障 PASS；未宣称外部用户可篡改数据库 |
| RB-05 | default group policy 保守 false，显式 Postgres live policy 不变；reference matrix 保留正负 | 纯 Store/policy PASS；真实 group membership SQL/session NOT VERIFIED |
| RB-06 | `tasks-conflict-send.test.ts` 真实 service/store/repository replay，authPool 与 repository executor DML/SAVEPOINT、完整 terminal bytes/facts、create/update/transition/reassign callback 计数 | 正常源 PASS；额外 transition callback 内存变体可被 oracle 识别；真实跨连接持久防重与 audit/outbox NOT VERIFIED |

本交付状态仅为 `AUTHOR_VALIDATED_PENDING_INDEPENDENT_REVIEW`。R-B/LB3-02/03 不由作者关闭，R-C/D、QA、LB02 继续暂停；作者不自行派 Reviewer/QA。无新增 PostgreSQL 16、真实 HTTP/session/CSRF、migration、部署或 PR 权限，未探测未知数据库/凭证/共享生产环境。

## R-B 证据补齐（7e56397 之后）

本节只补 Leader `41d57fa:docs/delivery/joyho-40-lb01-rb-evidence-completion.md` 要求的三项证据/范围缺口，不改写历史报告、旧 probe 或前述六项实现账本。业务起点仍为 `7e563973754ba6e74e298c37a679e82856cbb7a5`，本次精确业务提交为 `11e4954`，其 parent 为 `7e56397`；`9c92629`、`fa81a2d`、`fdd01d2`、`5e96c1e`、`6726a6e` 均保持祖先。

### RB-03/RB-04：9c 基线私有归档的有效 RED

按要求创建 fresh 私有归档 `/tmp/joyho-rb-evidence.MDEb5G`：生产源码来自未修改的 `9c9262975158f88f2677c15e555d20887f4db20d`，仅叠加当前最终修正的 `tasks-conflict-send.test.ts` 与 `tasks-replay-safety.test.ts`；Node `22.22.3`/npm `11.6.2` 下按原 lock `npm ci --no-audit --no-fund` exit 0。运行未设置 `DATABASE_URL` 或 `NODE_OPTIONS`。

```text
env -u DATABASE_URL -u NODE_OPTIONS PATH=/home/dongli911/.nvm/versions/node/v22.22.3/bin:$PATH \
  npm exec -- vitest run tests/unit/operations/tasks-conflict-send.test.ts \
  -t "projects a real persisted SOURCE_EVENT" --reporter=verbose
exit 1; 1 test failed / 9 skipped; log SHA-256 e752d886f91e0b81148181f4f2cfd3d51246b56e6cadab06c3586505ece6336c
```

该失败命中真实生产 `TasksV2Controller → PostgresIdempotencyRepository.fail → commandStatus` 路径：未修 `9c` 在 status 投影时仍把 legacy `violations` 留在 Problem 顶层；测试断言 `result.problem` 不应有顶层 `violations`、应有 `meta.violations`，实际第一断言失败。request validator、CSRF、request/key、reply 和生产 `2.2.3` validator 前提均在测试中先成立；这不是缺 import、缺 header 或任意 500 准备错误。

```text
env -u DATABASE_URL -u NODE_OPTIONS PATH=/home/dongli911/.nvm/versions/node/v22.22.3/bin:$PATH \
  npm exec -- vitest run tests/unit/operations/tasks-replay-safety.test.ts \
  -t "fails closed for a stored Task receipt" --reporter=verbose
exit 1; 3 tests failed / 10 skipped; log SHA-256 0f72dcc0ec343c1d96c822a0408406b98b32a617ee42485eee38ff374184c062
```

该失败覆盖 organization、resource id、version 三种损坏 receipt。未修 `9c` 的实际 caught 不是预期 `{ status: 500, code: 'INTERNAL_ERROR' }`，而是继续暴露存储任务的 `status: 'TODO'`；因此这是 RB-04 正确 RED。单独的既有 `response_body=null` malformed-receipt 控制在同一归档 exit 0、log SHA-256 `d914ebdcffb0a9b330d09eeea1bf4285e664c76d89c16b044b35655d0bd1b4e4`，不被计入本轮目标 RED。

### RB-06：正常源与额外内存 callback 变体

在 `/tmp/joyho-rb-callback.Mp0o35` 私有归档中使用本最终树、最终 replay 测试、真实 `PostgresIdempotencyRepository`/Tasks service/store 与两个受控 executor；先 `npm ci`、`npm run build:node`，未设置 `DATABASE_URL`/`NODE_OPTIONS`。正常源定向回归为：

```text
env -u DATABASE_URL -u NODE_OPTIONS PATH=/home/dongli911/.nvm/versions/node/v22.22.3/bin:$PATH \
  npm exec -- vitest run tests/unit/operations/tasks-conflict-send.test.ts \
  -t "keeps a failed same-key replay" --reporter=verbose
exit 0; 1 passed / 9 skipped; log SHA-256 99fa5c252c19a24cd78be2448f08a0ce7ac8e6bddfcad1590f93aada2ca99f57
```

未修改历史 Reviewer probe；在私有归档复制并适配其纯 Vite 内存 transform，仅在 `CommandFailureError` catch 前注入额外 `transitionTask`，不执行业务写 SQL。该变体两次 replay 各触发一次，测试实际 exit 1，并命中原测试的 `expect(transitionTask).not.toHaveBeenCalled()`（callback=0）断言；harness 识别到 `extraBusinessCallbacks=2` 后 exit 0，log SHA-256 `c7a7a2d30b4bee43518cdb46f79df8a67348e941adcce32fd3c546023c041f42`。这证明测试能识别无 SQL 的额外业务 callback，不把该变体计作产品失败。

### 共享 status header 收口与最终回归

`11e4954` 仅撤回 `apps/api/src/modules/v2/v2.controller.ts` 的共享 `commandStatus` 无条件 `x-request-id` 写入；`cache-control`、`content-location`、retry header、local Tasks FAILED 投影、formal/v1 行为保持。`tasks-conflict-send.test.ts` 先断言 controller 不写该共享 header，再由测试 reply harness 显式注入已有 Fastify request-id 管线的 header 后运行生产 validator，未新增拦截器或共享 header 机制。

本次提交前的 Node `22.22.3`/npm `11.6.2` 前台结果：

```text
targeted conflict/replay/reference/filter: 4 files / 31 tests PASS
npm run test:unit: 52 files / 303 tests PASS
npm run test:contract: 15 files / 141 tests PASS
npm run typecheck:node: PASS
npm run build:node: PASS
npm run lint: PASS (package.json approved single ESLint command, 8192 MB heap)
git diff --check: PASS
```

本节仍不声称真实 HTTP/session/CSRF、PostgreSQL/PG16、持久 facts/跨连接防重、audit/outbox、SQL/catalog、DB 并发或 deployment 已验证；没有 `DATABASE_URL`，未探测或创建数据库。候选/formal/v1、142 契约、manifest/PENDING、旧报告/probe、migration、Web、Worker、lockfile 与 runtime 注入文件未进入业务提交。状态仍为 `AUTHOR_VALIDATED_PENDING_INDEPENDENT_REVIEW`，交由 Leader 核验精确提交后安排既定独立后端 Review。

## R-B第二次累计不通过后的最终三项整改

本节记录 Leader `fc7f9de:docs/delivery/joyho-40-lb01-rb-final-correction.md` 要求的 RBR2-01～03 最小整改。它追加在业务基线 `0af10cc9dc531f19d0878fe400111e4aff660199`（tree `acf3b7323f4e6387748a428abdce930fb9291242`）之上，不改写历史提交、不合入 Reviewer 树、不触碰共享 header 或契约。

### 精确提交与范围

- 首条正确 RED 测试提交：`2c5f635`，parent `0af10cc`；该提交只新增/调整三份目标回归测试。
- 生产整改提交：`0bbe64e`，parent `2c5f635`；仅修改 `postgres-idempotency-repository.ts` 与 `tasks-v2.controller.ts`，并补一条已存储固定 200 非法 Location 回归。
- 类型窄化提交：`2a5f616`，parent `0bbe64e`；仅修正同一 controller 的 TypeScript 类型窄化，语义不变。
- 最终文档后继提交：将在本节提交之上追加；`0af10cc`、`9c92629`、`7e56397`、`fa81a2d`、`fdd01d2`、`5e96c1e`、`6726a6e` 均保持祖先。
- 允许的生产路径只有：

  ```text
  apps/api/src/modules/integration/idempotency/postgres-idempotency-repository.ts
  apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.ts
  ```

- 测试路径为 `tests/unit/postgres-idempotency-repository.test.ts`、`tests/unit/operations/tasks-replay-safety.test.ts` 与新增 `tests/unit/operations/tasks-replay-final-correction.test.ts`。没有 package/lock、contract、candidate/formal/v1、migration、Web、Worker、旧报告/probe 或生产配置 diff。

### 正确 RED（未修 `0af10cc`）

在未修基线先提交 `2c5f635` 后，使用 Node `22.22.3`、npm `11.6.2`、原 lock、无 `DATABASE_URL`/`NODE_OPTIONS` 执行：

```text
PATH=/home/dongli911/.nvm/versions/node/v22.22.3/bin:$PATH \
  ./node_modules/.bin/vitest run \
  tests/unit/postgres-idempotency-repository.test.ts \
  tests/unit/operations/tasks-replay-safety.test.ts \
  tests/unit/operations/tasks-replay-final-correction.test.ts --reporter=verbose
```

出口为 `exit 1`、3 files、4 failed / 16 passed / 20 total。四项均为目标行为而非准备错误：

1. repository 真实 `execute` 首次 claim 查询触发 `55P03`，之后 `readCurrentOutcome` 对不同 request hash 直接回放旧 200，而不是 `IdempotencyConflictError`；business callback 为 0。
2. 已知 Tasks 成功回执的 `resource_type=ORDER` 未 fail closed，而返回旧 Task body。
3. 已知 Tasks 成功回执缺 `resource_version` 未 fail closed，而返回旧 Task body。
4. 合法 PATCH 已通过生产 `validateV2Request`，真实 `TasksV2Controller → TasksService` 固定 200 发送了不允许的 `Location`。

三份 RED 测试对象 SHA-256（来自 `2c5f635`）分别为：repository `dc2e998e5f879940adc6a2845d22c9d28982217cf4f568443431e40a440d8a25`、replay safety `ec57d7dbaa314cdaf6cf534a4ce12c17cf30cea30d11539be68b0d17c531b1be`、final correction `f8c4d252b98c247c75fcd6d644e6d227a3193ec4fdefc46bf166a1a5dcb30196`。该首跑没有把编译、403、非法 fixture 或历史 Reviewer probe 作为目标 RED。

### 最小实现与 GREEN

- **RBR2-01**：超时回读 `readCurrentOutcome` 在 `toStatus`/回放前，用 `hashBuffer(input.requestHash)` 与原 row `request_hash` 做与 claim 相同的 bytea 比较；不一致抛既有 `IdempotencyConflictError`。未改 key/org/actor/operation SQL 谓词、claim/takeover/fence/lease、事务重试、complete/fail 算法。
- **RBR2-02**：Tasks mutation 仍由同一 controller/service 生产链执行；201 保留 `ETag`/`Location`，固定 200 从待持久化 response headers 中移除 `Location`，保留 `ETag`、body、resource、resultHref。回放时 200 若历史存储仍带 `Location`，按 corrupt receipt 返回 500，不 strip 历史存储或回写数据库。
- **RBR2-03**：已知 Tasks 回放先要求资源存在且 `type=TASK`，再要求 resource version 为正整数并与 body.version 一致；canonical task href、resultHref、organization、ETag 及 201 的 Location/200 的无 Location 均校验。不一致稳定 500，不读取 current Task 补造成功回执；非 Tasks/v1、FAILED/nonterminal 状态机未改。

修复后定向命令同上，出口为 `exit 0`、3 files、21 tests PASS。完整 unit/contract 及工程门禁也已前台执行：

```text
npm run test:unit       PASS: 53 files / 308 tests
npm run test:contract   PASS: 15 files / 141 tests
npm run typecheck:node  PASS
npm run build:node      PASS
npm run lint            PASS (package script, single ESLint, 8192 MB heap)
git diff --check        PASS
```

完整 lint 的正确工作目录前台出口为 `exit 0`；错误工作目录的二次尝试曾为 `ENOENT`，不计作项目门禁结果。`npm ci --ignore-scripts --no-audit --no-fund` 仅为缺失的本地 `node_modules` 按原 lock 安装依赖，未改 package/lock。Node build 生成的 `dist/` 已清理。

### 保护与未验证

当前最终代码树的保护核验包括：`0af10cc` 是 HEAD 祖先，`git diff --check 0af10cc HEAD` 通过；当前 2.2.3 OpenAPI、bundle、manifest SHA 与已接受身份不变，分别为 `5b0a6596af0feabb40f1892bf8259e6f0191e71b84fb7905d42ae93093547419`、`290f81d816a00da786c004e19e2aca1085d276879e5659a969d9df1f29bbb14c`、`dca2b3ba2352ad0dba32a3dd63cb31d797954d069512b24595187fca9a4d57ed`；formal v1 YAML SHA 仍为 `a3e5168ac3346ac72d3d06aa9d67b4c52f893398c64ed80da71973e923be843c`。

本轮没有 `DATABASE_URL` 或 PostgreSQL 16 授权，未运行真实 HTTP/session/CSRF app、PG/SQL/catalog、持久 facts/跨连接防重、audit/outbox、双连接并发、migration、部署或生产操作；这些仍为 `NOT VERIFIED`。单元测试中的 controller/service/repository 和生产 validator 是隔离代码路径证据，不冒称真实 HTTP/PG。状态保持 `AUTHOR_VALIDATED_PENDING_INDEPENDENT_REVIEW`，R-B/LB3-02/03 不由作者关闭，R-C/D、QA、LB02 继续暂停。

## RBR3-01 单项恢复：Tasks 成功回执声明 header 门禁

本节记录 Leader `34e274d:docs/delivery/joyho-40-lb01-rbr3-resume.md` 授权的唯一 RBR3-01 范围。业务基线 `d21f396d5469ca792be2ab03d7f634ad98b5dffb` 保持祖先；生产只改 `apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.ts`，测试只改 `tests/unit/operations/tasks-replay-final-correction.test.ts`。没有合入首席/Reviewer 树，没有改 contract、validator、client、repository、SQL、服务、Store、权限、依赖或公共 header 管线。

### 实现

在既有 Tasks 成功 replay 的资源/receipt guard、现权投影和 response header 复制之前，controller 现在通过公开 `v2OperationForRequest(request, 'JOYHO40_LOCAL')` 读取当前 route metadata，并同时核验：

- stored status 等于可信 mutation 固定的 200/201；operationId 与 route metadata 一致；response schema 必须是 `TaskV2`；声明缺失时沿既有 `ProblemError(INTERNAL_ERROR, 500, retryable=false)` 失败。
- repository 已规范化的每个 stored response header key 转小写后必须属于该 operation/status 声明集合。没有复制硬编码白名单，也没有拒绝 Fastify 发送层生成的 `X-Request-ID`、`Cache-Control` 或 `Idempotent-Replay`；既有 201 Location 与固定 200 无 Location 规则继续由原 guard 保持。
- 坏 receipt 在 replay projection 和 header copy 之前失败，沿现有 filter 使用本次 request id/no-store 发送 500，不发送存储的 ETag、Location、Retry-After 或 Content-Location，不写回 row、body、resource、Problem 或 synthetic facts，也不执行业务回调。

### 首条正确 RED 与修复后 GREEN

在私有工作树临时移除上述新增 guard、保持其余源与最终回归不变（即 d21 等价生产行为）后，前台命令：

```text
PATH=/home/dongli911/.vscode-remote-containers/bin/c2d1b13fdc4a77628e5f3bb70173351c8f2fbad1:$PATH \
  npm exec vitest run tests/unit/operations/tasks-replay-final-correction.test.ts --reporter=verbose
```

实际 `exit 1`，5 tests 中 3 PASS/2 FAIL。两个独立目标失败分别为：合法 create 201 receipt 只增加 `Retry-After: 1`、只增加 `Content-Location: /api/v2/commands/status` 时，旧 controller 没有抛出 `ProblemError`，仍返回成功对象；不是编译、装配、403、非法请求或任意 500。guard 已恢复，未修源没有提交。

恢复后的同一命令实际 `exit 0`，5/5 PASS（七个合法 Tasks operation ordinary 组合、七个合法 same-key replay 组合的 metadata/status/schema/header 集合控制，加上两个坏 header 独立控制）。新增测试经过真实 local registry、生产 2.2.3 request/response validator、实际 `PostgresIdempotencyRepository.execute`、`TasksService`、`TasksV2Controller`、`ProblemExceptionFilter` 和生成 strict client；数据库 pool、response row 与 Task reference 仍是隔离合成 fixture，不冒称真实 HTTP/PG。

具体控制包括：create 201 与 update/start/complete/cancel/reopen/reassign 六个固定 200 的合法 same-key replay；ETag/Location/Cache-Control 混合大小写经过 repository normalization 后仍按声明判断；Retry-After 与 Content-Location 分别触发 500；500 Problem 经 local filter 和 strict client 可消费。测试断言 replay projection 未被调用、无 `INSERT/UPDATE/DELETE/SAVEPOINT` 业务写入，且未发送 ETag/Location/Retry-After/Content-Location。普通首次 mutation callback、真实 SQL 持久防重及真实 HTTP app 仍不由本合成 fixture 证明。

### 本轮提交与验证账本

- 生产实现提交：`901a1f72df15ffe89f0a4e525001dce56067a69d`，tree `8a95746a97697433cf94d63a2080130203267e34`，parent `d21f396d5469ca792be2ab03d7f634ad98b5dffb`；本次后继保留该实现并追加 ordinary matrix、账本与最终提交对象，`git diff --check` PASS。
- 风险匹配 Tasks 回归：5 files / 48 tests PASS；contract：15 files / 141 tests PASS；Node typecheck PASS；`build:node` PASS；完整 `npm run lint` PASS，使用既有单 ESLint 8192 MB 脚本；定向 ESLint PASS。
- 本 runtime 没有 Node 22.22.3/npm 11.6.2，实际可执行验证使用 Node 24.18.0/npm 10.8.2；系统 Node 18.20.8 无法启动 Vitest（缺 `node:util.styleText`），未把该环境错误算作产品失败。所有验证均无 `DATABASE_URL`、无 `NODE_OPTIONS`；`dist/` 为本次 build 生成后已清理，package/lock 未改。
- 保护核验：d21 仍为祖先；2.2.3 `openapi.yaml` SHA `5b0a6596af0feabb40f1892bf8259e6f0191e71b84fb7905d42ae93093547419`、bundle `290f81d816a00da786c004e19e2aca1085d276879e5659a969d9df1f29bbb14c`、manifest `dca2b3ba2352ad0dba32a3dd63cb31d797954d069512b24595187fca9a4d57ed`、formal v1 YAML `a3e5168ac3346ac72d3d06aa9d67b4c52f893398c64ed80da71973e923be843c` 保持不变。旧报告/probe、candidate/formal/v1、142 契约、root/lock、migration、Web、Worker、Files 未进入本次业务 diff。

真实 HTTP/session/CSRF、PG16/SQL/catalog、持久 facts/跨连接防重、audit/outbox、双连接并发、migration、部署、generic comparator、外部布局和 browser 仍 `NOT VERIFIED`；R-B/LB3-02/03、R-C/D、QA、LB02 不由作者本节关闭。状态为 `AUTHOR_VALIDATED_PENDING_INDEPENDENT_REVIEW`，提交交 Leader 核验后再进入既定独立后端 Review。

## RBR3-01 三项原授权证据补齐（569be45 后继）

本节仅追加 Leader `61f871c:docs/delivery/joyho-40-lb01-rbr3-evidence-completion.md` 授权的证据补齐，不修改 `569be45` 已接收的生产 Controller。当前提交前工作树基线仍为 `569be450de739a2cb39ce3646ba39b02773b416f`/tree `fc2ffce3aa706ed444dda2e7ed8f5ebf0d428651`；本轮允许路径只有本节与 `tests/unit/operations/tasks-replay-final-correction.test.ts`。生产文件的 `git diff HEAD -- apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.ts` 为空。

### 测试链补齐

- 2.2.3 `openapi.yaml` 通过 `yaml.parse` 交给现有 `createV2RuntimeValidator`；每个 create 201、update/start/complete/cancel/reopen/reassign 六个固定 200 的普通与 same-key replay 组合（14 个循环组合）先执行 `validateV2Request`，再执行真实 `TasksV2Controller`/`TasksService`，回放路径使用 `PostgresIdempotencyRepository.execute` 与 `PostgresTasksStore.getTaskForReplay`/`projectReplayTask`、`PostgresTaskReferencePolicy`，随后经过现有 `ContractResponseValidationInterceptor` 和 `GeneratedV2Client`。每次 strict client fetch 计数为 1；普通 mutation callback 断言为 1，回放不调用四类业务 mutation callback。
- 受控 pool 记录 repository transaction、Task authoritative read、依赖/引用投影和 reference policy SQL；`INSERT`/`UPDATE`/`DELETE`/`SAVEPOINT` 在 repository/auth executor 均断言为 0。由于没有获准的 PostgreSQL 16，以上是可执行的隔离 Store/Service 链证据，不冒称真实 HTTP、SQL 持久防重或生产 facts。
- create 的 `Retry-After`、`Content-Location` 两个独立 201 坏回执与固定 200 update 的相同两个坏回执均分开测试，并加入 mixed-case `rEtRy-AfTeR`；实际 caught 经 `ProblemExceptionFilter`、2.2.3 validator 与 strict client，要求 500/no-store、无成功 body/ETag/Location/恢复 header，且 Task projection 未执行。
- create/update/start/reassign 四类成功回执各执行两次同 key replay；完整 receipt row、headers、body、resource、Problem、terminal state 及 synthetic facts 在前后以 JSON bytes 比较保持不变，reference policy 也只读。旧 hash/If-Match、R-A、formal/v1 和其他历史控制文件未修改。

### 本轮运行账本与环境边界

本 runtime 只读确认固定工具存在：`/home/dongli911/.nvm/versions/node/v22.22.3/bin/node --version`=`v22.22.3`，对应 npm=`11.6.2`。本轮先按原 lock 执行 `npm ci`，实际在依赖完成前因根文件系统 `/dev/nvme0n1p2` 可用空间为 `0`（`ENOSPC`）退出；随后明确属于本 run 的不完整 `node_modules` 已清理，未触碰共享 npm cache、其他 worktree、profile 或用户文件。因此本轮新增测试的 Vitest/TypeScript/lint/build 尚未取得可运行出口，不能把旧 Node24 结果套到本提交，也不能声称 Node22 GREEN。已执行的静态门禁为 `git diff --check`，通过；运行门禁状态为 `NOT VERIFIED / ENVIRONMENT_BLOCKED_BY_ENOSPC`，不是产品失败。

在同一环境约束下，未修 `d21f396d5469ca792be2ab03d7f634ad98b5dffb` 的私有 archive RED 也无法启动（archive 需要依赖而 npm ci 在前置阶段失败）；本轮不改写历史 `seq260`/`569be45` RED 记录。正确目标与实际准备失败严格分账：本轮新增测试源码已表达 14 合法组合、三类 header 反例、四类 callback/副作用与 bytes oracle；实际执行结果待 Leader 提供空间后再复跑，当前不得关闭独立验收。

作者状态仍为 `AUTHOR_VALIDATED_PENDING_INDEPENDENT_REVIEW`，仅交 Leader 核验；不由作者关闭 RBR3-01、LB3-02/完整 R-B，也不触发 Reviewer/QA。真实 HTTP/session/CSRF、PG16/SQL/catalog、持久 facts/跨连接防重、audit/outbox、migration、部署、generic comparator、外部布局和 browser 继续 `NOT VERIFIED`。

## RBR3-01 容量恢复后的 Node22 证据补齐（6aaaa5b 后继）

本节修正并补充前一节因 ENOSPC 形成的历史账本；不改写此前“当时未验证”的事实，也不修改生产文件。当前验证基线为 `6aaaa5b6236351b972340d1a2e0f9a4ad57f5904`，tree `12cd04b1d448a710ef7bb51c8d572e9f3b74851e`，parent `569be450de739a2cb39ce3646ba39b02773b416f`。本节只记录原授权的 final-correction 测试、本文档和验证产物；生产 Controller、package/lock、142 契约、generated artifacts、migration、Web、Worker、旧报告/probe 均无变化。

### 三项缺口的实际证据

- **完整消费链（已执行）**：`tests/unit/operations/tasks-replay-final-correction.test.ts` 从 2.2.3 YAML 载入 `createV2RuntimeValidator`，先调用 `validateV2Request`，再走 TasksV2Controller/TasksService；回放使用 `PostgresIdempotencyRepository.execute`、`PostgresTasksStore.getTaskForReplay`/`projectReplayTask` 和 `PostgresTaskReferencePolicy`，随后通过 `ContractResponseValidationInterceptor`、生产 response validator 与 `GeneratedV2Client`。create 201 以及 update/start/complete/cancel/reopen/reassign 六个固定 200 各有 ordinary 与 same-key replay，共 14 个循环组合；当前 Vitest 实际为 9 个测试（循环用例不是额外 Vitest `it` 数）。ordinary callback 为 1，replay 的严格消费 fetch 每次为 1，完整 body/header/status/ETag/Location 规则均断言。该证据使用受控隔离 pool/store，不冒称真实 HTTP session、真实 PostgreSQL 或持久防重。
- **坏 header 与零副作用（已执行）**：create 201 的 `Retry-After`、`Content-Location` 是两个独立反例；固定 200 update 也分别覆盖这两项并另有 mixed-case `rEtRy-AfTeR`。每个 caught 均经 `ProblemExceptionFilter`、2.2.3 response validator 和 strict client，预期 500、`no-store`，且不返回成功 body/ETag/Location/恢复 header。create/update/start/reassign 四类 replay 各执行同 key 两次；四类 mutation callback 均为 0，repository executor 与 reference-policy executor 的业务 `INSERT`/`UPDATE`/`DELETE`/`SAVEPOINT` 均为 0，完整 row/header/body/resource/Problem/terminal/synthetic facts 的 JSON bytes 前后一致。这里的 executor 是隔离测试控制面，SQL/PG 持久副作用仍未验证。
- **d21 正确 RED（已执行）**：在私有临时 d21 精确 archive 中复制当前 final-correction 测试、复用本工作树已安装依赖，未修改本强制分支生产源码。`npm exec -- vitest run tests/unit/operations/tasks-replay-final-correction.test.ts --reporter=verbose` 为 `exit 1`，1 file、9 tests 中 5 个目标失败/4 个通过；五个失败分别是 create 201 的两个坏 header、fixed-200 的两个坏 header 及 mixed-case，实际均为“应抛 `ProblemError` 却返回成功对象”，不是编译、装配、403、非法 fixture 或任意 500。该 RED 日志 SHA-256：`1ecfee532432eb5d588fc8488ba10a9dc7efa23e081d832e1384bee73f63fcb1`。

### Node22 运行账本

本轮现场根盘 `df -B1 -P .` 可用空间为 `20,594,892,800` bytes（超过单包 10 GiB 门槛；不声称并行资源持续满足）。固定工具为 Node `v22.22.3`、npm `11.6.2`；`DATABASE_URL` 与 `NODE_OPTIONS` 均未设置。按原 lock fresh 执行 `npm ci --no-audit --no-fund`，exit 0，新增 285 packages，package/lock 未改；此前 ENOSPC 仅属于历史 run，不能套用旧 Node24 结果。

当前提交及风险匹配门禁的真实结果如下（每项均为前台命令）：

| 命令/范围 | 结果 | 日志 SHA-256 |
| --- | --- | --- |
| `npm exec -- vitest run tests/unit/operations/tasks-replay-final-correction.test.ts --reporter=verbose` | exit 0；1 file / 9 tests passed | `9700e1a51585a95cd1c9da4ec1904ddc48ccd0c73328b9e9ffc7e810603278e6` |
| Tasks 风险匹配 5 个 unit 文件 | exit 0；5 files / 52 tests passed | `9f2a1623289dbc62ff7d887bf4317c991d08127ee6af513b3d5dfee7d55add55` |
| `npm run test:contract` | exit 0；15 files / 141 tests passed | `7917de43eea8c981125364988b60be11801be8afc7d94aaf9178b46b43fc007c` |
| `npm run typecheck:node` | exit 0 | `6238b2db3a69c14a5543ca478cd17ecfac715517edcd275d4495a4f00eadc442` |
| `npm run build:node` | exit 0；本次生成的 `dist/` 已清理 | `83f075b10ca4b049f6222c517decd72ce9a2540acd20aa07b944aa36f8f6dda6` |
| `npm run lint`（既有单 ESLint、8192 MB 工具 heap） | exit 0 | `eebd715cda431682b5613f4918cd6a1e7540dad3b86ddf02cebf6a1e77fc0863` |

`git diff --check` 通过。当前尚未执行且仍为 `NOT VERIFIED`：真实 HTTP/session/CSRF、真实 PostgreSQL 16/SQL/catalog、持久 facts/跨连接防重、audit/outbox、migration、部署及 browser/generic comparator/外部布局。没有使用未知数据库、PG14、共享服务或他人 worktree。作者状态为 `AUTHOR_READY_FOR_REVIEW`（质量门禁仍表示 `AUTHOR_VALIDATED_PENDING_INDEPENDENT_REVIEW`）；交由 Leader 核验后再进入既定独立后端 Review，不由作者自审或关闭 RBR3-01/LB3-02/完整 R-B。
