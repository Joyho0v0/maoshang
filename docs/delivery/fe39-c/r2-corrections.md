## F-I/A 勘误与边界

本次 A 包从应用 revision `9c41b0f6d279a3c0a4c2b0f47e7f4ebc91f706fb` 开始；实现提交为 `1767689ca5320a50a1baf5c515c87614f8ad8e72`，其 tree 为 `f61f194e7715447f6a03cc4b4f45429075fe7e10`。F-D 设计输入 `a9b4c1986579625d3f3cb642c4f11ddf4c732a33`、旧设计 `bc186` 及 L2 ADR 不被改写。

### 01/P1：status 读取与校验

`SessionRuntime.recoverPendingCommand` 现在区分 status-read、status-validate、replay、terminal 和 hydration 阶段。status 读取失败、状态校验失败、`500`、`403`、超时/范围类异常以及无效状态 payload 均只把 pending command 标记为 `in-flight/result-unknown`，保留 command id、operation、body、idempotency key、ETag、epoch、request id 和恢复截止时间；下一次取得合法 status 后可继续 hydration/receipt。v2 candidate `404` 不再隐式 replay；v1 的既有 `COMMAND_NOT_FOUND` 单次兼容路径保持不变。合法 `FAILED` 仍是 terminal，hydration 失败不回写成功前的身份快照。

### 03/P2：真实 QueryClient 与 Files 取消桥

`stage9-cache.ts` 增加了基于真实 TanStack `QueryClient` cache 的 effect 应用器。它按 candidate catalog 的 36 个 mutation 和 21 个 effect family 逐 key 匹配当前 scope/authz；`source:related`、`tasks:related` 保持独立 family identity，task detail 仅命中原资源或已知 dependent ids，unknown/redacted dependent ids 才退化到当前 scope 的 task details，不能清空缓存。Files authorization 通过进程内 panel port 同步清除 intent、abort `AbortController` 并使 late response 的 `isCurrent()` 失效；取消和 query invalidation 绑定同一 epoch/scope/authz/resource tuple。

### 05/P2：历史勘误与实际制品观察

旧 `stage9-consumption.md` 输入栏中的 `5b1795350ce68169d0df8618376cd12b86e126a` 少了一个 `c`；正确 Git revision 是 `5b179c5350ce68169d0df8618376cd12b86e126a`。旧 `stage9-l1-r1.md` 中标作 `SHA256` 的同一 40 字符值实际是 Git source revision，不是 SHA-256（SHA-256 应为 64 个十六进制字符）。旧报告及原 Review 证据保持原字节，本勘误只在本包账本中说明，不回写历史结论。

历史 R1 的行为 RED、修正后的 API 失败和早期缺模块/规范化预期问题继续保持其原作者或 Reviewer 身份；本包只把本次 A 的 RED→GREEN 另列。原作者历史记录中未暴露的 UTC、cwd、exit、skip、CPU/RSS 和 raw log 字节不从 Reviewer 结果倒填，新的命令账本对这类字段显式保留 `null` 和 `unknownReason`。

本包使用只位于 `docs/delivery/fe39-c/r2-*` 的 Vite observer 生成实际 production bundle module manifest；它读取 Rollup 最终 `chunk.modules`，不是按文件名猜测。manifest 的 bytes/SHA256 为 `137704` / `c859680ce1d724b1b3fbc40619dec024cf4fa141f62d7a79d079a13feb83e9a6`。最终标准 API build 仍由原 `apps/web/vite.config` 执行，observer 临时 dist 已删除。

本轮明确未做 B 消费绑定、真实 API/PG/browser/E2E、独立 QA、部署、初始化或业务验收；候选 wire/认证能力不因本地状态机和 cache 证据而被宣称已验证。
