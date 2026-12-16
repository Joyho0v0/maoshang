## 追加历史勘误

本文件只追加本棒勘误，不覆盖 `preflight-report.md`、`r2-corrections.md` 或原 Review/oracle。旧记录的缺值继续保持未知；本棒新证据不倒填旧命令。

| 历史位置 | 更正 | 证据边界 |
| --- | --- | --- |
| `stage9-consumption.md` 输入绑定 | `5b179c5350ce68169d0df8618376cd12b86e126a` 是 Git revision；旧 bundle SHA256 必须单列为 64 hex，不把 Git SHA/tree/blob 当 SHA256。 | 旧文字保留，新增身份不改旧附件字节。
| `stage9-l1-r1.md` source SHA256 | 40 位值是 Git revision；文件/包 SHA256 使用对应 bytes 的 64 hex。 | 未暴露的旧 bytes/UTC 不补造。
| 首次作者 seq338–339 | import failure/0 行为是 harness/import 失败，不是有效功能 RED。 | 原始日志与原状态保留。
| 首次 seq383→384 | 是规范化数组预期顺序的断言调整事实，不追认为实现 RED→GREEN。 | 不改旧 oracle。
| R1 run `01a255cd-8a28-79ed-a244-2d513d1beb0c` seq128–129 | 是该 Review run 实际新增的 8 FAIL + 3 contract PASS；不是“历史、非本次执行”，也不是本棒新执行。 | 本棒不冒称 Reviewer 重跑。
| 同 R1 seq174–223 | CSRF/header/pending 输入错误与修正后合法响应的 validator 栈溢出分开归因。 | 不把两类故障合并为一个功能结论。
| 同 R1 seq232 | 四个 API failure 场景被移除、final 转 fixture/network=0；fixture 证据不能证明真实 generated response validation/recovery。 | 本棒只使用自有 exact 测试与采集。
| TaskComment `resultHref:null` | 该样本不符合冻结成功 schema，不能据此声称真实 API 合法成功。 | 不修改冻结 schema/validator。
| 当前作者新 RED | `red-focused` 的 7 failures 是本棒状态/缓存行为反例：4 runtime、3 cache；没有把 import/harness 错误混入计数。 | raw 与 JSON 统计均保留。
| 本棒绿色 | `focused-final` sourceRevision 为 `756b46bf6679629e024834936faa94985f84a07f`，4 files/70 cases 全通过；Web full 为 46/338 全通过。 | 仅证明作者自测，不替代独立签字。
| production modules | manifest 是 observer build 的实际 Rollup `chunk.modules` 清单，不按文件名猜测；临时 dist 仅用于 boundary 后删除。 | 不代表 B 消费绑定或真实部署。
