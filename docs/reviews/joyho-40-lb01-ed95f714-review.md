# JOYHO-40 LB-01 独立代码与 migration 评审

## 结论与范围

**代码/migration 评审：不通过 / BLOCKED，8 个 P1、7 个 P2；未发现 P0，本报告不列 P3。数据库运行验收：NOT VERIFIED。** 缺陷不是由缺少 DATABASE_URL 推导出来的：下列结论来自精确源码、编译产物纯探针和静态事务/SQL 分析。真实 PostgreSQL 行为与并发仍需获准的一次性 PostgreSQL 16 环境独立验证。

允许同一作者继续本地整改、纯测试与不依赖本提交的代码工作；不得把本提交标记为已评审通过、交独立 QA 作通过验收，或作为 LB-02 共享装配的已接受基线。DB 门禁、GitHub carrier、root/H-23 不阻止本地整改。由 Leader 路由同一作者，Reviewer 不编写生产修复、不自行派发下一棒。

- 仓库：Joyho0v0/maoshang；source 分支 `agent/web/joyho-40-1c3ef0adc935`。
- 唯一评审 source：`ed95f71492d2d2d9c2816b0d6c4ca3eed73ff157`，tree `6fb6047eb599a6b6a56b6becf1d702797fcf4643`。
- 父提交：`29ff25f980a5264c226dc19ba67d27035a1c91cc`；其限定业务路径与合成 tree `0fd1fe396e9da7d98c4e53900e64ba6341db1cd2` 无 diff。
- 直接核验作者起点 `b5f457dc3789adbfc17566fb9806a2e2ff46a01c`、任务包 `10a3ad15f99626f1247b8814aecc8be2fb51a77b`、Stage 8 `00464628aa28b7a39212d6ea11b537c9916f9398` 均为 source 祖先；Stage 8 仅为本地业务接受输入。
- 审查全部 26 个文件：6 个共享装配/HTTP 文件、6 个新 Tasks/registry 文件、4 个 SQL up/down 文件、10 个测试/runner 文件。无业务源码改动；任务分支保持 `agent/web/joyho-40`，报告与诊断脚本加在指定起点之上，未合入或修改作者生产实现。
- 设计依据：已接受后端设计 §6/§9/§11/§12/§16；`2026-11-23-local-backend-first-batch.md` §2～§4/§6，SHA-256 `143c7cae057548e92f87347a04e5f7b94dd0992f3302cd3b68bb5139f560ffc6`；F-05 裁决。Audit 调查完全排除。

以下路径与行号均指 **ed95f714**，不指 Reviewer 分支上的旧业务文件。为减少重复，使用以下精确路径别名：

| 别名 | source 路径 |
| --- | --- |
| D | `apps/api/src/modules/operations/tasks/domain/task.ts` |
| S | `apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.ts` |
| A | `apps/api/src/modules/operations/tasks/application/tasks.service.ts` |
| C | `apps/api/src/modules/operations/tasks/transport/tasks-v2.controller.ts` |
| V | `apps/api/src/modules/v2/v2-contract.ts` |
| P | `apps/api/src/common/http/problem.filter.ts` |
| M17 / M18 | `packages/database/migrations/017_documents_operations_expand.sql` / `018_documents_operations_integrity.sql` |

## P1 缺陷

### LB-R01：SYSTEM 只读字段可被普通 PATCH 修改

- 证据：D:149～161 仅检查固定 EDITABLE_FIELDS，不检查 origin、rule manifest 或 readonlyFields；S:129～137 直接调用该方法。S:202 同时把 SYSTEM 的 title/description/dueAt/priority 声明为只读。
- 复现：SYSTEM/SOURCE_EVENT、IN_PROGRESS 任务，调用 update({title:'Changed', priority:'URGENT', dueAt:null}) 成功。编译产物探针 `system-title-due-priority-readonly-enforced` 失败；现有 domain 测试只测试 taskType 不能改，未覆盖上述字段。
- 影响/依据：能改自动任务核心说明与到期时间，响应承诺的只读边界未在服务端执行，违反设计 §9.1、LB-01 Step 1/4。
- 最小整改/验收：同一作者在 domain/application 执行逐资源 editable policy；补 SYSTEM 核心字段、rule 允许/禁止 dueAt 的正负测，HTTP 失败必须符合候选 typed Problem；只返回实际可执行 capabilities。

