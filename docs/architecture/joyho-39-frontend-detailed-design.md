# JOYHO-39 Documents、Delivery、Tasks 与工作台/管理前端详细设计

## 1. 文档控制与交付结论

- Issue：JOYHO-39 / FE-DES-02；同步日期：2026-11-23（Asia/Shanghai）。
- 已接受前端设计：`fdf8009b2cc72cb05dc7678527c3807a19277e1a`。本修订替换被联合契约裁决覆盖的假设，保留 Vue CSR、组件复用、状态所有权与质量基线。
- 前端本地实现/共享入口回归基线：`00464628aa28b7a39212d6ea11b537c9916f9398`（Stage 8）。Leader 评论 `01a204cb-a834-7bc3-9ccd-1e165ea0c01e` 正式接收为 `ACCEPTED_LOCAL_BUSINESS_BASELINE`，依据独立 QA PASS；真实集成、发布与最终验收仍 OPEN。
- 后端消费候选：`4a6786f189f5a67a94a8c610b0c97c24ca9e21d4`，目录 `packages/contracts/openapi/v2/review/2.2.0-review/`。
- OpenAPI SHA-256：`1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3`。
- bundle SHA-256：`a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67`；93 operations = 39 preserved + 54 additive，36 个新增 mutation。
- F-01～F-06 接受证据：JOYHO-40 评论 `01a1fd3a-70df-7860-a275-b8287fece0e4`；Leader 接受/合并评论 `01a1fd3c-7868-70b9-a5a2-1fc55dc8b81e`、`01a1fd41-cebd-7896-a160-ce2f6c2ff874`。
- 唯一前端实施计划：[2026-11-23-joyho-39-local-frontend.md](../superpowers/plans/2026-11-23-joyho-39-local-frontend.md)。原 `2026-11-21-documents-delivery-tasks.md` 的前端版本迁移到 JOYHO-39 专属路径；旧通用路径不再承载前端计划，避免覆盖后端 bundle 绑定的同名计划。

结论：**READY FOR LOCAL FRONTEND IMPLEMENTATION**。Audit 可优先分派；其余域可立即基于接受候选实现隔离 façade、页面、fixture、组件与浏览器验证，由 Leader 逐包激活。本次同步不派发开发。

新后端运行实现、权限 rollout、Files/Worker/数据库与真实集成仍按域等待。GitHub 403/远端 carrier 只阻塞推送合并；root、发布与 H-23 只约束各自运行范围，不再阻塞本地文档或隔离前端实现。

候选 manifest 原样保留 `REVIEW_CANDIDATE`、`stage8Status=NOT_ACCEPTED`、`frontendTargetedReview=PENDING` 等历史快照。本文件通过后续证据记录本地接受与 targeted review 接受，不改 manifest、不生成新 digest、不宣布 formal promotion 或全项目联合 FROZEN。

## 2. 输入分类、As-Is 与迁移

### 2.1 需求和批准决定

- 首版为内部 Vue 3 + TypeScript + Vite CSR SPA；Vue Router、Pinia、TanStack Vue Query；不改框架、渲染、认证、系统边界或数据所有权。
- 首版涵盖 QT/PI/SC/CI、交付、待办、工作台、组织访问管理、文件与审计；PL 禁用，客户 Portal 延后。历史 `.doc`、原型与 `PRODUCT_REQUIREMENTS.md` 的冲突以 JOYHO-4 FE-DES-01/Joint Frozen v1 和后续裁决为准。
- 功能权限、data scope、业务状态、正式金额/编号/快照与文件授权由服务端决定；角色模板仅用于服务端 seed 和测试，不作为 UI 分支。
- Files 裁决 `01a1fcb4-66e6-7b12-92bd-eb0fae3e12c6`：唯一复用 Files-owned `files.file_link`，业务模块通过 port 接入。F-05 权限裁决 `01a1fd13-0a29-7aed-af0a-51605613425f` 已固化进候选。

### 2.2 分 revision 的代码事实

| 对象 | 事实与证据边界 |
| --- | --- |
| 旧 baseline `a02b7d3…` | 当前任务分支应用代码仍来自旧基线；Documents/Tasks v1 有声明但无模块接线，Delivery/Workbench 无实现。本次文档提交不等于接入 Stage 8 或 candidate |
| Stage 8 `0046462…` | Inventory/Payments 路由、页面、versioned adapter、v2 recovery、cache keys、production startup 和测试已存在；见 `apps/web/src/core/{app-startup,v2-contract,v2-runtime-adapter,v2-authoritative-descriptors,v2-cache}.ts`、`main.ts`、`router.ts`、`ui/AppShell.vue` |
| Stage 8 消费边界 | query collector 拒绝重复参数；v2 query 表只列库存/收款；authoritative descriptors 只识别 reservation/operation/observation/payment 四类 GET；Stage 9 需有测试的增量扩展 |
| 工程 | Node `>=22.22.3`、npm `11.6.2`；Vue 3.5、TS 5.7、Vite 6；沿用 `apps/web/package.json` 的 typecheck/lint/unit/smoke/test/build |
| Candidate `4a6786f…` | 54 个新增 operation、closed DTO、query/header matrix、fixtures、consumer/mutation inventory、generated client/types/validator 齐备；不由契约存在推定运行路由存在 |
| 既有服务 | Identity 管理写、Audit、Files 原有能力可复用；新 DELIVERY/TASK live resolver、细粒度 permission rollout 和新业务 API 需后端运行证据 |

