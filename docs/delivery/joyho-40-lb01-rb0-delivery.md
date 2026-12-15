# JOYHO-40 R-B0 local contract baseline delivery

日期：2026-11-23

状态：`AUTHOR_VALIDATED_PENDING_INDEPENDENT_REVIEW`

本交付只完成 R-B0 的已批准累计接入：将已经独立治理的 2.2.1/2.2.2/2.2.3 review 输入以原字节带入业务树，并让 `JOYHO40_LOCAL` 的 validator、operation registry 和 Tasks generated types 使用 2.2.3 review 身份。本交付没有实现 R-B 的 S-01 snapshot、live authorization、command facts 或其他业务修复，不是 formal promotion，也不表示完整 R-B、QA、LB02 或数据库门禁通过。

## 精确对象与提交链

- 强制分支：`agent/web/joyho-40-1c3ef0adc935`。
- 业务基线：`5e96c1e06b842fbb27b675e64b38f70534afb76f`，tree `34fc7475d717fa2c5672077076b1f51b47fd1a36`。
- 业务基线仍包含 `6726a6ee21daea8c52d2e39848a04a70725d086e` 及全部 R-A 有效祖先；没有 checkout、reset、rebase、整树 merge 或 cherry-pick review 父树。
- 正确 RED 测试提交：`c432ee9`，新增真实 local registry → filter → validator 的 create-404 回归。
- 原字节输入提交：`a77251a`，仅从 `62da9470fb95164ba2ee52e867533379ddd5b742` 复制允许目录和设计说明。
- local profile 接入提交：`869429e`，只改任务授权的 package/main/contract/Tasks port/test import 路径。
- 本文档随最终交付提交增加；最终提交对象、tree 和 parent 以本分支最终 `git show -s --format='%H %T %P' HEAD` 及 Leader 回传为准。

当前最终交付提交的祖先顺序为：

```text
5e96c1e -> c432ee9 -> a77251a -> 869429e -> 本文档提交
```

## 原字节输入和身份保护

从只读 source `62da9470fb95164ba2ee52e867533379ddd5b742` 原字节复制并逐 blob 校验：

- `packages/contracts/openapi/v2/review/2.2.1-review/`：24 files。
- `packages/contracts/openapi/v2/review/2.2.2-review/`：24 files。
- `packages/contracts/openapi/v2/review/2.2.3-review/`：29 files。
- 四份 G03 设计/工程说明：`docs/design/joyho-40-g03-create-404-contract-change.md`、`docs/design/joyho-40-g03-location-contract-change.md`、`docs/design/joyho-40-g03-status-contract-change.md`、`docs/design/joyho-40-g03-root-lint-remediation.md`。

逐个 source OID 与工作树 `git hash-object` 比较结果为 `verified_exact_git_blobs=81`，三目录计数为 `24,24,29`。未修改 manifest 内容、未生成新的 artifact、未改 digest、未改历史 report/probe。

2.2.3 review 的冻结身份保持不变：

- OpenAPI：`5b0a6596af0feabb40f1892bf8259e6f0191e71b84fb7905d42ae93093547419`。
- bundle：`290f81d816a00da786c004e19e2aca1085d276879e5659a969d9df1f29bbb14c`。
- manifest：`dca2b3ba2352ad0dba32a3dd63cb31d797954d069512b24595187fca9a4d57ed`。
- 既有 candidate/formal/v1 业务身份未替换、未晋升；generic comparator 仍为 NOT VERIFIED。

保护核对包括历史 001～016、Files schema、apps/web、Worker、原 lockfile、R-A 生产路径、旧 report/probe 和 `eslint.config.mjs`。运行时注入的 `AGENTS.md` 与 `.multica/` 未纳入提交。

## 允许范围内的接入差异

生产接入仅发生在以下三处：

- `apps/api/src/main.ts`：local validator import 与 `JOYHO40_LOCAL` 的 YAML 路径从 2.2.0 改为 2.2.3；默认 `FORMAL_V2`、生产环境拒绝 local、认证和十 Tasks allowlist 保持。
- `apps/api/src/modules/v2/v2-contract.ts`：local operations import 改为 2.2.3；formal 优先 route 和既有 live authorization 保持。
- `apps/api/src/modules/operations/tasks/application/tasks.ports.ts`：generated types import 改为 2.2.3。

测试侧只将任务文档允许的四个既有 operations/local contract 测试的 review 路径从 2.2.0 对齐到 2.2.3，并保留 `tasks-contract-baseline.test.ts` 的正确发送 oracle。未做全仓 2.2.0 文本替换，未修改 Store SQL、DTO、权限语义、route、migration、Web、Worker 或依赖。

根 `package.json` 的 `scripts.lint` 是唯一工程脚本改变，精确采用已接受的单工具 8GB 调用：

```text
node --max-old-space-size=8192 node_modules/eslint/bin/eslint.js . --max-warnings=0
```

package 其他 scripts、依赖、lockfile、全局 `NODE_OPTIONS` 和 ESLint 规则均未放宽或增加。

## 正确 RED 与接入后 GREEN

### 首条正确 RED

在未接入的 `5e96c1e` 基线先提交并运行 `tasks-contract-baseline.test.ts`。输入是合法 UUID、POST `/api/v2/tasks`、合法 CSRF、Idempotency-Key 和合法 `RESOURCE_NOT_FOUND` Problem，经真实 `v2OperationForRequest`、local registry、`ProblemExceptionFilter` 及真实 2.2.0 candidate validator 发送。预期旧 create 表缺 404，实际发送 500，因此该测试按约定得到目标 RED：