### LB-R02：幂等成功 replay 绕过当前权限与 scope

- 证据：C:110～118 先调用 repository.execute，permission/scope 检查仅存在于 work 内的 TasksService；现有 repository 的 SUCCEEDED 分支（`postgres-idempotency-repository.ts:260～263`）直接 replayStored，不执行 work。通用 safety guard 只做认证、结构、CSRF/precondition，没有本 operation 的业务授权。
- 复现：用已成功 key 重试，actor 的 task permission/scope 已撤销、authzVersion 已增加。mock repository 返回真实 execute replay 分支的终态结果，controller 仍返回旧 Task body；探针 `revoked-principal-cannot-replay-task-body` 失败。
- 影响/依据：撤权后仍能读取以前的完整结果；违反 functional permission/live scope 和安全失败边界。重放不应再次执行业务写，但返回内容前仍需当前授权。
- 最小整改/验收：同一作者在读取/返回 replay 之前执行 operation permission 与当前资源 scope 校验；不改变已持久化 command outcome、不重写业务事实。补首次成功→撤权/改派/空组→同 key、仍有权→原结果重放的测试，以及 202/status 读取的授权回归。

### LB-R03：资源重读与关联引用缺少授权，出现披露路径

- 证据：S:62～65 先 load/check visible，再调用 project；S:193～196 第二次 load 不复核 visible，load:188～190 仅按 organization/id 查询。S:202 对 source、assignee、ownerGroup、audit actor 无条件返回 VISIBLE，不检查被引用资源的 permission/scope。
- 复现：OWN actor 的首次读取仍属于本人，第二次读取已改派他人，getTask 返回第二份越范围资源；另一个只有 TASK scope、没有 order.read/ORDER scope 的 actor 读取关联 ORDER 的 SYSTEM task，source 仍泄露 id/href。两个无 DB 探针分别失败。
- 影响/依据：读期间改派可绕过详情 hidden 404；可见 Task 不自动授予来源对象或人员/组织引用访问。违反设计 scope/reference visibility 与 LB-01 Step 4。
- 最小整改/验收：同一作者把 TASK scope 谓词带入权威取数，复用同一已授权行/一致快照；关联对象通过受控 read port/live authorization 投影为 VISIBLE 或 REDACTED。补改派交错读取、跨组织/跨 scope source 和人员引用，不得用全组织 JOIN 的存在性代替授权。

### LB-R04：错误通路不闭合：应为 409 的请求变 500，local Problem 未校验

- 证据一：A:76 创建没有 resourceType/resourceId/currentState 的 STATE_CONFLICT；`problemForBackend`→buildProblem 的强制 metadata 检查（`problem.ts:170～174`）将它变成 INTERNAL_ERROR 500。对 IN_PROGRESS 再 start 的纯探针得到 500。
- 证据二：C:131 调用 problem(...IDEMPOTENCY_KEY_REUSED...)，helper C:164 未提供 operationId/commandStatusHref；同一 metadata 检查将复用不同 hash 的 key 冲突变成 500。直接 controller 异常探针确认 500≠409。
- 证据三：P:25 调用 resolver 时没传 local profile；新 Tasks operation 得到 undefined，P:31～33 直接发送 v2Candidate，绕过 declaration/schema 校验。故意构造无效 BUSINESS_RULE meta，filter 仍发送 422，探针确认未被拦下。
- 影响/依据：确定性冲突丢失可消费语义和请求关联；在 repository 内发生时可能持久化为终态 500。违反冻结 header/error/recovery 契约与 LB-01 Step 4/5。
- 最小整改/验收：同一作者补 local typed error mapping 的所有必填 meta，并使 exception filter 与 request/success response 使用同一 profile/operation registry；保持 formal/v1 行为。补真实 local HTTP 的 400/403/404/409/412/422/428、key-hash conflict、失败 replay 和 malformed Problem 拒绝；不修改冻结 DTO。
- 已确认的正向边界：共享 problem.ts 新增 PRECONDITION_FAILED/412 和 BUSINESS_RULE_VIOLATION/422 是满足新合同所需，412 正确 metadata 探针通过；不能仅回退这几行代替完整接线。