### 2.3 As-Is / To-Be / Gap / Reuse / Replace / Migration

| 分类 | 同步后的结论 |
| --- | --- |
| As-Is | 本地接受的 Stage 8 SPA；任务分支尚未物理合入该 source；Workspace 空壳、`/empty` 待办占位待替换 |
| To-Be | 分域 façade、Documents/Delivery/Tasks 页面、原子 Workbench、v2 管理读取与 v1 管理写/Audit，消费指定 bundle |
| Gap | 已从“缺候选契约”变成“缺本地实现/新后端 runtime/真实集成”；不再整体 BLOCKED ON LOCAL CONTRACT |
| Reuse | SessionRuntime、startup/loading/epoch、v1/v2 lazy adapter、QueryClient、URL codec、共享 UI、decimal formatter、production boundary |
| Replace | 空壳/占位、推测状态机、metadata 编辑器、永久文件 URL、旧 partial-card Workbench、coarse permissions |
| Migration | 合法实现分支保留祖先接入 Stage 8 source；只读引入 candidate；Audit 优先；feature-local 可并行；共享入口单 owner 串行；真实接口按域接通 |

未决生产输入：合法模板、卖方/银行/编号、EMAIL provider、自动任务阈值、部署与生产浏览器/SLO 验收。缺失时相关生产能力 fail closed，不阻塞本地领域消费与 fixture 页面实现。

## 3. Stage 8 复用、共享文件 ownership 与载体

下一实现任务以 `00464628aa28b7a39212d6ea11b537c9916f9398` 为代码输入并保留任务起始提交；正常 merge/显式文件接入，不 checkout 其他分支、不 rebase/reset、不用陈旧 origin/main。记录接入提交与 tree/diff，不能将设计 HEAD 当作 Stage 8 代码。

实现包保留 candidate review 目录和两份 backend bundle-bound 文档的原始字节；后端通用计划作为只读输入，前端仅编辑 JOYHO-39 专属计划。移植后 bundle 必须不变；不整树覆盖 Stage 8 Web。当前设计任务只改文档。

| 共享面 | 单一 owner 的增量工作 |
| --- | --- |
| `main.ts`、`core/app-startup.ts` | 保留 bootstrapSessionWithLoading 与 bootstrap 后恢复初始 URL；在现有 provide 边界增量注入，不重做已接受 Inventory provider |
| `ui/AppShell.vue`、`router.ts`、`router.test.ts` | 增量 route/menu，保留 Inventory/Payments/session guard；静态 new 在动态 ID 前；每 slice 独立集成 |
| `styles.css` | 复用 tokens/类；局部类加模块前缀；owner 汇入后验证320px/200%zoom |
| `core/contract-adapter.ts`、`v2-runtime-adapter.ts`、`v2-contract.ts` | runtime 仍为唯一安全/命令边界；新 query 支持 schema-aware repeated arrays，旧 scalar 验证不放宽 |
| `core/session-runtime.ts`、`v2-authoritative-descriptors.ts` | 扩展 operation/result 绑定、成功 receipt 与 hydration；保留 Stage8 ISSUE/RELEASE 双资源恢复和 epoch/timeout |
| `core/web-v2-client.ts`、`web-contract-runtime.ts`、lazy chunk | formal 2.1.1 保留；candidate 仅走显式本地 review adapter/fixture；按 operation/command header 分流，不失败后 fallback |
| cache | 保留 v2-cache.ts 库存/收款 key；Stage9 独立 key/effect factory，通过公开接口跨域失效 |

唯一共享入口 integration owner 角色固定为专业 Web 前端开发工程师，由 Leader 在首批 activation 指定同一真实执行者；其他 feature-local 工作不并行修改这些文件。本次不启动该 owner。

candidate 接线允许本地 fixture 和明确配置的隔离 API；正式生产默认不加载 review candidate/fixtures。formal promotion/部署单独交接，不在本地实现中替换 formal artifact。Audit 使用现行 v1，不等待 candidate runtime 或 promotion。

## 4. 模块、组件与状态所有权

延续 `apps/web/src/{core,pages,ui}`，不做全仓目录迁移：

