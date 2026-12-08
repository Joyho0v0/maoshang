## 历史勘误追加

本文件只追加勘误，不覆盖 `docs/delivery/fe39-c/r2-*`、旧 Review 或历史日志；下列事实来自领域复核 `d1ca1cfa16b7a8c124a94223f4782eccb28c4cad` 的 evidence-plan。未知的历史 UTC、cwd、numeric exit、skip、CPU/RSS 和 raw bytes 不由本次预检倒填。

| 原位置/来源 | 追加事实与边界 |
| --- | --- |
| `stage9-consumption.md` 输入栏 | `5b1795350ce68169d0df8618376cd12b86e126a` 少一个 `c`；正确 Git revision 是 `5b179c5350ce68169d0df8618376cd12b86e126a`，旧 bundle SHA256 另列；Git revision/tree/blob 不称 SHA256。 |
| `stage9-l1-r1.md` source SHA256 | 40 字符值是 Git revision，不是 SHA256；文件/包摘要必须是对应 bytes 的 64 位十六进制 SHA256。 |
| 首次作者 seq338–339 | import 失败/0 行为，不能当有效功能 RED；原工具未暴露的时间、cwd、exit 保持未知。 |
| 首次作者 seq383→384 | 是规范化数组预期顺序调整，不追认为修复实现的 RED→GREEN；原工具/断言变更事实保留。 |
| R1 run `01a255cd-8a28-79ed-a244-2d513d1beb0c` seq128–129 | 是该 run 实际新增行为 RED：8 FAIL + 3 contract PASS；不是“历史、非本次执行”，也不是本 stop-reentry 新执行；未暴露的 numeric exit 等保持未知。 |
| 同 R1 seq174–223 | CSRF/header/pending 输入错误与修正后合法响应仍 validator 栈溢出分开记录，不能把前者解释为全部失败来源。 |
| 同 R1 seq232 | 删除四个 API 失败场景并转 fixture/network=0；fixture 证据不能证明 generated 响应校验或真实恢复。 |
| TaskComment 成功样本 | `resultHref:null` 不符合冻结成功 schema，不能用该 fixture 样本证明真实 API 合法成功；不改 oracle 迁就样本。 |
| 本次作者预检首次 Vitest | `127` 是缺少自有 `vitest` 的环境前置失败，不是产品失败；raw/metadata 保留。 |
| 本次作者预检第二次 Vitest | `1 file / 12 cases / 11 pass / 1 fail`，失败是 root `ajv/dist/2020.js` 解析缺口；root lock 依赖准备后以新 label 重跑，不覆盖原日志。 |
| 本次作者预检最终 Vitest | `1 file / 12 cases / 12 pass / 0 fail / 0 skip / 0 todo` 是本次采集兼容证据，不是七项整改、完整 Web 或 B PASS。 |

本次新采集命令的 UTC、真实 argv/cwd/exit、source/tree、输入摘要、raw、CPU/RSS 均由 `capture.py` metadata 和 raw 文件绑定；旧历史 Reviewer/作者身份不转换为本次作者执行。
