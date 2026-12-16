## 有界编码整改交付报告

### 身份、起点与边界

- issue：JOYHO-114 / `01a25590-4ed6-7299-ab66-ed055e6de2c7`
- 唯一作者：专业 Web 前端开发工程师；本包未派 Reviewer、QA 或第二 runtime 作者。
- 强制分支：`agent/web/joyho-114`
- 本棒起点：`42d7d3496151c6e54a5b5e0a93a8d24093321c5d`，parent `f4ff3e6a8b1fccc22829494b6c4c7dfe1fa98a74`
- 应用语义基线：`a0835711f03fe06c026f1753b2f675e2b46c0d92`
- 反例输入提交：`e5179690745ce622e77b662218bb800c0be28ecd`
- 实现提交：`16d50d399208360f09945225b6e24cfc7302d466`
- 当前实现测试清理提交：`756b46bf6679629e024834936faa94985f84a07f`
- 以上测试与工程命令的 `sourceRevision/sourceTree` 绑定为 `756b46bf6679629e024834936faa94985f84a07f` / `28b8336da6ef25c64aae31eac876a7a2711df31a`；最终交付提交在本目录索引中记录。

仅修改了以下四个已授权源码/测试文件；六文件写集中的 `v2-session-runtime.test.ts` 与 `stage9-l1-r1.test.ts` 本棒未需改动，保持原字节：

```text
apps/web/src/core/session-runtime.ts
apps/web/src/core/session-runtime.test.ts
apps/web/src/core/stage9-cache.ts
apps/web/src/core/stage9-cache.test.ts
```

新增证据只在 `docs/delivery/fe39-c/stop-reentry/implementation/**`。未修改 types、client/validator、adapter、generated、candidate/formal/v1、package/lock、页面、全局配置、旧账本、旧 oracle、旧 Review/preflight/r2 文件。

### 七项 RED → GREEN

| 项目 | RED（新反例） | GREEN（交付行为） | 限制/边界 |
| --- | --- | --- | --- |
| A1-01 / P1 | `red-focused` 中 sleep 越过原 deadline 仍多发 status、terminal status 越界仍 hydration；均为真实行为失败。 | 每个恢复继续点、status await/parse、sleep 后、replay/CSRF 后和 hydration dispatch 前重新校验 epoch、当前命令、可信终态和原 deadline；过期不发新 GET/POST/补充 GET。 | `requestTimeoutMs` 仍是普通请求超时；恢复窗口不刷新。已在窗口内确认的成功保存为可信终态，后续 hydration 错误不降级共享状态。
| A1-02 / P1 | 两个同命令恢复乱序时，较早 status rejection 将较新的 succeeded 降为 `result-unknown`。 | 当前 store 身份、epoch 与 terminal state 门禁阻止旧 fulfilled/rejected/非终态回写覆盖 succeeded、FAILED 或 expiry；旧调用仍可抛自身错误。 | 未引入全局互斥、后台队列或 wire 变更。
| A1-03 / P1 | plain problem-shaped 404/CNF 触发了第二次 POST；该新反例与现有 positive 合计形成 RED。 | v1 CNF 补偿仅接受真实 `ApiProblemError` 实例，且同时满足 HTTP/problem 404、精确 `COMMAND_NOT_FOUND`、status-read、同命令/epoch、原 deadline、attempt=0；按原 body/key/ETag/operation 只领取一次。 | v2 candidate wire 404 仍不改变原 client gate；plain/duck/name 伪装、普通 404、过期、旧 epoch 不 replay。
| A2-01 / P2 | `completeTaskV2` 缺失 dependent IDs 时只失效主任务 detail；预期当前 scope 的 task detail 全部失效。 | 仅对含 `tasks:dependents` effect 的 operation：missing/unknown/redacted → 当前 scope/authz 全部 task detail；known empty → 仅主任务；known IDs → 主任务+依赖 ID。实际走 TanStack `QueryClient`，不 clear、GET 或跨 scope。
| A2-02 / P2 | 相同 sourceId 的 DOCUMENT/DELIVERY source-related keys 都被失效。 | 读取规范化 key 中 canonical `filters['filter[sourceType]']` 数组，输入 DOCUMENT 只命中含 DOCUMENT 的 query；单 DELIVERY 不命中，混合数组命中；family identity 仍隔离。
| A2-03 / P2 | epoch 3→4 后仅旧 apply 有机会取消，旧 Files handle 仍报告 current、未同步 abort/clear。 | Files port 必须接收 live epoch getter 与同步订阅；epoch 回调立即使旧 generation 失效、clear intent、abort；`isCurrent()` 同时检查 generation、live epoch、invalidated 与 signal。
| A3-01 / P2 | 本棒没有把历史缺值倒填；先前缺 UTC/argv/cwd/exit/resource 的旧记录仍按未知保留。 | 所有本棒新命令都经同一采集器，记录实际 UTC、argv/cwd/exit、source revision/tree、输入 bytes/SHA/blob、raw、CPU affinity/accounting、RSS samples/peak；逐条勘误追加在 `corrections.md`。
|  |  |  | 采集证据证明的是本作者执行链，不是独立 Review、后端制品签字或 QA。

`red-focused` 的真实结果为 4 files / 70 cases / 63 pass / 7 fail（4 runtime、3 cache），exit 1；失败均对应上述行为反例，没有把 harness/import 缺口计作产品失败。修复后 `focused-final` 为 4 / 70 / 70 / 0，exit 0。

### 真实验证

- Node `v22.22.3`、npm `11.6.2`；单 worker、CPU affinity `[0,1]`、进程组 RSS 观测上限 4 GiB；typecheck/build 使用 `--max-old-space-size=3072`。
- Web 全量：46 files / 338 cases / 338 passed / 0 failed / 0 skipped-or-pending / 0 todo，exit 0。
- Web typecheck：exit 0；lint：exit 0。
- `VITE_STAGE9_MODE=api` production build：exit 0；临时 `.implementation-dist` 已删除。
- production boundary：`apps/web/dist` exit 0；observer 临时 dist boundary exit 0。
- production module observer：复用已保护的 r2 observer 配置只读运行，manifest `137704` bytes，SHA256 `fa714f3ba6abfd828e8e42b9441c09256662808c27c37085a466e2c2564ebc00`，44 chunks / 390 module entries / 1 asset；manifest 位于 `evidence/final/production-modules-manifest.json`。

每个新命令的 capture JSON、raw log、统计 JSON（测试命令）和输入绑定见 `implementation/evidence/**`；命令、exit、资源和 raw SHA 见 `command-ledger.json`。既有 preflight 的 127、exit 1 与 12/12 正例不替代本棒 exact；旧 330 项也不替代本棒 338 项。

### 未验证与流程状态

本交付不宣称真实 API、PG、browser/E2E、独立 QA、后端制品签字、B 消费绑定、部署、迁移、初始化、promotion 或业务验收。`THIRD_CONSECUTIVE_FAIL / STOP_AUTOMATIC_REWORK` 历史、失败计数、B/C/T/W/QA HOLD 均保留；02/04/06 仅复用关闭证据，01/03/05 的独立签字仍 OPEN。候选交 Leader 核验，issue 置 `in_review --no-start`，不预批第四轮 Review。
