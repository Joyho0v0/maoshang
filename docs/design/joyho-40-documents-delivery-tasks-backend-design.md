# JOYHO-40 Documents、Delivery、Tasks 后端详细设计

## 1. 文档控制

| 项目 | 值 |
| --- | --- |
| Issue | JOYHO-40 / `01a1f9f8-3bc9-7b54-87d8-dd958d87be8c` |
| 角色 | 高级 Web 后端架构师 |
| 基线 revision | `a02b7d3b42e8dcd266931b649f3540d409b5633a` |
| 当前任务起点 | `69a765e8288fdb8caa234e1e6635f93bb2df67b6`，与基线 tree `005eceed787408ecaeaa797f63aa15427d2aaa64` 完全相同 |
| 目标技术栈 | Vue 3 SPA；NestJS/Fastify REST；PostgreSQL 16；S3 兼容私有对象存储；API/Worker 同版本模块化单体 |
| 设计范围 | Documents、Delivery、Tasks、Workbench 聚合读取，以及相关 Identity/Audit 消费契约 |
| 设计状态 | **CONDITIONAL READY**：后端模块语义与实现边界可执行；正式 v2 契约晋升、前端联合复核和生产模板/发送配置尚未闭环 |
| 明确不包含 | 生产业务代码、SQL migration、生产数据库执行、部署、外部发送、业务最终验收 |

本文是实施前详细设计，不表示接口、表、渲染、发送或自动任务已经实现。专业 Web 后端开发工程师须依据后续任务包实施；实现完成后仍须经过独立代码/数据库评审和测试验证。

## 2. 输入基线、证据边界与结论分类

### 2.1 已批准的系统基线

以下结论来自已批准的 SYS-01/SYS-02 与 BE-DES-01，属于本设计不得擅自改变的系统级基线：

- 采用模块化单体，不拆分 Documents、Delivery、Tasks 微服务；API 与 Worker 共享版本和领域代码。
- PostgreSQL 是业务事实源；对象存储只保存文件对象，文件元数据与业务关联在数据库中。
- 授权必须同时满足 `session/account + permission + organization + data scope + resource state`；空 `GROUP_SET` 表示零数据权限。
- Documents 拥有 `Document`、`DocumentVersion`、`DocumentLine`、`DocumentRelation`、`DocumentTransition`、`TemplateDefinition` 语义；支持 QT、PI、SC、CI，PL 禁用。
- 文档生命周期必须区分审批、定稿、渲染和签发。定稿分配文号并形成不可变快照；签发不是定稿的别名。
- Delivery 与 Tasks 属于 Operations 模块；审计和报表只能读取其投影，不能拥有或回写业务事实。
- API 采用 JSON、OpenAPI、RFC 9457 Problem Details、游标分页、显式 command、`Idempotency-Key` 和 `If-Match`。
- Schema 演进采用 expand/migrate/contract；生产环境不依赖破坏性 down migration。

### 2.2 代码事实

在基线 tree 上直接核对得到：

- `apps/api/src/app.module.ts` 注册 Auth、Identity、Files、CRM、Catalog、Orders、Inventory、Receivables 和 v2 Controller；没有 Documents、Operations、Tasks 或 Workbench Controller/Service/Store。
- `packages/contracts/openapi/openapi.yaml` 的 v1 仅声明 11 个 Documents 操作和 4 个 Tasks 操作，模型字段较薄；没有 Delivery、Workbench、组织树或用户列表契约。这些 v1 路径目前也没有对应 Controller，因此不能视为已提供运行能力。
- `packages/contracts/openapi/v2/openapi.yaml` 当前冻结版本是 `2.1.1-review`，只覆盖 Catalog、Orders、Files、Inventory、Receivables 等现有域；不包含本设计的三个业务域。
- `packages/database/migrations/001` 至 `016` 没有 `documents`/`operations` 业务表。`013` 至 `016` 中的 `delivery_*` 是告警投递技术字段，不是业务 Delivery 聚合。
- `002_identity_authorization.sql` 只有 `document.read` 与 `document.finalize`，不足以表达审批、签发、作废以及 Delivery/Tasks 的最小权限。
- Identity 现有运行接口包含单用户读取、用户创建、角色/数据范围更新、禁用和审计列表；没有组织树和组织用户列表读取。
- Stage 8 实现 revision `1b8a5664404f46b7656520e178c308551a6c2a37` 只修改前端 `apps/web`，没有后端 schema、API 或本设计模块的实现，可作为前端并行约束，但不提供本设计能力。

### 2.3 合理推断与待验证

| 分类 | 结论 | 处理方式 |
| --- | --- | --- |
| 合理推断 | 现有 v1 Documents/Tasks 只是历史契约占位，而非可用能力 | 实施时由同一应用服务提供兼容适配，不据此复制第二套领域逻辑 |
| 合理推断 | 业务 Delivery 应放在既有 Operations 边界及独立 `operations` schema，而不是复用告警 delivery 字段 | 本设计冻结 |
| 待联合确认 | 前端是否接受 v2 候选 `2.2.0-review` 的字段、operationId、分页和错误矩阵 | 在 JOYHO-40 原线程与高级 Web 前端架构师复核 |
| 待产品/运营配置 | 合法模板、卖方主体、银行信息、编号规则、收件人与外部发送通道 | 不阻塞本地领域/API 实现；阻塞生产定稿/外发启用 |
| 待配置 | 自动任务精确阈值、节假日/当地时区规则、ReminderRule 清单 | 规则接口和幂等机制可先实现，生产规则启用必须使用批准配置 |

## 3. 范围、目标与排除项

### 3.1 目标能力

1. 对 QT/PI/SC/CI 提供创建、编辑草稿、版本、审批、定稿、异步渲染、签发、作废和关系追踪。
2. 对订单履约后段提供 Delivery 聚合、里程碑、异常、纠正/重开以及文件关联。
3. 对人工与系统任务提供依赖、分派、开始、完成、取消、重开、评论和活动时间线。
4. 提供权限和数据范围一致的 Workbench 聚合，以及前端管理页面所需的组织树、用户列表和审计读取。
5. 给出可落地的 PostgreSQL 表、约束、索引、事务、异步、迁移、回滚和验证方案。
6. 将设计拆成可由专业 Web 后端开发工程师执行、可由本角色评审、可由测试角色验证的任务包。

### 3.2 排除项

- 不改变 Orders、Inventory、Receivables、Files 或 Identity 的数据所有权。
- 不把文档 PDF/附件二进制存入 PostgreSQL，也不开放对象存储永久公网 URL。
- 不在本轮增加 PL；任何 PL 请求返回稳定业务错误，而不是悄悄映射为其他文档类型。
- 不实现电子签名、海关/承运商/银行实时集成，也不承诺外部发送提供商。
- 不建立独立全文搜索、消息中间件、缓存集群或报表数据仓库。
- 不修改现有 v1 OpenAPI 内容；不允许 v1 请求静默回退到 v2 或反向回退。
- 不用客户端隐藏按钮替代服务端授权与状态机校验。

## 4. As-Is / To-Be / Gap / Reuse / Migration

