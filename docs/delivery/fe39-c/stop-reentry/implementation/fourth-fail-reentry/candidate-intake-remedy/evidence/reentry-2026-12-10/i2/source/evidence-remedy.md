## I2：逐项追加更正要求

本表是原作者未来新增更正的验收要求，本架构师没有代其修改旧记录。每项必须带原 revision/path/bytes/SHA256/blob 和 JSON pointer 或 Markdown 行/表格定位，再带认证来源及正确事实；这些输入身份已列本目录 `evidence/input-binding.json`。旧文件、旧作者证据和四轮 Review 均保持原字节。

| 编号 | 原错误定位 / 正确事实 | 未来作者交付要求 |
| --- | --- | --- |
| E1 | `IMPL/intake-completion/run-map.json:/intakeCompletionRun/id` 原写 `01a256b5-08e5-7641-b7be-91f9860dbd64`；该 run 实为 Leader（17:30:35Z～17:40:09Z）。封存作者实际是 `01a256bb-82bc-737e-914e-990e3a7da09c`，17:37:40Z～17:46:33Z，completed/error=null。 | 逐项更正 id/agent/阶段归属，保 `/platformRun` 和 `/labelUse/mappedPlatformRunId` 对 `01a2569f-4b7b-7ee3-900e-4eecc04192d4` 的正确映射。额外定位 F4/corrections.md E1行：其中 `01a256b5-64c8-7dd0-9ead-972efb20333` 不等于真实原误写 UUID，须明确是本次新增错误，不把它包装成原历史字段。 |
| E2 | `IMPL/intake-completion/static-verification.json:/sourceForPlatformFacts` 同样将 Leader run 当 active intake作者。 | 追加真实作者run/agent/trigger/阶段；原静态 seq49/50/55/56 确实存在，36/36/mismatch0、33fd父树有效。来源为 0ff857 的 `evidence/seal-static-original-messages.json`、`inputs/leader-seal-review-intake.json`。消息未暴露 numeric child exit/显式cwd/资源，不补造。 |
| E3 | `IMPL/corrections.md` 中 R1 run `01a255cd-8a28-79ed-a244-2d513d1beb0c` seq128–129行错误称“Review run”。 | 明确这是原 R1作者，原 8FAIL+3contractPASS 保其来源，不是本包或Reviewer重跑；不能拿正确的self-test映射替代本项。 |
| E4 | 原A作者run `01a25634-14aa-71fc-bfdc-220b53c1c2dd`，seq124/128；认证源 `989777b:docs/reviews/fe39-fi-a/inputs/fia-author-evidence-extract.json.gz`。 | 分列session4个status snapshot断言、cache4个缺导出/is-not-function harness，以及v2恢复1失败的可见边界。output_truncated=true，不能重建遗漏细节、统称9个有效cache RED，或与后来7条有效RED混成同run。按seq定位，不写“A阶段保持未知”一句带过。 |
| E5 | 同原A seq186/188，同一认证源。 | seq186=4files/62PASS，seq188=46files/330PASS，均原作者；原工具结果未给numeric exit则保未知/原账本声明层级。不得以本轮345/338或Reviewer输出倒填。 |
| E6 | 同原A seq190/201/203/205，同一认证源。 | 分别typecheck/修正后lint/build/boundary47；逐seq标可见输出和范围。消息UTC不当start/end，未暴露numeric exit/资源留未知。旧真正observer与本轮47文件摘要分开。 |

本次 F4/corrections.md 的 E3～E6 编号分别放入 self-test/R1/A概述/静态seq，不能直接视为上述四项已关闭。新作者件需一一映射批准编号和本次旧行；本表不是新的编号替换。已完成的 revision≠SHA256、import0行为、预期排序、R1seq232删四API→fixture/network0、非法TaskComment null href 等继续复用，无需重复整改。

## I3：最小真实 production 模块证明

候选 `F4/evidence/engineering/f4-production-modules-r3.json:/argv` 是遍历 dist 并散列文件的 Node脚本，manifest仅含 `schemaVersion/source/fileCount/files`，没有 `chunks[].modules`。这是有效产物清单；不能据文件名推断模块排除。原真正 observer 的 sourceRevision 是 `756b46bf6679629e024834936faa94985f84a07f`，不能移植成682的新执行。

最小方案是复用只观察配置 `docs/delivery/fe39-c/r2-production-observer.config.mts`（SHA256 `5d61c0726d97e19b79eb48608ccc0416d838e047003264f55288eaedce61f0c1`），不改业务/Vite/package/lock。它通过 generateBundle 收集真实 `chunk.modules`、renderedLength、removedExports、imports/dynamicImports、assets；证明构建保留模块图，不声称真实浏览器加载。经Leader激活后，在冻结候选的自有 apps/web cwd、独立临时输出，用原 collector 包裹以下 child 命令，保存实际绝对输出路径：

```bash
env NODE_OPTIONS=--max-old-space-size=3072 VITE_STAGE9_MODE=api \
  F_R2_MODULES_OUT="$TASK_EVIDENCE_DIR/production-modules-observed.json" \
  npm exec -- vite build \
  --config ../../docs/delivery/fe39-c/r2-production-observer.config.mts \
  --outDir .candidate-intake-observer-dist
```

`TASK_EVIDENCE_DIR` 由未来作者设为自己的新授权证据目录绝对路径；这里未设置也未执行。采集输入包括collector、observer、完整冻结production源码清单、baseVite/package/lock/Node/npm和实际production env；保存真实raw/CPU/RSS及模块JSON/output bytes摘要。随后在项目根对该**同一 observer 产物**运行并采集：

