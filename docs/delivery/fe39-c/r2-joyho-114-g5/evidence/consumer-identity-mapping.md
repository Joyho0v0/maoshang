## G-D → F-D 消费身份映射

2026-12-08，Leader 接收 JOYHO-117 G-D 后的交接映射。后端设计 exact `8ec2bfb438858121f3d4577d9454687c3e98bed3`；前端设计 exact `a9b4c1986579625d3f3cb642c4f11ddf4c732a33`。本文件只映射现有契约，不修改两域设计，不代表实际制品或独立评审通过。

## 取得与绑定

F-I/A 的状态归因、03、05不依赖本映射对应的实际制品，可由原前端包继续。F-I/B 必须取得 G-I 作者 final F、后端独立评审提交 R、R 中的 `backend-review.json` 与 `consumer-composition.json`，以及 F 原字节；由 Leader 交接，不能用 L2 诊断或预期 SHA 代替。

| 前端消费要求 | 后端来源及补充来源 |
| --- | --- |
| candidate sourceRevision | producer manifest `input.sourceRevision`，固定应用 A=`9c41b0f6d279a3c0a4c2b0f47e7f4ebc91f706fb` |
| candidate manifest / bundle / 21项 | producer manifest `legacy.manifest`、`legacy.bundleSha256`、`legacy.bundleFiles`；PASS composition `content.legacyCandidate` 交叉绑定 |
| sidecar artifactRevision / artifactTree | PASS composition `content.validationSidecar.artifactRevision=F`；tree 从真实 F 对象或认证外层交付索引核验，不能从目录名推断 |
| generator / document / manifest 身份 | producer manifest `generator.file`、`output.runtimeDocument` 与 PASS composition 的 manifest/runtimeDocument FileIdentity；所有 bytes/SHA 对原字节重算 |
| sidecar.input 工具及锁 | producer manifest `input`、`tools`；A 输入、代码 G、作者 F 分别记录 |
| sidecar.review | 独立 R、原交付 issue/comment、`backend-review.json`；subject 必须是 F 且 manifest/document/buildId 一致；Reviewer role/UUID 来自真实独立签字记录 |
| equivalenceEvidence | producer manifest 六份 `evidence.*`、inputIndex、gateLedger；从 F 取得并核摘要，不能复制 L2 结果 |
| 后端 build / composition 身份 | 按 G-D 规范独立重算 `build.id` 和 R 的 `compositionId`，保留其字段名及算法 |
| 前端 consumerFiles / checks | F-I 原作者的真实功能提交、文件和命令证据；前端独立签字另列 |

## 三种摘要保持分列

1. 旧 `legacy.bundleSha256`：原 manifest 顺序，19 candidate + 2 design，每行 `sha256 + 两空格 + path`，最终 LF；不重排，不覆盖。
2. 后端 `build.id` / `compositionId`：G-D 定义的 canonical JSON 算法，分别绑定生成输入和新旧组合 content，使用 `sha256:` 前缀。
3. 前端 `compositionSha256`：F-D 定义的内容文件摘要，将旧21项加实际 sidecar manifest/generator/document 按路径升序拼接，每行带最终 LF；只算规定文件，不将自身、审核或日志加入。它不能冒充后端 compositionId 或旧 bundleId。

三者算法、范围和字段不同，全部按各自契约保留；不能仅复制同一个摘要到不同字段。后端 manifest 的 `review.state` 固定待独立评审，后端通过后也不回写；前端以 R 的外部 PASS 和 subject F 完整绑定判定可接线。

## 拒收与范围

缺 F/R、缺字节、digest 不符、pending 冒 PASS、subject 错误、未知字段映射或保护面变化时，停止 F-I/B 接线并回 Leader/领域 L1；不阻塞独立的 F-I/A。绑定检查发生在构建与交付链，无新增浏览器网络请求或 wire API。后端生成兼容 PASS、前端恢复 PASS、独立 QA、真实 API/PG/browser/E2E、部署和业务验收分别记录。当前 C 不冻结、QA 不开放，01/03/05 OPEN，02/04/06 CLOSED 复用。
