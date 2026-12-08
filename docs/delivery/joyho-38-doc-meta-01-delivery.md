## DOC-META-01 交付账本

### 范围与输入

本包实现 JOYHO-113 / DOC-META-01 的纯领域子集，接续已签 Documents 设计的 §8，不接管 HTTP、Store、SQL、Worker、Files 或源模块 adapter。

- 起点 commit：`29159c4ad3daa3dac10cb5bdc473a0eab38dbce1`
- 起点 tree：`005eceed787408ecaeaa797f63aa15427d2aaa64`
- 设计输入：`9ae997a7a959f72f8b16b8948fb681f5ddc602c8`
- 设计文档：`docs/design/joyho-38-documents-public-ports.md`，SHA256 `2f94c018cbd22e0431a1843320ecbee18efb6c6595a57c30af72ca32ed232198`
- 允许修改路径：3 个领域/application port 源码、2 个 unit 测试、本文档；无 migration owner。

### 已交付能力

- `document.ts`：QT/PI/SC/CI 元数据建立与重建；显式 owner/group/number/currentVersion/render/relations/versions；不生成文号、不伪造渲染成功。
- `document-state-machine.ts`：DRAFT → REVIEW_PENDING → APPROVED → FINALIZED → ISSUED 的规则、驳回回 DRAFT、VOIDED 保护、render 独立状态、capabilities/allowedTransitions 投影；ISSUE 仅接受已定稿且已有成功渲染文件的文档。
- 版本保护：只允许当前 DRAFT 改 title/owner；审阅/驳回版本不可原地改写；驳回后必须创建更高版本才能再次提交；版本与输入结果均通过新对象隔离。
- 关系规则：REFERENCES/SUPERSEDES/DERIVED_FROM 闭集、禁止自环、同组织、最多 100 条、完整图上的 SUPERSEDES 环检测；不完整图明确失败。
- `documents.ports.ts`：声明 `FOUND | NOT_VISIBLE | UNAVAILABLE | INTEGRITY_ERROR` 闭集结果，并提供 metadata/version/relation/source/facts/Files resolver 的只读 application port；无 optional fallback、空 provider 或 Files 假实现。

### 业务矩阵与 TDD 证据

| 验收点 | 证据 |
| --- | --- |
| 合法 QT 创建为 DRAFT，PL 拒绝 | `document-state-machine.test.ts`：`rejects the disabled PL document type...`；GREEN 通过 |
| 显式 metadata、空文号、未请求 render、版本历史 | `document-metadata.test.ts`：`creates complete metadata...`；GREEN 通过 |
| DRAFT title/owner 更新且输入不变 | `updates only a current draft...`；GREEN 通过 |
| 驳回后新版本与旧审阅内容隔离 | `creates a new version without mutating reviewed content`、`requires a higher isolated version...`；GREEN 通过 |
| 状态机和 render 失败独立 | `accepts the signed lifecycle and keeps render failure independent...`；GREEN 通过 |
| 关系自环、跨组织、闭集、100 上限、完整图和 SUPERSEDES 环 | `rejects incomplete, cross-organization, self, and cyclic relation graphs`；GREEN 通过 |
| 未知 status、错误 document/version 归属、非法版本 | `fails closed for an unknown status...`、`rejects a version...`；GREEN 通过 |

TDD 初始 RED 在实现文件不存在时由 Vitest 报告 `ERR_MODULE_NOT_FOUND`；这是模块缺失准备错误，不冒充业务断言失败。创建最小实现后使用同一命令取得 2 个测试文件、10 个测试全部通过。

### 工程验证

验证环境为锁定 Node `22.22.3` / npm `11.6.2`，单 worker Vitest；依赖通过既有 `package-lock.json` 的 `npm ci --ignore-scripts` 准备，npm 报告依赖审计存在 8 个既有漏洞（7 moderate、1 critical），未修改依赖或 lockfile。

实际通过：

```text
node node_modules/vitest/vitest.mjs run tests/unit/documents/document-state-machine.test.ts tests/unit/documents/document-metadata.test.ts --maxWorkers=1 --no-file-parallelism --reporter=verbose
  exit 0; Test Files 2 passed; Tests 10 passed; skips 0
npm run typecheck:node
  exit 0
node node_modules/eslint/bin/eslint.js apps/api/src/modules/documents/domain/document.ts apps/api/src/modules/documents/domain/document-state-machine.ts apps/api/src/modules/documents/application/documents.ports.ts tests/unit/documents/document-state-machine.test.ts tests/unit/documents/document-metadata.test.ts --max-warnings=0
  exit 0
npm run build:node
  exit 0
git diff --check
  exit 0
```

### 未覆盖与边界

- 未执行 PostgreSQL/SQL/migration、HTTP/browser、Files storage/scan、Worker、部署或生产操作；本包没有 migration 与生产数据变更。
- 未声称 PG 并发防环、跨域提交 fence、真实 Files resolver/adapter 或完整 Documents API 已接线；这些仍由后续 owner 按设计的集成门禁验证。
- `npm ci` 产生的 `node_modules`、build 输出和任务 `.multica/` 现场不属于交付文件；不提交。

交付后状态：代码已完成开发自测，待全栈交付 Leader 核包并按流程交高级 Web 后端架构师独立评审；独立 QA 和最终集成/业务验收仍未完成。
