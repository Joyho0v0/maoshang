## JOYHO-114 F-I/A / Task0-C 本地消费检查

### 输入与工作区

- 任务：JOYHO-114 `FE39 Task0/C：冻结组合基线后的共享候选消费与恢复语义`。
- 测试输入：commit `ba3284973d6927cca8aa6af0edd7b055fed94fbe`，tree `f14bae3fe952f305d1cd600376b70eb18d41c3ec`；独立 G4 签字 `aca7347173bffe4bec931b3944b93b83c742ada9` 复用。
- 分支：`agent/web/joyho-114`；起点和本轮测试输入一致。初始工作树只有平台注入的未跟踪 `.multica/`，未改动。
- 工具链：Node `v22.22.3`、npm `11.6.2`。Web 与根依赖各自按锁文件安装，`--ignore-scripts --no-audit --no-fund`；npm cache 指向本工作区的临时目录。
- 测试与检查限制：每条命令串行，CPU 固定到 2 个核；单 worker；记录的最大 RSS 均低于 4 GiB。Software2 空余容量充足；root 挂载保持约 22 GiB 可用。
- 完整 stdout/stderr 原始日志以 gzip 无损保存；各命令的 UTC、argv、cwd、exit 和资源峰值见 command ledger 与同名 `.meta.txt` / `.time.txt`。

### 结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| Web 全量测试，首次执行 | 环境失败，exit 1：44/46 个文件通过；346/347 个用例通过。Vite 无法从仓库共享 contract 路径解析 `ajv/dist/2020.js`。 | `evidence/web-full.*` |
| Web 全量测试，依赖闭合后 | PASS，46/46 个文件、349/349 个用例通过；无 skip 报告。 | `evidence/web-full-dependency-closed.*` |
| Web typecheck | PASS，exit 0。 | `evidence/web-typecheck.*` |
| Web lint | FAIL，exit 1：`apps/web/src/core/session-runtime.test.ts:1546` 的 `prefer-const`，1 error。 | `evidence/web-lint.*` |

首次测试失败的原因已通过解析路径核实：Web 锁文件安装后 `apps/web/node_modules/ajv/dist/2020.js` 存在，但根 `node_modules` 尚不存在；从 `packages/contracts/openapi/v2/review/2.2.0-review` 解析同一模块返回 `MODULE_NOT_FOUND`。按根锁文件安装依赖后，该路径解析到根 `node_modules/ajv/dist/2020.js`，同一全量命令通过。首轮日志和失败结果保留，未改写为产品 FAIL。

Lint 问题属于静态代码风格诊断，不是新的产品行为反例。按本轮“无新产品反例只新增交付证据”的写集约束，没有改生产代码或测试断言；该 lint 项保持未修，交 L1 评审决定后续处理。

### 本地用例可支持的范围

- `stage9-contract.test.ts`：review candidate 身份和 operation 分区、数组 query 重复键与 scalar 限制、细粒度权限名称。
- `stage9-review-adapter.test.ts`：受控 fetch 下 candidate generated adapter 的路径/query 编码和输入校验。它是本地 adapter 证据。
- `stage9-fixtures.test.ts`：只暴露标记为 `FIXTURE` 的数据，并检查脱敏、授权空结果语义。它只证明 fixture 数据/本地消费边界。
- `stage9-cache.test.ts`：mutation inventory、query key 身份维度、依赖未知与已知为空时的局部失效，以及授权变化时 Files 句柄清理。
- `session-runtime.test.ts` 与 `v2-session-runtime.test.ts`：本地命令重放/恢复、deadline、CSRF、status 与 hydration receipt 等 runtime 断言。Stage 9 L1 R1 测试文件仅作为被要求执行的全量 Web suite 的组成部分；本轮未另行运行 focused 诊断命令。

以上是本地测试、fixture 和受控 fetch 范围，不构成真实 API、PostgreSQL、浏览器 E2E、部署或独立 QA 证据。没有新产品 A 回归；未更改冻结 oracle、API/contract/generated、lock、路由、AppShell 或共享配置。

### 门禁与后续

- 本轮只完成 F-I/A / Task0-C 的本地消费与检查证据，不是最终 C 冻结或模块 QA 准入。
- F-I/B 与最终 C 仍等待 JOYHO-119 的独立 PASS，以及签字的 exact/runtime/manifest/consumer composition 字节。全量本地通过和 fixture 通过均不能替代该组合门。
- 旧四次 FAIL、`STOP_AUTOMATIC_REWORK`、历史未知值及平台首错继续保留；本轮没有重做 G1–G4、collector 或 I3 observer，也没有访问真实服务。
- 代码和配置差异为零；新增内容仅位于 `docs/delivery/fe39-c/parallel-wave-a/`。待提交 revision/tree 由该包的 issue 交接记录绑定。

\n