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

## 2026-12-08 整改追加（R01–R08）

本次整改继续位于 `agent/web/joyho-113`，输入为 `88299f0f6edbe7cbf91c5e741fd2b5383fac9bf1`，父基线为 `29159c4ad3daa3dac10cb5bdc473a0eab38dbce1`。仍只修改本账本授权的六条路径：三个 Documents domain/application-port 文件、两个 Documents unit test 文件和本文档；没有 migration、PG、Service/Store/SQL/HTTP/Worker/Files、contracts/generated、依赖或 lockfile 变更。

### 复审问题与实现闭环

| 项目 | 本次关闭口径与证据 |
| --- | --- |
| R01 / P1 | `relationGraphComplete` 必须为显式 `true`；metadata 重建拒绝缺失、`undefined`、`null`、`false`、`UNKNOWN`；关系新增必须同时提供显式完整图数组，绝不以当前文档的局部 outgoing 代替。覆盖 B→A 后新增 A→B、长路径 SUPERSEDES 环、完整空图和 100/101 边界；不接 PG。 |
| R02 / P1 | 版本快照增加 submit/review actor/time，metadata 增加最后提交/审核身份、版本标识和完整 `reviewHistory`。重建拒绝 DRAFT+APPROVED、current 回选旧版本、根 title 不一致、非连续版本号、损坏的身份/历史；reviewed version 只能保留并通过更高版本继续。合法 create→submit→reject→createVersion(2)→submit 断言通过。 |
| R03 / P2 | owner/group/render.fileId 等必需可空字段通过自有属性读取：显式 `null` 合法，缺失或 `undefined` 拒绝；创建和重建边界均有正负断言，不以 undefined fallback。 |
| R04 / P2 | `documents.ports.ts` 增加版本 submit/review 身份和 `DocumentReviewHistorySnapshot`，metadata port 暴露完整历史和最后标记，并增加 `loadReviewHistory` 声明；类型 fixture 与 domain canonical rebuild 证明新稿及 rejected→new-version 可无损重建，无 HTTP DTO 变更。 |
| R05 / P2 | rejected 原版投影仅允许 `document.createVersion`/`document.void`；`updateDocumentDraft` 与再次 submit 继续拒绝，higher new DRAFT 恢复正常投影；createVersion 只接受严格递增的下一版本。未补造应用授权过滤。 |
| R06 / P2 | 独立测试覆盖 QT/PI/SC/CI、PL、relation enum、100/101、非法/非递增版本、归属、终态、深隔离和错误 category。旧实现控制运行先出现业务 RED；修复后使用同一 oracle 23 tests GREEN。 |
| R07 / P2 | 当前受影响检查保留 UTC、argv、cwd、exit、stdout/stderr 分离；`/usr/bin/time -v` 和进程树采样记录实际 RSS/进程高水位及文件写出。可恢复日志和审计 JSON 先留在整改证据包，清理前作为附件交付；旧清理证据未重做。 |
| R08 / P2 | 只读执行 `npm audit --json --omit=optional`、生产依赖 `npm audit --json --omit=dev --omit=optional`、完整及生产 `npm ls --all --json`。完整依赖报告为 8 项（7 moderate、1 critical），生产 audit 为 0；未执行 audit fix，未改 package/lock。生产运行时可达性超出本 domain/ports 包边界，按 NOT VERIFIED 记录，不把计数当风险接受。 |

### 设计 §8 验收矩阵

| 设计验收条目 | 本次结果 |
| --- | --- |
| 关系图完整性、闭环和上限 | 已覆盖；显式 complete gate、完整图 cycle oracle、空图和 100/101 断言 GREEN。 |
| metadata/version 快照完整性 | 已覆盖；current 必须是最高连续版本，root title 与 current version 一致，状态/审核结果/身份/历史相互校验。 |
| owner/group/render 可空事实 | 已覆盖；null 与缺失/undefined 分离，创建与 rebuild 均有 negative assertions。 |
| review/version application port | 已覆盖；ports 类型、history reader 声明和 lossless rebuild fixture 已通过 typecheck/unit。 |
| projection 与写操作一致 | 已覆盖；rejected 原版只可建新版本/void，新 DRAFT 才可 update/submit。 |
| 工程门禁与边界 | 已覆盖；定向 Vitest、typecheck、五文件 ESLint、build、diff-check 全部 exit 0；无 PG/HTTP/Files/生产执行。 |

### 可审执行证据