| 维度 | As-Is | To-Be | Gap 与处理 |
| --- | --- | --- | --- |
| Documents | v1 契约占位；无 Controller/Service/表 | v2 完整契约 + v1 兼容适配；独立 Documents 模块/schema | 新增领域、API、迁移、Worker；v1 只做投影 |
| Delivery | 无业务模型；仅存在告警投递技术字段 | Operations 内 Delivery 聚合、里程碑和异常 | 新增 v2 契约和 `operations` 表；禁止复用告警字段 |
| Tasks | v1 4 个占位操作；无实现/表 | 人工/系统任务、依赖、评论、活动和调度 | 新增领域与 Worker；v1 complete 适配到 v2 command |
| Workbench | 无统一聚合 | 单个受数据范围约束的只读聚合端点 | 新增只读 Query Service，不复制业务事实 |
| Files | 已有 Files Service 与私有对象语义 | 复用上传、扫描、授权下载；新增业务关联 | 不复制文件表/存储 adapter |
| Identity/Audit | 单用户、写命令、审计可用；树/用户列表缺失 | v2 管理契约复用 Identity Service，补树和列表查询 | 补只读 Store/Controller；不改变 Identity 所有权 |
| API 安全 | 已有 CSRF、If-Match、幂等和命令恢复基础设施 | 所有新 mutation 复用同一管线和 header 矩阵 | 禁止模块内自建第二套幂等表或 Problem 格式 |
| 数据库 | 001–016 | 追加 017/018 候选迁移 | 先 expand，后 integrity；编号实施前须由 Leader 避免冲突 |

可复用资产：`RequestSafetyGuard`、幂等 repository、command status、RFC 9457 filter、ETag/cursor 工具、Files Service、PostgreSQL pool、Worker outbox polling 模式、Identity 授权对象。需要新增的只是本域行为、存储和适配器。

## 5. 模块和依赖设计

### 5.1 模块边界

```text
Transport
  ├─ V2 Documents Controller ─┐
  ├─ V1 Compatibility Adapter ├─ Documents Application ─ Domain ─ Documents Store
  ├─ V2 Delivery Controller ──┼─ Operations Application ─ Domain ─ Operations Store
  ├─ V2 Tasks Controller ─────┘
  ├─ Workbench Query Controller ─ Workbench Query Service ─ read-only SQL/projections
  └─ Identity V2 Adapter ─ existing Identity application/store

Documents Application ──read──> Orders/CRM/Catalog/Receivables application ports
Documents/Operations ────use───> Files application port
Orders/Receivables/Inventory ─outbox──> Operations handlers
API transaction ─outbox──> Worker render / issue / scheduled-task processors
```

依赖约束：

- Domain 不依赖 NestJS、HTTP、SQL 或对象存储。
- Application 编排用例、权限语义和事务边界；Store 负责 PostgreSQL 映射。
- 跨模块读取只能经过公开 application port 或明确的只读投影，不能直接写对方表。
- Documents 可以在定稿时读取订单、客户、产品、收款与 Delivery 事实来构建快照，但定稿后快照不随源数据变化。
- Operations 接受其他模块的 outbox 事件，使用事件 ID 去重；不能把 Order 状态直接当自己的可写字段。
- Workbench 只返回摘要与导航引用，不能替代详情接口或写入任一业务域。

### 5.2 代码落点

实施建议落点如下，最终文件名可在不改变边界的前提下微调：

- `apps/api/src/modules/documents/{domain,application,infrastructure,transport}/`
- `apps/api/src/modules/operations/delivery/{domain,application,infrastructure,transport}/`
- `apps/api/src/modules/operations/tasks/{domain,application,infrastructure,transport}/`
- `apps/api/src/modules/workbench/{application,infrastructure,transport}/`
- `apps/worker/src/documents/`、`apps/worker/src/operations/`
- `packages/contracts/openapi/v2/` 及其生成物
- `packages/database/migrations/017_*`、`018_*`
- 对应 `tests/unit`、`tests/contract`、`tests/integration`、`tests/migration`

`AppModule` 只负责装配；不得把业务逻辑写入 Controller 或大幅继续扩张单一 `v2.controller.ts`。

## 6. 通用 API 契约

### 6.1 版本策略

- 当前正式候选保持 `2.1.1-review` 不变；本设计建议新增 **`2.2.0-review`** 候选，路径统一为 `/api/v2`。
- 只有 OpenAPI、类型、fixture、runtime validator、header matrix、breaking inventory 和前后端联合复核全部通过后，才能晋升正式 v2 artifact。
- v1 `packages/contracts/openapi/openapi.yaml` 及 baseline 必须字节级不变。历史 v1 的 11 个 Documents 与 4 个 Tasks 操作由同一 v2 应用服务做兼容适配；不向 v1 增加 Delivery、Workbench 或管理列表。
- v1 适配只投影 v1 已声明字段和枚举；例如拒绝后的 v2 文档状态仍为 `DRAFT`，v1 可通过最近审批决定投影 `REJECTED`。此投影不得反向污染领域状态。
- v1 与 v2 分别计算 canonical request 和幂等命名空间，禁止复用相同 key 导致跨版本碰撞。

### 6.2 通用字段与分页

- ID：RFC 4122 UUID 字符串。
- 时间：UTC RFC 3339 `date-time`，数据库使用 `timestamptz`。面向用户的当地日期由 `organization.timeZone` 解释，响应同时保留 UTC 时间。
- 金额：API 使用十进制定点字符串；数据库建议 `numeric(19,4)`。数量建议 `numeric(18,6)`。
- 资源均返回整数 `version >= 1` 和强 ETag：`"<resource-id>:<version>"`。
- 列表使用 `page[size]`，默认 20，范围 1–100；`page[after]` 是不透明 cursor，不接受 offset。
- cursor 至少编码固定排序键与 `id`，查询采用 keyset pagination。默认排序分别为文档 `-updatedAt,-id`、Delivery `-updatedAt,-id`、Tasks `dueAt,id`。
- 所有列表过滤必须在 SQL 与授权 data-scope 谓词中完成，不能先查全量再在内存中筛选。

### 6.3 Header 与命令恢复

| 场景 | 请求要求 | 成功响应要求 |
| --- | --- | --- |
| GET collection | session；可选 query | `X-Request-ID`、`Cache-Control: no-store` |
| GET resource | session | 上述 header + `ETag` |
| POST create/command | session、CSRF、`Idempotency-Key`；修改既有聚合时还需 `If-Match` | 201 带 `Location`；200/204 带新 `ETag`；异步或所有权未知时 202 |
| PATCH/PUT/DELETE mutation | session、CSRF、`Idempotency-Key`、`If-Match` | 新 `ETag`；DELETE 成功可为 204 |
| 202 | 上述通用 header | `Content-Location: /api/v2/commands/status`、`Retry-After` |
| 幂等重放 | 相同 operation、actor、organization、key、规范化请求体 | 原状态/响应 + `Idempotent-Replay: true` |

客户端在网络超时、连接中断或 202 后，使用原 `Idempotency-Key`、`X-Command-Operation`、`X-Request-ID` 调用 `/api/v2/commands/status`；在状态明确前不得换 key 重发。确定性校验失败修正请求后必须使用新 key。

### 6.4 通用错误语义

