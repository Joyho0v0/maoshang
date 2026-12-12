# G03-T status 独立待审契约

## 目标、规格与边界

依据Leader评论01a20699-bd63-7e6d-85c8-ae303c516a26、首席bea1fc1的G03-S规格，在独立2.2.3-review制作LOCAL_REVIEW_DRAFT。前置为已局部接受Location的6531fb70544f7119feea7f1c4110f3f9facef2b6 / tree85377daa70a524628425093bdae2d7c758d862e5。

仅新generator保留内部refs用于validation document，并clone出原dereferenced类型视图；TS/JS client整个getCommandStatusV2成功语义块加status===200条件。OpenAPI只改info.version，wire/全部metadata/DTO/permission/union不变。runtime-validator.ts/mjs、AJV选项/依赖/lock字节保持，types必须字节相同。旧契约/设计/报告/probe、API/Web/Worker/migration/root配置只读。

独立系统/API、FE与Leader接受PENDING，promotion NOT_AUTHORIZED、implementation PAUSED。作者自测不替代独立接受；完整R-B仍BLOCKED，LB01三次4P1/3P2、循环暂停、G01/G02、G03-S03根lint/G4及DB门禁不关闭。无数据库/账号端口/凭证/部署/PR授权。

## 输入、owner与停止条件

当前HEAD与强制起点为6531fb7，分支agent/web/joyho-40；落笔前全部本地refs无2.2.3-review占用，active仅本G03-T与Leader协调，无等价owner。只从精确Git对象读取首席bea1fc1/e87c832/200eeec/e3cac0e、FE c6f7139及Location独立报告；不合入业务6726源码，不访问他人worktree/依赖/保留目录。

允许新增本说明与packages/contracts/openapi/v2/review/2.2.3-review/；AGENTS.md/.multica为预存runtime修改，不提交。Node22.22.3/npm11.6.2，原lock fresh安装，每个产品诊断移除DATABASE_URL/NODE_OPTIONS，默认stack。

refs全展开不等价、types变化、正向失败、负向放行或需要额外schema/依赖/协议/共享工具链变更时，停受影响路径回最小缺口，不扩allowlist。受控fetch不称HTTP/PG，首席私有实验不计新候选GREEN。

## 执行计划

- [x] 用未改2.2.2实际client/validator复现8个合法status RED，保存每项fetch/阶段/default stack；前提不成立先修诊断准备。
- [x] 新目录继承source，仅必要版本/身份；generator分validation/type视图，client模板只改完整HTTP200 guard，确定性生成全部产物。
- [x] 新实际候选8正向全通过后运行31精确负向；再覆盖status已声明400/401/429/500/502/503正负与headers、403未声明，以及G03-L 38项回归。
- [x] refs全展开等价、wire全文/全部metadata/类型/runtime/guard strict diff；从6531 Git树独立枚举全部旧契约文件OID/SHA/长度/集合，保留旧bundle。
- [x] 有界核查document直接consumer；私有archive fresh→build/exact→逐文件相同、SwaggerParser/runtime fixtures/生成TS/新目录lint；root lint与generic comparator如实分别记录。
- [x] 提交精确commit/tree/所有路径/新SHA与bundle，只回Leader，不自审或派下游。

## 实际结果

本次结论为 **DRAFT_DELIVERED / PENDING_INDEPENDENT_ACCEPTANCE**。两项status缺陷在实际新候选作者控制中通过；不是首席私有实验GREEN，不代表独立系统/API或FE接受。完整R-B与业务/consumer/根lint/DB门禁继续BLOCKED。

## 输入身份与最小规则差异

首席规格/probe从bea1fc1精确Git对象读取，SHA分别为`dd1c4939bb72893ecbb60fd4ec95da7effbaa88fcb876e19b61e926ee30c98d4` / `c597273eb57267fda674e0bfff338711431ed5568acd7857b61985b126da7966`，与授权匹配。前置2.2.2 OpenAPI/bundle为`2d989ace3c63576bff8be39bc16c47b9f84ed03917eef7127a685ad1082eed2b` / `44ca7105d622170845c4be3a092e5263d203ff87f665d5cea1bab5f80e06d8e7`，历史不改。