```text
core/
  audit-api.ts                 v1 Audit façade/query codec
  document-api.ts              18 个 Documents operation
  delivery-api.ts              17 个 Delivery operation
  task-api.ts                  15 个 Tasks operation
  workspace-api.ts             getWorkbenchSummaryV2
  admin-api.ts                 3 个 v2 reads + 显式 v1 management
  stage9-contract.ts           candidate 类型/operation/query 描述
  stage9-review-adapter.ts     本地 candidate client/validator 接线
  stage9-cache.ts              query key + 36 mutation effects
  stage9-fixtures.ts           仅测试/本地，来自同 bundle examples
  file-reference-api.ts        get status/download intent，复用 transfer seam
pages/
  DocumentsPage.vue / DocumentFormPage.vue / DocumentDetailPage.vue
  DocumentVersionPage.vue
  DeliveriesPage.vue / DeliveryDetailPage.vue
  TasksPage.vue / TaskFormPage.vue / TaskDetailPage.vue
  WorkspacePage.vue
  AdminUsersPage.vue / AdminUserDetailPage.vue / OrganizationTreePage.vue
  AuditEventsPage.vue
ui/
  DocumentVersionList.vue / DocumentStatusTimeline.vue
  DeliveryMilestoneTimeline.vue / FileReferencePanel.vue
  TaskDependencyList.vue / TaskActivityFeed.vue
```

依赖方向 `pages -> feature façade -> SessionRuntime/generated types`；页面不 import generated client/validator。复用 PageState、DataTable、CursorPager、CapabilityGate、ConflictDialog、FormErrorSummary、ProblemSummary、Dialog/Drawer/ToastRegion；status/timeline 只在两个稳定消费者出现后抽取。

- TanStack Query：实体、分页、versions/activity/comments、summary/catalog/file status。
- Router：tab/filter/sort/cursor/subview；filter变化清 cursor 和最多8页返回栈。
- Pinia：session/壳；不新增业务 store。
- 局部 state：draft/dialog/附件选择，epoch/authzVersion变化清理。
- SessionRuntime：CSRF/Request ID/ETag/idempotency/pending/deadline/cancellation，不建第二runtime。

façade 类型直接引用 candidate `components['schemas']` 和 `operations`；域方法沿用 operationId。GET 返回 ResourceResult/page；mutation 区分 pending、成功权威资源、成功但刷新待恢复的 receipt。DocumentVersion/TaskComment 不强转父聚合 DTO。

## 5. 页面、路由与导航

| 路由 | 页面与门禁 | 关键行为 |
| --- | --- | --- |
| `/workspace` | 登录安全 landing，summary另需 workbench.read | 无权限显示安全landing/可访问导航；不加会自重定向的同路由guard |
| `/documents` | document.read | 全局/订单上下文列表 |
| `/orders/:orderId/documents/new` | document.create | 无order.read不旁路取名称；写成功无document.read保留receipt |
| `/documents/:documentId` | document.read | versions/activity/relations/lifecycle/file |
| `/documents/:documentId/versions/:versionId` | document.read | 历史版本只读 |
| `/deliveries` | delivery.read | 列表与筛选 |
| `/deliveries/:deliveryId` | delivery.read | 计划/里程碑/异常/改派/evidence |
| `/orders/:orderId/delivery` | delivery.read | getOrderDeliveryV2；隐藏404文案 |
| `/tasks` | task.read | mine/team/system/completed为URL预设，不是权限边界 |
| `/tasks/new` | task.create | MANUAL_ACTION，无创建依赖 |
| `/tasks/:taskId` | task.read | dependencies/comments/activity/readonly/命令 |
| `/admin/users` | user.list | session organizationId的v2列表 |
| `/admin/users/:userId` | identity.user.read | v1 get，写动作独立授权 |
| `/admin/organization` | organization.tree.read | flat nodes[]，空组空树 |
| `/admin/audit` | audit.read | v1列表，无伪导出/额外筛选 |

session未稳定前不展示菜单；direct URL由guard和后端授权。无read的写成功留receipt，不强制进详情。Tasks通过后移除`/empty`待办入口；真实`/loading`、`/error`保留用于session/错误流程，仅harness/fixture页production排除。

list树：Header/ScopeNotice/EndpointFilter/PageState/Table或mobile cards/CursorPager。Document detail树：Summary/Lifecycle/VersionList/Relations/RenderFile/Activity。Delivery detail树：Summary/Milestones/Assignment/Exceptions/Evidence/Activity。Task detail树：Summary/Dependencies/Source/Commands/CommentsActivity。Workspace用一个PageState包裹原子summary的三个section。

## 6. API 消费矩阵

下表为candidate精确operationId，路径省略共同`/api/v2`。request/response/参数以同bundle catalog/components/generated types为唯一来源。组合行表示各自独立operation，不实现万能action endpoint。

### 6.1 Documents：18 operations

