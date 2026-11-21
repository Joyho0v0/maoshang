# JOYHO-40 Documents、Delivery、Tasks 后端详细设计

## 1. 文档控制

| 项目 | 值 |
| --- | --- |
| Issue | JOYHO-40 / `01a1f9f8-3bc9-7b54-87d8-dd958d87be8c` |
| 角色 | 高级 Web 后端架构师 |
| 基线 revision | `a02b7d3b42e8dcd266931b649f3540d409b5633a` |
| 原设计起点 / 本轮整改输入 | `69a765e8288fdb8caa234e1e6635f93bb2df67b6` / `5b1a9ed838af5901404c762f539aa79a675b5974` |
| 目标技术栈 | Vue 3 SPA；NestJS/Fastify REST；PostgreSQL 16；S3 兼容私有对象存储；API/Worker 同版本模块化单体 |
| 设计范围 | Documents、Delivery、Tasks、Workbench 聚合读取，以及相关 Identity/Audit 消费契约 |
| 设计状态 | **CONDITIONAL READY**：`2.2.0-review` machine-readable candidate 已生成；前端 targeted re-review、Stage 8 accepted exact revision 与 GitHub 可合并载体尚未闭环，开发激活数仍为 0 |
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

### 2.4 C-01～C-11 单次整改关闭矩阵

下表的“关闭”表示后端设计与 candidate artifact 已给出唯一可生成口径，不表示前端已经联合接受，也不表示运行实现存在。

| 门禁 | 状态 | 设计处理 | Machine-readable 证据 |
| --- | --- | --- | --- |
| C-01 — ETag 格式破坏现行 v2 | `CLOSED IN CANDIDATE` | 全部新资源使用 `"v{version}"` | `IfMatchHeader`、`ETag`、`header-matrix.json` |
| C-02 — Problem 字段不兼容 | `CLOSED IN CANDIDATE` | 400/422 使用 typed `meta.violations[]`；stale If-Match 仅 412；新域 409 排除版本冲突 | `ValidationMeta`、`BusinessValidationMetaV2`、`Problem409/412/422Joyho40V2` |
| C-03 — v2 operationId 未遵循现有命名及 recovery 绑定 | `CLOSED IN CANDIDATE` | 54 个新增 operation 全部 `*V2`；所有 mutation 进入 `CommandOperationIdV2` 并以 operationId const 绑定 result | `joyho-40-operations.json`、`CommandStatusSucceeded/FailedJoyho40V2` |
| C-04 — capability/allowedTransitions 仍不是可生成 schema | `CLOSED IN CANDIDATE` | 功能 permission 位于 operation extension；资源 capability、discriminated transition、requirements 与 Task readonly enum 分离且封闭 | `joyho-40-components.yaml` |
| C-05 — 列表契约仍是自然语言 | `CLOSED IN CANDIDATE` | `filter[...]`、repeated arrays、UTC range/closed bucket、closed sort、page/cursor/envelope 与 cursor security binding 固化 | OpenAPI parameters 与 `x-cursor-binding` |
| C-06 — Documents 缺普通业务用户可消费的 activity 与关系/文件契约 | `CLOSED IN CANDIDATE` | activity、version/currentVersion/render/relation/owner/file DTO 封闭；Document 不开放人工附件，响应固定 `DOCUMENT/RENDERED_OUTPUT` | 7.4、`DocumentV2`、`DocumentRenderedFileReferenceV2` |
| C-07 — Delivery 缺 activity、reassign 与 reference 命令面 | `CLOSED IN CANDIDATE` | activity、reason-bearing reassign、evidence attach/detach、correct/reopen 固化；MILESTONE/EXCEPTION 与 evidence purpose 一一关联；不提供业务 retry/rollback | 8.3、`DeliveryEvidenceV2` discriminated union |
| C-08 — Tasks response 与 UI 所需权威字段不闭合 | `CLOSED IN CANDIDATE` | `MANUAL_ACTION\|SOURCE_EVENT`、readonlyFields、最多 100 条 VISIBLE/REDACTED dependencies、独立 comments/`ActivityPageV2` 固化 | 9.2、`TaskV2`、`TaskCommentPageV2` |
| C-09 — Workbench 原子摘要与局部失败需明确选择 | `CLOSED IN CANDIDATE` | 选择单一原子 summary；失败为页面级，成功仅因 capability 省略整个 section；每 bucket 最多 20 条 | `WorkbenchSummaryV2`、三类 section/bucket schema、10.1 |
| C-10 — Users/Organization 管理页仍不可开发 | `CLOSED IN CANDIDATE` | v2 仅新增组织树、用户列表、roles/groups/dataScopes grantable catalog；管理写与 Audit 显式继续 v1，禁止 fallback | `GrantableAccessCatalogV2.managementRoutes`、10.2 |
| C-11 — Cache/联调 缺 mutation effect inventory | `CLOSED IN CANDIDATE` | 每个 mutation 固化权威响应/resultHref/失效 families；成功后 refetch 失败不改变 command outcome；fixture 标记 `FIXTURE` | `consumer-inventory.json` correlation/mutationEffects、`fixtures.json`、`manifest.json` |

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
| Files | 已有 Files Service、`files.file_link` 与私有对象语义 | 复用上传、扫描、live 授权下载；扩展 closed DELIVERY link 语义 | 不复制文件表/存储 adapter；调用方只走 Files port |
| Identity/Audit | 单用户、写命令、审计可用；树/用户列表/grantable catalog 缺失 | v2 只补三个 read；管理写与 Audit 继续精确 v1 路由 | 补只读 Store/Controller；不加 v2 写/Audit wrapper；不改变所有权 |
| API 安全 | 已有 CSRF、If-Match、幂等和命令恢复基础设施 | 所有新 mutation 复用同一管线和 header 矩阵 | 禁止模块内自建第二套幂等表或 Problem 格式 |
| 数据库 | 调查基线为 001–016 | implementation HEAD 追加两个本域 migration | 先 expand，后 integrity；编号只在实施开始时按集成 HEAD 连续领取 |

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
- `packages/contracts/openapi/v2/review/2.2.0-review/` 候选 source 与生成物；不得在联合接受前覆盖 formal `packages/contracts/openapi/v2/`
- `packages/database/migrations/<integration-head+1>_*`、`<integration-head+2>_*`（实施时从集成分支 HEAD 连续分配，不预占固定编号）
- 对应 `tests/unit`、`tests/contract`、`tests/integration`、`tests/migration`