整改前控制运行基于 `88299f0` 的未修业务实现，使用合法 fixture 的同一组关系、快照、nullable 和 projection 断言，exit 1，报告 6 failures/15 passes；其中长路径新增断言随后修正为独立完整图 oracle，未将该最初 fixture 误差冒充产品缺陷。修复后同一最终 oracle 为 2 files passed、23 tests passed、0 skips、exit 0。

最终定向命令（均为 Node `22.22.3` / npm `11.6.2`、CPU 6/7、单 worker）：

```text
node node_modules/vitest/vitest.mjs run tests/unit/documents/document-state-machine.test.ts tests/unit/documents/document-metadata.test.ts --maxWorkers=1 --no-file-parallelism --reporter=verbose  -> exit 0; 23 passed; skips 0
npm run typecheck:node                                                                                                    -> exit 0
node node_modules/eslint/bin/eslint.js <五条授权源码/测试路径> --max-warnings=0                                          -> exit 0
npm run build:node                                                                                                       -> exit 0
git diff --check                                                                                                         -> exit 0
```

日志、resource high-water、audit JSON 和 dependency chain 是本次 issue comment 的可下载附件；其目录不进入提交。审计结果仅说明当前 lock/package 依赖和 advisory 关系，生产服务实际可达性、部署和运行态风险仍由后续 owner/DevOps/QA 验证。本包已完成开发自测，保持待高级 Web 后端架构师独立复审；模块 QA 与最终业务验收未提前宣称完成。

## 2026-12-08 二轮整改交付（R02 / R03 / R04 / R06 / R07）

本轮从产品候选 `32b23e47dff712ed7337b482ce8af7e8dd0878e1` 继续，直接父为 `88299f0f6edbe7cbf91c5e741fd2b5383fac9bf1`，起始 tree 为 `8edd6999dd03cc71a1aacbf759f0176060558195`。实现提交为 `ae9555ad31eb8296bd736891d781be873dea04f5`，tree 为 `2d8297fe6d5cd072b9cf18e1c98bc64dc0fef527`；未改 branch/base、未 reset/rebase/amend/force push。设计仍为 `9ae997a7a959f72f8b16b8948fb681f5ddc602c8`，设计 SHA256 为 `2f94c018cbd22e0431a1843320ecbee18efb6c6595a57c30af72ca32ed232198`。

本轮相对 `32b23e4` 只触及四个产品/测试路径；本文档是授权六路径中的第六条，未触及 Service/Store/SQL/HTTP/Worker/Files/adapter、contracts/generated、package/lock/CI 或 migration：

- `apps/api/src/modules/documents/domain/document.ts`
- `apps/api/src/modules/documents/domain/document-state-machine.ts`（本轮无业务差异，保留测试覆盖）
- `apps/api/src/modules/documents/application/documents.ports.ts`
- `tests/unit/documents/document-state-machine.test.ts`
- `tests/unit/documents/document-metadata.test.ts`
- `docs/delivery/joyho-38-doc-meta-01-delivery.md`

### 五项整改证据与关闭建议