| operationId | 方法/路径 | 结果 |
| --- | --- | --- |
| listDocumentsV2 | GET `/documents` | DocumentPageV2 |
| listOrderDocumentsV2 / createOrderDocumentV2 | GET/POST `/orders/{orderId}/documents` | page / 201或202 DocumentV2 |
| getDocumentV2 / updateDocumentDraftV2 | GET/PATCH `/documents/{documentId}` | DocumentV2+ETag |
| listDocumentVersionsV2 / createDocumentVersionV2 | GET/POST `.../versions` | page / 201或202 DocumentVersionV2 |
| getDocumentVersionV2 | GET `.../versions/{versionId}` | DocumentVersionV2，只读 |
| listDocumentActivityV2 | GET `.../activity` | ActivityPageV2，不要求audit.read |
| attachDocumentRelationV2 / detachDocumentRelationV2 | POST `.../relations` / DELETE `.../relations/{relationId}` | DocumentV2，detach需reason |
| submitDocumentV2 / approveDocumentV2 / rejectDocumentV2 | POST `.../submit`、`.../approve`、`.../reject` | DocumentV2，reject需reason |
| finalizeDocumentV2 / retryDocumentRenderV2 | POST `.../finalize`、`.../render/retry` | DocumentV2，retry需reason |
| issueDocumentV2 / voidDocumentV2 | POST `.../issue`、`.../void` | DocumentV2，void需reason |

状态为DRAFT/REVIEW_PENDING/APPROVED/FINALIZED/ISSUED/VOIDED；reject追加记录回DRAFT，重新提交前需新版本。render独立为NOT_REQUESTED/QUEUED/RENDERING/SUCCEEDED/FAILED，不把FAILED当文档退回草稿。create为documentType/title/可选ownerUserId/closed overrides，无fileId；update仅title/ownerUserId/closed overrides。模板/编号未配置显示受控错误，不填假值。issue DOWNLOAD禁recipients；EMAIL要求1–50合法recipients。

动作由capability/transition交集决定；finalize/issue/void二次确认。文件仅render worker关联，页面无人工Document file attach/detach。新版本成功更新版本cache、失效父Document，不用DocumentVersion覆盖Document detail。

表单中的owner/group/assignee查询只能使用已有读取权限；没有lookup权限时保留经过UUID校验的输入与服务端hidden404，不伪造人员目录，也不为创建动作额外要求读取全部用户的权限。

### 6.2 Delivery：17 operations

| operationId | 方法/路径 | 消费 |
| --- | --- | --- |
| listDeliveriesV2 | GET `/deliveries` | DeliveryPageV2 |
| getOrderDeliveryV2 / createOrderDeliveryV2 | GET/POST `/orders/{orderId}/delivery` | DeliveryV2，create201/202 |
| getDeliveryV2 / updateDeliveryV2 | GET/PATCH `/deliveries/{deliveryId}` | DeliveryV2，PATCH仅plannedAt/location/note |
| listDeliveryActivityV2 | GET `.../activity` | ActivityPageV2 |
| reassignDeliveryV2 | POST `.../reassign` | assigneeUserId nullable+reason |
| startDeliveryV2 | POST `.../start` | PLANNED→IN_PROGRESS |
| completeDeliveryMilestoneV2 / skipDeliveryMilestoneV2 | POST `.../milestones/{milestoneCode}/complete`、`.../skip` | DeliveryV2 |
| reportDeliveryExceptionV2 / resolveDeliveryExceptionV2 | POST `.../exceptions` / `.../exceptions/{exceptionId}/resolve` | 聚合更新 |
| correctDeliveryV2 / reopenDeliveryV2 / cancelDeliveryV2 | POST `.../correct`、`.../reopen`、`.../cancel` | reason-bearing，append-only |
| attachDeliveryEvidenceV2 / detachDeliveryEvidenceV2 | POST `.../evidence` / DELETE `.../evidence/{evidenceId}` | DeliveryV2，detach需reason |

状态PLANNED/IN_PROGRESS/BLOCKED/COMPLETED/CANCELLED；里程碑FOB_COMPLETED→SHIPPED→ARRIVED_PORT→RECEIVED，各为PENDING/COMPLETED/SKIPPED。计划/实际分开，UTC存取并标IANA时区。不提供任意rollback或业务retry按钮；correct/reopen遇不可逆事实显示409 DOWNSTREAM_FACT_CONFLICT。retry仅同key恢复，不推导Order/库存/收款成功事实。

### 6.3 Tasks：15 operations

| operationId | 方法/路径 | 结果 |
| --- | --- | --- |
| listTasksV2 / createTaskV2 | GET/POST `/tasks` | page / 201或202 TaskV2 |
| getTaskV2 / updateTaskV2 | GET/PATCH `/tasks/{taskId}` | TaskV2；PATCH仅title/description/dueAt/priority/progress |
| listTaskActivityV2 | GET `.../activity` | 共享ActivityPageV2 |
| listTaskCommentsV2 / createTaskCommentV2 | GET/POST `.../comments` | page / 201或202 TaskCommentV2 |
| startTaskV2 / completeTaskV2 / cancelTaskV2 / reopenTaskV2 | POST `.../start`、`.../complete`、`.../cancel`、`.../reopen` | TaskV2，reason/note按schema |
| reassignTaskV2 | POST `.../reassign` | assigneeUserId nullable+reason |
| addTaskDependencyV2 / removeTaskDependencyV2 | POST `.../dependencies` / DELETE `.../dependencies/{dependsOnTaskId}` | TaskV2，独立授权 |
| detachTaskCommentAttachmentV2 | DELETE `.../comments/{commentId}/attachments/{fileId}` | 200/202 TaskCommentV2/TASK_COMMENT |

