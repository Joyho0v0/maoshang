## 一次原作者补证包：生产零改动

本文件由 Leader 显式激活时生效。它仅执行已签 L1 `b1df25738fe55ce62d8fdd527cf7b4f33c093c1a` 的 `README.md`、`i1-bridge-plan.md`、`evidence-remedy.md` 三份决定，目录为 `docs/architecture/fe39-c-recovery-r2-design/stop-review/fourth-fail/candidate-intake-disposition/`。其中精确 E1～E6 表、26 组阶段导航和完整 I1 字段/计数表均为验收输入，不可只按评论摘要执行。

## 身份、接入与保护

| 输入 | exact |
| --- | --- |
| 旧生产 / 第四轮 Review | `33fd507f586cabad37b359a9b24e4467d825ff14` / `0ff857570637ca0336db6bb92d422bbed4c22295` |
| 原 RED / 新实现 | `50655e83b94d7afb81858006fd65232c6bb40666` / `682db1b216fb5438e0b01580690070f57bc8a928` |
| 候选 final / parent / tree | `6ffed7e8b54beead16e0441b2bff536a7c4e4303` / `8cb1abf28eebffc4adc42039f4027d3c629235de` / `e9e3577b37e02e0ec6f38a6110fb56bdb52e6221` |
| 已签增量 / 本次裁定 | `692c81c95b3dcd12aea2f3f04cc4904444b7f40e` / `b1df25738fe55ce62d8fdd527cf7b4f33c093c1a` |

Leader 已在支持路径 `/media/dongli911/Software2/ZhuYunhao/maoshang-exact-b06da0b` 核所有 exact 可读，`refs/heads/agent/web/joyho-114` 为 6ffe，且 6ffe 的 apps/web 与 682 原字节一致。原作者仍使用自己的 gitdir/worktree、强制 branch/start 和用户修改边界；不切换旧提交、不 reset/rebase/amend、不修改共享 ref。接入不符或新用户 diff 冲突就停，不从设计分支补旧应用树。

**允许写集仅两处**：`apps/web/src/core/session-runtime.test.ts` 只追加新 D1～D4 测试块及所需局部测试 helper；`docs/delivery/fe39-c/stop-reentry/implementation/fourth-fail-reentry/candidate-intake-remedy/**` 只新增。旧测试断言、所有生产实现（含 runtime/cache）、其他测试/oracle、types/client/validator/adapter、页面、根配置/package/lock、冻结制品、原证据和原更正文件均不可修改。本次不再授权原六 core 写集。新工具/采集辅助如确需变更只能置于新证据根，须绑定版本且不得弱化原采集义务。

## I1：相同新增测试桥接

先完成实际工具链/资源/采集预检，提交新增测试取得身份，再从 33fd 和 682 各自精确 tree 导出任务自有的两个非共享诊断副本（含必需 workspace 契约/配置），叠加**相同字节、同 fixture/时钟/目标断言**的新测试 overlay。不要替换整个旧测试文件或覆盖当前强制分支生产。完整清单绑定每份生产/配置/锁摘要、新测试块/collector 摘要和真实 cwd；不能仅用旧 Git HEAD 代表导出副本。

每条保存请求前、status/replay dispatch 和 settle 的完整独立深复制 PendingCommand：id、idempotencyKey、sessionEpoch、operationId、apiVersion、method、href、canonicalBody、etag、createdAt、recoveryDeadline、recoveryAttempts、requestId、status、state、problem；区分 absent/undefined。另保存实际请求 method/href/operation/API version/key/body canonical bytes+digest/ETag，按 operation/href 分类 status/hydration/其他 GET 与初始/replay POST。每 HTTP requestId 不强制等于命令字段。先收全 trace/snapshot，再做可能首个失败的断言，逐义务注明实际检查结果。

| 新签名 | 输入 / 目标 | 请求与身份验收 |
| --- | --- | --- |
| F4-I1-D1 | now99/deadline100；status 在101以真实 ApiProblemError503拒绝；目标 expiry | 初始 POST1/status GET1；恢复 POST0、hydration0、其他 GET0；不可变身份和原期限不变，attempt不领取 |
| F4-I1-D2 | IN_PROGRESS 后 sleep 在101拒绝；目标 expiry | 同 D1，sleep 后新请求0 |
| F4-I1-D3 | RECOVERY_REQUIRED；99派 replay POST，101 fulfilled201；目标 expiry，无新 success | 初始 POST1+replay POST1/status GET1，其后 POST/GET/hydration0；replay原意图字节匹配；attempt只允许原领取0→1，无新窗口 |
| F4-I1-D4 | 同 D3，fulfilled202；目标 expiry，无 querying-status | 同 D3 |

完整快照不等于所有字段前后全等：D1～D4 分开校验不可变身份与精确允许的 state/problem/attempt 转换。D5/D6 保留原 RED 50655e8 / GREEN 682 的完整终态快照全等证据，不重写、不重复计 A1-02/03。旧 D1 的 status503→expiry 异常断言变化永久保留，新增同断言证明不能追认历史第一关。

两个诊断 cwd 各运行一次相同测试，由真实 collector 包裹：

```bash
npm --prefix apps/web test -- src/core/session-runtime.test.ts --maxWorkers=1 --no-file-parallelism -t 'F4-I1-D[1-4]'
```

RED 须为四个可解释目标行为失败，GREEN 须四条全部义务通过；filtered skips 独立记录。再对候选新增测试后的 session-runtime.test.ts 做一次不筛选 focused 检查。复用原 77/345 与其余工程证据的原有效范围；不重跑完整 Web/typecheck/lint，也不冒新 345。新测试不符即停，不改生产或反复调整断言。