`AppModule` 只负责装配；不得把业务逻辑写入 Controller 或大幅继续扩张单一 `v2.controller.ts`。

## 6. 通用 API 契约

### 6.1 版本策略

- byte-preserved 基线为 `2.1.1-review`；本 revision 已生成 **`2.2.0-review` `REVIEW_CANDIDATE`**，路径统一为 `/api/v2`。它不是联合 `FROZEN`，也不代表运行路由已实现。
- OpenAPI、types/client、fixture、runtime validator、header matrix、consumer/mutation-effect inventory、approved diff 与 manifest 已在 `packages/contracts/openapi/v2/review/2.2.0-review/` 由同一 source catalog 生成并受一个 bundle digest 约束；formal `packages/contracts/openapi/v2/` 仍保持已冻结 `2.1.1-review`。只有 targeted 前端复核接受后才能按正式晋升流程替换 formal artifact。
- v1 `packages/contracts/openapi/openapi.yaml` 及 baseline 必须字节级不变。历史 v1 的 11 个 Documents 与 4 个 Tasks 操作由同一 v2 应用服务做兼容适配；不向 v1 增加 Delivery、Workbench 或管理列表。
- v1 适配只投影 v1 已声明字段和枚举；例如拒绝后的 v2 文档状态仍为 `DRAFT`，v1 可通过最近审批决定投影 `REJECTED`。此投影不得反向污染领域状态。
- v1 与 v2 分别计算 canonical request 和幂等命名空间，禁止复用相同 key 导致跨版本碰撞。

### 6.2 通用字段与分页

- ID：RFC 4122 UUID 字符串。
- 时间：UTC RFC 3339 `date-time`，数据库使用 `timestamptz`。面向用户的当地日期由 `organization.timeZone` 解释，响应同时保留 UTC 时间。
- 金额：API 使用十进制定点字符串；数据库建议 `numeric(19,4)`。数量建议 `numeric(18,6)`。
- 资源均返回整数 `version >= 1` 和强 ETag：`"v{version}"`，精确 regex 为 `^"v[1-9][0-9]*"$`；资源 ID 不进入 ETag。
- 列表使用 `page[size]`，默认 20，范围 1–100；`page[after]` 是不透明 cursor，不接受 offset。
- 多值 filter 使用重复参数（`style=form, explode=true`），所有公开筛选名采用 `filter[...]`；未知 filter/sort 和重复的单值参数返回 400。UTC range 为 from-inclusive/to-exclusive。
- cursor 绑定 `version/operation/resource/organization/scopeFingerprint/authzVersion/sort/normalized filters/pageSize/lastTuple`，查询采用 keyset pagination。默认排序分别为文档 `-updatedAt,-id`、Delivery `-updatedAt,-id`、Tasks `dueAt,id`、Users `displayName,id`。
- response envelope 固定为 `{data,page:{nextCursor,hasNext}}`。每个资源的 filter/sort closed allowlist 以 `joyho-40-components.yaml` 为准，不能在 Controller 自行接受额外 shorthand。
- 所有列表过滤必须在 SQL 与授权 data-scope 谓词中完成，不能先查全量再在内存中筛选。

### 6.3 Header 与命令恢复

| 场景 | 请求要求 | 成功响应要求 |
| --- | --- | --- |
| GET collection | session；可选 query | `X-Request-ID`、`Cache-Control: no-store` |
| GET resource | session | 上述 header + `ETag` |
| POST create/command | session、CSRF、`Idempotency-Key`；修改既有聚合时还需 `If-Match` | 201 带 `Location`；200 带新 `ETag`；异步或所有权未知时 202 |
| PATCH/PUT/DELETE mutation | session、CSRF、`Idempotency-Key`、`If-Match` | 返回更新后的聚合和新 `ETag`，不以 204 隐藏权威结果 |
| 202 | 上述通用 header | `Content-Location: /api/v2/commands/status`、`Retry-After` |
| 幂等重放 | 相同 operation、actor、organization、key、规范化请求体 | 原状态/响应 + `Idempotent-Replay: true` |

客户端在网络超时、连接中断或 202 后，使用原 `Idempotency-Key`、精确 `X-Command-Operation: <operationIdV2>`、`X-Request-ID` 调用 `/api/v2/commands/status`；在状态明确前不得换 key 重发。每个 mutation 都进入 `CommandOperationIdV2`，terminal success/failure 由 operationId-discriminated branch 绑定精确 resource、HTTP status 与 `resultHref`。确定性校验失败修正请求后必须使用新 key；命令已经成功后，消费侧 refetch 失败不得改报命令失败。

### 6.4 通用错误语义

| HTTP | 适用条件 | 示例稳定 code | 可重试性 |
| --- | --- | --- | --- |
| 400 | JSON/query/header/schema 错误 | `VALIDATION_FAILED` + `meta.kind=VALIDATION` + `meta.violations[]` | 修正后新请求 |
| 401 | 无有效 session | `AUTHENTICATION_REQUIRED` | 重新登录后 |
| 403 | 已知资源/集合且缺 functional permission | `PERMISSION_DENIED` | 否 |
| 404 | 特定资源不存在，或存在但被 organization/data scope 隐藏 | `RESOURCE_NOT_FOUND` | 否 |
| 409 | 当前版本下的状态、依赖、唯一性、下游事实、幂等键或可见文件状态冲突 | `STATE_CONFLICT`、`DEPENDENCY_CONFLICT`、`DOWNSTREAM_FACT_CONFLICT`、`FILE_NOT_READY` | 按类型读取最新状态或依赖 |
| 412 | ETag 已过期 | `PRECONDITION_FAILED` | GET 最新资源后 |
| 422 | 字段格式正确但业务规则不满足 | `BUSINESS_RULE_VIOLATION` + `meta.kind=BUSINESS_RULE` + `meta.violations[]` | 修正后新 key |
| 428 | mutation 缺 `If-Match`、CSRF 或 `Idempotency-Key` | `PRECONDITION_REQUIRED` | 补齐后 |
| 429 | 主体/组织命令限流 | `RATE_LIMITED` | 按 `Retry-After` |
| 503 | 依赖暂不可用且未取得所有权，或恢复状态仍未知 | `DEPENDENCY_UNAVAILABLE` / `COMMAND_STATUS_UNKNOWN` | 先恢复查询 |