| 项目 | 本轮最小改动 | 同 oracle 证据与建议 |
| --- | --- | --- |
| R02 / P1 | `assertVersionReviewState` 只允许“无审核事实的新 DRAFT”或“带完整 SUBMITTED/REJECTED 事实的驳回 DRAFT”；submitted identity/history 被伪装回 DRAFT 时拒绝。`updateDocumentDraft` 额外拒绝任何已有提交/审核事实的当前版本。 | 未修 `88299f0` 控制命中该反例，修复候选的 `rejects a submitted version disguised as a fresh draft...` GREEN；合法 create→submit→reject→v2→submit 继续保留。建议 Reviewer 复核后关闭；不替代独立签字。 |
| R03 / P2 | 创建边界改用 `readRequiredNullableUuid`：owner/group 显式 `null` 合法，属性缺失或 `undefined` 拒绝；更新 patch 仍以属性存在性区分“不改”与显式 null。 | 控制源对缺失 owner/group 的断言失败，候选对 null、缺失、undefined 及 patch omission 断言 GREEN。建议 Reviewer 复核后关闭。 |
| R04 / P2 | ports 增加 `versions` 完整集合、`versionHistoryComplete: true`、封闭的 `DocumentVersionHistorySnapshot` 与 `loadVersions`；version identity/review facts 保持在 `DocumentVersionSnapshot`。测试显式逐字段转换 port↔domain。 | 三个 fixture（新 DRAFT/history=[]、未审 v1→v2/history=[]、rejected v1→v2）逐字段 round-trip；未修控制因缺少历史集合失败，候选 GREEN。无 cast、无 undefined fallback、无 HTTP DTO 变更。建议 Reviewer 复核后关闭。 |
| R06 / P2 | 增加独立命名断言：submitted/rejected/FINALIZED/ISSUED/VOIDED 原版编辑拒绝、ISSUE 成功/失败、非法/重复/非递增版本、失败前后深隔离、返回嵌套对象隔离、完整 marker 参数化与 DERIVED_FROM 正向。 | 最终定向 oracle 为 2 files / 35 tests passed / 0 skipped / exit 0；旧控制为 12 failed / 23 passed / exit 1。长路径环在旧控制可通过，未将其冒充业务 RED。建议 Reviewer 以该同 oracle 复核后关闭。 |
| R07 / P2 | 新自有 run root 使用当前完整 task/run id；root 创建前 absent，创建后 owner/device/no symlink/0700 已核。每个受影响命令由 user systemd scope 实际施加 `TasksMax=128`、`MemoryMax=4G`、`AllowedCPUs=6,7`，子进程继承 `prlimit --fsize=8589934592`；wrapper 轮询 cgroup pids/memory 与 repo+run 写入高水位，stdout/stderr、UTC/argv/cwd/versions/exit 分离留证。 | 目标检查均 exit 0；最大进程树 pids 27，最大 cgroup memory.current 768421888 bytes，最大单进程 RSS 756756 kB，所有写入监控 `write_budget_exceeded=0`，可用空间约 556 GB。直接设 `RLIMIT_NPROC=128` 的尝试因本用户已有 134 进程而 fork 失败，未重试或降额；改用可验证的 cgroup TasksMax。建议 Reviewer 复核附件后关闭。 |

R01、R05 及 R08 的审计分诊结论沿用上一轮 Reviewer 输入；R08 仍只表示只读依赖审计分诊，未执行 audit fix、未改依赖/lock，生产运行时可达性与风险接受仍为 NOT VERIFIED。五项均等待原高级 Web 后端架构师复审，不把本作者自测写成 Reviewer/QA 结论。

### 设计 §8 六条验收矩阵

| 设计 §8 条目 | 本轮 oracle / 结果 |
| --- | --- |
| 关系图完整性、闭环、上限 | complete marker 对 `undefined/null/false/UNKNOWN` 参数化拒绝；完整空图、B→A 后 A→B、长 SUPERSEDES 环、DERIVED_FROM 正向及 100/101 均有独立断言，候选 GREEN。 |
| metadata/version 快照完整性 | DRAFT 审核事实矛盾、根/current title、current 回选旧版本、身份/history、非法/重复/非递增版本均拒绝；所有版本连续且 current 为最高版本。 |
| owner/group/render 可空事实 | 创建与 rebuild 区分显式 null、缺失、undefined；失败 render 保持原聚合深比较不变。 |
| review/version application port | `versions` 全量集合与 `versionHistoryComplete: true` 及 `loadVersions` 读声明；三种历史 fixture 明确转换并无损重建。 |
| projection 与写规则一致 | submitted/rejected/FINALIZED/ISSUED/VOIDED 原版不可更新；rejected 仅可建更高版本/void；ISSUE 仅接受成功 render 文件。 |
| 工程门禁与边界 | Node `22.22.3` / npm `11.6.2` / 同 lock / 单 worker；targeted Vitest、typecheck:node、五文件 ESLint、build:node、diff-check 均 exit 0；无 PG/HTTP/Files/生产执行。 |

### 同环境执行与附件

控制与 GREEN 均使用 Node `22.22.3`、npm `11.6.2`、Vitest `4.1.12`、`--maxWorkers=1 --no-file-parallelism`、相同最终测试文件和同一锁文件。控制仅从 `88299f0` 提取三个未修业务源，未导入整棵实现树；其余为同一测试 oracle。完整可下载日志、控制源 SHA256、limits/high-water/time、stdout/stderr、验证摘要和清理记录随本 issue comment 附件提供，证据目录不进入提交。

本轮仍无 PG、HTTP、Files、Worker、migration、部署或生产数据操作；模块 QA、独立 QA、Reviewer 签字及最终业务验收保持未完成。远端同步由交付 comment 读回精确结果；若受保护分支无法 fast-forward，不 force push，并按 comment 报告最小发布缺口。
