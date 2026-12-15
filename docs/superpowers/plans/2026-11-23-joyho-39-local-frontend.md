# JOYHO-39 Local Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 先交付可独立验收的 Audit，再基于接受候选交付 Documents、Delivery、Tasks、Workbench 和 Admin 本地前端；逐域接真实 API，不等待远端推送或发布。

**Architecture:** 延续 Stage 8 的 Vue CSR、SessionRuntime、lazy generated adapter 和 QueryClient。façade引用同bundle类型；feature-local页面可并行，所有共享入口由同一 integration owner 串行接入。候选保持review载体，正式生产仍使用原formal契约。

**Tech Stack:** Vue 3.5、TypeScript 5.7、Vite 6、Vue Router 4.5、Pinia 3、TanStack Vue Query 5、Vitest 4、Vue Test Utils；Node >=22.22.3、npm 11.6.2。

**Spec:** [JOYHO-39 frontend detailed design](../../architecture/joyho-39-frontend-detailed-design.md)

## Global Constraints

- 本计划仅属于JOYHO-39，替代前端旧通用计划；后端同名历史计划由candidate bundle绑定，只读保留，绝不静默改写。
- 实施代码基线=`00464628aa28b7a39212d6ea11b537c9916f9398`，状态ACCEPTED_LOCAL_BUSINESS_BASELINE；本次设计分支起点=`fdf8009b2cc72cb05dc7678527c3807a19277e1a`，不能将其应用代码冒充Stage8。
- 候选=`4a6786f189f5a67a94a8c610b0c97c24ca9e21d4`；OpenAPI=`1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3`；bundle=`a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67`。93total/54additive/36mutations；不改candidate、formal、generated artifacts或manifest历史状态。
- Leader评论`01a204cb-a834-7bc3-9ccd-1e165ea0c01e`已解除Stage8本地接受/GitHub carrier对本地实现的旧阻塞。GitHub403只阻塞push/merge；root/H-23/发布只约束各自范围。
- 实现者预定为专业Web前端开发工程师；共享入口integration owner为同一人，由Leader在activation确认。架构师只设计与评审；本次不派发、不编码。
- 所有核心业务数据归Query、列表URL归Router、draft归局部、session归现有Pinia/runtime；不新增业务store或依赖。
- 正常mutation用pessimistic update；CSRF/ETag/idempotency/202恢复复用runtime；epoch/authzVersion变化取消旧请求、清旧身份cache。
- fixture只证明前端行为；真实API/PG/Worker/Files/生产证据分别记录。无环境即ENV_BLOCKED，不改toolchain掩盖。
- 每任务保留task起始祖先，不amend/rebase/reset/切分支覆盖；提交只含允许文件，AGENTS.md/.multica等既存用户状态不纳入。

## Review Focus

- 多值query与版本混用：Task C测试重复数组正确编码、重复单值拒绝、old39ops/v1不回退；Task I重跑Stage8。
- command成功但hydration失败/无read：Task C固定receipt仍成功、same-key恢复、DocumentVersion/TaskComment不误填父DTO。
- 隐藏依赖/权限旁路：Task T测试REDACTED无ID/title/status、create无dependencyIds；Task L/U测试fine-only与grantable containment。
- 原子Workbench：Task W测试缺权限省略section、有权限空结果全bucket、授权依赖失败整页Problem、items上限20。
- Files授权race/生产边界：Task D/L/T测试closed tuple/刷新intent；Task I/Q测试reassign丢授权和production无review/fixture/harness。

---

## Task 0: Record baseline provenance and split local from real activation

**Status:** READY；不依赖远端carrier或新业务API。**Owner:** Leader激活后的同一integration owner。**Reviewer:** 高级Web前端架构师。

**Files:** 接入Stage8时仅其已接受文件；candidate首次接入只读目录`packages/contracts/openapi/v2/review/2.2.0-review/**`及其两份backend bundle-bound文档；前端计划仅本文件。

**Interfaces:** Consumes三个精确输入（Stage8 source/candidate revision/前端设计）；Produces issue中的baseline assembly commit、digest报告与逐域LOCAL/FIXTURE/REAL状态。