Problem body 遵循 RFC 9457，至少包含 `type`、`title`、`status`、`code`、`requestId`、`retryable`，按需包含 `detail`、`instance` 和 closed typed `meta`。不存在 `errors[]` 口径；所有字段/业务 violations 都位于 `meta.violations[]`。412 只表示 stale `If-Match`，409 绝不代替 stale ETag。Problem 不得泄露 SQL、对象 key、栈或跨范围资源存在性。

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
- render status 独立为 `NOT_REQUESTED | QUEUED | RENDERING | SUCCEEDED | FAILED`。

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
| `listDocumentsV2` | `GET /api/v2/documents` | 全局列表；closed filter/sort 见 artifact | 200 `DocumentPageV2` |
| `listOrderDocumentsV2` | `GET /api/v2/orders/{orderId}/documents` | 单订单上下文列表 | 200 `DocumentPageV2` |
| `createOrderDocumentV2` | `POST /api/v2/orders/{orderId}/documents` | 创建 DRAFT；不把 Order ETag 冒充 Document 前提 | 201/202 `DocumentV2` |
| `getDocumentV2` | `GET /api/v2/documents/{documentId}` | 权威详情、currentVersion/render/relations/capabilities/transitions | 200 + ETag |
| `updateDocumentDraftV2` | `PATCH /api/v2/documents/{documentId}` | 仅 DRAFT 可编辑字段 | 200/202 + ETag |
| `listDocumentVersionsV2` | `GET /api/v2/documents/{documentId}/versions` | 版本 cursor 列表 | 200 `DocumentVersionPageV2` |
| `createDocumentVersionV2` | `POST /api/v2/documents/{documentId}/versions` | 从权威源事实创建新 DRAFT 版本 | 201/202 `DocumentVersionV2` |
| `getDocumentVersionV2` | `GET /api/v2/documents/{documentId}/versions/{versionId}` | 版本快照、review/render | 200 + ETag |
| `listDocumentActivityV2` | `GET /api/v2/documents/{documentId}/activity` | 普通 document.read 用户可见的域活动，不要求 audit.read | 200 page |
| `attachDocumentRelationV2` | `POST /api/v2/documents/{documentId}/relations` | 加 closed relation；同组织、无自环/SUPERSEDES 环 | 200/202 `DocumentV2` |
| `detachDocumentRelationV2` | `DELETE /api/v2/documents/{documentId}/relations/{relationId}` | reason-bearing 解除关系，不删历史活动 | 200/202 `DocumentV2` |
| `submitDocumentV2` / `approveDocumentV2` / `rejectDocumentV2` | `POST .../submit|approve|reject` | submit/approve note 可选；reject reason 必填且回 DRAFT | 200/202 `DocumentV2` |
| `finalizeDocumentV2` / `retryDocumentRenderV2` | `POST .../finalize` / `POST .../render/retry` | 定稿并排队；失败后新 attempt | 200/202 `DocumentV2` |
| `issueDocumentV2` / `voidDocumentV2` | `POST .../issue|void` | issue channel `DOWNLOAD|EMAIL`；void reason 必填 | 200/202 `DocumentV2` |

重要请求字段：

- create：`documentType`、必填 `title`、`ownerUserId?`、closed `overrides?`。
- update：`title?`、`ownerUserId?`、closed `overrides?`；至少一个字段。
- submit/approve/finalize：`note?`；reject/void/retry/detach：`reason`，1–2048 字符。
- issue：`channel=DOWNLOAD|EMAIL`；EMAIL 要求 1–50 个合法 recipients，DOWNLOAD 禁止 recipients。

`DocumentV2` 对 number/owner/render file/failure 使用显式 null，不用缺字段表达“未知”；actor label 以 `visibility=VISIBLE|REDACTED` discriminator 表达授权省略。`capabilities[]` 和 `allowedTransitions[]` 均为 closed enum/discriminated schema，后者给出 `action/operationId/targetStatus/requirements(reason,note,evidence)`。前端不得根据角色名推导按钮。

Documents **不开放人工 file attach/detach**。只有 render worker 可通过 Files port 以 `resourceType=DOCUMENT,purpose=RENDERED_OUTPUT` 建立 link；Issued/Finalized 的渲染结果不可撤销。详情仅返回 closed `DocumentRenderedFileReferenceV2`（tuple 固定为 `DOCUMENT/RENDERED_OUTPUT`，并含 status/statusHref/downloadIntentHref），下载必须重新申请 intent，不返回 object key、永久 URL 或旧签名。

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
| `listDeliveriesV2` | `GET /api/v2/deliveries` | status/order/owner/group/milestone/exception/planned UTC range + closed sort | 200 `DeliveryPageV2` |
| `getOrderDeliveryV2` / `getDeliveryV2` | `GET /api/v2/orders/{orderId}/delivery` / `GET /api/v2/deliveries/{deliveryId}` | 订单上下文或聚合详情；不可见统一 404 | 200 + ETag |
| `createOrderDeliveryV2` | `POST /api/v2/orders/{orderId}/delivery` | 手工兜底创建；来源 ensure 仍按 source event 幂等 | 201/202 `DeliveryV2` |
| `updateDeliveryV2` | `PATCH /api/v2/deliveries/{deliveryId}` | 只改 plannedAt/location/note；owner 不得混入 PATCH | 200/202 `DeliveryV2` |
| `reassignDeliveryV2` | `POST /api/v2/deliveries/{deliveryId}/reassign` | assigneeUserId nullable、reason 必填；If-Match/幂等/审计；触发 Files live authorization 失效 | 200/202 `DeliveryV2` |
| `listDeliveryActivityV2` | `GET /api/v2/deliveries/{deliveryId}/activity` | 领域活动 cursor 列表 | 200 page |
| `startDeliveryV2` | `POST /api/v2/deliveries/{deliveryId}/start` | PLANNED→IN_PROGRESS | 200/202 |
| `completeDeliveryMilestoneV2` / `skipDeliveryMilestoneV2` | `POST .../milestones/{milestoneCode}/complete|skip` | actual fact 或 reason-bearing skip | 200/202 |
| `reportDeliveryExceptionV2` / `resolveDeliveryExceptionV2` | `POST .../exceptions` / `POST .../exceptions/{exceptionId}/resolve` | 新增异常或必填 resolution 解决 | 200/202 |
| `correctDeliveryV2` / `reopenDeliveryV2` | `POST .../correct|reopen` | append-only correction/reopen；有下游不可逆事实则 409 | 200/202 |
| `cancelDeliveryV2` | `POST /api/v2/deliveries/{deliveryId}/cancel` | reason 必填；无不可逆下游事实才允许 | 200/202 |
| `attachDeliveryEvidenceV2` / `detachDeliveryEvidenceV2` | `POST /api/v2/deliveries/{deliveryId}/evidence` / `DELETE .../evidence/{evidenceId}` | closed milestone/exception evidence，解除必填 reason | 200/202 `DeliveryV2` |

