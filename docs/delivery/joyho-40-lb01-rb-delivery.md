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