| HTTP | 适用条件 | 示例稳定 code | 可重试性 |
| --- | --- | --- | --- |
| 400 | JSON/query/header 格式错误 | `INVALID_REQUEST` | 修正后新请求 |
| 401 | 无有效 session | `AUTHENTICATION_REQUIRED` | 重新登录后 |
| 403 | 已知资源/集合且缺 functional permission | `PERMISSION_DENIED` | 否 |
| 404 | 特定资源不存在，或存在但被 organization/data scope 隐藏 | `RESOURCE_NOT_FOUND` | 否 |
| 409 | 状态、依赖、业务唯一性或并发冲突 | `STATE_CONFLICT`、`DEPENDENCY_CONFLICT` | 读取最新状态后 |
| 412 | ETag 已过期 | `PRECONDITION_FAILED` | GET 最新资源后 |
| 422 | 字段格式正确但业务规则不满足 | `VALIDATION_FAILED`、`DOCUMENT_TYPE_DISABLED` | 修正后新 key |
| 428 | mutation 缺 `If-Match`、CSRF 或 `Idempotency-Key` | `PRECONDITION_REQUIRED` | 补齐后 |
| 429 | 主体/组织命令限流 | `RATE_LIMITED` | 按 `Retry-After` |
| 503 | 依赖暂不可用且未取得所有权，或恢复状态仍未知 | `DEPENDENCY_UNAVAILABLE` / `COMMAND_STATUS_UNKNOWN` | 先恢复查询 |

Problem body 遵循 RFC 9457，至少包含 `type`、`title`、`status`、`code`、`detail`、`instance`、`requestId`；字段错误放在 `errors[]`，不得泄露 SQL、对象 key、栈或跨范围资源存在性。

## 7. Documents 详细设计

### 7.1 聚合与不变量

`Document` 是聚合根；`DocumentVersion` 是内容版本；`DocumentLine`、`DocumentRelation` 属于具体版本或文档关系；审批、转换、渲染和签发为 append-only 记录。

核心不变量：

1. 文档类型只允许 `QT | PI | SC | CI`；`PL` 返回 422 `DOCUMENT_TYPE_DISABLED`。
2. 一个文档只有一个当前版本；草稿内容只可在当前 `DRAFT` 版本上修改。
3. 内容提交后形成提交快照。被驳回后文档回到 `DRAFT`，内容变更必须创建新版本，不能原地改写已审内容。
4. 定稿事务分配不可复用的文号并持久化不可变业务快照、schemaVersion、templateVersion 和 contentHash；事务回滚可使编号未提交，但已提交编号即使之后作废也永不回收。
5. `FINALIZED` 内容不可修改；渲染失败不把文档退回 DRAFT，只更新独立 render status。
6. 签发只能基于 `FINALIZED` 且渲染成功、文件扫描通过的版本；同一渠道/收件人/版本的重复签发由幂等键与业务唯一键约束。
7. `VOIDED` 不可签发、修改或再次定稿；作废必须写原因与 actor，保留所有历史文件和审计。
8. 文档关系不强制 QT→PI→SC→CI 线性链，但关系两端必须同组织，禁止自环；`SUPERSEDES` 关系必须无环。

### 7.2 状态机

```text
DRAFT --submit--> REVIEW_PENDING --approve--> APPROVED --finalize--> FINALIZED --issue--> ISSUED
  ^                    |
  |------reject--------|

DRAFT / REVIEW_PENDING / APPROVED / FINALIZED / ISSUED --void(reason)--> VOIDED
```

- `reject` 不创建长期 `REJECTED` 主状态；它追加 review/transition 并回到 DRAFT，避免“REJECTED 是否可编辑”的二义性。
- 处于 `REVIEW_PENDING` 的版本内容冻结；重新提交前必须存在比被驳回版本更高的新版本。
- `ISSUED` 可以重复向不同批准渠道/收件人签发，但主状态保持 `ISSUED`。
- render status 独立为 `NOT_REQUESTED | PENDING | PROCESSING | SUCCEEDED | FAILED`。

### 7.3 快照构建

服务端按文档类型从 Orders、CRM、Catalog、Receivables 和 Delivery 公开读取端口构建 canonical snapshot。快照至少包含：

- 卖方/买方主体、地址、税务与联系人快照；
- 订单号、币种、贸易术语、运输/目的地、付款条款；
- 行项目 SKU、描述、数量、单位、单价、折扣、税费、合计；
- PI/SC 所需商业条款，CI 所需已完成/确认的履约事实；
- 关系文档引用、源资源 ID 与源 version；
- 受控 `overrides`，只允许 schema 白名单字段，不接受任意 JSON 替换法律/金额核心事实。

同一请求的 snapshot builder 必须确定性排序和规范化小数/空值，content hash 使用 canonical JSON。模板只负责展示，不能重新计算业务金额或改变文档事实。生产启用前必须批准卖方主体、银行账户、编号系列和模板版本；缺配置返回 422 `DOCUMENT_CONFIGURATION_INCOMPLETE`。

### 7.4 v2 API 契约

| operationId | 方法与路径 | 语义 | 成功 |
| --- | --- | --- | --- |
| `listDocuments` | `GET /api/v2/documents` | 全局范围内列表；filter: type/status/renderStatus/orderId/ownerId/updatedFrom/updatedTo；sort 白名单 | 200 page |
| `listOrderDocuments` | `GET /api/v2/orders/{orderId}/documents` | 单订单文档列表 | 200 page |
| `getDocument` | `GET /api/v2/documents/{documentId}` | 当前版本摘要、关系、capabilities、allowedTransitions | 200 + ETag |
| `createOrderDocument` | `POST /api/v2/orders/{orderId}/documents` | 从订单创建 DRAFT；需订单 `If-Match` | 201 |
| `updateDocumentDraft` | `PATCH /api/v2/documents/{documentId}` | 更新标题、受控 overrides 和 owner；仅 DRAFT | 200 + ETag |
| `listDocumentVersions` | `GET /api/v2/documents/{documentId}/versions` | 版本历史 | 200 page |
| `getDocumentVersion` | `GET /api/v2/documents/{documentId}/versions/{versionId}` | 版本快照、行、关系、review/render 摘要 | 200 + ETag |
| `createDocumentVersion` | `POST /api/v2/documents/{documentId}/versions` | 从最近版本/最新源事实创建新 DRAFT 版本 | 201 |
| `submitDocument` | `POST /api/v2/documents/{documentId}/submit` | 校验并提交当前版本 | 200/202 |
| `approveDocument` | `POST /api/v2/documents/{documentId}/approve` | 审批通过；reviewer 不得等于提交人（除非显式超级管理员例外配置） | 200/202 |
| `rejectDocument` | `POST /api/v2/documents/{documentId}/reject` | 必填 reason，回到 DRAFT | 200/202 |
| `finalizeDocument` | `POST /api/v2/documents/{documentId}/finalize` | 锁定、分号、快照并排队渲染 | 202 |
| `retryDocumentRender` | `POST /api/v2/documents/{documentId}/render-retries` | 仅 FAILED；为同一版本新建 attempt | 202 |
| `issueDocument` | `POST /api/v2/documents/{documentId}/issue` | 渠道 `DOWNLOAD_READY | EMAIL`；外部发送异步 | 200/202 |
| `voidDocument` | `POST /api/v2/documents/{documentId}/void` | 必填 reason；追加作废记录 | 200/202 |

重要请求字段：

- create：`documentType`、`title?`、`ownerUserId?`、`templateKey?`、`relatedDocumentIds[]?`。
- update：`title?`、`ownerUserId?`、`templateKey?`、`overrides?`；至少一个字段。
- submit：`note?`；approve：`note?`；reject/void：`reason`，1–1000 字符。
- issue：`channel`、`recipientIds[]?`、`message?`。服务端根据受保护联系人解析地址，响应不回显完整敏感地址。