| 源/生成落点 | 允许的实际差异与保护 |
| --- | --- |
| joyho-40-operations.json、builder wire生成 | 仅candidateVersion及来源/身份改为2.2.3；整份OpenAPI相对6531只允许info.version，paths/components/responses/DTO/permission/全部union及93个operation metadata完全相等。继承create404和Location。 |
| generate.mjs validation/type视图 | 读取specification，显式clone为旧source/type视图，在原顺序提取metadata再dereference；另对specification clone进行bundle并禁用外部resolve。document.json保留本地refs，typeDocument仍为原完整dereferenced视图传给openapi-typescript。 |
| generate.mjs TS/JS模板 | 两处均仅把整个`if (operation.operationId === 'getCommandStatusV2')`块加`&& status === 200`；块内全部operation/state/Retry-After/locator检查、全局Problem/status/requestId/header规则均保留。 |
| client.ts/mjs | 全文件相对旧版仅上述guard一处替换（各文件一次），不是只比选定片段。全部metadata深相等，没有新增locator跨字段协议规则。 |
| types.ts、runtime-validator.ts/mjs | 重新生成后与前置字节相同，AJV选项/所有runtime函数不变；root依赖/lock无diff。 |
| document.json | 293个原schema全部保留。429,933字节的ref视图完整再展开、仅规范化info.version后，与旧整个document语义及JSON序列化SHA均相等；不是裁剪FAILED或非Task分支。 |
| fixtures/header-matrix/consumer-inventory | 原fixture/所有header与inventory语义不变，仅版本/source SHA；fixtures增加g03Status确定性完整body/header/精确错误控制，来自新status fixture source。 |
| 本地exact/diff/诊断 | 新增status控制及document直接读取对照；保留原F01～F06、Location38项、SwaggerParser/fresh/TS规则。generator整文件也用精确替换allowlist验证。 |
| captured evidence、manifest/proposal | 实际首RED/新GREEN stdout作为只读证据输入归档并纳入hash；不伪称跨archive重新捕获了相同路径的旧stack。exact每次实际重跑status并深比较GREEN日志。manifest接受均PENDING、promotion NOT_AUTHORIZED、implementation PAUSED；proposal不是独立批准。 |

新目录29文件：README.md、approved-diff.json、build-joyho-40-review.mjs、client.mjs、client.ts、consumer-inventory.json、diagnose-document.mjs、diagnose-g03.mjs、diagnose-status.mjs、document.json、fixtures.2.1.1.json、fixtures.json、g03-fixtures.mjs、g03-status-fixtures.mjs、generate.mjs、header-matrix.json、joyho-40-components.yaml、joyho-40-operations.json、manifest.json、openapi.2.1.1.yaml、openapi.yaml、protected-identities.json、runtime-validator.mjs、runtime-validator.ts、status-baseline-red.json、status-candidate-green.json、types.ts、validate-g03-diff.mjs、validate-joyho-40-review.mjs。加本说明共30允许新增路径。

## 正确首次RED与实际候选GREEN

以下命令均由本次run foreground执行，PATH为Node22.22.3/npm11.6.2，产品控制显式`env -u DATABASE_URL -u NODE_OPTIONS`，process.execArgv=[]，没有stack参数。C为packages/contracts/openapi/v2/review/2.2.3-review。

**首次目标RED**：`node C/diagnose-status.mjs --old`，实际exit **1**，未修改的2.2.2 client/runtime validator，8正向 **0/8、fetch8**，负向未运行。每项合法GET只带声明的3个headers，无CSRF/body，每控制断言fetch恰好1次。真实validator先接受两种Problem404；完整terminal样本为冻结规格原样数据，没有给Problem补operationId或locator。

| 合法控制 | 旧2.2.2阶段及错误 | 新实际候选 |
| --- | --- | --- |
| create IN_PROGRESS / RECOVERY_REQUIRED | fetch后，body-validator.enter:CommandStatus→throw:RangeError | 两项PASS，非终态Retry-After保留 |
| 完整SUCCEEDED201 / FE FAILED404 | 同上，默认stack Maximum call stack size exceeded | 两项PASS，完整原body/headers深相等 |
| HTTP404 RESOURCE_NOT_FOUND / COMMAND_NOT_FOUND | fetch及header检查后，未进入body validator，operationId成功语义误拦 | 两项typed Problem PASS，requestId/no-store、无成功locator |
| FAILED原Problem关联ID与查询ID分离 | CommandStatus body调用RangeError | PASS，内部Problem仍原requestId，响应header仍本次查询ID |
| 一个既有createProductV2成功对照 | CommandStatus body调用RangeError | PASS，PRODUCT完整body/header/locator，未扩为93操作运行审查 |

实际原始输出为C/status-baseline-red.json（与/tmp/g03t-red.log相同），SHA `d85737ee59d8fdac36d5f3f7fc17247e5594ef0c4800dd1a50f5b2094e7ebf79`，保存8项完整默认stack、stages和fetch计数。代表性200栈为validate28→原runtime-validator.mjs:63→diagnose-status tracing validator→原client.mjs:33697；两个404为validateResponseSemantics:33754→原client.call:33696→invoke。旧baseline路径按实际捕获保留，不重写为fresh路径。该证据不是首席实验输出。