- origin=MANUAL|SYSTEM；status=TODO|IN_PROGRESS|COMPLETED|CANCELLED；priority=LOW|MEDIUM|HIGH|URGENT；completionMode=MANUAL_ACTION|SOURCE_EVENT。
- create必填taskType/title/priority/ownerGroupId/completionMode，后者固定MANUAL_ACTION；可选description/assigneeUserId/dueAt。禁止dependencyIds/source/rule/metadata，依赖只能创建后走独立命令。
- TODO progress=0，IN_PROGRESS=1–99，COMPLETED=100，CANCELLED保留原进度且不为100；展示权威值，不从依赖数算。SOURCE_EVENT不显示普通complete。
- readonlyFields封闭为title/description/taskType/source/ownerGroup/dueAt/priority/assignee/dependencies/progress；结合capability/transition禁改，SYSTEM范围不由前端推导。
- dependencies是完整集合，最多100。VISIBLE必含taskId/title/status/blocking；REDACTED只含visibility/blocking。显示“不可见的前置任务”和阻塞状态，不补ID/标题、不解释为完成，不用REDACTED构造remove请求。
- comment body为1–10000且非空白，fileIds唯一且最多20；comment/activity转义、append-only。detach只解除link，返回version/ETag属于owning Task aggregate，不删除评论/文件。

### 6.4 Workbench 与 Admin/Audit

getWorkbenchSummaryV2：GET `/api/v2/workbench/summary`，可选asOf/timeZone。顶层required=generatedAt/asOf/timeZone/appliedScope，仅含以下capability-optional section：

| Section | 一旦存在就全部required的bucket |
| --- | --- |
| documents | reviewPending/renderFailed/recentlyIssued |
| deliveries | blocked/milestonesDue/openExceptions |
| tasks | today/upcoming/overdue/unassigned |

每bucket required={count,items}，items最多20。缺权限才省略section；有权限空结果保留所有bucket的0/空数组。已授权section依赖失败使整页失败，不显示partial success或独立卡error。若保留旧结果必须标stale/asOf；没有Orders/Receivables section，不拼第一页推总数。card API href按受控ID映射RouterLink，不直接浏览API URL。

| 管理能力 | 精确消费 |
| --- | --- |
| 组织树 | getCurrentOrganizationTreeV2，GET `/api/v2/organizations/current/tree`，拓扑flat nodes[]，不恢复裁剪祖先 |
| 用户列表 | listOrganizationUsersV2，GET `/api/v2/organizations/{organizationId}/users`，organizationId来自session |
| 可授予目录 | getGrantableAccessCatalogV2，GET `/api/v2/organizations/{organizationId}/grantable-access`，仅roles/groups/dataScopes+managementRoutes，无permissions collection |
| 用户详情/创建 | v1 getUser/createUser，GET `/api/v1/users/{id}`、POST `/api/v1/organizations/{id}/users` |
| 角色/范围/停用 | v1 updateUserRoleBindings/updateUserDataScopeGrants/disableUser；PUT `/api/v1/users/{id}/role-bindings`、PUT `.../data-scope-grants`、POST `.../disable` |
| Audit | v1 listAuditEvents，GET `/api/v1/audit-events`；仅page/sort/filter[actorUserId]/filter[action]/filter[resourceType]，无未声明time/outcome/export |

管理版本和路径显式固定，不探测fallback/v2 wrapper。catalog允许项grantable=true/denialReason=null；拒绝项grantable=false+OUTSIDE_ACTOR_SCOPE/SYSTEM_MANAGED/INACTIVE。读取不授权写入；role grant需权限子集+USER scope，group/dataScope grant需scope containment，写时重授权。影响当前用户成功后重新bootstrap并清旧cache。

## 7. 列表、字段、命令与错误

### 7.1 Closed query

v2 page[size]默认20、1–100；page[after] opaque，返回data/page。multi-value使用重复query key，不用逗号拼接。未知query/enum/sort、重复单值在客户端拒绝并提示，不透传URL垃圾值。UTC range为from-inclusive/to-exclusive；sort只选schema enum。

| Operation | filter白名单（均带filter[...]） | 默认sort |
| --- | --- | --- |
| listDocumentsV2 | documentType[]/status[]/renderStatus[]/orderId/ownerId/updatedFrom/updatedTo | `-updatedAt,-id` |
| listDeliveriesV2 | status[]/orderId/ownerId/groupId[]/milestone[]/exceptionSeverity[]/plannedFrom/plannedTo | `-updatedAt,-id` |
| listTasksV2 | origin[]/status[]/priority[]/taskType[]/assigneeId/groupId[]/sourceType[]/sourceId/dueBucket[] | `dueAt,id` |
| listOrganizationUsersV2 | status[]/roleId[]/groupId[]/search | `displayName,id` |