Document response 至少包含：`id`、`organizationId`、`orderId`、`documentType`、`status`、`number?`、`title`、`owner`、`currentVersion`、`render`、`relations[]`、`capabilities[]`、`allowedTransitions[]`、`createdAt`、`updatedAt`、`version`。前端不得根据角色名自行推导按钮。

### 7.5 Documents 事务与锁

- create/update/version/submit/approve/reject/void：单聚合短事务，先锁 `document`，再按 `version`、`review/transition/outbox` 的固定顺序写入。
- finalize：按 `number_series -> document -> current document_version` 的固定顺序 `FOR UPDATE`；递增系列、写 snapshot/hash/number、transition、render job/outbox 在同一事务中完成。外部渲染不在事务内。
- Worker 通过 `FOR UPDATE SKIP LOCKED` 认领 render job，提交认领后再调用渲染 adapter；结果写新短事务。`(document_version_id, attempt_no)` 唯一。
- issue：API 事务只验证 finalized/render/file 状态并创建 issue attempt/outbox；外部邮件/通道在 Worker 调用。provider message id 和结果追加保存。
- 所有跨模块源读取在 finalize 前完成，并把读取的 `sourceVersion` 写进快照；若源 version 与命令前提不一致，返回 409，不在长事务中等待外部模块。

## 8. Delivery 详细设计

### 8.1 聚合和生命周期

一个订单最多一个活动 `Delivery` 聚合，属于订单 organization/group，记录 owner、整体状态和当前里程碑。Delivery 不拥有订单、库存或收款状态。

Delivery 状态：

```text
PLANNED --start--> IN_PROGRESS --complete RECEIVED--> COMPLETED
                 |       |
                 |       +--report exception--> BLOCKED --resolve--> IN_PROGRESS
                 +--cancel(reason)--> CANCELLED
COMPLETED/CANCELLED --reopen/correct with permission and guard--> IN_PROGRESS/PLANNED
```

标准里程碑顺序：`FOB_COMPLETED -> SHIPPED -> ARRIVED_PORT -> RECEIVED`。FOB 既是订单/履约来源事实，也是 Delivery 的起始快照；系统可以在订单到达批准的 FOB 状态后经 outbox 自动 `ensureDelivery`，但重复事件不得创建重复聚合。

每个 milestone 包含 `status=PENDING|COMPLETED|SKIPPED`、plannedAt、actualAt、location、note 和 source reference。after-sales/repurchase 以系统 Task 表达，不阻塞 Delivery 完成。

### 8.2 纠正、重开与异常规则

- 正常业务不提供任意“回滚状态”。错误录入通过 `correct/reopen` command 追加 correction event，不删除历史。
- 只有 `delivery.reopen` 权限可重开；必填 reason。
- 若目标里程碑之后已有完成里程碑、已定稿 CI、库存/收款等不可逆下游事实，则返回 409 `DOWNSTREAM_FACT_CONFLICT`，改走补偿记录或新文档版本。
- 异常包含 `category`、`severity`、`summary`、`details?`、`status=OPEN|RESOLVED`、`resolution?`。有 OPEN 的 HIGH/CRITICAL 异常时 Delivery 为 BLOCKED，不能完成下一里程碑。
- “retry”只指相同幂等命令的恢复/重放；确定性失败修复数据后必须使用新 key，不提供不受约束的 retry 状态转换。

### 8.3 v2 API 契约

| operationId | 方法与路径 | 语义 | 成功 |
| --- | --- | --- | --- |
| `listDeliveries` | `GET /api/v2/deliveries` | filter: status/orderId/ownerId/groupId/milestone/dueBefore/exceptionSeverity | 200 page |
| `getOrderDelivery` | `GET /api/v2/orders/{orderId}/delivery` | 订单 Delivery 详情；无资源时 404 | 200 + ETag |
| `getDelivery` | `GET /api/v2/deliveries/{deliveryId}` | 聚合、milestones、open exceptions、references、capabilities | 200 + ETag |
| `createDelivery` | `POST /api/v2/orders/{orderId}/delivery` | 手工兜底创建；正常由来源事件 ensure | 201 |
| `updateDelivery` | `PATCH /api/v2/deliveries/{deliveryId}` | owner、计划时间、允许编辑的地址/备注 | 200 |
| `startDelivery` | `POST /api/v2/deliveries/{deliveryId}/start` | PLANNED→IN_PROGRESS | 200/202 |
| `completeDeliveryMilestone` | `POST /api/v2/deliveries/{deliveryId}/milestones/{milestoneCode}/complete` | actualAt/location/note/files | 200/202 |
| `skipDeliveryMilestone` | `POST /api/v2/deliveries/{deliveryId}/milestones/{milestoneCode}/skip` | 仅配置允许的里程碑，必填 reason | 200/202 |
| `reportDeliveryException` | `POST /api/v2/deliveries/{deliveryId}/exceptions` | 新增异常 | 201 |
| `resolveDeliveryException` | `POST /api/v2/deliveries/{deliveryId}/exceptions/{exceptionId}/resolve` | 必填 resolution | 200/202 |
| `reopenDelivery` | `POST /api/v2/deliveries/{deliveryId}/reopen` | 受控纠正/重开 | 200/202 |
| `cancelDelivery` | `POST /api/v2/deliveries/{deliveryId}/cancel` | 无不可逆下游事实时取消 | 200/202 |

Delivery response 至少包含：`id`、`organizationId`、`order` 摘要、`owner`、`status`、`currentMilestone`、`milestones[]`、`openExceptions[]`、`references[]`、`capabilities[]`、`allowedTransitions[]`、`createdAt`、`updatedAt`、`version`。

所有文件字段只接受已经属于同 organization、扫描通过且 actor 有读权限的 `fileId`。服务端调用 Files application port 创建业务关联；禁止接受对象 key 或客户端 URL。

### 8.4 Delivery 事务和并发

- 每个 command 先锁 Delivery，再按 milestone/exception/event/outbox 的固定顺序写入。
- 来源事件去重键为 `(consumer_name, source_event_id)`；`delivery(order_id)` 在组织内唯一，`ensure` 使用 `INSERT ... ON CONFLICT` 后读取。
- complete milestone 在一个事务内校验前序、OPEN 阻塞异常、ETag，写 actual fact、聚合 version、event 和 outbox。
- 跨模块副作用（例如生成 RECEIVED follow-up task）由 outbox 在事务提交后处理；消费者按 source event 幂等。

## 9. Tasks 详细设计

### 9.1 模型与不变量

Task 来源：`MANUAL | SYSTEM`；状态：`OPEN | IN_PROGRESS | COMPLETED | CANCELLED`；优先级：`LOW | NORMAL | HIGH | URGENT`。

字段至少包括 `taskType`、`title`、`description?`、`sourceType?`、`sourceId?`、`assigneeUserId?`、`ownerGroupId`、`dueAt?`、`timeZone`、`priority`、`progress`、`completionMode`、`ruleKey?` 和 `occurrenceKey?`。

不变量：