`DeliveryV2` 固定包含：`id/organizationId/order/owner/ownerGroup/status/currentMilestone/milestones/openExceptions/evidence/capabilities/allowedTransitions/audit/version`。order/owner/group 使用显式 visibility discriminator；transitions 为 closed `action/operationId/targetStatus/targetMilestone/requirements`。功能 permission 与 resource capability 分离，`delivery.manage` 不允许前端自行推导所有按钮。

Evidence request 与 response 都使用 closed discriminated tuple：`targetType=MILESTONE` 只能用 `resourceType=DELIVERY,purpose=MILESTONE_EVIDENCE`；`targetType=EXCEPTION` 只能用 `resourceType=DELIVERY,purpose=EXCEPTION_EVIDENCE`。请求 fileId 必须已属于同 organization、状态 `AVAILABLE`，且 actor 同时满足 FILE scope、Delivery live scope 和 mutation permission。Files port 写 `files.file_link(resource_type=DELIVERY)`；禁止对象 key、客户端 URL 或调用方直写关联表。

### 8.4 Delivery 事务和并发

- 每个 command 先锁 Delivery，再按 milestone/exception/event/outbox 的固定顺序写入。
- 来源事件去重键为 `(consumer_name, source_event_id)`；`delivery(order_id)` 在组织内唯一，`ensure` 使用 `INSERT ... ON CONFLICT` 后读取。
- complete milestone 在一个事务内校验前序、OPEN 阻塞异常、ETag，写 actual fact、聚合 version、event 和 outbox。
- 跨模块副作用（例如生成 RECEIVED follow-up task）由 outbox 在事务提交后处理；消费者按 source event 幂等。

## 9. Tasks 详细设计

### 9.1 模型与不变量

Task 来源：`MANUAL | SYSTEM`；状态：`TODO | IN_PROGRESS | COMPLETED | CANCELLED`；优先级：`LOW | MEDIUM | HIGH | URGENT`。

字段至少包括 `taskType`、`title`、`description?`、`sourceType?`、`sourceId?`、`assigneeUserId?`、`ownerGroupId`、`dueAt?`、`timeZone`、`priority`、`progress`、`completionMode`、`ruleKey?` 和 `occurrenceKey?`。

不变量：

- `TODO` progress = 0；`IN_PROGRESS` progress = 1–99；`COMPLETED` progress = 100；`CANCELLED` 保留取消前进度但不得为 100。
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
| `listTasksV2` | `GET /api/v2/tasks` | closed filter: status/priority/taskType/origin/assigneeId/groupId/sourceType/sourceId/`dueBucket=OVERDUE\|TODAY\|UPCOMING\|NO_DUE`；closed sort | 200 `TaskPageV2` |
| `getTaskV2` | `GET /api/v2/tasks/{taskId}` | 详情、完整依赖、comments 摘要、capabilities | 200 + ETag |
| `createTaskV2` | `POST /api/v2/tasks` | `completionMode` 固定 `MANUAL_ACTION`；schema 禁止 `dependencyIds`，依赖边只能经独立 dependency command 创建 | 201/202 `TaskV2` |
| `updateTaskV2` | `PATCH /api/v2/tasks/{taskId}` | 仅 `readonlyFields` 之外的 title/description/dueAt/priority/progress 子集 | 200/202 `TaskV2` |
| `startTaskV2` | `POST /api/v2/tasks/{taskId}/start` | TODO→IN_PROGRESS | 200/202 `TaskV2` |
| `completeTaskV2` | `POST /api/v2/tasks/{taskId}/complete` | 仅 `completionMode=MANUAL_ACTION`；SOURCE_EVENT 由来源事件完成 | 200/202 `TaskV2` |
| `cancelTaskV2` | `POST /api/v2/tasks/{taskId}/cancel` | reason 必填 | 200/202 `TaskV2` |
| `reopenTaskV2` | `POST /api/v2/tasks/{taskId}/reopen` | COMPLETED/CANCELLED→TODO；校验 dependent 消费影响 | 200/202 `TaskV2` |
| `reassignTaskV2` | `POST /api/v2/tasks/{taskId}/reassign` | assigneeUserId 或 null、reason 必填；目标用户须同组织且有效 | 200/202 `TaskV2` |
| `addTaskDependencyV2` | `POST /api/v2/tasks/{taskId}/dependencies` | 加前置任务并做同组织/重复/环检测 | 200/202 `TaskV2` |
| `removeTaskDependencyV2` | `DELETE /api/v2/tasks/{taskId}/dependencies/{dependsOnTaskId}` | reason 必填；仅尚未完成且依赖未被消费 | 200/202 `TaskV2` |
| `listTaskCommentsV2` | `GET /api/v2/tasks/{taskId}/comments` | append-only 评论 cursor 列表 | 200 `TaskCommentPageV2` |
| `createTaskCommentV2` | `POST /api/v2/tasks/{taskId}/comments` | 新增评论，可带授权附件引用 | 201/202 `TaskCommentV2` |
| `detachTaskCommentAttachmentV2` | `DELETE /api/v2/tasks/{taskId}/comments/{commentId}/attachments/{fileId}` | reason 必填；解除 link，不删除评论或文件 | 200/202 `TaskCommentV2` |
| `listTaskActivityV2` | `GET /api/v2/tasks/{taskId}/activity` | 状态、分配、规则和评论活动 cursor 时间线 | 200 `ActivityPageV2` |

`TaskV2` 固定包含 `completionMode=MANUAL_ACTION|SOURCE_EVENT`、最多 100 条完整 `dependencies[]`、`readonlyFields[]`、closed `capabilities[]`、closed `allowedTransitions[]`、显式 nullable 的 assignee/source/dueAt、audit/version。`TaskDependencyV2` 是 closed `VISIBLE|REDACTED` union：VISIBLE 必须含 `taskId/title/status/blocking`；REDACTED 只允许 `visibility/blocking`，不得出现 id/title/status。不存在或跨组织引用在 mutation 中 hidden 404。Task comment 附件响应 tuple 固定 `TASK/COMMENT_ATTACHMENT`；detach 权威响应是带 owning Task aggregate `version` 的 `TaskCommentV2`。前端不得猜测 SYSTEM task 可编辑字段，也不得把 REDACTED 依赖当作已完成或不存在。

