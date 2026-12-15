## E1～E6：本包追加历史勘误

以下只更正来源归属和证据边界；不重写旧 metadata/raw，不把历史缺值补成数字，不把本作者自测冒称 Reviewer/Leader/QA 结果。

| 编号 | 历史位置 | 准确更正 | 保留边界 |
| --- | --- | --- | --- |
| E1 | 封存准入的 run 映射 | 本次封存补齐的作者实际 run 是 `01a256bb-82bc-737e-914e-990e3a7da09c`；`01a256b5-64c8-7dd0-9ead-972efb20333`（Leader 复核上下文中的 `01a256b5`）不是作者封存 run。 | 原 metadata 字节保持不变；本包只追加更正。 |
| E2 | `implementation/intake-completion/run-map.json` 及静态核验叙述 | 新的准确说明把作者 run、Leader 接收/核验 run、Review run 分列，不再把平台接收者写成原作者执行者。 | 旧 intake-completion 文件不覆盖、不回写。 |
| E3 | 作者 self-test 运行映射 | `01a2569f-4b7b-7ee3-900e-4eecc04192d4` 的作者 self-test 映射继续有效；本包的 F4 RED/GREEN 是新提交和新 label，不借用该旧 run 的阶段身份。 | 不倒填旧 run 的新命令或资源。 |
| E4 | R1 seq128/129 | seq128/129 属于 R1 作者 run 的新增记录，不是独立 Review 的重新执行，也不是本包新运行。 | 原序列和原统计身份保留；本包不冒称 Reviewer 重跑。 |
| E5 | A 阶段历史序列 | A seq124/128 与 seq186/188/190/201/203/205 按各自原 source、coverage 和 unknown 边界保留；不得统一改写成当前包的成功或失败。 | 历史过程缺口继续是未知，不补造 exit/cwd/resource。 |
| E6 | 更早静态序列 | seq49/50/55/56 的静态输出可取得；“可取得”不等于存在未记录的 numeric exit、cwd、CPU/RSS 或请求统计，缺失字段仍保持未知。 | 原 10 条命令和 36 项索引不重写；本包只追加来源说明。 |

原封存件 `run-map.json`、`package-index.json`、旧 command ledger 和旧 evidence 仍可独立认证。本包的 `command-ledger.json` 只记录 `33fd` 起点之后本次可核查的阶段，最终索引在内容提交后绑定，不自引用。