- [ ] 运行`git status --short`、`git branch --show-current`、`git cat-file -t <两个source SHA>`，记录当前task起始祖先与用户既存变更。
- [ ] 用正常merge把Stage8 source接到合法实现分支并保留其起点；若不含本次设计则只合入JOYHO-39两份文档，不将旧应用tree覆盖Stage8。记录merge父/新HEAD与`git diff 00464628aa28b7a39212d6ea11b537c9916f9398 -- apps/web`，编码前应无差异。
- [ ] 为Audit先启动Task A；无需先引入candidate或后端文档。candidate准备按Task C单独接入，不成为Audit门槛。
- [ ] Task C需要candidate时，从`4a6786f…`显式移植review目录、`docs/design/joyho-40-documents-delivery-tasks-backend-design.md`和后端原`docs/superpowers/plans/2026-11-21-documents-delivery-tasks.md`原始字节。该通用路径已被前端迁出，导入是明确的后端只读carrier接入，不覆盖本前端计划。
- [ ] 逐blob校验manifest的19项candidateDigests和2项designDigests；按manifest顺序的`sha256 + two spaces + path + newline`重算bundle，必须为`a90018a1…`，任一不符只暂停candidate接入。
- [ ] 在issue记录唯一integration owner=专业Web前端开发工程师、启动顺序A→C→T/W→D/L/U，以及每域REAL等待项；不使用origin/main、远端权限或发布等待替代本地检查。

基线接入的命令预览（只在Leader激活后的实现任务执行，本次文档同步不执行）：

```bash
git merge --no-ff 00464628aa28b7a39212d6ea11b537c9916f9398 -m "chore: integrate accepted stage eight baseline"
git diff --exit-code 00464628aa28b7a39212d6ea11b537c9916f9398 -- apps/web
git restore --source=4a6786f189f5a67a94a8c610b0c97c24ca9e21d4 --staged --worktree -- packages/contracts/openapi/v2/review/2.2.0-review docs/design/joyho-40-documents-delivery-tasks-backend-design.md docs/superpowers/plans/2026-11-21-documents-delivery-tasks.md
```

candidate接入后的验证可运行其`build-joyho-40-review.mjs`与`validate-joyho-40-review.mjs`，生成前后bundle/文件必须不变；这里只验证既有候选，不允许改source“修到通过”。

**Acceptance:** Stage8源码来源可复核、candidate原字节可复核、前后端计划路径互不覆盖；LOCAL READY与REAL NOT VERIFIED分开。基线接入单独提交，后续功能提交不混入既存用户改动。

---

## Task A / FE39-A: Deliver Audit as the first independent slice

**Status:** READY FOR LOCAL IMPLEMENTATION。**Depends on:** Task0的Stage8部分。**Owner:** 专业Web前端开发工程师，同时承担本slice integration owner。

**Files:** Create `apps/web/src/core/audit-api.ts`、`audit-api.test.ts`、`apps/web/src/pages/AuditEventsPage.vue`、`audit-page.test.ts`；Modify `main.ts`、`router.ts`、`router.test.ts`、`ui/AppShell.vue`、`ui/app-shell.test.ts`、必要`styles.css`，仅Audit注入/路由/导航/局部样式。

**Interfaces:** `createAuditApi(runtime: SessionRuntime): AuditApi`；`AuditApi.listAuditEvents(options: AuditListOptions): Promise<AuditEventPage>`。AuditEventPage直接引用v1 schema；options只含cursor/pageSize/sort/actorUserId[]/action[]/resourceType[]，映射现行listAuditEvents query。

- [ ] 写`audit_query_uses_v1_and_repeated_filters`：断言operationId=listAuditEvents、href前缀/api/v1/audit-events、重复filter[action]保留、time/outcome/export不发请求。
- [ ] 写`audit_hidden_scope_and_empty_states`：覆盖initial loading/scope-empty/filtered-empty/offline/403/error；审计脱敏字段不通过旁路请求恢复。
- [ ] 运行`npm --prefix apps/web test -- src/core/audit-api.test.ts src/pages/audit-page.test.ts`，确认缺façade/page导致预期FAIL。
- [ ] 实现façade和PageState/DataTable/CursorPager页面；默认使用服务端sort，UI只暴露现行operation允许项。
- [ ] 写并实现`audit_route_requires_audit_read`：/admin/audit的菜单与direct URL门禁一致，session bootstrap未完成不提前显示；同时保留所有Stage8 Inventory/Payments路由。
- [ ] 重跑上述focused tests、router/AppShell smoke、typecheck/lint；期望0failed，记录真实files/cases/skip。
- [ ] 在本地fixture浏览器执行桌面/320/390/720/200%zoom、键盘表格/pager/skip link、空组/403/direct URL；标FIXTURE；真实Audit API只在有合法账号环境时单独记录。
- [ ] 跑build/production boundary，确认Audit独立lazy chunk；提交`feat(web): add audit browser`并回传precise revision、命令结果、截图与未验证项。