- `OPEN` progress = 0；`IN_PROGRESS` progress = 1–99；`COMPLETED` progress = 100；`CANCELLED` 保留取消前进度但不得为 100。
- `completionMode=SOURCE_EVENT` 的系统任务不能由普通 complete command 完成；只有匹配的来源事件可完成。
- SYSTEM task 的 `taskType/source/ruleKey/occurrenceKey`、owner organization/group 和核心描述只读；允许有权限的用户重分配、添加评论，是否允许调整 dueAt 由 rule manifest 决定。
- 依赖必须同 organization；禁止自依赖、重复边和有向环。所有 prerequisite 完成前不能 start/complete。
- 若 dependent 已 IN_PROGRESS/COMPLETED，重开其 prerequisite 返回 409。
- comment 和 activity append-only；编辑/删除必须另立合规需求，本轮不提供。
- 自动任务唯一键建议 `(organization_id, rule_key, source_type, source_id, occurrence_key)`；重复事件只更新幂等状态，不创建重复 task。

建议首批 rule key（生产启用前需阈值配置）：`customer.review.due`、`quote.follow_up`、`payment.due`、`payment.overdue`、`delivery.progress`、`delivery.after_sales`、`delivery.repurchase`、`handoff.required`。

### 9.2 v2 API 契约

| operationId | 方法与路径 | 语义 | 成功 |
| --- | --- | --- | --- |
| `listTasks` | `GET /api/v2/tasks` | filter: status/priority/taskType/origin/assigneeId/groupId/sourceType/sourceId/due bucket | 200 page |
| `getTask` | `GET /api/v2/tasks/{taskId}` | 详情、依赖、comments 摘要、capabilities | 200 + ETag |
| `createTask` | `POST /api/v2/tasks` | 仅 MANUAL；可带 dependencyIds | 201 |
| `updateTask` | `PATCH /api/v2/tasks/{taskId}` | title/description/dueAt/priority/progress 的允许子集 | 200 |
| `startTask` | `POST /api/v2/tasks/{taskId}/start` | OPEN→IN_PROGRESS | 200/202 |
| `completeTask` | `POST /api/v2/tasks/{taskId}/complete` | 手工任务或 MANUAL_ACTION 系统任务完成 | 200/202 |
| `cancelTask` | `POST /api/v2/tasks/{taskId}/cancel` | 必填 reason | 200/202 |
| `reopenTask` | `POST /api/v2/tasks/{taskId}/reopen` | COMPLETED/CANCELLED→OPEN；校验依赖影响 | 200/202 |
| `reassignTask` | `POST /api/v2/tasks/{taskId}/reassign` | assigneeUserId 或 null；目标用户须同组织且有效 | 200/202 |
| `addTaskDependency` | `POST /api/v2/tasks/{taskId}/dependencies` | 加前置任务并做环检测 | 201 |
| `removeTaskDependency` | `DELETE /api/v2/tasks/{taskId}/dependencies/{dependsOnTaskId}` | 仅任务尚未完成且依赖未被消费 | 204 |
| `listTaskComments` | `GET /api/v2/tasks/{taskId}/comments` | append-only 评论列表 | 200 page |
| `createTaskComment` | `POST /api/v2/tasks/{taskId}/comments` | 新增评论，可引用已授权 fileIds | 201 |
| `listTaskActivity` | `GET /api/v2/tasks/{taskId}/activity` | 状态、分配、规则和评论活动时间线 | 200 page |

Task response 至少包含：`id`、`organizationId`、`origin`、`taskType`、`source`、`title`、`description?`、`status`、`priority`、`progress`、`assignee?`、`ownerGroup`、`dueAt?`、`timeZone`、`dependencies` 摘要、`capabilities[]`、`allowedTransitions[]`、`createdAt`、`updatedAt`、`version`、`readonlyFields[]`。前端不得猜测 SYSTEM task 哪些字段可编辑。

### 9.3 Scheduler 与来源事件

- Rule manifest 是版本化配置，定义 source event、dueAt 计算、当地时区、completion mode、可编辑字段和去重 occurrence；不把可执行代码存在数据库 JSONB。
- 事件驱动规则优先；真正的时间规则由 `scheduled_job` 表生成，下次运行时间使用 UTC 保存，计算时显式使用 organization IANA timezone。
- Worker 用 `(run_at,id)` 游标和 `FOR UPDATE SKIP LOCKED` 小批量认领，设置 lease owner/expiry；外部调用在事务外。
- 失败采用有上限的指数退避和 dead-letter 状态；每次 attempt 有 request/trace id。超过阈值产生告警，不无限重试。

## 10. Workbench 与管理读取契约

### 10.1 Workbench

`GET /api/v2/workbench/summary?asOf=<date-time>&timeZone=<IANA>`，operationId `getWorkbenchSummary`。

返回：

- `tasks.today/upcoming/overdue/unassigned` 数量及每组最多 N 条导航摘要；
- `documents.reviewPending/renderFailed/recentlyIssued`；
- `deliveries.blocked/milestonesDue/openExceptions`；
- 允许复用的 Orders/Receivables 摘要引用，但不复制其计算逻辑；
- `generatedAt`、`asOf`、`timeZone`、`appliedScope`。

Query Service 使用同一 authorization scope predicate，一次请求内用 CTE/有限并行查询生成一致摘要。不在首版增加缓存；若测量后需要缓存，key 必须包含 organization、actor scope version、timezone 和过滤条件，且不能跨权限共享。

### 10.2 Identity/Audit 消费契约

为前端管理页面补齐以下 v2 adapter/query，不改变 Identity 所有权：

| operationId | 路径 | 现状/设计 |
| --- | --- | --- |
| `getCurrentOrganizationTree` | `GET /api/v2/organizations/current/tree` | 新增受范围裁剪的树查询；节点含 id/name/parentId/path/status/capabilities |
| `listOrganizationUsers` | `GET /api/v2/organizations/{organizationId}/users` | 新增 cursor 列表与 status/role/group/search 过滤 |
| `getUser` | `GET /api/v2/users/{userId}` | 复用现有 Identity 查询 |
| `createOrganizationUser` | `POST /api/v2/organizations/{organizationId}/users` | 复用现有命令与安全管线 |
| `replaceUserRoleBindings` | `PUT /api/v2/users/{userId}/role-bindings` | 复用现有命令；If-Match |
| `replaceUserDataScopeGrants` | `PUT /api/v2/users/{userId}/data-scope-grants` | 复用现有命令；If-Match |
| `disableUser` | `POST /api/v2/users/{userId}/disable` | 复用现有命令；禁止自我锁死的既有规则 |
| `listAuditEvents` | `GET /api/v2/audit-events` | 复用现有审计查询，增加 cursor schema 的正式 v2 描述 |

如果 Stage 9 范围只接受读取端点，写操作可继续由现有 v1 管理契约承载，但前端必须显式配置版本，不得猜测路径；该选择属于联合契约确认项，不影响三个业务域的数据设计。

## 11. 权限、范围与 capability

### 11.1 权限候选

在现有 permission seed 上追加最小权限：

- Documents：`document.read/create/update/submit/review/finalize/issue/void`
- Delivery：`delivery.read/manage/exception/reopen`
- Tasks：`task.read/create/update/complete/reassign/manage`
- Workbench：`workbench.read`

其中 `manage` 不能绕过 organization/data scope/state guard；它只代表功能权限集合。角色到权限的最终 seed 映射必须由批准的业务矩阵确认，不能由 migration 作者凭角色名称推断。

### 11.2 数据范围

- `OWN`：资源 owner/assignee 是当前用户；对未分派任务只在显式 `task.manage` 且组范围内可见。
- `GROUP_SET`：资源 `owner_group_id` 在 grant 集合；空集合返回零行。
- `ALL_ORG`：当前 organization 内全部；仍不能跨 organization。
- 详情访问把不可见资源统一映射 404；列表 SQL 必须直接带范围谓词。
- 跨端响应的 `capabilities[]` 是服务端根据当前 actor、资源状态和 scope 计算的可执行 action；`allowedTransitions[]` 是状态机允许且 actor 有权限的交集。