### LB-R05：017/018 未交付承诺的 Task 2 schema

- 证据：M17:5～104 只有 operations.task/task_dependency/task_comment/task_activity 四张表；M18 只保护这些表。没有 documents schema、设计 §12.1 的十张 Documents 表、四张 Delivery 表、reminder_rule/scheduled_job。两份 down 也只对应这四张表。
- 影响/依据：任务包明确 LB-01 同一 schema lane 创建完整已接受 §12/§16 空表，供后续纵切/Workbench 使用；当前不是完整 Task 2，不可当作 LB-02 的 schema 基线。静态确认，与 DB_URL 是否存在无关。
- 最小整改/验收：同一 migration owner 补全未接受/未共享执行的本域新迁移和 pre-data down；不得改 001～016、Files schema 或静默占新号。补完整表/约束/索引/FK 索引清单与 fresh/016-upgrade/up-up/down-up/N-1 测试。现有 created_by/updated_by、dependency.created_by、comment.author_user_id、activity.actor_user_id 等 FK 也缺对应前导索引，应一并闭合已承诺的 FK-index gate。

### LB-R06：F-05 的 DELIVERY scope backfill 与 authzVersion rollout 缺失

- 证据：M17:7～12 只扩展 closed set，106～138 添加 permission/default role grants 后即 COMMIT；M17/M18 均无 active SUPER_ADMIN 的 DELIVERY/ALL_ORG backfill、受影响用户 authz_version 更新或 session capability 刷新机制。
- 影响/依据：已授予七项 permission 不等于具备新资源 data scope；既有授权版本也没有随 role grant 变化更新。违反系统 F-05 裁决与本地任务包 §3；不能以本期尚未启用 Delivery routes 作为 seed/rollout 完成证据。
- 最小整改/验收：同一作者落实已批准的精确用户/role/scope 变化，保持自定义角色无自动 grants；幂等重跑不得反复无条件 bump。补默认角色 exact matrix、active SUPER_ADMIN scope、无 alias、旧角色矩阵不漂移、旧 capability/session/cursor 刷新和 pre-data down 的真实测试。

### LB-R07：依赖恢复与并发无环约束不成立

- 证据一：S:211～213 仅把 dependent.status='COMPLETED' 判为 consumed，遗漏设计 §9.1 明确的 IN_PROGRESS；因此已启动 dependent 的前置仍可被 reopen。start/complete/reopen 只锁自身 Task（S:172～175），读取前置/后继状态时没有共同 graph/任务锁协议，存在 start 与 reopen 各读旧状态后同时提交的交错。
- 证据二：M18:46～52 只锁新边的两个端点。静态反例：已有 B→C、D→A，并行插入 A→B 与 C→D；两事务分别锁 {A,B} 与 {C,D}，无交集；各自在另一边未提交时通过 recursive CTE，合起来形成 A→B→C→D→A。固定端点顺序不能排除该反例。
- 影响/依据：依赖已消费后被撤回或持久化图成环，违反 Task 2/Task 8 和 LB-01 dependency guard。这里是源码/事务交错证明，**未声称在真实 PostgreSQL 复现**。
- 最小整改/验收：同一作者对 graph 修改及消费/恢复采用能够序列化相关可达性检查的统一锁/隔离协议；覆盖 IN_PROGRESS/COMPLETED dependent，按候选返回明确 409 dependency/state conflict。补两节点和上述四节点并发环、start/complete/reopen 竞态；真实 DB 双连接结果是解除此门禁的必要证据。