**Acceptance:** Audit可独立打开/过滤/分页/处理权限和错误；不等待Task C、其他域或新后端。真实API QA尚未执行时不得写真实联调PASS。**Reviewer:** 高级Web前端架构师，之后由Leader路由独立测试。

---

## Task C / FE39-C: Add pinned candidate consumption, query and command effects

**Status:** READY FOR LOCAL IMPLEMENTATION。**Depends on:** Task0 candidate部分；与Audit无业务依赖。**Owner:** 唯一integration owner。

**Files:** Create `apps/web/src/core/stage9-contract.ts`、`stage9-review-adapter.ts`、`stage9-cache.ts`、`stage9-fixtures.ts`及同名`.test.ts`；Modify既有`contract-adapter.ts`、`v2-runtime-adapter.ts`、`v2-authoritative-descriptors.ts`、`session-runtime.ts`、`types.ts`及focused tests，只限设计§3/7/10的增量边界。

**Interfaces:**

- `Stage9OperationId`、`Stage9ReadId`、`Stage9MutationId`从接受catalog派生，分别54/18/36；`RequestOf<K>`/`ResponseOf<K>`/`ReadInput<K>`从generated operations和catalog成功schema派生，不复制DTO。
- `createStage9Request<K extends Stage9OperationId>(operationId: K, input: RequestOf<K>): ApiRequest`；`encodeStage9Query<K extends Stage9ReadId>(operationId: K, input: ReadInput<K>): URLSearchParams`，按operation schema处理重复数组/单值。
- `stage9MutationEffects(operationId: Stage9MutationId): readonly EffectFamily[]`严格等于同bundle inventory；`stage9QueryKey(family: EffectFamily, context: Stage9QueryContext): readonly unknown[]`；context含可见resource/source/order ID、filters/cursor、runtime scope fingerprint、asOf/timeZone。
- `Stage9MutationResult<T>`=权威`ResourceResult<T>`或pending/recover，或`SucceededReceipt`（kind=succeeded-receipt、operationId/resourceType/resourceId/resultHref、hydration=refresh-required）。这是前端结果表示，不修改wire schema。
- 在stage9-contract.ts导出分域`DocumentApi/DeliveryApi/TaskApi`类型，方法与catalog同operationId命名，按各自域限定上述typed read/mutate；GET参数/返回用ReadInput/ResponseOf，mutation参数用RequestOf、返回Stage9MutationResult。工厂`createDocumentApi(runtime)`、`createDeliveryApi(runtime)`、`createTaskApi(runtime)`由D/L/T各自实现，后续页面只消费这些接口。

- [ ] 写`candidate_identity_is_pinned`，断言54added/36mutation、bundle/openapi摘要、v1/formal2.1.1未修改；验证生成类型和consumer inventory一致。
- [ ] 写`query_arrays_and_scalar_duplicates`：Tasks status TODO/IN_PROGRESS生成两个filter[status]；dueBucket仅四值；重复单值page[size]、dueFrom、未知sort失败；原Stage8 scalar query保持行为。
- [ ] 写`fine_permissions_are_not_coarse_aliases`，逐项比较设计§8的11行与catalog/inventory；createTaskV2不含dependencyIds且只需task.create。
- [ ] 写`all_mutation_effects_match_inventory`，对36行做set-exact比较并验证每family有key mapper；覆盖Task complete/cancel/reopen dependents、Delivery/Task reassign files:authorization、comment detach结果TaskCommentV2。
- [ ] 写`terminal_success_survives_refetch_failure`和`write_only_success_receipt`：业务成功后403/offline hydration仍成功、不换key、不把DocumentVersion/TaskComment填到父detail；parent ETag重新GET。
- [ ] 写`candidate_recovery_preserves_identity`：202/timeout/502/503以原key/body/ETag/operation恢复；DOCUMENT_VERSION按getDocumentVersionV2；TASK_COMMENT不发不存在的GET，用成功receipt+listTaskCommentsV2刷新；旧reservation双资源恢复不变。
- [ ] 运行`npm --prefix apps/web test -- src/core/stage9-contract.test.ts src/core/stage9-cache.test.ts src/core/stage9-review-adapter.test.ts src/core/stage9-fixtures.test.ts`，确认测试先FAIL。
- [ ] 实现typed descriptors、query/effect mapper和本地review adapter。新增operation按catalog精确匹配；getCommandStatusV2按X-Command-Operation绑定candidate schema；其余formal operation不失败fallback。candidate错误归一到现有Problem边界。
- [ ] 本地模式显式使用`VITE_STAGE9_MODE=fixture|api`；仅development/test启用。production无论该变量值均不加载candidate/fixtures；正式2.1.1与现有v1路径保留，新增生产入口在promotion前不开放。
- [ ] 重跑focused与完整core tests/typecheck/lint，确认old39ops、v1、epoch/CSRF/deadline、Stage8 production-startup回归通过；提交`feat(web): add pinned stage nine consumption`。