### 9.3 Scheduler 与来源事件

- Rule manifest 是版本化配置，定义 source event、dueAt 计算、当地时区、completion mode、可编辑字段和去重 occurrence；不把可执行代码存在数据库 JSONB。
- 事件驱动规则优先；真正的时间规则由 `scheduled_job` 表生成，下次运行时间使用 UTC 保存，计算时显式使用 organization IANA timezone。
- Worker 用 `(run_at,id)` 游标和 `FOR UPDATE SKIP LOCKED` 小批量认领，设置 lease owner/expiry；外部调用在事务外。
- 失败采用有上限的指数退避和 dead-letter 状态；每次 attempt 有 request/trace id。超过阈值产生告警，不无限重试。

## 10. Workbench 与管理读取契约

### 10.1 Workbench

`GET /api/v2/workbench/summary?asOf=<date-time>&timeZone=<IANA>`，operationId `getWorkbenchSummaryV2`。

`WorkbenchSummaryV2` 顶层必填且仅含 `generatedAt/asOf/timeZone/appliedScope` 与三个 capability-optional section：

- `tasks.today/upcoming/overdue/unassigned`；
- `documents.reviewPending/renderFailed/recentlyIssued`；
- `deliveries.blocked/milestonesDue/openExceptions`。

每个 bucket 固定 `{count,items}`，`items` 最多 20 条对应 closed navigation card；section 一旦出现就必须包含其全部 bucket。当前 schema 不包含 Orders/Receivables section，也不允许客户端自行拼接或猜测。

Query Service 使用同一 authorization scope predicate，在一次数据库快照中用 CTE/有限并行查询生成原子摘要。任何已授权 section 的依赖失败都使整个请求返回页面级 Problem；不返回 partial success，也不在 section 内嵌 error。actor 缺对应 section 的 functional capability 时省略整个 section；有 capability 但结果为空时必须返回该 section 及 `count=0,items=[]`。不在首版增加缓存；若测量后需要缓存，key 必须包含 organization、actor scope version、timezone 和过滤条件，且不能跨权限共享。

### 10.2 Identity/Audit 消费契约

本期明确采用 Leader 推荐的最小方案，不改变 Identity/Audit 所有权，也不再保留联合范围选择：v2 只新增三个 read；Identity 管理写与 Audit 列表显式继续走现有 v1。前端必须调用下列精确路径，禁止探测或 fallback。

| operationId | 路径 | 现状/设计 |
| --- | --- | --- |
| `getCurrentOrganizationTreeV2` | `GET /api/v2/organizations/current/tree` | 新增受范围裁剪、拓扑排序的 flat `nodes[]`；节点含 id/name/parentId/path/depth/status/capabilities |
| `listOrganizationUsersV2` | `GET /api/v2/organizations/{organizationId}/users` | 新增 cursor 列表；closed status/role/group/search 过滤与 `displayName,id` 排序 |
| `getGrantableAccessCatalogV2` | `GET /api/v2/organizations/{organizationId}/grantable-access` | 返回当前 actor 可授予的 `roles/groups/dataScopes` closed catalog，以及精确 v1 `managementRoutes`；不增加 permissions collection |

v1 管理与审计路由固定为：`GET /api/v1/users/{id}`、`POST /api/v1/organizations/{id}/users`、`PUT /api/v1/users/{id}/role-bindings`、`PUT /api/v1/users/{id}/data-scope-grants`、`POST /api/v1/users/{id}/disable`、`GET /api/v1/audit-events`。本期不新增对应 v2 wrapper；任何未来迁移必须另开版本化契约评审，不能静默改路由。每个 grantable item 是 closed union：`grantable=true` 时 `denialReason` 必须为 null；`grantable=false` 时必须携带 `OUTSIDE_ACTOR_SCOPE|SYSTEM_MANAGED|INACTIVE` 之一。

## 11. 权限、范围与 capability

### 11.1 已裁决权限 taxonomy

沿用既有权限并在后续经授权的 additive migration 中新增七项：`delivery.progress`、`delivery.evidence`、`task.start`、`task.dependency`、`organization.tree.read`、`user.list`、`access.grantable.read`。这是系统级唯一口径，不允许 `delivery.update`、`task.update`、`identity.user.read`、`identity.role.read` 作为 alias、OR guard 或 fallback。`delivery.update`/`task.update` 只保留普通字段更新；`identity.user.read` 只保留既有 v1 读取；本期不 seed `identity.role.read`。

| operationId | functional permission | resource capability |
| --- | --- | --- |
| `startDeliveryV2` | `delivery.progress` | `delivery.start` |
| `completeDeliveryMilestoneV2` | `delivery.progress` | `delivery.completeMilestone` |
| `skipDeliveryMilestoneV2` | `delivery.progress` | `delivery.skipMilestone` |
| `attachDeliveryEvidenceV2` | `delivery.evidence` | `delivery.attachEvidence` |
| `detachDeliveryEvidenceV2` | `delivery.evidence` | `delivery.detachEvidence` |
| `startTaskV2` | `task.start` | `task.start` |
| `addTaskDependencyV2` | `task.dependency` | `task.addDependency` |
| `removeTaskDependencyV2` | `task.dependency` | `task.removeDependency` |
| `getCurrentOrganizationTreeV2` | `organization.tree.read` | 无 mutation capability |
| `listOrganizationUsersV2` | `user.list` | 无 mutation capability |
| `getGrantableAccessCatalogV2` | `access.grantable.read` | 无 mutation capability |

`createTaskV2` 继续只要求 `task.create` 且请求 schema 禁止 dependencyIds；否则会绕过 `task.dependency`。catalog 读取也不授权任何写：v1 role/scope 写路由仍分别重新校验 `identity.role.grant` / `identity.scope.grant`。

后续 additive seed/默认角色矩阵固定如下；本设计不创建或执行 migration：

| 角色 | 新增七项权限的默认授予 |
| --- | --- |
| `SUPER_ADMIN` | 七项全部；并为 active SUPER_ADMIN 补 `DELIVERY/ALL_ORG` |
| `GROUP_LEADER` | 仅 `organization.tree.read`、`user.list`，沿用既有 USER/ORGANIZATION scope |
| `SALES` | 仅 `organization.tree.read`、`user.list`，沿用既有 USER/ORGANIZATION scope |
| 其他自定义角色 | 默认不授予；仅按后续批准矩阵追加 |

