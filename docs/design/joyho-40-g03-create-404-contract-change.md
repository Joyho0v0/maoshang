# G03-C createTaskV2 404 独立契约草案

## 状态与范围

本任务仅制作 `2.2.1-review` 本地待审草案，不发布或晋升正式版本，不替换接受时的 `2.2.0-review`，不解除 LB-01 交付循环暂停。作者不是本草案的独立 Reviewer；后续由 Leader 路由首席系统/API语义 Review 与 FE 局部兼容复核，完成原接受流程后才可作为 R-B 输入。

唯一语义差异是 `POST /api/v2/tasks`（`createTaskV2`）响应表新增 `404 → #/components/responses/Problem404Mutation`。复用既有 Problem404/headers，不新增code/meta/DTO/permission/command-status union，不泛化其他create。隐藏目标仍为404 RESOURCE_NOT_FOUND、retryable=false；无成功ETag/Location。原业务快照、原ETag、command facts策略沿用首席S-01，业务实现只读。

## 输入与保护

- 只读业务 source `6726a6ee21daea8c52d2e39848a04a70725d086e` / tree `a6d2926e629d3f82549ed05537b3555eceaa16ca`。
- 首席 `200eeec6062345f4d4af45122d66bfee305450f7`、补记 `e3cac0e53bd425990a6602af3c48a87465e90542`；FE `fcb1412d21d64eb28a3e2d2010329083f867642f`；第三报告 `aec1f34e46a037acc6c98c146d85a23cf6184e25`；任务包 `10a3ad15f99626f1247b8814aecc8be2fb51a77b`。
- 旧候选 OpenAPI SHA `1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3` / bundle `a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67` 保留为历史。
- 只允许新增 `packages/contracts/openapi/v2/review/2.2.1-review/` 和本文；原候选全目录、formal/v1、历史候选、旧设计/报告/probe、API/Web/Worker、全部migration、package/lock及共享工具链只读。
- 落笔前已复查HEAD=aec1f34、全部本地refs无2.2.1-review、active runs无等价草案；未跨其他worktree/共享验证目录写入。Node22.22.3/npm11.6.2，本worktree fresh npm ci，不提交安装产物/AGENTS.md/.multica。

## 执行计划

采用既有source catalog + overlay +本目录generator，自行完成已授权契约制作，不分派下游。

- [x] 先用旧generated client、合法create request、真实candidate validator和合法404 Problem/headers取得目标RED，明确fetch已到达；不把请求/CSRF/装配错误当RED。
- [x] 在新目录复制继承source，catalog只加create专用404映射，局部builder生成所有产物/manifest；旧目录只读。
- [x] 结构化对比新旧OpenAPI/components/每个operation、catalog/headers/inventory、recovery union；除create404和列明版本/来源metadata全部相等。
- [x] 同一404变GREEN，其他未声明status、错误code/retryable/meta/header/成功定位泄漏仍拒绝；403/202/replay headers保留；201仅证明旧、新失败行为相同，正向验收未通过，见独立缺口。
- [x] fresh生成、exact validator/TS/runtime fixtures、OpenAPI lint、formal/v1 identity/breaking、完整lint、whitespace；不重跑未触及Web/业务/DB测试。
- [x] 提交精确revision/tree与新digest，只回Leader进入独立接受；LB-01第三次不通过与DB NOT VERIFIED不改变。

## 停止条件

需要变更非create404语义、DTO/permission/union、共享工具链/版本规则或目录owner冲突时，只停受影响项回Leader，不擅自扩围/改号。没有PG16/共享资源/部署授权，不读取凭证/探测端口，不创建PR/远端发布。

## 验证记录

本轮结论为 **DRAFT_DELIVERED / PENDING_INDEPENDENT_ACCEPTANCE**。create404 目标诊断、严格差异与生成检查通过；201 正向 client control 未通过，完整根 lint 仍有旧只读文件错误。两者不能写成全绿，不修改保护范围来消除它们。作者验证不能替代独立接受。

## 源与生成规则差异

相对原2.2.0-review，仅在新目录内作以下变更；未改写旧文件。