**Acceptance:** schema/query/header/effect/result与bundle一致；可以本地消费候选而不改formal contract。**Reviewer:** 高级Web前端架构师；真实API仍需匹配后端revision。

---

## Task T / FE39-T: Implement Tasks using the accepted unique semantics

**Status:** LOCAL READY，依Task C接口。**Files:** Create `core/task-api.ts`、`task-api.test.ts`、`pages/TasksPage.vue`、`TaskFormPage.vue`、`TaskDetailPage.vue`、`task-pages.test.ts`、`ui/TaskDependencyList.vue`、`TaskActivityFeed.vue`、`task-components.test.ts`。

**Interfaces:** `createTaskApi(runtime: SessionRuntime): TaskApi`；typed15operation方法，输入输出引用candidate；comment create/detach输出TaskCommentV2，不是TaskV2；Task page依赖§7query和§10key factory。

- [ ] 写`task_create_has_no_dependency_ids`：required taskType/title/priority/ownerGroupId/completionMode=MANUAL_ACTION，可选description/assigneeUserId/dueAt，拒绝source/rule/dependencyIds；UI创建后单独增依赖。
- [ ] 写`task_readonly_completion_and_redaction`：SOURCE_EVENT隐藏complete；readonlyFields逐字段禁改；REDACTED只显示占位+blocking，无ID/title/status，不解释为完成。
- [ ] 写`task_independent_permission_gates`：task.update不授权start/dependency；add/remove需要task.dependency和resource capability；目标hidden404安全展示。
- [ ] 写`task_query_comment_and_receipt`：四值dueBucket重复编码、tabs无scope扩大；comment独立cursor/转义/20附件上限；detach更新comment并刷新父Task ETag；成功刷新失败保留receipt。
- [ ] 跑`npm --prefix apps/web test -- src/core/task-api.test.ts src/pages/task-pages.test.ts src/ui/task-components.test.ts`确认FAIL，再实现页面、15ops façade与现有Dialog/Conflict/error summary集成。
- [ ] 使用同bundle正反fixture验证依赖完整集合≤100、REDACTED泄露拒绝、TODO/IN_PROGRESS/COMPLETED/CANCELLED进度、409/412/428/202/recovery和精确invalidation。
- [ ] 重跑focused/typecheck/lint；本地浏览器验证tabs/filter/cursor/new/detail/dependency/comment与键盘/移动/error focus，结果标FIXTURE。
- [ ] 提交`feat(web): add task workflows`，回传review；由Task I owner注册routes/nav，不自行改共享入口。

**Acceptance:** 自动任务只读/完成方式正确，依赖不旁路权限，comment/文件结果类型正确。**REAL gate:** Task API/权限rollout/source event/Scheduler/Files resolver和真实多scope数据。**Reviewer:** 高级Web前端架构师。

---

## Task W / FE39-W: Replace Workspace with atomic Workbench

**Status:** LOCAL READY，依Task C。**Files:** Create `core/workspace-api.ts`、`workspace-api.test.ts`、`pages/workspace-page.test.ts`；Modify `pages/WorkspacePage.vue`。

