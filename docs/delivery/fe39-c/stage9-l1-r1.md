## R1 范围与版本身份

本报告对应 JOYHO-114 的 C-L1 R1 限范围整改。实现严格从指定 revision `b24ec77cc851121a9bf0257d95fb599eb8a658fe` 开始，当前实现 revision 为 `b3066234e897aef831087241b69aaf8e6b9a3a9d`，其 tree 为 `daf78db4074d30b469a6c89b8c184a5727ff0de1`。

输入基线采用评审附件核验后的 source SHA256 `5b179c5350ce68169d0df8618376cd12b86e126a`。历史 review bundle、原始 Review 证据和历史过程缺口未被改写；旧报告中 source digest 的历史笔误仅在本次账本中更正，不追溯重分类原始结果。

本包只修改 Stage 9 前端适配、fixture seam、缓存 key、类型回归测试、R1 回归测试和 descriptor 解析；未修改 generated、package/lock、全局页面/路由或旧证据。

## 六项整改验收

1. **01/P1 candidate 状态身份分流**：`getCommandStatusV2` 仅在 `X-Command-Operation` 为 36 个真实 mutation identity 时进入 Stage 9 candidate adapter；正常 formal operation 仍保持 formal 路由。回归测试逐一验证 36 个 identity 均抵达受控 fetch，并保留 `Idempotency-Key`。
2. **02/P1 持久显式 fixture 入口**：新增进程内显式配置/释放 seam；fixture adapter 覆盖 activity read、36 个 mutation pending、command-status receipt，授权空页走真实 generated adapter fixture 分支且 fetch 次数为 0。
3. **03/P2 related key 隔离**：`source:related` 与 `tasks:related` 写入不同 family identity，避免相同 source/resource 上下文发生缓存碰撞。
4. **04/P2 resource 类型边界**：mutation `ResponseDataOf<K>` 从 terminal resource response 派生，排除 `CommandStatusV2`；pending/status 与 receipt 保持独立，加入负向类型断言。
5. **05/P2 证据账本**：本报告保留准确 source revision、实现 revision、tree digest、命令 argv、exit 和结果；不补造历史过程中的缺失记录，原 Review 证据仍以核验后的附件为准。
6. **06/P2 descriptor 与 href 语义**：五个无参数 authoritative descriptor 不再因缺少 path capture 失败；origin/path 安全约束和旧路径语义保持不变，并逐一回归。

## 可复核命令账本

工具链：Node `v22.22.3`，npm `11.6.2`；Web 依赖使用现有 lockfile 安装，未产生 lockfile 变更。以下命令均在指定实现 revision 上执行，除 build 生成的 `apps/web/dist` 外没有生成物留存。

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 依赖安装 | `npm ci --ignore-scripts --no-audit --no-fund`；`npm --prefix apps/web ci --ignore-scripts --no-audit --no-fund` | exit 0 |
| R1 回归 | `npm --prefix apps/web test -- --run src/core/stage9-l1-r1.test.ts` | 12 tests passed，exit 0 |
| Web 全量测试 | `npm --prefix apps/web test -- --maxWorkers=1 --no-file-parallelism` | 46 files / 319 tests passed，exit 0 |
| lint | `npm --prefix apps/web run lint` | exit 0 |
| typecheck | `NODE_OPTIONS=--max-old-space-size=3072 npm --prefix apps/web run typecheck` | exit 0 |
| production build | `NODE_OPTIONS=--max-old-space-size=3072 VITE_STAGE9_MODE=fixture npm --prefix apps/web run build` | exit 0；456 modules transformed |
| production boundary | `node apps/web/scripts/verify-production-boundary.mjs apps/web/dist` | 47 bundle files checked，passed |
| production asset boundary | 检查 `apps/web/dist/assets` 不含 `stage9`、`review-adapter`、`fixture` asset chunk | passed |
| 工作树格式 | `git diff --check` | passed |

原实现的 RED 证据已保留在本 issue/Review bundle：在同一 R1 回归命令上，旧实现为 8 failures、3 contract tests passed，失败覆盖 36 个 candidate status header、fixture response 未配置、related key collision 和五个无参数 descriptor。该 RED 只作为历史对照，不冒称为本次新执行。

## 证据边界与剩余状态

202、timeout、502、503 四种恢复路径是在显式 fixture 配置下，经 `createGeneratedContractAdapter`、`SessionRuntime` 和受控 fetch spy 串联验证；验证保留同一 operation、idempotency key、canonical body、ETag、pending command 和最终 receipt，且 network call 为 0。这是本地 adapter/runtime 证据，不等同于真实 API、PG、browser、E2E、部署或独立 QA 证据。

实现交付后仍等待 Leader 接收并单路交原前端架构师独立 L1 复审；六项在独立签字前保持 OPEN。既有技术/过程 P2、startup、QA03/04/06/07 和真实后端/部署未验证项继续保留，本包不修改其结论。