**新候选GREEN**：`node C/diagnose-status.mjs`，实际exit **0、91 checks/91 fetch**。8个核心正向全部真正通过并逐项比对完整body/header后，才执行31个核心负向；全部按精确message正常协议/schema拒绝，error.name=Error、无typed业务status、无RangeError。没有把任意异常或错误等价计作成功。

核心31项覆盖错operation/state/httpStatus、SUCCEEDED+null/错误resourceType及href集合/resultHref集合、成功夹Problem、FAILED夹resource/错误Problem status/code/原关联ID格式、terminal Retry-After/非终态缺Retry-After/夹completedAt、缺错Content-Location、200夹Location、403未声明，以及404非法code/meta/retryable/body status/requestId/cache、缺ID和五种禁用成功/重试/replay header。遵循原集合/正则约束，未添加resourceId/href/resultHref之间的新协议规则。

另对同status端点400/401/429/500/502/503补 **8正向/44负向**：含401 AUTHENTICATION_REQUIRED/SESSION_EXPIRED及500 retryable=false/true两分支，typed Problem和全部headers深相等；各status的code/retryable/requestId、缺ID/cache/成功locator与Retry-After约束精确拒绝，另验证429非法Retry-After、400缺meta。403仍未声明。HTTP错误Problem按本次requestId，200 FAILED内部Problem按原关联ID，二者没有合并。

C/status-candidate-green.json为该实际stdout，SHA `421ffac43d7c839d41ecfa1706be7513a600700ac39af48447d88a327f3d5623`。exact validator每次重跑实际新client/validator后对整份JSON深比较，包括私有fresh archive；该输出不是模拟响应fixture或独立评审。

本轮没有发生请求装配错误或产品控制oracle修正；第一次status RED即上述8个有效请求。证据整理脚本曾将含两段JSON的Location stdout当单一JSON读取而报Extra data，这是账本读取错误，没有改变诊断/控制或产品结论。root lint内存失败另列，不补造历史RED。

## Location回归与有界document consumer核验

`node C/diagnose-g03.mjs`实际exit0，**38/38、fetch38**：合法普通/replay201先通过且保留原Task/v1、ETag/Location/requestId/no-store/replay，再执行18个Location/body/version/ETag/header负向；404/403/202普通/replay6项及12个非法Problem/status/header控制保留，无额外GET/自动新key。日志/tmp/g03t-location.log SHA `b442716298263724bc74f461b54a8e28e509e279efc32e7edfab093af07201b4`。

有界源码搜索排除历史review/generated/audit噪声后，直接核对以下消费模式，未修改任何消费者：

| 位置/事实 | 本轮核验与边界 |
| --- | --- |
| apps/api/src/main.ts:26–29 | 当前基线API读取formal v2 YAML并把整个document传runtime factory；没有切到本草案。只读核对，不启动真实API。 |
| packages/database/clean-init/v2/dual-version-harness.mjs:19–22 | 从传入generated目录读document并调用整份runtime factory，未依赖展开的properties路径。本轮不执行该harness或任何DB流程。 |
| tests/contract/v2-inventory-receivables-candidate.test.ts:221–233,465–468 | 直接取components.schemas[name]传validateSchema；新diagnose-document.mjs对7个已见named schema的13个固定pattern，在旧/新两个表示实际执行，共26 PASS。含十进制、Payment审批/拒绝/冲销输入、Uuid；未声称完整原测试套件或所有schema通过。 |
| Stage8精确00464628…的v2-runtime-adapter.ts:3、web-contract-runtime.ts:191–198 | formal document import未变；factory注册全部schema并按ref编译。仅Git对象源码核对，未切import/未运行浏览器。293 schema保留与Node消费控制不等同所有浏览器兼容。 |

`node C/diagnose-document.mjs` exit0、26 checks；日志/tmp/g03t-document.log SHA `a049363c0b572c1abae6dd0b9c6df6affe88b95877fa77efe66e2fd6c7ed657c`。本轮已测的是注册与validateSchema访问模式；外部consumer、依赖展开properties/allOf布局的未知直接读取、浏览器及全部93操作运行仍NOT VERIFIED。正式采用/consumer接入须后续独立兼容与G01/G02门禁。

## 实际gates、fresh与保护