**Interfaces:** `createWorkspaceApi(runtime): WorkspaceApi`；`getWorkbenchSummaryV2(input: {asOf?: string; timeZone?: string}): Promise<WorkbenchSummaryV2>`；query key含runtime scope fingerprint/authzVersion/asOf/timeZone。

- [ ] 写`atomic_summary_failure_is_page_level`：授权section依赖失败只显示整页Problem，不合成局部成功卡片。
- [ ] 写`section_omission_differs_from_authorized_empty`：顶层generatedAt/asOf/timeZone/appliedScope必有；缺capability省略section；有权限空section保留documents3/deliveries3/tasks4全部bucket，每bucket count=0/items=[]。
- [ ] 写`summary_cards_are_capped_and_safe_links`：items超过20拒绝；API href按资源ID映射页面；没有Orders/Receivables或first-page total；workbench.read缺失时安全landing不重定向循环。
- [ ] 运行`npm --prefix apps/web test -- src/core/workspace-api.test.ts src/pages/workspace-page.test.ts`确认FAIL；实现原子query+三section，不新增客户端聚合。
- [ ] 重跑focused/typecheck/lint，浏览器fixture验证整页failure/全授权空/部分无权限/时区/epoch切换、320px和键盘。
- [ ] 提交`feat(web): add atomic workbench`；Task I owner接入summary能力，不改变登录landing安全性。

**Acceptance:** §6.4/§7/§10无漂移；真实snapshot/scope/counters在后端summary可运行后单独验证。**Reviewer:** 高级Web前端架构师。

---

## Task D / FE39-D: Implement Documents, versions and rendered files

**Status:** LOCAL READY，依Task C，Files下载UI可用fixture先做。**Files:** Create `core/document-api.ts`、`document-api.test.ts`、`core/file-reference-api.ts`、`file-reference-api.test.ts`、四个Document pages、`pages/documents-pages.test.ts`、`ui/DocumentStatusTimeline.vue`、`DocumentVersionList.vue`、`FileReferencePanel.vue`、`document-components.test.ts`。

**Interfaces:** `createDocumentApi(runtime): DocumentApi`含设计§6.1的18ops；`createFileReferenceApi(runtime): FileReferenceApi`，`getStatus(reference)`/`download(reference)`只接三类closed引用union，download每次重新申请intent再交既有transfer seam。

- [ ] 写`document_nested_dto_and_lifecycle`：QT/PI/SC/CI、PL禁用；REVIEW_PENDING/VOIDED、reject回DRAFT并需新version；renderFAILED独立；嵌套currentVersion/render/relations不按v1扁平字段映射。
- [ ] 写`document_version_result_is_not_parent`：createVersion响应DocumentVersionV2更新versions、刷新Document，历史只读；412刷新重确认、202/unknown保留原意图。
- [ ] 写`document_render_output_cannot_be_manually_attached`：create无fileId，页面无人工attach/detach；tuple只能DOCUMENT/RENDERED_OUTPUT，INVALID tuple失败。
- [ ] 写`document_config_issue_and_download`：缺生产配置显示受控错误；DOWNLOAD禁recipients、EMAIL1–50；文件非AVAILABLE/hidden404安全展示；下载失败/过期重新申请intent，credentials omit/无应用headers。
- [ ] 运行Document/file focused tests确认FAIL，再实现list/form/detail/version/activity/relations、生命周期dialogs和FileReferencePanel；禁止本地拼正式PDF或假编号。
- [ ] 重跑`npm --prefix apps/web test -- src/core/document-api.test.ts src/core/file-reference-api.test.ts src/pages/documents-pages.test.ts src/ui/document-components.test.ts`、typecheck/lint；浏览器FIXTURE覆盖列表六态/版本/确认/文件状态/键盘移动。
- [ ] 提交`feat(web): add document lifecycle views`；Files面板共享接口由本Task所有，Delivery/Task只消费、不并行改它。

**Acceptance:** 18ops、权威状态、版本与file tuple完整；模板/Worker/合法编号/EMAIL/scan缺失只阻塞相应真实链路。**Reviewer:** 高级Web前端架构师。

---

## Task L / FE39-L: Implement Delivery milestones, exceptions and evidence

**Status:** LOCAL READY，依Task C，file panel接口依Task D（不阻塞无附件页面）。**Files:** Create `core/delivery-api.ts`、`delivery-api.test.ts`、`pages/DeliveriesPage.vue`、`DeliveryDetailPage.vue`、`delivery-pages.test.ts`、`ui/DeliveryMilestoneTimeline.vue`、`delivery-components.test.ts`。