dueBucket只有OVERDUE/TODAY/UPCOMING/NO_DUE，无dueFrom/dueTo。mine=当前userId的assigneeId；system=origin SYSTEM；completed=status COMPLETED；team清mine筛选、只展示服务端scope。filter/sort/page size变化清cursor；activity/versions/comments用各自page/sort，不套业务filter。

### 7.2 Field-to-UI mapping

| 字段 | 消费边界 |
| --- | --- |
| capabilities/allowedTransitions | session functional permission+resource action+typed transition/requirements，缺失fail closed |
| version+ETag | 强ETag `^"v[1-9][0-9]*"$` 原样收发；缺ETag禁条件写，不从整数拼header |
| nullable number/owner/source/dueAt/render file | null显示未设置；visibility按discriminator，不旁路补隐藏label |
| Document currentVersion/render/relations | 使用嵌套DTO，不沿用旧v1扁平versionNo/renderStatus/fileId |
| Task dependencies/readonlyFields/completionMode | 全量/redacted语义，逐字段禁改，SOURCE_EVENT不可手工complete |
| DecimalString/UTC time | 金额数量不转JS number，time元素带datetime和时区 |
| ActivityPageV2/TaskCommentV2 | 文本转义、独立cursor，draft与已提交记录分离 |

### 7.3 命令、错误和恢复

- Cookie Session；CSRF/Request ID/Idempotency-Key/If-Match由runtime注入，条件由header matrix决定；create不拿Order ETag冒充新资源前提。
- 200/201权威DTO；202/网络未知/502/503保留operationId/API version/key/canonical body/原ETag，走`/api/v2/commands/status`+原X-Command-Operation；不生成新业务意图。
- 400 VALIDATION_FAILED与422 BUSINESS_RULE_VIOLATION使用typed meta.violations[]，映射error summary；v1按既有版本mapper。
- 401交runtime；403无功能权限；404资源不存在或不可见；409只含状态/依赖/幂等/下游事实/文件冲突；412 PRECONDITION_FAILED才是stale ETag；428缺前提；429按Retry-After。
- 412/409刷新后用户重新确认，不自动换ETag重放；确定失败修body后新key。
- 36个mutation按inventory的schema/resourceType/status分派。createDocumentVersion返回DOCUMENT_VERSION；createTaskComment/detachTaskCommentAttachment返回TASK_COMMENT，不能覆盖父聚合DTO。
- terminal SUCCEEDED先记成功，再hydration/invalidation；refetch失败保留成功receipt，不退成业务失败/换key。comment resultHref没有catalog独立GET，不编造getTaskCommentV2：刷新已声明listTaskCommentsV2，按receipt commentId定位，未加载到仍保留成功；父Task用getTaskV2获取最新ETag。
- write-only无read仅显示receipt，不为hydration旁路授权。成功刷新失败/202/unknown/failed-stable分别表现。

## 8. 权限与数据范围

七项additive权限唯一为delivery.progress/delivery.evidence/task.start/task.dependency/organization.tree.read/user.list/access.grantable.read。

| Operation | Functional permission | Resource capability |
| --- | --- | --- |
| startDeliveryV2 | delivery.progress | delivery.start |
| completeDeliveryMilestoneV2 | delivery.progress | delivery.completeMilestone |
| skipDeliveryMilestoneV2 | delivery.progress | delivery.skipMilestone |
| attachDeliveryEvidenceV2 | delivery.evidence | delivery.attachEvidence |
| detachDeliveryEvidenceV2 | delivery.evidence | delivery.detachEvidence |
| startTaskV2 | task.start | task.start |
| addTaskDependencyV2 | task.dependency | task.addDependency |
| removeTaskDependencyV2 | task.dependency | task.removeDependency |
| getCurrentOrganizationTreeV2 | organization.tree.read | 无mutation action |
| listOrganizationUsersV2 | user.list | 无mutation action |
| getGrantableAccessCatalogV2 | access.grantable.read | 无mutation action |

这11项禁止delivery.update/task.update/identity.user.read/identity.role.read作alias、OR guard或fallback。普通PATCH仍用update；v1 user get仍用identity.user.read。其余按catalog的permission/capability（如document.submit/review/finalize/issue/void，delivery.reassign/exception/correct/reopen/cancel，task.complete/cancel/reopen/reassign/comment）。

Delivery OWN=owner_user_id；Task OWN=assignee_user_id，未分派不因OWN可见；GROUP_SET按owner_group_id，空集合零行；ALL_ORG仅本组织。dependency写源/目标双TASK scope，目标还需task.read，越界hidden404。

组织树按非空GROUP_SET/ALL_ORG裁剪，空组空nodes；Users OWN仅本人。catalog不显示超可见项，read与role/scope写分离；Files需FILE scope+live resource scope+mutation/download权限。

