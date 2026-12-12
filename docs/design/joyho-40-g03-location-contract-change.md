# G03-L Location metadata 独立待审契约

## 目标、规格与边界

依据Leader交接评论01a20670-09ea-7f40-9a46-f0a9d5d0cd34及首席e87c832的最小Location规格，制作2.2.2-review / LOCAL_REVIEW_DRAFT。相对5758474仅createTaskV2增加catalog locationTemplate `/api/v2/tasks/{id}`，builder输出相同x-location-template。继续保留create404；OpenAPI其他变化仅info.version。generator、client/runtime执行逻辑、DTO/permission/全部union/其他operation保持不变。

本稿只处理Location metadata；status消费阻断G03-S02及根lint/G4缺口G03-S03保留。所有独立接受PENDING，promotion NOT_AUTHORIZED，实施PAUSED；完整recovery/R-B保持BLOCKED。作者不自审或触发首席/FE/开发/QA。

## 输入与单owner核验

- 强制起点57584742f158b02f8189d13db0d5e14a7cda071c / tree33da93a44667111860547da72575d7833eec090f，分支agent/web/joyho-40。
- 只读首席e87c8329148923f620f5d593288f6188a800249c、FE c6f7139d52c486eeb886c0ea4d05611d6a7cac2b，原首席200eeec/e3cac0e、FE fcb1412、业务6726a6e、原任务包10a3ad15；不合入这些业务或报告分支。
- 落笔前当前HEAD为5758474，全部本地refs无2.2.2-review目录；active runs仅本G03-L、不同路径的首席G03-S、Leader协调，无等价Location owner。
- 唯一允许新增本说明及packages/contracts/openapi/v2/review/2.2.2-review/。旧2.2.1全目录及原65保护文件、旧设计/报告/probe、API/Web/Worker/migration、root package/lock、共享工具链只读。AGENTS.md/.multica为预存runtime修改，不提交。
- Node22.22.3/npm11.6.2，私有archive/fresh依赖，不访问其他worktree/依赖/共享验证目录，不读凭证或使用数据库。

## 执行计划

- [x] 新目录复制继承source与合法fixture，先用旧2.2.1 client/真实validator取得普通及replay201正确RED（fetch到达、合法Task/v1/ETag/Location）。
- [x] catalog及本地builder仅增加指定operation/精确模板，生成所有派生产物、新manifest/digest，保留404和旧身份。
- [x] 新client合法201普通/replay真实成功后，执行错误Location/body/version/ETag/header及404/403/202、非法Problem/status/header控制。
- [x] 全文OpenAPI/metadata/source/union/runtime严格diff；从575 Git树独立枚举全部既有契约文件并核对OID/SHA/长度/集合，拒绝自报清单遮蔽。
- [x] fresh archive安装、source重生成逐文件一致、SwaggerParser/exact/generated TS/runtime fixture、新目录及完整root lint、whitespace，精确记录FAIL/NOT VERIFIED。
- [x] 提交精确commit/tree/身份/全部路径，只回Leader；保留status及root lint阻断，不晋升或恢复实施。

## 停止条件与验收

如需改变generator/runtime、status/schema/依赖/共享配置或扩大allowlist，只停止受影响部分回最小缺口。合法201须先通过，负向不能由所有响应同样报错而假通过。受控fetch仅为client/validator诊断，非HTTP/PG。独立系统/API及FE接受由Leader后续路由。

## 实际结果

本次交付结论为 **DRAFT_DELIVERED / PENDING_INDEPENDENT_ACCEPTANCE**。Location问题在本任务作者控制中通过；完整recovery/R-B仍BLOCKED，不关闭G03-S02或G03-S03，不以作者验证替代独立接受。

## 源与生成规则差异清单

前缀C为新2.2.2-review，P为旧2.2.1-review。所有导出物由source生成，没有手改生成物。