**Interfaces:** `createDeliveryApi(runtime): DeliveryApi`含17ops；复用FileReferenceApi和Stage9 cache，update与reassign为独立方法/request。

- [ ] 写`delivery_progress_and_evidence_permissions`：只有delivery.update不显示start/complete/skip；只有delivery.progress无attach/detach；分别对应resource capabilities。
- [ ] 写`delivery_correction_is_append_only`：PLANNED/IN_PROGRESS/BLOCKED/COMPLETED/CANCELLED和四里程碑；correct/reopen遇DOWNSTREAM_FACT_CONFLICT安全展示，无任意rollback/retry状态选择。
- [ ] 写`delivery_reassign_evidence_and_scope`：owner不进PATCH；改派reason必填；reassign清files授权/intent；MILESTONE/EXCEPTION与两purpose固定，非法tuple拒绝；hidden404不补label。
- [ ] 跑Delivery focused确认FAIL，再实现list/detail/timeline/assignment/exception/transition/evidence；时间标UTC转换时区，不伪造Order/Payment/Inventory结果。
- [ ] 重跑`npm --prefix apps/web test -- src/core/delivery-api.test.ts src/pages/delivery-pages.test.ts src/ui/delivery-components.test.ts`、typecheck/lint，浏览器FIXTURE验证409/412/428/202、移动/键盘/错误焦点。
- [ ] 提交`feat(web): add delivery workbench`，route/style由Task I汇入。

**Acceptance:** 17ops和fine permission准确，invalidations按inventory；真实来源事件/下游不可逆保护/reassign race待后端独立集成。**Reviewer:** 高级Web前端架构师。

---

## Task U / FE39-U: Implement organization and user administration

**Status:** LOCAL READY，依Task C；真实三read API/权限rollout待后端。**Files:** Create `core/admin-api.ts`、`admin-api.test.ts`、`pages/AdminUsersPage.vue`、`AdminUserDetailPage.vue`、`OrganizationTreePage.vue`、`admin-pages.test.ts`。

**Interfaces:** `createAdminApi(runtime): AdminApi`含getCurrentOrganizationTreeV2/listOrganizationUsersV2/getGrantableAccessCatalogV2及v1 getUser/createUser/updateUserRoleBindings/updateUserDataScopeGrants/disableUser；类型按各版本分别引用，不建v2写wrapper。

- [ ] 写`admin_reads_have_independent_permissions`：organization.tree.read/user.list/access.grantable.read分门；coarse read不授权三个operation；空GROUP_SET=空树/零业务行、OWN users仅本人。
- [ ] 写`catalog_has_only_three_collections`：roles/groups/dataScopes；允许grantable=true+denialReason=null，拒绝分支closed reason；没有permissions collection；隐藏不可见项不旁路恢复。
- [ ] 写`catalog_read_does_not_grant_write`：role需identity.role.grant+permission subset，scope需identity.scope.grant+containment；v1写重授权；管理路径与catalog一致，不fallback。
- [ ] 写`current_user_change_refreshes_session`：role/scope/disable成功后重新bootstrap、清旧Query/draft/pending；迟到响应不回填。
- [ ] 跑Admin focused确认FAIL，再实现三页面、read/catalog、显式v1写与确认/Conflict/error summary。
- [ ] 重跑`npm --prefix apps/web test -- src/core/admin-api.test.ts src/pages/admin-pages.test.ts`、typecheck/lint，fixture浏览器多角色/direct URL/授予拒绝/200%zoom；提交`feat(web): add scoped user administration`。

**Acceptance:** 权限taxonomy、catalog和版本选择唯一；grant可行性最终由服务端决定；真实scope/授权并发另测。**Reviewer:** 高级Web前端架构师。

---

## Task I / FE39-I: Integrate each ready slice under one owner

**Status:** LOCAL READY，与各slice串行，不等待所有域完成。**Owner:** 与Task A相同的专业Web前端开发工程师，Leader显式指定后才执行。