推荐 capability 值与 operationId 对齐，如 `document.update`、`document.submit`、`delivery.completeMilestone`、`task.reassign`。服务端执行 command 时仍重新校验，不能信任客户端回传 capability。

## 12. PostgreSQL 物理设计

所有表使用小写 `snake_case`、UUID 主键、`organization_id`、`created_at/updated_at timestamptz`；可变聚合使用 `version bigint not null default 1`。枚举优先 `text + check`，便于 expand/contract。所有外键列建立索引；跨组织关系使用组合 FK 或在事务/trigger 中强制同 organization。首版不分区，不以 RLS 替代应用授权。

### 12.1 `documents` schema

| 表 | 关键字段与约束 | 关键索引 |
| --- | --- | --- |
| `document` | id；organization_id；order_id；type check QT/PI/SC/CI；status；owner_user_id/group_id；current_version_id；document_number nullable；version | unique `(organization_id,id)`；unique partial `(organization_id,document_number) where document_number is not null`；`(organization_id,order_id,updated_at desc,id desc)`；scope/status 索引 |
| `document_version` | document_id；version_no > 0；status；template_key/version；schema_version；snapshot jsonb；content_hash；render_status；created_by | unique `(document_id,version_no)`；`(document_id,created_at desc,id desc)`；partial render failed/pending |
| `document_line` | version_id；line_no；source_line_id；sku/description；quantity numeric(18,6)；unit_price/amount numeric(19,4)；currency | unique `(version_id,line_no)`；`version_id` |
| `document_relation` | from_document_id；to_document_id；relation_type | unique triple；两端索引；check 非自环 |
| `document_review` | document_id/version_id；decision SUBMITTED/APPROVED/REJECTED；actor；reason/note；created_at | `(document_id,created_at desc,id desc)`；partial pending review 查询由 document/status 索引支持 |
| `document_transition` | document_id/version_id；from/to；command；actor；request_id；reason；created_at | `(document_id,created_at desc,id desc)` |
| `template_definition` | organization_id nullable（null 为系统模板）；template_key/version；document_type；schema_version；renderer_key；status；definition jsonb；content_hash；valid_from/to | unique `(organization_id,template_key,version)`；partial active lookup；definition 只存受 schema 校验的展示结构，不存可执行代码 |
| `number_series` | organization_id；document_type；period_key；prefix；next_value；padding；version | unique `(organization_id,document_type,period_key)` |
| `render_attempt` | version_id；attempt_no；status；file_id；error_code；lease/started/finished；trace_id | unique `(version_id,attempt_no)`；partial `(status,created_at,id)` pending |
| `issue_attempt` | version_id；channel；recipient_fingerprint；status；provider_message_id；error_code；created_at | 业务去重 unique；partial pending 索引 |

`snapshot` 只保存版本化结构化快照；常用过滤字段必须是列，不能依赖任意 JSONB 查询。若确有 JSONB 内检索需求，再根据 `EXPLAIN (ANALYZE, BUFFERS)` 增加表达式/GIN 索引。

### 12.2 `operations` schema

| 表 | 关键字段与约束 | 关键索引 |
| --- | --- | --- |
| `delivery` | id；organization_id；order_id；owner_user/group；status；current_milestone；version | unique `(organization_id,order_id)`；`(organization_id,status,updated_at desc,id desc)`；scope/owner 索引 |
| `delivery_milestone` | delivery_id；code；sequence_no；status；planned_at/actual_at；location；note；completed_by | unique `(delivery_id,code)` 和 `(delivery_id,sequence_no)`；partial `(planned_at,id) where status='PENDING'` |
| `delivery_exception` | delivery_id；category；severity；summary/details；status；resolution；reported/resolved actor/time | `(delivery_id,status,created_at desc,id desc)`；scope/open severity 索引 |
| `delivery_event` | delivery_id；event_type；payload；actor/source_event；request/trace；created_at | `(delivery_id,created_at desc,id desc)`；unique consumer/source event where present |
| `task` | organization/group；origin；task_type；source_type/id；rule/occurrence；title/description；assignee；due_at/time_zone；priority/status/progress；completion_mode；version | auto-task partial unique；`(organization_id,assignee_user_id,status,due_at,id)`；`(organization_id,owner_group_id,status,due_at,id)`；source 索引；overdue partial 索引 |
| `task_dependency` | task_id；depends_on_task_id；created_by/time | unique pair；双向索引；check 非自依赖 |
| `task_comment` | task_id；author；body；created_at | `(task_id,created_at,id)` |
| `task_activity` | task_id；activity_type；payload；actor/source_event；request/trace；created_at | `(task_id,created_at,id)`；source event unique where present |
| `reminder_rule` | organization_id nullable；rule_key；manifest_version；enabled；config jsonb；effective_from/to；version | unique active `(organization_id,rule_key)`；仅保存通过 manifest schema 校验的阈值/时区/开关，不存可执行代码 |
| `scheduled_job` | job_type；dedupe_key；payload；status；run_at；attempt/max_attempts；lease_owner/expires；last_error_code；created/updated | unique `(job_type,dedupe_key)`；partial `(run_at,id) where status in ('PENDING','RETRY')`；lease recovery 索引 |

task dependency 的无环性不能只靠 CHECK。Application 在同一事务中获得相关 task advisory lock（按 UUID 排序），用 recursive CTE 检查可达性后插入；并发测试必须证明不能形成环。

### 12.3 文件关联

不在 Documents/Operations 复制文件元数据。若现有 Files schema 的 resource reference 不能表达多业务关联，新增通用关联应由 Files 所有者提供，例如 `files.resource_link(file_id, organization_id, resource_type, resource_id, relation_type, created_at)`，并由 Files Service 校验：

- 同 organization、文件状态可用、扫描通过；
- actor 对文件和目标业务资源都有权限；
- 下载每次重新授权并生成短时签名 URL；
- 业务资源作废/取消只撤销业务关联，不物理删除审计所需对象。

这是跨模块共享表变更，实施前由首席 Web 系统架构师确认是扩展现有 Files reference 还是新增 link 表；在裁决前，本域只依赖 `linkFile/unlinkFile/authorizeDownload` application port，不直接写 Files 表。

## 13. 一致性、缓存、异步与失败恢复

- API 命令、本域聚合、transition/activity 和 outbox 同事务提交；跨模块与外部系统最终一致。
- 幂等记录与业务写必须通过现有 transaction context 原子提交；禁止“先写幂等成功、后写业务”。
- 所有事务短小，不在事务内渲染、发邮件、访问对象存储或等待外部服务。
- 多行锁按稳定键排序；Documents finalize 固定 `number_series -> document -> version`，Delivery 固定 `delivery -> milestone/exception`，Task dependency 固定 UUID 顺序。
- Worker 使用有界批次、lease、`SKIP LOCKED`、最大 attempts 和 dead-letter；重复投递由业务唯一键/来源事件 ID 收敛。
- 首版不增加业务缓存。浏览器和中间层响应统一 `Cache-Control: no-store`。如果后续为 Workbench 加缓存，必须有 scope-aware key 和明确失效/SLA。
- 对象存储、渲染、邮件 adapter 需要 timeout、有限重试、错误分类与熔断；确定性错误不重试。