```text
env -u DATABASE_URL -u NODE_OPTIONS PATH=/home/dongli911/.nvm/versions/node/v22.22.3/bin:$PATH \
  npx vitest run tests/unit/operations/tasks-contract-baseline.test.ts --pool=threads
```

结果：exit 1，`1 test | 1 failed`，断言 `expected 404, received 500`。这不是模块缺失、非法 Problem、403、权限准备或编译失败。

### 接入后 GREEN

接入后的同一目标与受影响测试命令：

```text
env -u DATABASE_URL -u NODE_OPTIONS PATH=/home/dongli911/.nvm/versions/node/v22.22.3/bin:$PATH \
  npx vitest run \
  tests/unit/operations/tasks-contract-baseline.test.ts \
  tests/contract/tasks-local-v2.contract.test.ts \
  tests/unit/operations/tasks-conflict-send.test.ts \
  tests/unit/operations/tasks-problem-filter.test.ts \
  tests/unit/operations/tasks.remediation.test.ts --pool=threads
```

结果：exit 0，5 files passed，29 tests passed。create-404、local registry/filter/validator wiring、2.2.3 client/type consumption 和原有 Tasks/R-A controls 均通过；非法或未声明 status 的拒绝行为没有被放宽。

## 2.2.3 原 artifact 控制

这些检查使用 review 自带 generated client/validator 的受控 fetch，不启动 HTTP app，不连接 PostgreSQL，不写数据库：

- `validate-joyho-40-review.mjs`：exit 0，OpenAPI 通过，operationCount 93，runtime fixtures positive 15/negative 9，G03 create-404、201 ordinary/replay、generated types、v1/base-v2 byte identity 和 bundle identity 通过；status recovery 仍按作者控制/独立验收边界记录。
- `diagnose-status.mjs`：exit 0，`ACTUAL_2_2_3_STATUS_GREEN`，91 checks/fetches；包含 404 positive controls、202/recovery、原 FAILED 关联 request id 和当前查询 request id，以及错误/headers negative controls。证据类型为 `ACTUAL_GENERATED_CLIENT_VALIDATOR_CONTROLLED_FETCH_NO_HTTP_NO_PG`。
- `diagnose-g03.mjs`：exit 0，`PASS_LOCATION_REGRESSION`，38 checks/fetches；201 ordinary/replay Location 和 404/Location/header negative controls 通过，status recovery 由独立 status diagnostic 覆盖。证据类型为 `GENERATED_CLIENT_VALIDATOR_CONTROLLED_FETCH_NO_HTTP_NO_DATABASE`。
- `diagnose-document.mjs`：exit 0，26 checks；范围为 `BOUNDED_REGISTERED_VALIDATE_SCHEMA_PATTERNS`，browser/other operations 为 `NOT_VERIFIED`，HTTP/database 为 `NOT_EXECUTED`。

以上是未改 artifact 的本地 validator/client 控制，不冒称 93 个 operation、Fastify HTTP、browser 或 PostgreSQL 已通过。

## 完整本地门禁

工具链为 Node `22.22.3`、npm `11.6.2`；运行命令显式移除 `DATABASE_URL` 与 `NODE_OPTIONS`，没有使用未知数据库或共享环境。

- `npm test -- --reporter=dot`：exit 0，75 files passed，17 skipped；450 tests passed，97 skipped。
- `npm run test:contract`：exit 0，15 files passed，141 tests passed。
- `npm run typecheck`：exit 0，Node `tsc` 与 Web `vue-tsc` 均通过。
- `npm run build:node`：exit 0。
- `npm run lint`：exit 0，实际使用本树 package.json 的 8192MB 单 ESLint 工具命令。
- 目标测试、artifact validator/diagnostics 和身份检查均在前台收集退出码；无测试通过依赖数据库条件 skip 来伪装。

## 事实、未知与停止边界

已验证的事实是：原字节输入完整且逐 blob 相等；local 2.2.3 registry、validator、YAML、generated types 和测试消费接线完成；正确 404 RED 在旧身份重现并在新身份通过；受影响纯测试、完整 Node/Web typecheck、Node build、contract 和本树 lint 通过；2.2.3 自带 controlled diagnostics 通过。

仍未知或明确未执行：真实 Fastify HTTP/session/CSRF；真实 PostgreSQL 16、SQL/catalog、migration、F05 rollout、DST/session timezone、双连接并发、audit/outbox/持久 facts；browser、generic comparator 和完整外部布局；全部 93 operation 的真实行为。当前没有新增 localhost PostgreSQL 16/DATABASE_URL/no-real-data 授权，因此没有探测 PG14、未知账号/端口、共享/生产库，也没有执行 DB、migration、部署或 PR。

R-B 的 S-01 snapshot/version/ETag/live authorization、command facts、安全收窄、R-C/D、QA、LB02 仍暂停，formal/default profile 未切换。本交付只报告 `AUTHOR_VALIDATED_PENDING_INDEPENDENT_REVIEW`，不自行宣布 R-B0、R-B、R-A、QA 或项目完成；应由 Leader 核验精确最终 commit 后交同一高级 Web 后端架构师做接入独立 Review。