### LB-R08：JOYHO40_LOCAL 可在 staging 启用

- 证据：`apps/api/src/main.ts:27` 只拒绝 nodeEnv==='production'；RuntimeEnvironment 明确还包括 staging。编译后的 createApp({config:{nodeEnv:'staging',...},localBusinessContract:'JOYHO40_LOCAL'}) 成功返回 application。
- 影响/依据：超出“仅显式 test/development”的启用边界；现有测试只检查模块 metadata，没验证此环境组合。探针 staging-local-profile-rejected 失败，production 拒绝控制通过。
- 最小整改/验收：同一作者用 test/development allowlist，在构建任何 local controller/provider 前拒绝其他环境；补 development/test/formal/staging/production 组合测试，不部署、不修改正式契约。

## P2 缺陷

### LB-R09：合法单元素多值 filter 被拒，空 GROUP_SET 集合变 403

- 位置：V:41～47 允许 array raw，但没有把单次 query string 归一成单元素数组；A:64 对空 GROUP_SET 直接抛 403。
- 复现：`filter[status]=TODO` 的实际 parser 输入为字符串，validateV2Request 返回 400；两个重复值的数组控制通过。具有 task.read 的空 GROUP_SET 调 list 应返回零行，却在到 Store 之前返回 403；两个纯探针失败。
- 影响/整改：违反 §6.2 repeated form/explode 和 §11 scope 的集合零数据语义。按参数 schema 归一单元素、保留重复 scalar/未知 query 拒绝；读集合的空 scope 进入零行查询，mutation/详情单独授权。补全部 array/scalar/filter 组合和空组页。

### LB-R10：DESC NULLS LAST 游标漏掉 NULL dueAt 尾部

- 位置：S:98 指定 DESC NULLS LAST；S:303～309 的非空 DESC cursor 不含 `OR t.due_at IS NULL`。
- 复现：有两条 dated Task 和一条 NULL dueAt，按 -dueAt,-id 小页翻到 dated 区间尾部，后续 WHERE 只接受 `< timestamp`，NULL 行永远无法到达。探针捕获实际生成的 keyset SQL，确认缺少 NULL 分支；未运行 DB。
- 最小整改/验收：使 ASC/DESC 的 seek predicate 与 NULL 排序逐项一致；用真实有序数据验证六种 sort、全 NULL/混合、并列时间戳、前后页面无重复/遗漏与最后页 cursor=null。

### LB-R11：Tasks cursor 不绑定 organization/actor/稳定规范化查询

- 位置：S:260～262 的 binding 只有 scope 枚举、authzVersion、原始 query；不含 principal organization/user，未归一 array filter 次序或默认 pageSize/sort。activity binding 含 organization，但 OWN scope 同样没有 actor；day/timeZone 也不绑定。
- 复现：两个不同 organization/actor、相同 ALL_ORG grant/authzVersion/query，A 的签名 cursor 可被 B 成功使用，探针失败。SQL 仍按 B scope 过滤，**未证明跨组织行直接泄露**；问题是 cursor 可跨授权上下文重放并造成错误跳页。
- 最小整改/验收：绑定当前 organization、actor/OWN 身份、规范化 scope/query/defaults、有效时区及时间过滤边界；非法上下文返回冻结的 400。加跨 actor/org、scope/authzVersion、filter 顺序和默认参数等价性测试。

### LB-R12：时区被硬编码，DST 的次日计算依赖数据库 session 时区

- 位置：S:22、`app.module.ts:165` 默认/唯一 policy 均恒定 Asia/Shanghai；createApp 未提供组织 policy 输入。S:89～90 对已转成 timestamptz 的组织当地零点加 interval '1 day'，不是在组织当地日期上求下一天再转 UTC。
- 证据/影响：没有多组织时区策略；在 DB session 为 UTC、组织为 America/New_York 的 2026-03-08，正确日区间是 05:00Z→次日04:00Z（23h），当前表达式按 session UTC 得 24h。clock_timestamp 重复求值且没有固定 asOf/clock，翻页跨日边界可变化。此为静态时区推导，DB NOT VERIFIED。
- 最小整改/验收：按任务包注入显式本地组织 IANA policy/固定 clock，未知策略 fail closed，不推测生产设置；当地日期加一天后各自转换 UTC，并将日区间绑定 cursor。补上海、纽约春秋 DST 和与组织不同的 DB session timeZone。