**Files:** Modify `main.ts`、`core/app-startup.ts`（只在必要时）、`router.ts`、`router.test.ts`、`ui/AppShell.vue`、`ui/app-shell.test.ts`、`styles.css`、相关production-startup/fixture-boundary tests；脚本`verify-production-boundary.mjs`仅在新增marker确需识别时修改；不改Vite/package/lock。

**Interfaces:** 消费各feature façade工厂和页面；生产providers继续现行formal路径；本地candidate模式显式注入；route matrix与设计§5一致。

- [ ] 写`stage9_routes_preserve_stage8_startup`：初始deep link在bootstrap后恢复，loading/Error流程不删；Inventory/Payments、旧Customers/Catalog/Orders均可达；静态new优先动态ID。
- [ ] 写`stage9_production_excludes_review_and_fixture`：正常production不加载candidate/fixtures/harness，新review入口不开启；Audit仍为real v1；v1首屏无新candidate大表。
- [ ] 集成一个已通过feature focused gate的slice：façade注入、capability menu、route、局部样式；不搬迁Inventory provider或引入新全局service locator。
- [ ] 跑typecheck/lint/unit/smoke/full Web test/build/production-boundary，逐命令记录退出码与真实统计，期望0failed/0skipped（存在skip需解释门禁影响）。
- [ ] 浏览器FIXTURE覆盖设计§13矩阵，并为production构建执行startup和旧域回归；记录chunk大小、console/request失败和必要截图。
- [ ] 每slice提交`feat(web): integrate <slice> routes`，回传精确base/new revision和contract路径零diff；前端架构师独立review后，Leader决定该slice QA/真实API接入。

**Acceptance:** 一条一致route/runtime图；Stage8接受能力没有回退；不因candidate本地接线误开放生产功能。**Reviewer:** 高级Web前端架构师。

---

## Task Q / FE39-Q: Run real integration and independent QA handoff per domain

**Status:** 场景可立即准备；执行真实场景逐域WAITING BACKEND/ENV，不阻塞本地任务。**Files:** 测试证据放issue/批准artifact位置；确认缺陷由原开发者独立修复提交，不默认修改生产文件。

**Interfaces:** precise FE/BE revision、bundle、PG/migration版本、受控账号/数据、Files/Worker合法配置；输出每场景FIXTURE/REAL/PASS/FAIL/NOT VERIFIED和P0～P3问题。

- [ ] 记录每域前后端revision、digest、API URL、账号角色/权限/scope、数据ID，拒绝把未实现路由或fixture标为REAL。
- [ ] Audit先验证真实list/filter/cursor/hidden scope；其他域按后端就绪接入，不等待发布/root/H-23之外的无关条件。
- [ ] Documents验证render/scan/AVAILABLE/download intent/lifecycle/version；Delivery验证Order来源/里程碑/异常/correction/reassign race；Tasks验证SOURCE_EVENT/依赖/评论/附件；Workbench验证原子快照/时区/计数；Admin验证grant containment/session refresh。
- [ ] 验证403/hidden404/空组/cross-org/409/412/428/429/202/timeout/same-key recovery；command已成功且refetch失败仍显示成功；Files stale authorization与intent不得重用。
- [ ] 前端架构师对代码/diff/测试/浏览器给四种允许结论之一，P0/P1/阻断P2清零后向Leader提供独立QA就绪包。
- [ ] 独立测试角色接收revision/环境/账号/数据/路由/状态/契约/响应式/已知限制；前端缺陷回原开发者，契约变更回架构师，风险接受归Leader。

**Acceptance:** 每域真实结论有证据；本地完成、真实集成、GitHub合并、部署和最终验收分别记录。

## 执行顺序与提交边界

1. 第一批：Task0 Stage8接入 + Task A Audit；专业Web前端开发工程师为唯一实现/共享入口owner，前端架构师独立评审，Leader控制激活。
2. 第二批：Task C + Task T/Task W；feature-local可分包，core共享修改仍同owner串行。
3. 第三批：Task D/L/U按本域接口依赖解锁；缺真实后端继续fixture本地开发，Files附件/生产配置缺口只限制对应路径。
4. Task I随slice执行；Task Q真实部分只待匹配后端和环境。GitHub403不阻塞上述本地链，推送/PR另交有权限身份处理，不借用他人凭据。
5. 每次回传必须有exact commit、base/diff文件清单、测试/浏览器实际统计、contract digest、模式与NOT VERIFIED项；本计划完成不代表已派发或已实现。
