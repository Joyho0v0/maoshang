## F-I/A 实现交付摘要

### 身份与范围

- issue：JOYHO-114 / `01a25590-4ed6-7299-ab66-ed055e6de2c7`
- A 起点：`9c41b0f6d279a3c0a4c2b0f47e7f4ebc91f706fb`
- 实现提交：`1767689ca5320a50a1baf5c515c87614f8ad8e72`
- 实现 tree：`f61f194e7715447f6a03cc4b4f45429075fe7e10`
- F-D 设计输入：`a9b4c1986579625d3f3cb642c4f11ddf4c732a33`
- 允许修改范围：`apps/web/src/core/session-runtime.ts`、对应 runtime 回归测试、`apps/web/src/core/stage9-cache.ts`、对应 cache 回归测试，以及本目录下的 R2 observer/证据/账本。
- 未修改 generated、package/lock、全局页面/路由、旧 Review/oracle 或后端/部署文件。

### A1 / status unknown snapshot

状态读取与校验异常现在保留完整 pending identity 和 epoch，并落到 `in-flight/result-unknown`；后续合法 status 可继续恢复。v2 candidate 404 不触发自动 replay，v1 既有 `COMMAND_NOT_FOUND` 兼容语义保留；合法 terminal failure 与 hydration 成功语义没有被改成 retry。

### A2 / actual cache and Files bridge

新增真实 QueryClient cache 扫描与精确 invalidation：36 个 mutation 的 catalog effects 覆盖 21 个 family；source/task related key 隔离、known/unknown/redacted task dependency 分流及 scope/authz/epoch 门禁均有测试。Files authorization 使用真实 `AbortSignal`、同步 intent barrier 和 late-response 检查，再对实际 query 做 cancel/invalidate，不清空 query data。

### A3 / correction and evidence

勘误、命令账本、delivery index 和 production module observer 均在 `docs/delivery/fe39-c/r2-*`。observer 的 manifest 记录最终 Rollup modules、imports、dynamic imports、exports 和 rendered lengths；它不是生产配置变更，也不代表 B 的消费绑定。

### 验证结论

在 Node `v22.22.3` / npm `11.6.2`、单 worker 下，定向套件 4 files / 62 tests、Web 全量 46 files / 330 tests 通过；typecheck、lint、`VITE_STAGE9_MODE=api` production build 和 production boundary 通过。完整 API/PG/browser/E2E、独立 QA、B、部署与业务验收仍 NOT VERIFIED；本 issue 交回 Leader 接收后独立复审。