rollout 固定为：permission/scope additive migration 与默认角色映射 → bump `authzVersion`/刷新 session capability → 部署 guard/capability 计算 → 启用 v2 routes。任何阶段不得使用 coarse/fine 双授权。回退关闭新 routes 并以 forward-fix 撤销新增 role grants；additive permission/scope 与审计历史保留。

### 11.2 数据范围

- Delivery `OWN` 匹配 `owner_user_id`；Task `OWN` 匹配当前 `assignee_user_id`，未分派 Task 不因 OWN 可见。
- `GROUP_SET`：资源 `owner_group_id` 在 grant 集合；空集合返回零行。
- `ALL_ORG`：当前 organization 内全部；仍不能跨 organization。
- 详情访问把不可见资源统一映射 404；列表 SQL 必须直接带范围谓词。
- dependency 写入时，源 Task 需满足 TASK 写 scope；目标 Task 还需同组织、`task.read` 和 live TASK scope，越界统一 hidden 404，且继续做自依赖/重复/无环校验。
- 组织树只允许非空 GROUP_SET 或 ALL_ORG（空 GROUP_SET 返回空 nodes）；裁剪祖先的 id/path/name 不泄露。用户列表 OWN 仅本人，GROUP_SET 仅授权组，ALL_ORG 仅本组织，scope 进入 SQL 和 cursor fingerprint。
- grantable catalog 的 `access.grantable.read` 只允许读取。role 仅在 actor 有 `identity.role.grant`、role permissions 是 actor 有效 permissions 子集、目标用户在 USER scope 内时可授予；group/dataScope 仅在 actor 有 `identity.scope.grant` 且目标 scope 被当前 scope 完整包含时可授予。超可见范围项直接省略，不能为展示 denial 而泄露。
- 跨端响应的 `capabilities[]` 是服务端根据当前 actor、资源状态和 scope 计算的可执行 action；`allowedTransitions[]` 是状态机允许且 actor 有权限的交集。

resource capability 为 closed action enum，与 functional permission 分开；例如 `document.update`、`document.submit`、`delivery.completeMilestone`、`delivery.attachEvidence`、`task.reassign`、`task.addDependency`。响应只返回当前 actor、当前资源状态、live data scope 与下游 guard 交集；服务端执行 command 时必须重新计算，不能信任客户端回传 capability。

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

Files 所有权已经裁决：复用 Files-owned `files.file_link`，**不新增第二套关联表**。本域永远只调用 Files application port `linkFile/unlinkFile/authorizeDownload`，禁止 Controller、Store、migration 或调用方直写 Files 表。

- `resourceType` closed 为 `DOCUMENT | DELIVERY | TASK`；`purpose` closed 为 `RENDERED_OUTPUT | MILESTONE_EVIDENCE | EXCEPTION_EVIDENCE | COMMENT_ATTACHMENT`。唯一 tuple 为 `(organization_id,file_id,resource_type,resource_id,purpose)`。
- Documents 只允许 render worker 写 `DOCUMENT/RENDERED_OUTPUT`；Delivery evidence 只允许 `DELIVERY/MILESTONE_EVIDENCE|EXCEPTION_EVIDENCE`；Task comment 只允许 `TASK/COMMENT_ATTACHMENT`。
- link、unlink、download 每次都以 live resolver 重新读取目标资源、organization、owner/group、状态和 actor scope；必须同时满足 FILE scope、resource scope、相应 mutation/download permission。上传者身份本身不授予访问。
- 资源不存在、跨 organization、空 `GROUP_SET` 或 scope 不可见统一 hidden 404；资源可见但 file 非 `AVAILABLE` 返回 409 `FILE_NOT_READY`。签发短时 URL 前必须再次检查，旧 intent/签名不可复用，每次下载重新申请 intent。
- `unlinkFile` 必填 reason，追加 actor、requestId/traceId、link tuple、before/after/result 审计；只解除 link，不删文件、不改不可变业务事实。审计失败不得静默成功。
- reassign/correction 与 link/download 的竞态必须在 Files live resolver 中 fail closed；回滚应用时停止新业务 link 写入，但 resolver 保留到所有既有 link 已清理或由前向修复接管。
- Files 表无需本域 migration；若将来 Files 自身需要 additive migration，必须由 Files owner 基于当时 integration HEAD 编号并单独评审。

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

本设计不预占固定序号。实施者开始时必须从 **integration branch HEAD** 重新读取最新 migration，连续领取两个未使用编号；不能从本设计 revision 的 `016` 快照推导仍可用，也不能覆盖、重排或修改历史 migration。下列 `<N>`/`<N+1>` 是逻辑顺序，不是已批准文件名。

1. `<N>_documents_operations_expand.sql`
   - 创建 `documents`、`operations` schema 和表、基础 FK、check、唯一键、索引；
   - additive 新增七项已裁决 permission、把 `iam.user_data_scope.resource_type` closed set 扩展 `DELIVERY`，并按 §11.1 精确写入默认角色映射与 active SUPER_ADMIN `DELIVERY/ALL_ORG` backfill；不得修改历史 `002_identity_authorization.sql`，不得给自定义角色推测授权；
   - 新表为空，不修改旧表语义；应用 N-1 可安全忽略。
2. `<N+1>_documents_operations_integrity.sql`
   - 增加需要阶段验证的组合 FK/不可变保护/一致性 trigger；
   - 安装批准的 rule/template manifest metadata；
   - 增加并发/无环/唯一性保护所需函数，函数需固定 `search_path` 并最小权限。

没有旧业务数据需要回填。若实施时发现历史 prototype 数据，只能通过单独、可审计、可重跑的 importer 迁移；不得把 localStorage/mock fixture 当生产真相。

### 16.2 验证矩阵

- Fresh：从空库执行到 implementation HEAD，运行 schema smoke、FK 索引检查和应用启动。
- Upgrade：真实 implementation 前一 revision 的快照副本执行两个新增 migration，证明旧 API 回归不受影响。
- Dual version：N-1 应用在扩展 schema 上可启动/读写既有模块；N 应用在新 schema 上通过。
- Constraint negative：跨组织 FK、重复文号、非法状态/进度、自依赖、重复自动任务必须失败。
- Concurrency：同系列并行 finalize 文号不重复；同事件并发 ensure Delivery/Task 不重复；依赖并发不能成环；Worker lease 不重复执行外部副作用。
- Query：关键列表执行 `EXPLAIN (ANALYZE, BUFFERS)`，不得出现无界全表扫描；验证 cursor 无重复/漏项。
- Migration hygiene：检查所有 FK 有索引、函数权限最小、statement/lock timeout 有界、迁移可在维护窗口内完成。

