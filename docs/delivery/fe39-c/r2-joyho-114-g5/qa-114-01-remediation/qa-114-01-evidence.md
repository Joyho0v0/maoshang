## QA-114-01 定向整改交付证据

### 候选与签字输入

- 代码候选：`79d5b04b2b1e488343483c51e1b097417a96aa94`，parent `251586786cb072a578f7a4dbfa0844371a312bd7`，tree `b027708c6483d7dd73184c83193e5808be75ae28`。
- 基线验证副本：`17d66394a1ed13c4ddf6f0973922a2a4986bf55f` 加受审测试 overlay；初始组合 tree `87746a9f61d41eba1ce0b5a0041f67b198988791`，叠加本次实现后的组合 tree `6e1298b8614849153c4a078a34279f577041befa`。
- 派生客户端来源：签字候选 `eedd7cf90d315eb938f0b1668f8da6b628aff3d4`，tree `78e76c82ac3415d26847ae5898de884d05177152`；外部后端审查 commit `c8d6200a26eb58b984609689a6fc7199ed254bab` 结果为 PASS。消费清单保留 manifest 原状态 `PENDING_INDEPENDENT_REVIEW`。
- 精确消费字节、blob、SHA-256、既有 24 项与新增 3 项的组合记录在 `r3-consumer-composition.json`。27 项前端摘要为 `65a5ab6e8095ac05fc43980166099ae96cc74ac3d57846617cbfa2738995bba5`；已逐项重算并核对 worktree blob。
- 后端 buildId：旧 `sha256:219e405135b0cc27be4a2b0dd12834f330815fc6e7853453271a86505e05b82b`，新 `69683097fa513d7fd394037db55a90f9d44bcb2f3df007c6c7cd3875a0e15a9e`。后端组合 ID：旧 `sha256:25170c6adfb5ae1b6394251d06d1c13d375ee6518d58a23262b0ed1e450d2fd1`，新 `sha256:496cfaa26f2cfb2d51d2423dc31d27e374bde9529265bb1ca183de5fe2b4689e`。

### 变更范围与行为

- `stage9-review-adapter.ts` 将仅 dev/test 的 adapter 绑定到签字派生 `client.mjs`；旧 validator、runtime-document、fixture 和正式 2.1.1/v1 路径保持原样。
- 加入签字派生 `client.ts`、`client.mjs`、`manifest.json` 的原字节，并扩充 adapter 定向用例。
- DocumentVersion 与 TaskComment 同步创建 201、Delivery 同步创建 200 均验证单次 POST 且不发 status GET。Version 仅允许精确版本 GET，403 保留回执；Comment 仅接受回执。Location 不匹配的创建回执被拒绝。既有 202、超时、502/503 同 key 恢复、请求身份/ETag/epoch/operation、写后读及请求计数断言纳入回归。
- 回滚方式：撤下 adapter 的派生客户端绑定，并停用受影响候选消费。

### 实际验证

- 在双锁离线私有验证副本（Node `v22.22.3`、npm `11.6.2`）执行：`npm --prefix apps/web test -- src/core/stage9-review-adapter.test.ts --maxWorkers=1 --no-file-parallelism`，通过，`667/667`。
- 本次新增行为的 5 个定向用例通过，`5/5`。
- `npm --prefix apps/web run typecheck`：通过。
- `npm --prefix apps/web run lint`：通过。
- 使用既有 production observer 配置执行 API 模式 Vite production build（`VITE_STAGE9_MODE=api`，`NODE_OPTIONS=--max-old-space-size=3072`），构建通过；`node scripts/verify-production-boundary.mjs .qa11401-observer-dist` 通过，检查 47 个 bundle 文件。
- 对实际 Rollup module report 执行 `evidence/verify-production-modules.mjs`：PASS，390 modules / 44 chunks。Stage9 review adapter、fixture adapter、签字派生客户端、legacy review candidate、签字 validation sidecar 五类均为 0；正式 `web-v1-client.ts`、`audit-api.ts`、`domain-api.ts`、`v2-runtime-adapter.ts` 均在产物图内。摘要和 observer report SHA-256 见组合 JSON。
- 复用原 G5-01/02 与 QA 25 项签字，未重跑未受影响范围。生产边界验证未将候选消费链纳入产物图。

### 交接状态

交原前端 L1 对本次 exact 候选定向复审；通过后交原 QA 仅复测受影响路径。两项尚未完成。F-I/B、真实服务、数据库与部署仍属后续工作，不在本次通过声明内。