## I2：原作者追加精确 E1～E6

按已签 evidence-remedy.md 的原 path、JSON pointer/行、revision、bytes/SHA/blob、正确平台 run/角色/seq/UTC 与未知边界逐项追加；原文件保持原字节。

- E1 原 intake-completion/run-map 的 `01a256b5-08e5-7641-b7be-91f9860dbd64` 是 Leader；正确封存作者 run 为 `01a256bb-82bc-737e-914e-990e3a7da09c`。新旧误写 `01a256b5-64c8-7dd0-9ead-972efb20333` 另列新错，不能当作原 UUID。保留自测 run `01a2569f-4b7b-7ee3-900e-4eecc04192d4` 的有效映射。
- E2 static-verification 的 sourceForPlatformFacts 更正同上；保 seq49/50/55/56 已有36/36核合事实，未暴露 child exit/cwd/资源保持未知。
- E3 R1 seq128/129 的 `01a255cd-8a28-79ed-a244-2d513d1beb0c` 是作者，8FAIL/3 contract PASS，不写成 Review run。
- E4 原 A run `01a25634-14aa-71fc-bfdc-220b53c1c2dd` seq124/128：session4行为FAIL/cache4 harness错误/v2 recovery1FAIL，原输出截断边界保留，不并成9条行为RED。
- E5 同 A seq186/188：4files62PASS / 46files330PASS 为作者证据，不是 Reviewer，未暴露数字exit保持未知。
- E6 同 A seq190/201/203/205 对应 typecheck/更正lint/build/boundary47 的各自范围，消息UTC不冒 child 时间/资源；文件清单不冒模块图。

## I3：一次真实模块图及同产物 boundary

复用原 observer `docs/delivery/fe39-c/r2-production-observer.config.mts`，SHA256 `5d61c0726d97e19b79eb48608ccc0416d838e047003264f55288eaedce61f0c1`。仅对冻结候选生产字节做一次 observer build，在任务自有候选副本 apps/web cwd 执行；TASK_EVIDENCE_DIR 为任务自有绝对目录：

```bash
env NODE_OPTIONS=--max-old-space-size=3072 VITE_STAGE9_MODE=api \
 F_R2_MODULES_OUT="$TASK_EVIDENCE_DIR/production-modules-observed.json" \
 npm exec -- vite build --config ../../docs/delivery/fe39-c/r2-production-observer.config.mts \
 --outDir .candidate-intake-observer-dist
```

然后该副本根执行：

```bash
node apps/web/scripts/verify-production-boundary.mjs apps/web/.candidate-intake-observer-dist
```

绑定实际 chunk.modules（含 static/dynamic、renderedLength/exports/imports）、源码/overlay/collector/observer/baseVite/package/lock/环境和产物摘要。排除 candidate/runtime/review/fixture/Stage9 review adapter fixtures，保 formal/v2 client/document、v1 openapi?raw 及旧支持路径；stage9-contract.ts 的921B mutation拒绝列表允许存在，不扩大例外。47文件r3摘要及旧 boundary 只按原范围复用；新 observer 结果不冒18:57原 build。临时 dist 不提交。

## I4：阶段账本与历史缺失

沿裁定 evidence/current-run-phases.json 的26组导航核原作者 run `01a256f0-44bf-771d-ae9d-03ca27ed5e43` 的52条认证消息选段，明示不是完整run。逐列早期153/154、167/168、169/170缺ajv的1FAIL/76PASS、180/181安装、182/183恢复77、186/187 c488提交、188～203早期采集、206～211文件摘要及删除、232～235 final682与focused、245～258最终r2/r3、265/266删18路径。区分未提交工作树、c488、682；依赖失败不是产品RED。每阶段给原证据/摘要/字段/真实结果和未知项。

静态找到的早期 typecheck/lint/boundary/文件清单同摘要现存字节可核作等价来源，注明来源位置和摘要；不称恢复原路径、不套用后次时间/资源。其他缺 raw 标 MISSING_ORIGINAL_BYTES，缺 exit/cwd/资源保未知。禁止重跑制造历史日志或以 Reviewer 记录代原作者事实。I4 完整说明缺失影响可供未来决定，历史采集/删除偏离不会消失。

## 资源、交付与停止

Node22.22.3/npm11.6.2、默认stack、单worker、实际CPU≤2、进程组RSS≤4GiB、free≥10GiB、heavy checks串行、heap3072MiB。仅自有锁定工具/依赖；若需局部安装按锁在任务根操作，原失败/安装/恢复阶段独立归档，不改package/lock，不安装共享服务。

先证明 UTC/argv/cwd/exit/signal/cases/skips/raw/CPU/RSS/sourceRevision+所有输入摘要的真实采集可用；每项绑定原字节，未取得结果记未知。任一输入漂移、断言需改变、额外失败、采集缺项或资源超界，保结果停止回 Leader，不自动修生产/改预期/再试下一轮。范围内已完成的独立证据可保留，不阻119独立线。

交新测试提交、最终 final/parent/tree、每项内容 mode/bytes/SHA/blob 与覆盖索引、完整原日志/结构化结果/trace/snapshot、四差异验收表、保护面零diff、附件包 exact bytes/SHA。新目录内采集按阶段先保留再索引，不能清理已入账日志。候选只回 Leader，工作完成用 in_review --no-start；作者不自行派 Review/QA/B。本包不批准第五轮 Review、生产修复、真实 API/PG/browser/E2E、迁移/部署/初始化或业务验收。CLI使用MULTICA_CLI_PATH，保已有NO_PROXY/no_proxy仅进程追加api.multica.ai，GODEBUG=tlsmlkem=0；71旧Q/R保护。