| 实际命令/检查 | exit / 结果 |
| --- | --- |
| fresh root npm ci --no-audit --no-fund，本worktree及私有archive | 0/0；原lock安装，未改package/lock或提交安装物 |
| node C/build-joyho-40-review.mjs | 0；所有API产物由source生成，证据JSON为实际stdout只读源输入 |
| node C/validate-g03-diff.mjs | 0；wire仅info.version；93/54、全部metadata/union精确相等，types/runtime字节，generator精确allowlist及client全文件仅guard变化 |
| refs完整展开 | PASS；293 schema不减，wire+validation本地ref扫描6658；展开仅规范化info.version后的完整SHA `5730a0998989c58a7529f610a9ec59e6ab5ca80faa3b02115fd69e938dbb5823`等于前置document.json |
| node C/validate-joyho-40-review.mjs | 0；SwaggerParser严格OpenAPI、15正向/9负向原runtime fixture、6生成物fresh、生成TS/client/runtime编译、status91/Location38/direct-schema26及证据重现 |
| 私有archive fresh原lock安装→最终source build/exact→逐文件比较 | 全部0；/tmp/joyho40-g03t-fresh.tg5Lrm，最终29文件含manifest字节完全一致，同bundle。中间添加证据输入后在同一私有fresh依赖重新生成/验证，不冒称旧stack路径重捕获。 |
| 从6531 Git树独立枚举旧契约文件 | PASS；builder与exact分别重新枚举113路径，核对集合/Git blob OID/SHA-256/长度及实际目录无缺失/额外旧文件，不只信自报manifest |
| npm run lint:openapi | 0；正式v1 72 operations/72 unique；本新candidate严格检查见exact |
| npm run contract:breaking / contract:breaking:inventory | 0/0；formal/v1 content-identity、count0、comparatorExecuted=false，不代替新候选semantic comparator |
| 新目录eslint --max-warnings=0 | 0；未关闭no-undef或任何规则 |
| npm run lint 默认堆 | **134；约4GB处heap OOM**，没有完成完整lint，不能写成仅3错误或PASS |
| node --max-old-space-size=8192 node_modules/eslint/bin/eslint.js . --max-warnings=0 | **1；完整扫描仅旧probe3个no-undef**。仅这个工具进程提高heap，默认stack不改，NODE_OPTIONS仍移除；没有改根配置/忽略规则。最终证据输入纳入后的完整重跑仍为exit1/同3个旧错误。 |
| git diff --cached --check、branch/祖先/允许路径 | 提交前核验；只纳入30个新增文件，原AGENTS.md/.multica排除 |

root lint三处为旧只读docs/reviews/joyho-40-lb01-ed95f714.probes.mjs:9/179/180的process/console no-undef。G03-S03/G4仍FAIL，没有风险例外；默认lint容量问题与显式heap扫描结果分别记账，未通过关闭规则或改变产品Node stack伪造通过。

旧2.2.2/2.2.1/2.2.0/formal/v1及历史契约全部字节保护；旧设计/报告/probe和API/Web/Worker/migrations/root配置由提交仅新目录/新说明的diff边界保护。未合入业务6726或其他分支。未运行新候选generic comparator，仍 **NOT VERIFIED**。真实HTTP/SQL/catalog/F05/DST/并发/audit-outbox均 **NOT VERIFIED / NOT EXECUTED**，未读凭证/探测端口账号、执行DB/migration/部署或PR发布。

## 新身份与独立接受门禁

- 新OpenAPI SHA-256：`5b0a6596af0feabb40f1892bf8259e6f0191e71b84fb7905d42ae93093547419`。
- 新bundle SHA-256：`290f81d816a00da786c004e19e2aca1085d276879e5659a969d9df1f29bbb14c`。
- 新manifest文件SHA-256：`dca2b3ba2352ad0dba32a3dd63cb31d797954d069512b24595187fca9a4d57ed`。
- manifest的candidateDigests/designDigests有序hash行构成bundle，本体排除避免自引用；29文件均受hash/或manifest核验，说明由交付commit绑定而不入bundle。所有系统/API、FE、Leader接受PENDING，promotion NOT_AUTHORIZED、implementation PAUSED。

只回Leader，由Leader按exact commit/digest路由首席与FE独立接受。作者status控制通过不等于独立Review、完整R-B或服务端原command事实已通过。S-01原body/version/ETag、安全收窄、fine ORGANIZATION无fallback、已知成功/GET分离和未知受限无自动新key不改变；本任务没有实现服务端facts或future G01/G02，也未切Stage8 import。LB01三次4P1/3P2与循环暂停、QA/LB02未放行、root lint及真实DB门禁保持。