### LB-R13：VISIBLE dependency 的 taskId 返回源 Task 自身

- 位置：S:200 SELECT d.task_id，S:201 将它作为 dependency.taskId；同一条边的实际前置为 d.depends_on_task_id / JOIN 的 t.id。
- 复现：A 依赖 B，返回的 dependency title/status 来自 B，taskId 却是 A；源码选列与投影纯探针一致。影响权威依赖集合、导航和去重。
- 最小整改/验收：同一作者投影实际前置 ID；补 A→B→C 多条边的 id/title/status 对应、REDACTED 不泄露、完整集合和最多 100 条边界测试。

### LB-R14：capabilities 与状态/依赖/completionMode/allowedTransitions 不一致

- 位置：S:234～246 非终态按 permission 返回所有动作，不看 completionMode/阻塞依赖；IN_PROGRESS 仍有 task.start，SOURCE_EVENT 仍有 task.complete，TODO 有 task.reopen；终态移除了 task.reopen capability，但 allowedTransitions 仍返回 REOPEN。TODO 的 complete/cancel 可由 domain 执行，却没有对应 transitions。
- 复现：SYSTEM/SOURCE_EVENT/IN_PROGRESS 资源同时返回 start/complete；纯探针失败。R01 的只读执行缺陷也说明这些字段不是可靠权威数据。
- 最小整改/验收：由与 command 共用的规则计算 capability/transition/readonly 三者交集；依赖阻塞、SYSTEM rule、终态/reopen、缺 read 与缺 mutation permission 全矩阵测。不用前端隐藏按钮补服务器差异。

### LB-R15：create 不验证 assignee 的 active/组成员合法性

- 位置：S:39～55 仅 assertGroupWritable、INSERT，后者对 ALL_ORG 不做成员查询；FK 只能保证同组织账户存在。相较 S:160～162 的 reassign 校验，create 可指定 disabled 或非 owner group 成员；reassign 查询也遗漏 valid_from<=now，且只接受 valid_to IS NULL，不能正确解释有效时间区间。
- 复现：模拟同组织但 disabled 的已存在 assignee，create 成功写入并返回；无拒绝的纯 mock 探针失败。未将该 mock 当成真实 DB 结果。
- 最小整改/验收：复用同一合法成员校验，处理 ACTIVE、group、valid_from/valid_to、null assignee 和 scope；补 create/reassign 的同组织非成员、disabled、future/expired membership，失败时事实/audit/outbox 均不部分提交。

## 独立验证与证据边界

在 `git archive ed95f714...` 的临时副本中，使用 Node **22.22.3** / npm **11.6.2** fresh npm ci（root/Web）。所有运行显式移除 DATABASE_URL；没有执行 migration SQL、创建数据库或探测端口。

| 实际命令/检查 | 结果 |
| --- | --- |
| `npm test -- --reporter=dot --silent` | **415 passed / 83 skipped；71 files passed / 16 skipped** |
| `npx vitest run tests/contract tests/migration --reporter=dot` | **151 passed / 21 skipped；22 files passed / 1 skipped**，其中 migration 新测试是读 SQL 的 regex 检查 |
| `npm run lint` | PASS |
| `npm run typecheck` | **Node + Web PASS**，补齐作者只跑 node 的覆盖缺口 |
| `npm run build` | **Node + Web PASS**；仅既有大 chunk advisory |
| `npm --prefix apps/web run test --` 加任务包列出的五个 Stage 8 test paths | **5 files / 25 tests PASS** |
| `npm run lint:openapi` | PASS，72 operations / 72 unique operationIds |
| `npm run contract:breaking` | PASS，正式 v1 baseline/current |
| `node packages/contracts/openapi/v2/review/2.2.0-review/validate-joyho-40-review.mjs` | PASS，93/54 operations、15 positive / 9 negative、generated artifacts fresh、v1/base v2 identity；bundle 仍为 `a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67` |
| `git diff --check ed95f714^ ed95f714`、source ancestor/tree/限定基线 diff | PASS；候选、旧设计、apps/web、Worker、lockfile 无实现 diff |
| `node docs/reviews/joyho-40-lb01-ed95f714.probes.mjs <exact-source-copy>`，在 source 副本先 `npm run build:node` | **21 个纯诊断：6 PASS / 15 FAIL，exit 1**；FAIL 证明预期行为不满足，不是通过的正向测试 |

