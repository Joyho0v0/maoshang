## JOYHO-114：第四次 FAIL 后一次有界整改报告

本报告只描述本包作者自测和证据封存，不代表独立实现评审、QA、后端签字、B 消费绑定或业务验收。候选起点为 `33fd507f586cabad37b359a9b24e4467d825ff14`，本包最终内容提交为 `682db1b216fb5438e0b01580690070f57bc8a928`，其树为 `26ac1dc91f9ac58fc61586d1cd77208868b97553`。原起点祖先保留；仅改动四个授权 core 文件，`v2-session-runtime.test.ts` 和 `stage9-l1-r1.test.ts` 仅作为未修改影响回归输入。

### 第一关：先 RED，生产实现保持原字节

测试输入先在 `50655e83b94d7afb81858006fd65232c6bb40666` 提交。该提交只新增 `session-runtime.test.ts` 的 F4-D1～D6 反例，runtime/cache 生产实现与 `33fd507` 相同。既有采集器第一次使用了相对 Vitest JSON 输出路径，产生 `f4-red-focused` 的 collection error；该结果不计入门禁，也未被覆盖。随后用绝对输出路径以新 label `f4-red-focused-r2` 重采集，collectionErrors 为空，结果为 1 file / 44 cases / 0 passed / 6 failed / 38 skipped-or-pending，exit 1。

| 签名 | 真实反例与观察 | 请求/快照约束 |
| --- | --- | --- |
| F4-D1 | status read 在原 deadline `100` 后以 503 rejected；旧实现把命令留在 `in-flight/result-unknown`，而不是本地 expiry。 | 2 次请求，未追加请求。 |
| F4-D2 | IN_PROGRESS sleep 在 deadline 后 rejected；旧实现透传 sleep 错误并保留非终态。 | 1 次 status read，2 次总请求，未追加请求。 |
| F4-D3 | replay 已在 `99` dispatch，响应在 `101` 返回 201；旧实现接受 fulfilled response。 | 3 次请求，未追加 status/hydration。 |
| F4-D4 | 同一 replay 在 `101` 返回 202；旧实现接受并进入 querying-status。 | 3 次请求，未追加 status。 |
| F4-D5 | status read 的真实 `ApiProblemError` CNF 到达时，当前快照已是 trusted succeeded；旧实现领取 CNF attempt/state。 | 2 次请求，新增 POST 为 0；旧实现改变 snapshot。 |
| F4-D6 | 同上，但当前快照已是 trusted failed-stable；旧实现仍 replay POST 并可转 succeeded。 | 3 次请求；目标行为为 2 次、新增 POST 为 0。 |

所有反例固定 `now=99/100/101` 边界、原 `recoveryDeadline=100`、原 idempotency/body/operation；没有跳过 CSRF、延长窗口、替换 adapter 或使用 fixture。六条失败均是断言到达产品行为后的可解释失败，不计 harness/import 错误。

### 第二关：最小实现和 GREEN

`session-runtime.ts` 的 recovery catch 现在先保留当前 trusted succeeded/failed 快照，再检查原 deadline；过期统一写入 `RECOVERY_WINDOW_EXPIRED` stable failure。CNF 授权不再对 trusted terminal 命令领取 attempt。replay fulfilled response 在写 201/202 前再次执行当前身份、trusted terminal 和原 deadline 门禁，因此迟到响应不能产生新的 status/hydration 请求。

`stage9-cache.ts` 在原 Files port 内增加一次性 `takeCleanupErrors()` 出口。epoch、stale-register、handle-dispose、port-dispose、cancel 五类清理来源分别标记；每个 entry 先作废，clear/abort 任一失败仍继续另一个 entry，unsubscribe 失败也进入 port-dispose 诊断。诊断只包含来源、操作、panel 标识和错误类型，不复制 intent、token、下载 URL 或业务 snapshot；取走后再次读取为空，重复 dispose 不重复产生事件。cancel 的既有 `errors` 返回路径仍保留。

### 验证

| 命令 | 结果 | 采集结论 |
| --- | --- | --- |
| F4-D1～D6 focused | GREEN，6/6 | `f4-green-focused-r2`：4 files / 77 cases / 77 passed / 0 failed / 0 skipped，exit 0。 |
| Web full | PASS | `f4-web-full-r2`：46 files / 345 cases / 345 passed / 0 failed / 0 skipped，exit 0。新增 7 个测试相对于历史 338 项，不冒称历史结果。 |
| typecheck | PASS | Node 22.22.3、npm 11.6.2、3072 MiB heap，exit 0。 |
| lint | PASS | exit 0。 |
| production build | PASS | Node 22.22.3、3072 MiB heap，exit 0。 |
| production boundary | PASS | 当前 build 的 47 个 bundle 文件通过，exit 0。 |
| production modules | PASS | 当前 `apps/web/dist` 的 47 个文件逐项 bytes/SHA256 manifest，exit 0。 |

四个 core 文件的 GREEN、full、工程和 production 结果均由同一既有采集器记录 UTC、argv、cwd、exit/signal、sourceRevision/tree、输入 bytes/SHA/blob、raw、CPU/RSS。最终采集 `collectionErrors` 均为空；第一次相对路径采集错误单独保留，未作为有效 PASS/RED 结论。

### 保护面和未验证项

本包未修改 types、client/validator、adapter、generated/formal/v1/candidate、页面、路由、全局配置、package/lock、旧 Review/oracle、旧 preflight/r2/implementation evidence。没有真实 API、PG、browser/E2E、独立 QA、后端 signed artifacts、B consumption、迁移、部署、初始化、promotion 或业务验收授权；这些仍为 NOT VERIFIED。01/03/05 仍 OPEN，02/04/06 仅复用既有关闭结论；本包完成后状态应为 `in_review --no-start`，等待 Leader 封存核验和后续独立实现评审决定。