```bash
node apps/web/scripts/verify-production-boundary.mjs apps/web/.candidate-intake-observer-dist
```

按原已签模块准则逐项检查：排除 `packages/contracts/openapi/v2/review/2.2.0-review/**` 的candidate运行时、review/fixture实现及 Stage9 review adapter/fixtures；保 formal v2 `client.mjs/document.json`、v1 `openapi.yaml?raw` 与既有消费路径；不能要求全部 `stage9-contract.ts` 消失。该模块允许的 921B mutation ID 拒绝列表及移除的candidate/read exports沿原边界保留；报告实际renderedLength/保留导出依据，差异则解释回Leader，不能自动扩大例外。模块集合与产物关联应覆盖静态和dynamic chunks，不只统计transformed总数。若observer产物与原普通build不同，分列其身份，不能把它说成18:57旧build的回溯观察。

只为当前候选补这一项observer和对应boundary，77/345/typecheck/lint/普通build的有效证据继续复用。若找到已经存在且输入/环境/产物均匹配的真实模块记录，可先核其适用性以避免新执行；现认证包r3不满足，不能预称已找到。不需真实browser/服务/部署，不能因缺模块清单安装新工具或改变基线。

## I4：完整过程导航与不可恢复边界

原run均为 `01a256f0-44bf-771d-ae9d-03ca27ed5e43`。随本目录保全的52条消息是**选段**，不是全run日志。未来作者需补原第一采集及其余阶段导航，不能把选段冒作完整审计。以下是本次已直接核实的遗漏和处置；本目录 `evidence/current-run-phases.json` 保存精确UTC、call_id、已暴露metadata及可字节核合的候选路径。

| 原seq | 可见事实 | 应追加的账本处理 |
| --- | --- | --- |
| 153/154 | 6PASS/38filter skip的早期直接运行 | 列为未提交实现/工作区阶段；不能冒称已含其修改的Git sourceRevision，未暴露数字exit/资源留空 |
| 167/168 | Files筛选3PASS/10skip | 同样保实际phase和filter边界，不计完整focused |
| 169/170 | 4files，1FAIL/76PASS；36身份用例因缺ajv/dist/2020.js失败 | 依赖/环境故障，非六行为RED、非新增产品FAIL；保原错误和数量，不改期望来“修复” |
| 180/181 | `npm ci --ignore-scripts`，输出added285/audited286及原警告 | 安装恢复单列，不把package输出当测试PASS；未采数字exit/CPU/RSS不能补造；不授权新npm audit fix或改锁 |
| 182/183 | 安装后4files/77PASS | 归早期实际工作区输入，后续最终同数值也不能冒为同一次运行 |
| 186/187，188/189，194/195 | 实现c488e63提交，早期focused和Web真实采集 | metadata分别声明c488e63/tree及真实UTC、exit/stat/raw摘要/资源；保其原身份。不是最终682执行 |
| 196/197，198/199，200/201，202/203 | c488e63的typecheck/lint/build/boundary | 已暴露metadata字段可以照录；原raw被删除不等于这些输出从未存在，也不等于原字节已经恢复 |
| 206/207，210/211 | 两次47产物摘要采集；seq210先删首manifest | 归文件清单/格式处理阶段，均不是实际模块观察。保两次metadata及删除事实，不虚构产品失败 |
| 232/233，234/235 | 最终实现682提交及其后直接focused | 与c488旧阶段分开；各阶段source/overlay具体以消息或最终Git可核事实记录 |
| 245～258 | 最终r2 focused/Web/工程和r3文件摘要 | 原最终归档继续有效，作为替代采集，与旧记录逐项关联，不擦去早期故障 |
| 257/258，265/266 | 最终r3前删除前一manifest；seq265删除18个早期raw/metadata/results路径 | 逐文件写删除来源与可恢复性；seq266没有可见输出，不能单凭空输出补exit0或声称删项均已恢复 |

metadata所载raw SHA/bytes可以用于查找自己的其他已归档同字节文件。例：早期typecheck/lint/boundary raw的摘要与最终r2对应raw相同，可在**独立核字节后**以“从最终r2取等价字节，匹配原metadata”的身份追加副本，不称从旧路径直接找回。其metadata归属仍为原seq/source/time；不可把r2的资源、时间反填早期运行。其他未找到raw、results或第一manifest列 `MISSING_ORIGINAL_BYTES`；已知摘要仍可保留，未知字段留空，明确不能重新独立解析的影响。不能重跑生成同名文件假装恢复。

I4可通过完整的append-only阶段导航、可取得认证消息/原metadata、可核替代字节和明确不可恢复项解除“账本遗漏”；它不会解除已经发生的raw留存偏离。原有效新采集足以维持自己的结果，永久历史缺口在候选风险说明中保留；若缺的是当前准入签名/身份必需的证据，则不能用缺失声明代替I1/I3证明，继续HOLD。

## 交付给 Leader 的有限验收清单

建议原作者仅交一个新追加包：同字节D1～D4桥接映射和完整观察、D5/D6旧证明复用指针、E1～E6准确更正、真实observer模块/该产物boundary、完整阶段账本/无法恢复项、所有新输入与raw内容摘要、精确final/parent/tree及保护面零diff。先内容提交再索引，不自引用；原26项索引和既有36项链保持，不重写。

四项须分别给满足性和剩余未知，不能用总PASS数合并关闭。收存、平台接收、实际开始和独立验收分层记录。当前不触发执行者，Leader如激活也仅此有限补证；生产修复、第五轮Review、QA/B和真实服务仍不在授权内。任一新行为失败/输入漂移/采集缺项立即停止回传，保四次FAIL及STOP门禁，不自动续轮。