后端rollout为seed/scope migration→authzVersion/session refresh→guard/capability→routes。SUPER_ADMIN七项+DELIVERY/ALL_ORG backfill；GROUP_LEADER/SALES仅新增organization.tree.read/user.list；custom role默认无新增。fixture镜像矩阵，不用角色判权限，不在前端任务实现migration。

## 9. Files tuple 与安全消费

| 场景/schema | resourceType | purpose | UI |
| --- | --- | --- | --- |
| DocumentRenderedFileReferenceV2 | DOCUMENT | RENDERED_OUTPUT | 只读，render worker关联 |
| DeliveryEvidenceV2：MILESTONE | DELIVERY | MILESTONE_EVIDENCE | milestone target，独立evidence权限 |
| DeliveryEvidenceV2：EXCEPTION | DELIVERY | EXCEPTION_EVIDENCE | exception target，非法tuple拒绝 |
| TaskCommentFileReferenceV2 | TASK | COMMENT_ATTACHMENT | comment fileIds，detach回TaskCommentV2 |

唯一link tuple=organization/file/resourceType/resourceId/purpose；UI只接closed union，不接自由字符串/object key/永久URL。statusHref/downloadIntentHref走same-origin批准operation；每次下载、过期或失败重新申请intent。

Files live resolver重查parent/owner/group/状态/权限，上传者无自动授权。不可见/跨组织/空scope hidden404；可见非AVAILABLE为409 FILE_NOT_READY。reassign后丢弃旧授权cache/intent。unlink需reason和审计，只解除link，保留文件/评论/正式历史。

Document无人工上传入口；Delivery/Task消费授权AVAILABLE fileId。上传transport/扫描未就绪仅阻塞附件路径，文本任务/计划/列表仍可做；不虚构Files v2 upload API。transfer复用隔离seam（credentials omit/no-referrer/header allowlist/expiry），不能把旧v1 href校验直接套v2 intent。

## 10. Query key 与 mutation invalidation

stage9-cache.ts使用`['v2','documents']`、`['v2','deliveries']`、`['v2','tasks']`、`['v2','workbench']`、`['v2','admin']`、`['v1','audit']`命名空间。detail含ID；list含operation/normalized filters/sort/cursor/page size；summary含session scope fingerprint/authzVersion/asOf/timeZone。v1/v2不混；epoch/组织/身份变化清旧cache并取消请求。

36条inventory mutationEffects为最小失效集合，逐operation精确比较；下表用于阅读，不替代机器行：

| Mutation组 | 必须失效的重点 |
| --- | --- |
| Document create/update/version | list/order documents/workbench/audit；update含detail/activity；version含versions/detail |
| Document relation | detail/list/order documents/activity/audit，不猜额外副作用 |
| Document lifecycle | detail/list/order documents/versions/activity/related tasks/workbench/audit；finalize另含files links；render retry按专属行 |
| Delivery create/update/progress/exception/correct/reopen/cancel | 对应detail/list/order delivery/activity及inventory明列related documents/tasks/workbench/audit |
| Delivery reassign | 对应集合+files authorization |
| Delivery evidence | detail/activity/files links/workbench/audit |
| Task create/update/start/complete/cancel/reopen | 对应detail/list/activity/source/workbench/audit；create含comments；complete/cancel/reopen含dependents |
| Task reassign/dependency | reassign含files authorization/source；dependency含dependents，严格按独立行 |
| Task create comment | detail/comments/activity/files links/source/workbench/audit |
| Task detach attachment | detail/comments/activity/files links/audit；返回TaskCommentV2 |

family统一映射：orders:documents/orders:delivery按orderId；related/source按已授权source标识；tasks:dependents失效受影响task detail family；files:authorization取消旧panel请求并丢内存intent。无可见ID只失效对应domain family，不探测隐藏关联。不用queryClient.clear处理普通mutation，不让refetch失败改写command成功。

## 11. 交互、可访问性、安全与性能

- initial loading/scope empty/filtered empty/offline/403/error/cursor invalid分开；hidden404不泄露存在性；schema validation+服务端violations，保留draft。
- WCAG2.1 AA：landmark/heading/label/description、键盘、focus、error summary、aria-live、不仅靠颜色；Dialog/Drawer trap/Escape/return focus；Timeline有序列表，活动增量加载。
- 320/390/720 CSS px、桌面、200%zoom：根无横向溢出，宽表局部滚动/卡片，ID/状态/动作可达。
- 文本转义、禁v-html；session/key/body/财务/文件不进storage/Service Worker；敏感URL不进日志/analytics。
- feature/lazy runtime按需加载，保留Stage8首屏与production startup；不引入新依赖/业务store/客户端总数聚合/虚拟滚动/系统重构。

## 12. 逐域 activation matrix

LOCAL READY表示Leader可立即分派；接口/代码依赖是正常任务顺序，不是root/发布/GitHub全局等待。本次实际开发激活为0。