## 14. 安全、隐私与审计

- 所有 mutation 经过认证、CSRF、functional permission、organization/data-scope、state、If-Match 和 idempotency 校验。
- recipient email、银行账户等敏感字段在日志/Problem/普通响应中掩码；完整值仅存在批准的数据源/加密配置，快照按最小必要保存。
- `snapshot`、comments、notes、overrides 均有长度/schema 上限；禁止 HTML/模板表达式直接执行。渲染模板使用受限占位符与已转义数据。
- 文件名、MIME、size 和 scan 状态由 Files Service 判定；不信任扩展名，不允许业务 API 接收对象 key。
- 审计至少记录 actor、service principal、organization、action、resource、before/after 摘要或字段 diff、reason、requestId、traceId、idempotency key hash、结果和时间。
- approval/finalize/issue/void/reopen/reassign/role/scope 变更是高价值审计；审计写失败遵循现有安全失败策略，不得静默成功。
- 外部发送必须有收件人 allow policy、速率限制和可追踪 provider id；未配置 provider 时 EMAIL capability 不返回，命令返回受控 422/503，而不是使用开发 fake adapter。

## 15. 可观测性与 SLO 证据

### 15.1 结构化日志

统一字段：`timestamp`、`level`、`service`、`module`、`operationId`、`requestId`、`traceId`、`actorId`（可散列）、`organizationId`、`resourceType/id`、`commandStatus`、`durationMs`、`errorCode`。不得记录完整 snapshot、comment、email、银行信息或签名 URL。

### 15.2 指标

- API：每 operationId 的请求量、p50/p95/p99、4xx/5xx、412/409/428、幂等 replay 和 command unknown。
- Documents：各状态数量、review age、finalize duration、render queue depth/age/success/failure、issue result。
- Delivery：里程碑逾期、blocked age、open exception 数量/严重度、reopen/correction 次数。
- Tasks：today/upcoming/overdue、unassigned、rule dedupe、scheduled job lag、attempt/dead-letter。
- DB：事务/lock wait、deadlock、慢查询、连接池等待；重点验证列表索引和 finalize number-series 争用。

告警以可操作条件为准：render/job 最老 age 超阈值、dead-letter > 0、高价值审计失败、command unknown 持续、number series 冲突/锁等待异常、跨模块事件积压。阈值由系统 SLO 配置，不在实现中硬编码。

## 16. Migration 与回滚设计

### 16.1 候选迁移序列

当前最后 migration 是 `016`，建议 Leader 在并行开发前保留序号；若已有其他任务占用，实施者只能前移编号，不能覆盖或重排历史。

1. `017_documents_operations_expand.sql`
   - 创建 `documents`、`operations` schema 和表、基础 FK、check、唯一键、索引；
   - 追加 permission 定义，但角色映射仅按已批准矩阵；
   - 新表为空，不修改旧表语义；应用 N-1 可安全忽略。
2. `018_documents_operations_integrity.sql`
   - 增加需要阶段验证的组合 FK/不可变保护/一致性 trigger；
   - 安装批准的 rule/template manifest metadata；
   - 增加并发/无环/唯一性保护所需函数，函数需固定 `search_path` 并最小权限。

没有旧业务数据需要回填。若实施时发现历史 prototype 数据，只能通过单独、可审计、可重跑的 importer 迁移；不得把 localStorage/mock fixture 当生产真相。

### 16.2 验证矩阵

- Fresh：从空库依次执行 001→018，运行 schema smoke、FK 索引检查和应用启动。
- Upgrade：真实 016 快照副本执行 017→018，证明旧 API 回归不受影响。
- Dual version：N-1 应用在扩展 schema 上可启动/读写既有模块；N 应用在新 schema 上通过。
- Constraint negative：跨组织 FK、重复文号、非法状态/进度、自依赖、重复自动任务必须失败。
- Concurrency：同系列并行 finalize 文号不重复；同事件并发 ensure Delivery/Task 不重复；依赖并发不能成环；Worker lease 不重复执行外部副作用。
- Query：关键列表执行 `EXPLAIN (ANALYZE, BUFFERS)`，不得出现无界全表扫描；验证 cursor 无重复/漏项。
- Migration hygiene：检查所有 FK 有索引、函数权限最小、statement/lock timeout 有界、迁移可在维护窗口内完成。

### 16.3 回滚

- 新表尚无有效业务数据时，可在隔离环境执行 pre-data down 删除 018/017 所有自有对象，用于开发验证。
- 一旦存在业务数据，生产回滚只回滚应用版本并保留 additive schema；问题通过 forward-fix 修复，不执行 destructive down。
- 已分配文号、定稿快照、审计、issue attempt、Delivery fact、Task activity 不物理回滚；使用 void/correction/compensation。
- 正式生产 migration 与部署需要单独授权、备份/恢复证据和 DevOps 维护窗口，不由本设计自动授权。

## 17. 测试与验收矩阵

| 层级 | 必测内容 |
| --- | --- |
| Unit | 每个状态机正反路径；snapshot canonicalization/hash；capability；Task progress/依赖；Delivery milestone；错误映射 |
| Contract | 所有 operationId request/response/Problem/header；closed schema；v1 byte identity；v1 adapter 投影；v2 breaking gate |
| Integration | PostgreSQL store、scope SQL、ETag、幂等原子性、outbox、Files port、command recovery、游标分页 |
| Migration | fresh/upgrade/dual-version/negative/concurrency/query plan/forward-fix |
| Worker | lease、重复投递、超时、重试上限、dead-letter、render/issue adapter failure |
| Security | 401/403/hidden-404、空 GROUP_SET、跨组织引用、越权 file、CSRF、缺 header、敏感信息泄露 |
| E2E | 文档 create→submit→approve→finalize→render→issue；reject/new version；Delivery blocked/resolve/complete；Task auto/manual/dependency/reopen；Workbench 范围 |
| Regression | Stage 8 Inventory/Receivables v2；现有 Orders/Files/Identity；v1 原有契约和响应 header |

完成证据必须包含精确 revision、命令/环境、通过/失败数量、未执行项和已知限制。作者自测不能替代专业 Web 软件测试工程师独立验证。

## 18. 前后端联合冻结矩阵

| 项目 | 状态 | 后端候选结论 | 前端不得猜测 |
| --- | --- | --- | --- |
| 版本 | `FROZEN CANDIDATE` | 新增 v2 `2.2.0-review`；v1 字节不变且只做兼容 adapter | 不做版本 fallback |
| Documents 路径/operationId | `FROZEN CANDIDATE` | 见 7.4，共全局/订单列表、详情、版本和 7 个 command | 状态、render、关系与 command 可用性 |
| Delivery | `FROZEN CANDIDATE` | 见 8.3；Delivery 与订单状态分离 | 里程碑顺序、重开条件、异常阻塞 |
| Tasks | `FROZEN CANDIDATE` | 见 9.2；SYSTEM readonly 由响应给出 | 自动任务可编辑字段、完成方式 |
| capability/scope | `FROZEN CANDIDATE` | 服务端返回 capabilities/allowedTransitions/readonlyFields | 不按角色硬编码按钮 |
| 分页/排序 | `FROZEN CANDIDATE` | cursor，默认 20，最大 100，稳定 sort+id | 不使用 offset 或解析 cursor |
| Header/错误 | `FROZEN CANDIDATE` | 沿用 v2 header/202 recovery/RFC9457 矩阵 | 不把 403/404/409/412/422/428 合并 |
| Workbench | `FROZEN CANDIDATE` | `/api/v2/workbench/summary` | 不从多个页面本地拼业务真相 |
| 用户列表/组织树 | `LOCAL CONTRACT GAP` | 后端设计已给 v2 查询；当前运行代码不存在 | 不以 mock 视为已实现 |
| 管理写操作 v2 包装 | `JOINT SCOPE DECISION` | 可复用 Identity；也可本期继续明确调用 v1 | 前端必须配置确切版本 |
| Files 通用业务关联 | `SYSTEM DECISION REQUIRED` | 本域只依赖 Files application port | 不写对象 key/永久 URL |
| 法律模板/编号/发送配置 | `EXTERNAL CONFIG GAP` | 本地实现可继续，生产定稿/外发禁用 | 不内置假银行/卖方/收件人 |
| 自动任务规则阈值 | `PRODUCT CONFIG GAP` | rule manifest 版本化，生产启用需批准值 | 不在前端计算 dueAt |