| 文件/类别 | 相对5758474的唯一处理 | 验证边界 |
| --- | --- | --- |
| C/joyho-40-operations.json | candidateVersion改为2.2.2-review；仅createTaskV2增加locationTemplate=/api/v2/tasks/{id} | 与P catalog完整deepEqual，仅允许此字段和版本；原notFoundResponse保留 |
| C/build-joyho-40-review.mjs：operation生成 | 将catalog模板输出x-location-template | assertCatalog只允许createTaskV2/精确模板，且该operation必须有模板；不从regex猜测、不增加fallback |
| C/build：header/inventory | success.locationTemplate、operations.createTaskV2.locationTemplate两个派生落点 | required/optional/forbidden、response、mutation-effect inventory均不改 |
| C/build：proposal/manifest/protection | 新版本/来源/草案身份，Location-only proposal、旧候选SHA/bundle、89文件保护、status/root-lint阻断 | draft三方接受PENDING、promotion NOT_AUTHORIZED、implementationCycle PAUSED；不是独立approved结论 |
| C/generate.mjs / overlay/base/legacy fixtures/g03-fixtures.mjs | 原样继承P | 逐文件byte identity；未改validator或依赖 |
| C/openapi.yaml / document.json | info.version与create x-location-template | 整份parsed OpenAPI严格deepEqual，仅两处allowlist；components、所有responses/DTO/permission/全部union/其他operations完全相同 |
| C/client.ts/mjs | generated createTaskV2.locationTemplate及source身份刷新 | 93个operation元数据完整比对，仅此属性；class及全部执行逻辑byte-identical，无collection fallback |
| C/types.ts / runtime-validator.ts/mjs | 重新生成 | 与P字节完全相同；TS实际编译通过 |
| C/fixtures.json | 相同fixture数据与新_review版本/source SHA | Task、Problem与原15正向/9负向全部继承；未改schema |
| C/validate-g03-diff.mjs | 对比目标改为2.2.1；仅Location+version允许；独立Git树保护 | 89文件集合/OID/SHA/长度实际核对，不只信manifest；header/inventory/proposal也完整对比 |
| C/validate-joyho-40-review.mjs | 新目录/版本、批准的inventory模板预期、调用本次diff/诊断、输出201通过及status阻断 | 保留原F01～F06规则、SwaggerParser/runtime/fresh/TS检查，没有放宽validator |
| C/diagnose-g03.mjs | 旧2.2.1普通/replay201 RED，新候选真实201成功与38项控制 | 删除“201应报错”的旧GREEN oracle；保留404/403/202/非法status/Problem/header控制 |
| C/README.md / 本说明 | 新授权范围、复现方式、实际证据与后续门禁 | 原说明/报告/probe只读；本说明由交付commit绑定，不入bundle避免自引用 |

C内24文件为：README.md、approved-diff.json、build-joyho-40-review.mjs、client.mjs、client.ts、consumer-inventory.json、diagnose-g03.mjs、document.json、fixtures.2.1.1.json、fixtures.json、g03-fixtures.mjs、generate.mjs、header-matrix.json、joyho-40-components.yaml、joyho-40-operations.json、manifest.json、openapi.2.1.1.yaml、openapi.yaml、protected-identities.json、runtime-validator.mjs、runtime-validator.ts、types.ts、validate-g03-diff.mjs、validate-joyho-40-review.mjs。加本说明共25新增路径。

## 正确RED/GREEN与控制

命令从本worktree根执行，PATH固定Node22.22.3/npm11.6.2，移除DATABASE_URL。C为packages/contracts/openapi/v2/review/2.2.2-review。

1. **首次目标RED**：`node C/diagnose-g03.mjs --old`，实际exit **1**。使用旧2.2.1真实generated client+runtime validator；TaskCreateRequestV2与TaskV2先实际验证合法，body.version=1、ETag="v1"、Location精确对应body.id，headers合法。普通与replay各到fetch1次，总fetch2，均报`201 Location must identify this operation collection and body id`，期望的[201,201]未得到。没有把prefetch/CSRF/装配错误作为RED。
2. `node C/build-joyho-40-review.mjs`实际exit0，生成新版本全部产物。
3. **目标GREEN**：`node C/diagnose-g03.mjs`最终实际exit **0**；普通和replay分别返回201，原Task/v1 body与完整ETag/Location/requestId/no-store/replay headers逐项相等；没有额外GET或新key，总38checks/38fetch。
4. 正向先通过后，18个create负向精确拒绝：错误collection、错误Location id、缺Location、外部URL、query、fragment、非法body UUID、unknown body属性、version=0/string、weak/v0 ETag、缺ETag、缺/非法request ID、public cache、replay=false、成功响应带command locator。
5. 继承404/403/202普通及replay共6项正向；12个Problem/header/status反例继续精确拒绝：418、错误code、retryable=true、未知meta、成功ETag/Location、command locator/Retry-After、replay=false、缺ID/ID不匹配/public cache。404 typed RESOURCE_NOT_FOUND/retryable=false/no-store/无成功locator保持。

**真实诊断准备错误，不计产品RED：** 新候选初次已得到两个合法201成功，之后外部URL负向预期了semantic阶段消息，实际先被既有Location header schema拒绝（exit1）；修正预期为Invalid response header Location，未改契约。下一次非法body UUID样本仍带原Location，先触发id/Location不匹配（exit1）；仅将该样本Location也设为同一非法id以隔离TaskV2 schema，再验证其按schema拒绝。首次exact仍使用旧inventory对象预期，遇到本次获准locationTemplate而exit1；只给此字段增加精确预期。未用这些准备错误替代首RED，未放宽generator/runtime/schema或allowlist。

这些是**controlled fetch generated-client/validator诊断**，不是HTTP server、PostgreSQL、真实权限或command事实验收。status消费不在本轮诊断/修复范围，引用e87c832/c6f7139的既有阻断，不把create201 GREEN当成恢复链路通过。