### 16.3 回滚

- 新表尚无有效业务数据时，可在隔离环境按 `<N+1> -> <N>` 执行 pre-data down 删除所有自有对象，用于开发验证。
- 一旦存在业务数据，生产回滚只回滚应用版本并保留 additive schema；问题通过 forward-fix 修复，不执行 destructive down。
- 已分配文号、定稿快照、审计、issue attempt、Delivery fact、Task activity 不物理回滚；使用 void/correction/compensation。
- 正式生产 migration 与部署需要单独授权、备份/恢复证据和 DevOps 维护窗口，不由本设计自动授权。

## 17. 测试与验收矩阵

| 层级 | 必测内容 |
| --- | --- |
| Unit | 每个状态机正反路径；snapshot canonicalization/hash；capability；Task progress/依赖；Delivery milestone；错误映射 |
| Contract | 所有 operationId request/response/Problem/header；closed schema；v1 byte identity；v1 adapter 投影；v2 breaking gate |
| Integration | PostgreSQL store、scope SQL、ETag、幂等原子性、outbox、Files port、command recovery、游标分页；link/download 与 reassign/correction race fail closed |
| Migration | fresh/upgrade/dual-version/negative/concurrency/query plan/forward-fix |
| Worker | lease、重复投递、超时、重试上限、dead-letter、render/issue adapter failure |
| Security | 401/403/hidden-404、空 GROUP_SET、跨组织引用、越权 file、FILE_NOT_READY、CSRF、缺 header、敏感信息泄露；上传者不自动获权、旧 download intent 不复用 |
| E2E | 文档 create→submit→approve→finalize→render→issue；reject/new version；Delivery blocked/resolve/complete；Task auto/manual/dependency/reopen；Workbench 范围 |
| Regression | Stage 8 Inventory/Receivables v2；现有 Orders/Files/Identity；v1 原有契约和响应 header |

完成证据必须包含精确 revision、命令/环境、通过/失败数量、未执行项和已知限制。作者自测不能替代专业 Web 软件测试工程师独立验证。

## 18. 前后端联合冻结矩阵

| 项目 | 状态 | 后端候选结论 | 前端不得猜测 |
| --- | --- | --- | --- |
| 版本 | `CLOSED IN CANDIDATE / REVIEW PENDING` | v2 `2.2.0-review`；v1 artifact digest 字节不变 | 不做版本 fallback，不称联合 FROZEN |
| Documents 路径/operationId | `CLOSED IN CANDIDATE / IMPLEMENTATION GAP` | 见 7.4 与生成 artifact；列表、详情、版本、activity、relation 与 lifecycle command 完整 | 状态、render、relation、文件与 command 可用性 |
| Delivery | `CLOSED IN CANDIDATE / IMPLEMENTATION GAP` | 见 8.3；含显式 reassign/evidence/activity | 里程碑顺序、重开条件、异常阻塞或文件权限 |
| Tasks | `CLOSED IN CANDIDATE / IMPLEMENTATION GAP` | 见 9.2；含 completionMode、完整 dependencies、comments/activity/attachment detach | 自动任务可编辑字段、完成方式或依赖可见性 |
| capability/scope | `CLOSED IN CANDIDATE / IMPLEMENTATION GAP` | closed capabilities/allowedTransitions/readonlyFields，functional permission 分离 | 不按角色硬编码按钮 |
| 分页/排序 | `CLOSED IN CANDIDATE / IMPLEMENTATION GAP` | cursor，默认 20，最大 100，closed filter/sort、稳定 sort+id | 不使用 offset、解析 cursor 或发送未知 filter |
| Header/错误 | `CLOSED IN CANDIDATE / IMPLEMENTATION GAP` | `"v{version}"`、typed violations、202 recovery 与 mutation effect inventory | 不合并 403/404/409/412/422/428 |
| Workbench | `CLOSED IN CANDIDATE / IMPLEMENTATION GAP` | 单一原子 `/api/v2/workbench/summary`，页面级失败 | 不本地拼业务真相或处理 partial section error |
| Identity/Audit 路由 | `CLOSED IN CANDIDATE / IMPLEMENTATION GAP` | 三个 v2 read；管理写与 Audit 精确继续 v1；禁止 fallback | 不猜路径或构造 v2 wrapper |
| Files 关联 | `DECIDED / IMPLEMENTATION GAP` | 复用 Files-owned `files.file_link` 与 live resolver；不新增第二套表 | 不直写 Files 表、不缓存授权、不持有永久 URL |
| 法律模板/编号/发送配置 | `EXTERNAL CONFIG GAP` | 本地实现可继续，生产定稿/外发禁用 | 不内置假银行/卖方/收件人 |
| 自动任务规则阈值 | `PRODUCT CONFIG GAP` | rule manifest 版本化，生产启用需批准值 | 不在前端计算 dueAt |

高级 Web 前端架构师只对本 revision/digest 的修订 diff 做 targeted re-review；接受后才可把 `REVIEW PENDING` 晋升为联合 `FROZEN`。任何 artifact 或 source catalog 变更都会产生新 digest 并使旧复核失效。

## 19. 后端开发任务包

### BE-IMP-DT-01：v2 契约与 v1 兼容层

- 负责人：待实时花名册确认后交专业 Web 后端开发工程师。
- 范围：OpenAPI v2、类型/fixture/validator/header matrix；Documents/Tasks v1 adapter；不改 v1 artifact。
- 依赖：高级 Web 前端架构师接受同 revision/digest artifact；Files 关联按已裁决 port 与 live resolver 实现。
- 交付：契约 diff、operationId、generated client、breaking inventory、contract tests、v1 content digest。
- 验收：所有新路径 closed schema；错误/header/202 recovery 一致；v1 digest 不变；没有静默 fallback。
- 权限验收：11 个受影响 operation 的 catalog/OpenAPI/inventory permission 完全一致；四个 coarse code 不得出现在这些 operation；generated gate 覆盖 `createTaskV2` dependency bypass 反例。

### BE-IMP-DT-02：数据库 expand/integrity