| Task/域 | 可立即本地实现 | 本域后端/局部条件 | 真实集成/发布门禁 |
| --- | --- | --- | --- |
| FE39-A Audit（首棒） | LOCAL READY：v1 façade/list/route/menu/fixture browser | audit.read/session；旧接口存在 | 多scope真实API QA；远端push单独等待 |
| FE39-C Candidate消费 | LOCAL READY：原bundle/query/36effects/recovery tests | real模式需同bundle backend；production需promotion | v1/旧39ops/Stage8 startup回归 |
| FE39-T Tasks | LOCAL READY：list/form/detail/dependency/comments/readonly | TASK API/权限rollout/Files resolver；附件独立受限 | 自动规则/依赖并发/跨scope/Files真实QA |
| FE39-W Workbench | LOCAL READY：原子summary/3sections/10buckets | summary runtime和scope projection | 同快照/时区/计数与mutation验证 |
| FE39-D Documents | LOCAL READY：18ops/版本/状态/配置错误 | Document API/Worker；定稿/EMAIL合法配置 | render/scan/编号/签发真实链路 |
| FE39-L Delivery | LOCAL READY：17ops/里程碑/异常/改派/evidence | Delivery API/来源事实/Files resolver | Order→Delivery→Task/Audit/下游保护 |
| FE39-U Admin | LOCAL READY：3v2读+显式v1写 | tree/users/catalog runtime与权限scope rollout | 越权grant/session刷新真实回归 |
| FE39-I Shared集成 | LOCAL READY，同一owner逐slice串行 | 接入Stage8 source，显式记录candidate/formal模式 | 完整Web/production startup/URL与bundle门禁 |
| FE39-Q Real integration | test harness/场景可准备 | precise FE/BE revision/PG/账号/数据/adapter | 独立QA/发布/部署/最终验收分别OPEN |

顺序A→C→T/W（feature-local可并行）→D/L/U按域；I由同一owner随slice落地，Audit不等其他域全部完成。发现真实契约漂移只暂停对应operation并反馈原线程，不重开已接受总体设计。

## 13. 验证、交付与独立评审

本地自测记录Node/npm、precise revision、candidate digest、fixture/real模式和实际统计：

```bash
git diff --check
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm --prefix apps/web run test:unit
npm --prefix apps/web run test:smoke
npm --prefix apps/web test
npm --prefix apps/web run build
node apps/web/scripts/verify-production-boundary.mjs apps/web/dist
```

每包先focused，再按影响跑完整门禁；UI提供真实浏览器FIXTURE场景：桌面/720/390/320/200%zoom、键盘焦点、direct URL/空组、409/412/428、202/unknown、production startup。反例覆盖F-01非法tuple/F-02 redacted泄露/F-03 dependencyIds旁路/F-04缺bucket与授权空section/F-05 coarse-only/F-06 grantable矛盾。

真实集成独立记录FE/BE revision、digest、PG/migration版本、受控账号/数据：文件upload/scan/AVAILABLE/intent；Document lifecycle/render；Delivery correction/来源任务；Task source event/dependency/comment；summary与grant写；cross-org/空组/reassign race。未执行NOT VERIFIED，不用fixture替代。

架构师基于diff/测试/运行证据给通过/有条件通过/需要整改/无法确认。P0安全/数据/重复副作用；P1核心功能/错误版本/越权/权威状态；P2客观边界/可访问性/恢复/证据缺口；P3非阻断改善。P0/P1和阻断P2清零后才交独立测试角色，提供revision/环境/账号/数据/路由/预期/限制；Leader控制派发与风险接受。

本轮验证限文档、Git对象、bundle哈希及源码/契约映射。已有review的15positive/9negative和139/139 PASS作为历史独立证据引用，不宣称本轮重跑；generic comparator的oneOf disjointness仍NOT VERIFIED，专项exact gate接受不变。

## 14. 同步追踪与验证证据

| 已接受门禁 | 本文落点 | 实施/回归任务 |
| --- | --- | --- |
| F-01 Files response tuple | §6.1/6.2/6.3、§9 | C/D/L/T的closed tuple、download intent及attachment类型测试 |
| F-02 Task dependency redaction | §6.3、§8 | T的REDACTED泄露反例和source/target授权 |
| F-03 Tasks唯一口径 | §6.3、§7.1、§7.3 | C/T的MANUAL_ACTION、无dependencyIds、dueBucket、TASK_COMMENT、ActivityPageV2 |
| F-04 Workbench DTO | §6.4、§10 | W的required顶层、3/3/4 bucket、max20、原子failure |
| F-05 permission taxonomy | §5、§8 | C的11operation exact映射，L/T/U的coarse-only拒绝 |
| F-06 grantable/C-01～C-11 | §6.4、§7～10 | U的三collection/disjoint grantable；C/I/Q的版本/headers/recovery/cache回归 |

本轮从candidate Git blob独立重算19项candidateDigests和2项designDigests，21/21一致；按manifest原顺序重算bundle为`a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67`，OpenAPI为`1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3`。Stage8/candidate两个Git对象均存在；仅只读调查，不把其源码合入本次文档提交。