## 实际验证账本

| 命令/检查 | 实际exit/结果 | 范围 |
| --- | --- | --- |
| Node/npm版本、fresh npm ci --no-audit --no-fund | 0，22.22.3/11.6.2；本worktree与私有archive安装均0 | package/lock不改，不提交安装产物 |
| node C/diagnose-g03.mjs --old | **1；0/2正向、fetch2** | 上述正确目标RED |
| node C/diagnose-g03.mjs | 0；**38/38、fetch38** | 2个真实201、6个继承正向、18个create负向、12个Problem负向 |
| node C/build-joyho-40-review.mjs | 0 | source确定性生成 |
| node C/validate-g03-diff.mjs | 0 | info.version+create模板两处全文差异、全部components/responses/union/其他operation相等，89文件保护 |
| node C/validate-joyho-40-review.mjs | 0 | SwaggerParser严格OpenAPI、93总/54原增量operations、15正向/9负向runtime fixture、6份生成物fresh、generated TS/client/runtime编译 |
| 私有archive fresh install/build/exact/24文件比较 | 全部0 | /tmp/joyho40-g03l-fresh.yY6UmZ；24文件含manifest逐字节相等、同一bundle。只读GIT_DIR用于历史对象；无其他worktree/共享验证目录写入 |
| 私有archive catalog guards | 三次各**exit1**，wrapper0 | wrong-template、other-operation、missing-create-template均正确拒绝；finally恢复catalog后24文件仍与交付相等 |
| cmp P/types.ts C/types.ts | 0 | 生成types逐字节相同；generate/runtime validator字节相同由exact diff检查 |
| npm run lint:openapi | 0；72 operations/72 unique | 正式v1 lint；新候选严格OpenAPI见exact |
| npm run contract:breaking / contract:breaking:inventory | 0/0；count0、content-identity | 正式v1保护；comparatorExecuted=false，不冒充对新候选运行通用semantic comparator |
| eslint C --max-warnings=0 | 0 | 新目录范围通过，保留no-undef |
| npm run lint | **1；3 errors** | 只读旧docs/reviews/joyho-40-lb01-ed95f714.probes.mjs:9/179/180的process/console no-undef；G03-S03未关闭 |
| git diff --cached --check、允许路径/branch/祖先 | 提交前实际执行 | 仅25允许新增路径；原AGENTS.md/.multica不提交 |

原2.2.1全目录及原65文件的保护从**5758474 Git树重新枚举89个既有契约路径**，核对实际blob OID、SHA-256与长度，同时比对snapshot集合及实际目录集合。原旧设计/报告/probe等由提交仅25新增路径的diff边界保护；没有合入业务source或改历史文件。原2.2.1与2.2.0 bundle不重写。

通用新候选semantic comparator **NOT VERIFIED**；strict全文相等、运行诊断与正式v1 identity各自作为明确范围的证据。真实HTTP/PG/SQL/catalog/F05/DST/并发/audit-outbox **NOT VERIFIED / NOT EXECUTED**。未重复无关Web/业务全套测试，未部署/创建PR/远端发布或探测数据库。

## Artifact身份与接受门禁

- 新OpenAPI SHA-256：`2d989ace3c63576bff8be39bc16c47b9f84ed03917eef7127a685ad1082eed2b`。
- 新bundle SHA-256：`44ca7105d622170845c4be3a092e5263d203ff87f665d5cea1bab5f80e06d8e7`。
- 新manifest文件SHA-256：`3a3a9ff9ed156981ba4195b0aaf5b30c46ba23bd03769454ecc7bd56cb6842f9`。
- 旧2.2.1 OpenAPI/bundle仍为`7d58af94f7b1b83089356f57d74dcbf4bac9b64058343addd03cd062680ab6ab` / `6382a6804da928ead680c266eeb9f1ae8a0fe872c430f65e657411546301beab`。
- 原2.2.0 OpenAPI/bundle仍为`1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3` / `a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67`。
- manifest逐文件candidateDigests/designDigests有序hash行构成bundle，本体排除以避免自引用；来源记录review base575、首席e87c832、FE c6f7139及原只读业务/裁决/计划。独立系统/API、FE与Leader接受均PENDING，Location仅AUTHOR_VALIDATED_PENDING_INDEPENDENT_ACCEPTANCE。

仅回Leader供后续exact revision/digest的独立系统/API及FE局部接受。G03-S02仍BLOCKED、G03-S03 root lint仍FAIL，consumer G01/G02仍为未来接入前置，Stage8仅ACCEPTED_LOCAL_BUSINESS_BASELINE。未恢复LB-01循环、未自行启动开发/QA/LB02；原第三次4P1/3P2及数据库门禁不变。本说明由最终commit绑定，不在文件内自引用commit/tree。