- 范围：在 integration HEAD 连续分配的两个 migration、自有 down（仅 pre-data）、forward-fix 说明、migration/constraint/concurrency tests；不得创建或修改 Files migration。
- 排除：生产执行、历史 migration 改写、超出 §11.1 已裁决矩阵的角色授权猜测。
- 验收：fresh/upgrade/dual-version 通过；七项 permission、DELIVERY scope closed-set、默认角色精确映射、SUPER_ADMIN backfill、重复执行幂等与 authzVersion rollout 有断言；旧 v1 role matrix 不漂移；FK 有索引；跨组织/重复/非法状态失败；并发 finalize/dedupe/无环有证据。

### BE-IMP-DT-03：Documents API 与 Worker

- 范围：domain/application/store/controllers、snapshot builder、render/issue jobs、Files port、v1 adapter。
- 验收：完整状态机、不可变快照/文号、ETag/幂等/范围、render retry、issue/void、审计与指标；外部 provider 未配置时受控禁用。

### BE-IMP-DT-04：Delivery API 与来源事件

- 范围：聚合、里程碑、异常、显式 reassign/reopen/correction、activity、订单 FOB 事件 consumer、Delivery evidence Files port。
- 验收：`delivery.progress` 与 `delivery.evidence` 分门 guard/capability；只有 coarse `delivery.update` 时相关命令 403；OWN/GROUP_SET/ALL_ORG/空组/cross-org 全覆盖；事件幂等、顺序/阻塞/下游冲突、append-only history、并发完成不重复；evidence 还需 FILE scope + live resolver，link/unlink/download 与 reassign race fail closed。

### BE-IMP-DT-05：Tasks、规则与 Scheduler

- 范围：人工/系统 task、最多 100 条完整依赖、comments/activity/attachment detach、来源事件、scheduled job Worker。
- 验收：`task.start` 与 `task.dependency` 独立 guard/capability；`task.update` 不得替代；create 不接受 dependencyIds；源/目标 TASK scope、目标 hidden 404、completionMode/readonly/progress/依赖可见性与无环、rule dedupe、时区、lease/retry/dead-letter、source-event completion。

### BE-IMP-DT-06：Workbench 与 Identity v2 读取

- 范围：原子 summary、组织树、组织用户 cursor 列表、grantable catalog；不实现 Identity 管理写或 Audit v2 wrapper。
- 验收：三个 read 分别只接受 `organization.tree.read`、`user.list`、`access.grantable.read`；coarse read code 403；已授权 section 失败则页面级失败；无 capability 省略 section、有 capability 空结果返回空 section；scope SQL、树裁剪、OWN/空 GROUP_SET、隐藏 404、无 N+1、稳定 cursor、查询计划；grantable role-permission subset/scope containment 与写时重新授权；v1 managementRoutes 精确返回且禁止 fallback。

### BE-IMP-DT-07：集成、回归与测试就绪

- 范围：跨模块 outbox、Files/Orders/Receivables ports、AppModule/Worker 装配、全量质量门禁、运行文档。
- 验收：typecheck/lint/unit/contract/integration/migration 全通过；Stage 8 相关回归；开发自测证据齐全；由本角色代码/数据库评审后再移交独立测试。

每个任务的实现请求都必须引用本设计、最终契约 digest、精确起始 revision、允许修改范围和排除项。任一任务发现需要改变服务边界、数据所有权、全局安全或 Files 共享模型时，停止并交首席 Web 系统架构师裁决。

## 20. Ready 门禁、风险和后续动作

### 20.1 当前结论

**CONDITIONAL READY**，含义是：

- Documents、Delivery、Tasks 的模块边界、领域语义、状态机、API 候选、数据/事务/异步/安全/迁移与测试要求已经足够拆成可执行任务；
- 不允许立即把候选契约宣称为联合 `FROZEN`，也不允许执行生产定稿/外发/迁移；
- 开发激活数保持 0；在下列门禁满足前不派发生产实现、migration 或数据库变更。

### 20.2 转为 READY 的最小条件

1. 高级 Web 前端架构师针对本 revision/digest 的 C-01～C-11 修订 diff 接受联合消费契约。
2. Stage 8 `accepted` 的精确 revision 明确，且本候选对该 revision 的回归边界可重放。
3. GitHub 可合并载体具备；Leader 再确认真实后端执行者、任务依赖和优先级。
4. 实施开始时从 integration HEAD 分配 migration 编号；不得预占，不得把本设计中的历史 HEAD 作为保留证明。
5. 生产模板、编号、自动任务阈值和发送 provider 可以作为配置缺口留存，但必须默认关闭并明确不会使用 fake 值。

### 20.3 主要风险

| 风险 | 等级 | 控制 |
| --- | --- | --- |
| v1 占位契约被误认为已实现 | P1 | 明确 runtime gap；同一 application service 适配；契约/运行测试 |
| 定稿快照与订单/收款事实漂移 | P1 | source version 校验、canonical snapshot、不可变 hash |
| 文号并发重复或错误回收 | P1 | series 行锁、唯一约束、短事务、不回收 |
| 重复 render/发送/自动任务 | P1 | outbox、业务唯一键、来源事件/幂等 key、lease |
| 跨组织/范围泄露 | P0 | scope SQL、组合约束、hidden 404、安全负测 |
| Files live authorization 实现偏离已裁决模型 | P1 | 只依赖 Files port；closed tuple；每次 link/unlink/download live resolver；竞态/回滚测试 |
| 模板/银行/收件人使用假配置 | P0/P1 | 生产 fail-closed；capability 不返回；配置审计 |
| Task dependency 并发成环 | P1 | advisory lock + recursive CTE + 并发测试 |
| 大量列表/Workbench 扫描 | P2 | keyset、组合/partial index、EXPLAIN 证据，无测量不加缓存 |

## 21. 评审检查表

- [x] 系统架构边界和 Files 数据所有权未改变。
- [ ] v1 artifact digest 与基线一致；v2 候选获得前端 targeted re-review 接受。
- [ ] 每个 command 有权限、scope、state、If-Match、幂等和审计。
- [ ] 401/403/hidden-404/409/412/422/428 与 UI 处理逐项一致。
- [ ] 文档快照、文号、渲染、签发各自独立且可恢复。
- [ ] Delivery 纠正不删除历史，不覆盖不可逆下游事实。
- [ ] SYSTEM Task readonly、完成来源和依赖规则由服务端返回。
- [ ] FK/索引/唯一/check/跨组织保护、锁序和事务边界有代码与测试证据。
- [ ] Worker 外部副作用有 timeout、lease、去重、重试上限和 dead-letter。
- [ ] Fresh/upgrade/dual-version/forward-fix 与回归验证齐全。
- [ ] 未执行项、外部配置和生产禁用项诚实记录。