| 类别 | 新目录内处理 | 机器约束 |
| --- | --- | --- |
| catalog | candidateVersion=2.2.1-review；仅createTaskV2增加notFoundResponse=Problem404Mutation | builder拒绝其他operation或其他response值；exact diff核对完整catalog |
| OpenAPI | createTaskV2.responses.404引用既有Problem404Mutation；info.version与info.x-contract-status改为本地草案身份 | 整份parsed OpenAPI严格deepEqual，仅此3处allowlist；93 operations/54 additions |
| 继承source | overlay、base OpenAPI、legacy fixtures、generate.mjs原样复制 | 逐文件byte identity；原runtime validator也完全相同 |
| header/inventory | create404映射、既有Problem404字段语义和mutation拒绝header关联；candidate/source SHA身份刷新 | 原所有operations/mutation effects/其余字段deepEqual；未改变permission |
| fixtures/diagnostic | 增加g03确定性合法request/404/403/201/202样本与client诊断；其他fixture集合不变 | 原15正向/9负向保留；新20检查包含12非法响应拒绝及2项201旧、新错误等价检查 |
| approved-diff | 保留相对base2.1.1的继承增量，新增g03ChangeProposal，明确PENDING | 不代表独立批准；明确components/permissions/command union/other operations不变 |
| manifest | 新SHA/bundle、旧来源/只读revision、Stage8仅本地接受、独立接受PENDING、implementationCycle=PAUSED、knownBaselineGaps | 不晋升/替换旧候选，不声称runtime routes或部署可用 |
| 本目录验证工具 | 定向404 opt-in、metadata身份、strict diff、正确RED/GREEN、protected-identities生成及核验 | 不改共享工具链；generate.mjs及client运行时代码不变 |

新目录24个文件：`README.md`、`joyho-40-operations.json`、`joyho-40-components.yaml`、`openapi.2.1.1.yaml`、`fixtures.2.1.1.json`、`generate.mjs`、`build-joyho-40-review.mjs`、`validate-joyho-40-review.mjs`、`g03-fixtures.mjs`、`diagnose-g03.mjs`、`validate-g03-diff.mjs`、`openapi.yaml`、`document.json`、`types.ts`、`client.ts`、`client.mjs`、`runtime-validator.ts`、`runtime-validator.mjs`、`fixtures.json`、`header-matrix.json`、`consumer-inventory.json`、`approved-diff.json`、`protected-identities.json`、`manifest.json`。加本文共25个新增文件，无生产实现/业务source合入。

## 首次RED与GREEN

以下均使用Node22.22.3/npm11.6.2。cwd为本任务worktree；设`candidate=packages/contracts/openapi/v2/review/2.2.1-review`仅为命令缩写。

1. 初次诊断的CSRF样本不足16字符，在fetch前以`Invalid header parameter: X-CSRF-Token`失败；这是fixture装配错误，不计目标RED。修正为合法且不少于16字符的token后才执行目标实验。
2. **实际目标RED**：`node "$candidate/diagnose-g03.mjs" --old`，exit **1**。旧真实generated client+旧真实candidate runtime validator验证合法TaskCreateRequestV2与Problem404；受控fetch确已调用1次，POST `/api/v2/tasks`、body/CSRF匹配；随后报 **Undeclared HTTP status 404**。没有用CSRF/非法request/装配错误替代RED。
3. `node "$candidate/build-joyho-40-review.mjs"`，exit **0**，只从catalog/overlay/fixture source生成；未手改生成物。
4. **实际目标GREEN**：`node "$candidate/diagnose-g03.mjs"`，exit **0**，20个检查/22次受控fetch。合法404成为typed API Problem，status/code/requestId/retryable/body保留；同一样本的Idempotent-Replay:true通过。403、202及各自replay header通过。201普通/replay两个检查仅证明旧、新同一错误，见下节，不能视为201正向通过。
5. 12个负向精确错误断言：undeclared418、错误code、retryable=true、未知meta、ETag、Location、Content-Location、Retry-After、Idempotent-Replay:false、缺X-Request-ID、body/header requestId不同、cache=public，全部被拒绝；不放宽validator。202 replay最初诊断预期为禁止，读实际既有声明后改成原已允许的optional replay正向断言；没有改变契约。

404拒绝使用既有closed Problem404：RESOURCE_NOT_FOUND/retryable=false，meta不能虚构，X-Request-ID与body一致，Cache-Control=no-store。允许既有Idempotent-Replay:true；拒绝成功ETag/Location及command locator/retry header。没有新增code/meta/成功union。

所有fetch均为受控Response，不启动HTTP server、不接PostgreSQL；证据分类为**generated client/validator诊断**。

## 独立发现但未扩围的201基线缺口

**代码事实及诊断结果**：旧2.2.0与新2.2.1的`operations.createTaskV2.locationTemplate`均缺失。继承client的`validateResponseSemantics`对所有create*的201要求locationTemplate或既有products/skus/orders映射；Task不在该映射。合法TaskV2 body、`ETag: "v1"`、`Location: /api/v2/tasks/{body.id}`仍在旧、新client中同样抛出：

```text
201 Location must identify this operation collection and body id
```

旧证据：`packages/contracts/openapi/v2/review/2.2.0-review/client.mjs:33728`；新诊断`diagnose-g03.mjs`的compareExisting201比较普通与replay两种结果。该positive control **NOT PASSED**，不是create404回归，也不能声称201已验收。manifest.knownBaselineGaps记录`BASELINE_CREATE_201_LOCATION_TEMPLATE`与OUT_OF_SCOPE_NOT_FIXED。