诊断脚本与本报告一同版本化。它只使用合成对象/mock executor 或本地 Nest 装配；不连接 PostgreSQL。6 个正向控制是：重复 array filter、Tasks recovery header、SOURCE_EVENT complete 拒绝、合法 412 typed Problem、production 拒绝 profile、真实 formal/local controller 注册与未实现 route 缺失。因此**不将 recovery header 本身或共享 412 支持列为缺陷**。15 个失败断言映射上述 R01～R04、R08～R11、R13～R15；R05～R07/R12 来自独立静态检查，不伪装成 DB 实测。

执行方法备注：首个无 Git 元数据的归档 npm test 有 6 个历史来源检查失败；为测试提供真实仓库只读 GIT_DIR 后重跑，才得到上表 415/83，源码未改变。早期 tsx 直接加载诊断的 Nest DI 错误也未记为产品缺陷；最终诊断针对已通过 tsc 构建的模块，保留真实 DI metadata 后执行。

## 测试缺口与整改验收

当前 `tests/integration/tasks-api.integration.test.ts:23～53` 只有一个 Store 流程（create/start/update/get/activity 与计数），没有创建 HTTP app、没有 Session/CSRF/ETag/header/replay/202/status 测试，也没有 complete/cancel/reopen/reassign、scope negative 或并发测试。即使将来提供 DB_URL，这个文件也不会自动覆盖承诺的 API 验收。

`tests/migration/documents-operations*.test.ts` 共四条静态 regex，不执行 fresh/016-upgrade/up-up/down-up/N-1、FK catalog、默认角色/backfill/session、两连接环或回滚。原测试只证明存在 pg_advisory_xact_lock/WITH RECURSIVE 等字样，不能证明算法正确。现有 activity test 只检查首屏多一行时 cursor 存在，没有后续页/并列/方向或最后页；cursor test 只校验一次 HMAC roundtrip。

同一作者需把每个 R 项转为正确预期的回归测试并提交精确新 commit，补齐任务包要求的 HTTP/DB/并发测试源码；缺 DB 可先交源码与纯结果，真实项保持 NOT VERIFIED。待一次性 localhost PostgreSQL 16、明确获准账号、无真实数据的门禁成立后，再运行已有 `npm run test:integration` 隔离 runner，记录 created/dropped/remaining、fresh/upgrade/N-1 与双连接结果；不能直接用 Vitest 绕过隔离或以 foundation `migration:validate` 代替新迁移验证。

事务源码正向检查：Tasks 的 aggregate/activity/audit/outbox 使用同一个 repository.execute 提供的 PoolClient；repository 的 owner fence/savepoint/complete 位于同一业务事务。未发现把这些写入主动拆为多个 client 的新代码。该结构检查不等于实际数据库原子性或幂等并发 PASS，R02/R04/R07 仍须修复。

017/018 编号在原作者 RED 回传中有落笔前检查证据，本次 diff 未修改历史迁移或 Files 表；不创建额外 migration、不更换作者来修复。新 code/migration 评审由后端架构师独立复审；其后由 Leader 路由专业测试工程师独立 QA。**真实 DB migration/API/并发/scope/audit-outbox、共享/生产执行、部署、生产可观测性均 NOT VERIFIED / NOT EXECUTED。**