联合确认后，表中 `FROZEN CANDIDATE` 才改为 `FROZEN`，并把最终 OpenAPI artifact digest、版本和 cross-review 记录写回 issue。

## 19. 后端开发任务包

### BE-IMP-DT-01：v2 契约与 v1 兼容层

- 负责人：待实时花名册确认后交专业 Web 后端开发工程师。
- 范围：OpenAPI v2、类型/fixture/validator/header matrix；Documents/Tasks v1 adapter；不改 v1 artifact。
- 依赖：前端联合确认本设计第 18 节；Files 关联裁决可先用 port mock。
- 交付：契约 diff、operationId、generated client、breaking inventory、contract tests、v1 content digest。
- 验收：所有新路径 closed schema；错误/header/202 recovery 一致；v1 digest 不变；没有静默 fallback。

### BE-IMP-DT-02：数据库 expand/integrity

- 范围：候选 017/018、自有 down（仅 pre-data）、forward-fix 说明、migration/constraint/concurrency tests。
- 排除：生产执行、历史 migration 改写、业务角色矩阵猜测。
- 验收：fresh/upgrade/dual-version 通过；FK 有索引；跨组织/重复/非法状态失败；并发 finalize/dedupe/无环有证据。

### BE-IMP-DT-03：Documents API 与 Worker

- 范围：domain/application/store/controllers、snapshot builder、render/issue jobs、Files port、v1 adapter。
- 验收：完整状态机、不可变快照/文号、ETag/幂等/范围、render retry、issue/void、审计与指标；外部 provider 未配置时受控禁用。

### BE-IMP-DT-04：Delivery API 与来源事件

- 范围：聚合、里程碑、异常、reopen/correction、订单 FOB 事件 consumer、文件关联。
- 验收：事件幂等、顺序/阻塞/下游冲突、append-only history、跨组织隐藏、并发完成不重复。

### BE-IMP-DT-05：Tasks、规则与 Scheduler

- 范围：人工/系统 task、依赖、comments/activity、来源事件、scheduled job Worker。
- 验收：readonly/progress/依赖无环、rule dedupe、时区、lease/retry/dead-letter、source-event completion。

### BE-IMP-DT-06：Workbench 与 Identity v2 查询/适配

- 范围：summary、组织树、组织用户 cursor 列表、审计正式 v2 描述；管理写 wrapper 仅在联合范围批准后实现。
- 验收：scope SQL、空 GROUP_SET、隐藏 404、无 N+1、稳定 cursor、查询计划和性能证据。

### BE-IMP-DT-07：集成、回归与测试就绪

- 范围：跨模块 outbox、Files/Orders/Receivables ports、AppModule/Worker 装配、全量质量门禁、运行文档。
- 验收：typecheck/lint/unit/contract/integration/migration 全通过；Stage 8 相关回归；开发自测证据齐全；由本角色代码/数据库评审后再移交独立测试。

每个任务的实现请求都必须引用本设计、最终契约 digest、精确起始 revision、允许修改范围和排除项。任一任务发现需要改变服务边界、数据所有权、全局安全或 Files 共享模型时，停止并交首席 Web 系统架构师裁决。

## 20. Ready 门禁、风险和后续动作

### 20.1 当前结论

**CONDITIONAL READY**，含义是：

- Documents、Delivery、Tasks 的模块边界、领域语义、状态机、API 候选、数据/事务/异步/安全/迁移与测试要求已经足够拆成可执行任务；
- 不允许立即把候选契约宣称为联合 `FROZEN`，也不允许执行生产定稿/外发/迁移；
- 后端实现可以先进行不依赖外部配置的领域、Store、契约分支和本地 adapter 工作，但合并前必须满足下列最小门禁。

### 20.2 转为 READY 的最小条件

1. 高级 Web 前端架构师确认第 18 节字段/路径/错误/header 与版本策略，或留下逐项异议并完成裁决。
2. `2.2.0-review` OpenAPI 候选及生成物通过 lint、breaking、runtime/contract tests，并记录 digest。
3. 首席 Web 系统架构师确认 Files 通用业务关联的所有权方案；在确认前可使用 application port，但不能直接改共享表。
4. 全栈交付 Leader确认 migration 序号与真实后端执行者、任务依赖和优先级。
5. 生产模板、编号、自动任务阈值和发送 provider 可以作为配置缺口留存，但必须默认关闭并明确不会使用 fake 值。

### 20.3 主要风险

| 风险 | 等级 | 控制 |
| --- | --- | --- |
| v1 占位契约被误认为已实现 | P1 | 明确 runtime gap；同一 application service 适配；契约/运行测试 |
| 定稿快照与订单/收款事实漂移 | P1 | source version 校验、canonical snapshot、不可变 hash |
| 文号并发重复或错误回收 | P1 | series 行锁、唯一约束、短事务、不回收 |
| 重复 render/发送/自动任务 | P1 | outbox、业务唯一键、来源事件/幂等 key、lease |
| 跨组织/范围泄露 | P0 | scope SQL、组合约束、hidden 404、安全负测 |
| Files 共享模型未裁决 | P1 | 只依赖 port；禁止本域直写共享表 |
| 模板/银行/收件人使用假配置 | P0/P1 | 生产 fail-closed；capability 不返回；配置审计 |
| Task dependency 并发成环 | P1 | advisory lock + recursive CTE + 并发测试 |
| 大量列表/Workbench 扫描 | P2 | keyset、组合/partial index、EXPLAIN 证据，无测量不加缓存 |

## 21. 评审检查表

- [ ] 系统架构边界和数据所有权未改变。
- [ ] v1 artifact digest 与基线一致；v2 候选获得前后端联合确认。
- [ ] 每个 command 有权限、scope、state、If-Match、幂等和审计。
- [ ] 401/403/hidden-404/409/412/422/428 与 UI 处理逐项一致。
- [ ] 文档快照、文号、渲染、签发各自独立且可恢复。
- [ ] Delivery 纠正不删除历史，不覆盖不可逆下游事实。
- [ ] SYSTEM Task readonly、完成来源和依赖规则由服务端返回。
- [ ] FK/索引/唯一/check/跨组织保护、锁序和事务边界有代码与测试证据。
- [ ] Worker 外部副作用有 timeout、lease、去重、重试上限和 dead-letter。
- [ ] Fresh/upgrade/dual-version/forward-fix 与回归验证齐全。
- [ ] 未执行项、外部配置和生产禁用项诚实记录。