最小解除方向：由Leader另行决定是否授权独立的createTaskV2 Location metadata修复及对应系统/FE接受；需合法201+replay正向通过、错误Location反例继续拒绝及精确差异证明。本次不增x-location-template、不改运行时代码、不扩大G03-C范围，旧接受历史结论不追改。

## 实际gates与证据边界

| 实际命令/检查 | exit与结果 | 边界 |
| --- | --- | --- |
| node -v / npm -v | 0；v22.22.3 / 11.6.2 | 两次安装与生成使用同一版本 |
| fresh npm ci --no-audit --no-fund（本worktree及独立临时archive） | 0 / 0；依照原lock安装 | lock/package未改；无Web/生产运行 |
| node "$candidate/build-joyho-40-review.mjs" | 0 | 全部产物从source生成 |
| node "$candidate/validate-joyho-40-review.mjs" | 0 | SwaggerParser严格OpenAPI、93/54、原15+/9- runtime、fresh 6产物一致、tsc编译types/client/runtime；额外调用新diff及G03诊断 |
| node "$candidate/validate-g03-diff.mjs" | 0 | 完整新旧OpenAPI与generated operation metadata严格相等，仅create404+2个info字段；components与permission/command recovery union不变 |
| node "$candidate/diagnose-g03.mjs" | 0；20 checks | G03目标通过，201已知基线缺口显式保留，不等同全状态业务验收 |
| 独立archive重建+exact validator+逐文件比较 | 0 / 0 / 0 | 私有`/tmp/joyho40-g03-fresh.iDxwTn`；24文件含manifest byte-identical，bundle相同；只读GIT_DIR用于baseline对象核验，无其他worktree或共享验证目录写入 |
| npm run lint:openapi | 0；72 operations/72 unique | 当前正式v1 lint；新candidate严格lint由上列SwaggerParser+exact检查承担 |
| npm run contract:breaking | 0 | formal/v1 baseline/current未变 |
| npm run contract:breaking:inventory | 0；count=0、content-identity | comparatorExecuted=false；不能宣称通用semantic comparator已验证新草案 |
| npm run lint（最终重跑） | **1；3 errors** | 仅旧只读docs/reviews/joyho-40-lb01-ed95f714.probes.mjs:9/179/180的process/console no-undef；未修改旧probe或共享eslint配置 |
| node_modules/.bin/eslint "$candidate" --max-warnings=0 | 0 | 新24文件范围无lint error；初轮新脚本URL/structuredClone全局声明问题已在新source内修正 |
| git diff --cached --check | 0（提交前执行） | 仅允许25文件纳入；AGENTS.md/.multica为原有runtime修改，不提交 |

`protected-identities.json`固定aec1f34树中的全部65个既有OpenAPI文件，逐文件核对Git blob OID、SHA-256与长度，且拒绝额外/缺失文件；涵盖原2.2.0全目录、formal/v2、v1及历史候选。旧bundle和旧candidate SHA保持原值。create FAILED recovery union旧、新完全相等，原本已含404/Problem404，未扩大union。

新草案generic comparator **NOT VERIFIED**；本次采用strict结构相等与65文件byte identity证明局部兼容。真实server/DB/HTTP/PG/migration/并发/部署 **NOT VERIFIED / NOT EXECUTED**；无未触及Web/业务全套测试重复执行。历史第三次不通过、4P1/3P2、Stage8仅本地接受与数据库门禁均不因本草案改变。

## Artifact身份与接受门禁

- 新OpenAPI SHA-256：`7d58af94f7b1b83089356f57d74dcbf4bac9b64058343addd03cd062680ab6ab`。
- 新bundle SHA-256：`6382a6804da928ead680c266eeb9f1ae8a0fe872c430f65e657411546301beab`。
- 新manifest文件SHA-256：`e91b0852bf3ffe481adfc8e8319fb5334bc570e42d38429a72e2dda693c787bf`。manifest本体从bundle排除，bundle按其candidateDigests/designDigests有序hash行计算；exact validator重算。
- 旧candidate OpenAPI/bundle仍为`1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3` / `a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67`。
- v1 OpenAPI/types/client仍为`a3e5168ac3346ac72d3d06aa9d67b4c52f893398c64ed80da71973e923be843c` / `0cf5340ae26aecfd24d0f7a1ce433ccd2450c9c65f1183dd5b19ea9d910d4821` / `b4a017cef65a11018f70321f624e3456708d55fdea638b9683a57fb610b5712c`。
- 本说明由交付commit绑定，不加入bundle，避免包含bundle值产生自引用。commit/tree在issue交付回传，不在本文件内自引用。

Leader可据精确draft revision/digest路由首席独立系统/API语义Review与FE局部兼容复核；201缺口与根lint失败必须随同输入，不能被本scope通过项遮蔽。二者及原接受流程满足后，才由Leader接受新候选为R-B输入。当前不晋升/替换旧候选、不宣布独立评审通过、不触发开发/QA/LB-02、不解除实施循环暂停。
