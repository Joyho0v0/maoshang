## 交付状态

**AUTHOR_READY_FOR_REVIEW：** JOYHO-65 / JOYHO-70 的 R-C1 实施、自测和本地账本已完成，待高级 Web 后端架构师独立 Review。此交付只覆盖代码和本地工程验证，不关闭 LB3-04 P1，不代表 PostgreSQL 真实 SQL、R-D、独立 QA、生产迁移或最终验收通过。

本次运行由专业 Web 后端开发工程师（agent `905fed10-8b4a-4070-8867-b5a6d40657da`）执行，Multica 身份为 66joyho；issue 70 为 project-null。run：`01a2615a-76f3-761a-a734-baf8cfd6ddd8`；现场准入来自 issue 70 评论 `01a2615a-76dc-7129-a34a-1566ae96468a`。本地私库没有 remote，未 push、开 PR、部署或修改任何共享 Git ref。

## 起点与现场准入

- 唯一业务 start：`4808b76730c3aad55976f56f5231e4c82a793377`；tree `00899b84b4c2ec8e05a37ee88ad2db77e1588d6d`；parent `6aaaa5b6236351b972340d1a2e0f9a4ad57f5904`。HEAD/tree/parent 均直接由私库对象核实。
- 分支：`joyho-65-start`。Git root、gitdir、common-dir 均在本任务 0700 私有载体内；没有 alternates、remote 或与源仓库共用的可写 refs。源仓库只读。起点祖先链无浅边界；start 可达 4,440 个对象，无缺失；595 项文件共 169,994,684 bytes，内容和 Git mode 与 4808 逐项一致。
- 开始时分配的物理 cwd 本身不是 Git 仓库，也未提供兼容的强制 branch/start；issue 65 当前正式接受本人的 project-null 70 任务私库送审方案。只从只读源按精确 SHA 建立私库，没有借用 DevOps 仓库或重写旧强制分支。
- 首次 `git fetch <SHA>:refs/heads/joyho-65-start` 因目标是非 bare 仓库当前分支而被 Git 拒绝，退出码 128；当时新仓库仍为 0 对象、无产品文件。保留首错后，改为按 SHA fetch 到 `FETCH_HEAD`，再建立本地分支并完成全部准入核验。
- 任务根、Git、`node_modules`、证据、TMPDIR/TMP/TEMP、XDG cache 与 npm cache 均定向到 Software2。任务隔离目录权限 0700、UID/GID 1000；写入设备为 `/dev/sdb1`（`st_dev=2065`），首次安装前可用 533,039,554,560 bytes，验证期间复核仍约 532.7 GB，明显高于 10 GiB 门槛。运行进程使用 Node `v22.22.3` / npm `11.6.2`；`DATABASE_URL` 与全局 `NODE_OPTIONS` 未设置。`os.tmpdir()` 和 `npm config get cache` 均解析到上述 Software2 目录。CODEX_HOME 是运行时已有目录，仅核验其在 Software2、owner 1000、同设备；未触碰运行时文件句柄。
- 认证下载并校验原冻结附件 `rc1-readiness.md`：26,745 bytes，SHA-256 `1824a677044a8394b4481c047785d3cb09e2e93d1a1da10c0a9b61585af8fcff`。已读取并校验其引用的接受设计、首席设计接受、C0 激活和恢复交接输入；不以摘要替代冻结契约。

## Git 对象链

| 节点 | commit | tree | parent | 说明 |
| --- | --- | --- | --- | --- |
| start | `4808b76730c3aad55976f56f5231e4c82a793377` | `00899b84b4c2ec8e05a37ee88ad2db77e1588d6d` | `6aaaa5b6236351b972340d1a2e0f9a4ad57f5904` | 595 项业务输入 |
| test-only RED | `6adf72d923aee6b02f106e0db02af1346a00d3bc` | `64e3c7141541f4a8d3e0217f63c0858a249167ac` | `4808b76730c3aad55976f56f5231e4c82a793377` | 三个获准测试文件；Store 源 blob 仍为 `5af04a623ced7cbdbfc4498e7ad0a33854c15537` |
| GREEN 实现 | `395c3f5d29b8b323c55541c226e1b9652ab6f4ab` | `7700b587d16e02f57bfe796c76ba7653a62a6384` | `6adf72d923aee6b02f106e0db02af1346a00d3bc` | 仅修改获准 Store 文件 |
| 本账本 | 此文档 commit 在 issue 65 交付评论登记 | 该提交 tree 在交付评论登记 | `395c3f5d29b8b323c55541c226e1b9652ab6f4ab` | 避免文档自引用自身 commit 哈希 |

RED 与 GREEN 中两个目标测试的 blob 完全相同：cursor `9d7732cb67fbcd91cc3e3bcf672ba84313101c5b`，activity `7c45159e6e5f05c607cda4ba33986fedcc2a240f`。RED 中 remediation fixture 的 blob 为 `b4a08a8bef14f5eada42dddcb9a24621ef80687a`。最终 Store blob 为 `faed5b6c61d0dd5d66a6092f7cf17a8bacf4c2fd`。

最终候选相对 4808 的实现差异严格为四路径；唯一额外交付文件就是本账本：

1. `apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.ts`
2. `tests/unit/operations/tasks.cursor.test.ts`
3. `tests/unit/operations/tasks.activity-pagination.test.ts`
4. `tests/unit/operations/tasks.remediation.test.ts`
5. `docs/delivery/joyho-40-lb01-rc1-delivery.md`（唯一账本）

四个实现路径的最终 Git mode / blob、实际 bytes 与文件 SHA-256：

| 路径 | Git mode | Git blob | bytes | SHA-256 |
| --- | --- | --- | ---: | --- |
| `apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.ts` | `100644` | `faed5b6c61d0dd5d66a6092f7cf17a8bacf4c2fd` | 47,656 | `814d0e9a81437062199c974d1049c6f2dc9cd169487563fb4dc3c5d25adc33ad` |
| `tests/unit/operations/tasks.cursor.test.ts` | `100644` | `46db14c7b287915409c25a27c5642780121e1103` | 20,336 | `7658b276aab4b34a68b50a235383d0bfdbb5a3d2a348b3450c7e3ad212952944` |
| `tests/unit/operations/tasks.activity-pagination.test.ts` | `100644` | `f377afcbe4c81ac314b25b7a7f6dca32ed0969f9` | 12,285 | `a01ca83c3f09a953b8d1f4111d9f75fd585ad73ad42ab80ce714e854a5de5d15` |
| `tests/unit/operations/tasks.remediation.test.ts` | `100644` | `b4a08a8bef14f5eada42dddcb9a24621ef80687a` | 15,110 | `794462f175304fa66f98ac19cb37f4e18e67e38fc8d148f3a156528384cfedb5` |

没有改 migration、数据库 schema、package/lock、contracts/generated、Web、Worker、Files 或其他业务文件。`packages/contracts` tree 在 start 与 GREEN 均为 `008409d44cecc184d81c03a2fb979fc1c4bcea4e`。根 `package.json` 为 2,846 bytes / SHA-256 `ea1dfd0033cd7c0f9c2ac849e7f35644a61c7cc0af9ee959c7d94edc180e3537`；`package-lock.json` 为 167,509 bytes / SHA-256 `c3272301cf1fbfc17af23b63a15d239e9256aead9a3f202cbf8af5e1b2e1a79c`，两者对象 ID 均与 start 相同。

## 实现摘要

- 为 `TaskKeysetRow` 和 `ActivityKeysetRow` 增加列表内部必需 raw key 类型。只在 `listTasks` 打开任务 SELECT 的 cursor 投影；普通 `load` / `get` / replay 继续使用默认关闭的 `taskSelect()`，DTO 仍使用原 Date 转换。
- Tasks 投影 `updated_at`、`due_at`，Activity 投影 `occurred_at`：`to_char(<timestamp> AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`。`due_at` 为 NULL 时投影 NULL。列表 cursor 只读取 raw key；固定 UTC/六位格式缺失或无效时抛内部 Error，不回退到 Date、clock 或当前行。
- 保留原 timestamp/id WHERE 与 ORDER BY、id tie-break、due NULLS LAST、size+1 和最后已返回行作为 cursor 锚、priority 整数分支、DTO、asOf、HMAC v2、旧合法毫秒 token 字面锚及全部既有绑定。没有引入 schema/index/依赖或改变公开 API。
- remediation 测试只在原 asOf 用例的两个既有 row override 补入 raw UTC 常量，保留原 clock 推进和断言。

## RED / GREEN 证据

统一使用 Node 22.22.3、npm 11.6.2、原 lock；真实 `pg.types.getTypeParser(1184, 'text')`、真实 Store 和真实签名 cursor。fixture adapter 只在对应 SQL 声明 alias 时附加固定 raw 字符串，不替代 parser、不排序、不计算谓词、不重签 cursor。毫秒正控制先通过；RED 的首个失败位于 payload.value，实际 `.123Z`、期望 `.123456Z`。修复后同一测试 blob 与断言 GREEN，并核真实 Store 后页 timestamp 参数和最后已返回 row id。

| 阶段 | 命令 | UTC 时间 / exit | 结果与原始日志 |
| --- | --- | --- | --- |
| RED Tasks | `node node_modules/vitest/vitest.mjs run tests/unit/operations/tasks.cursor.test.ts -t 'R-C pg1184 updatedAt key retains six digits' --reporter=verbose` | 2026-12-10 19:57:01Z / 1 | 1 failed、10 skipped；首错为 `.123Z` 对 `.123456Z`。`evidence/target-red-cursor.log`，2,794 bytes，40 行，SHA-256 `134b5f851cf02a84c952c9ba616d036814dd8fb6fa0efe85589a57afad669a0b`。 |
| RED Activity | `node node_modules/vitest/vitest.mjs run tests/unit/operations/tasks.activity-pagination.test.ts -t 'R-C pg1184 occurredAt key retains six digits' --reporter=verbose` | 2026-12-10 19:57:13Z / 1 | ASC 与 DESC 两项均在 payload 精度断言失败；`.123Z` 对 `.123456Z` / `.123999Z`。`evidence/target-red-activity.log`，3,135 bytes，50 行，SHA-256 `2b603f5d34cfaf743e116a82e1febfbe5caf6838a0b77aa5adc672daebc41a6a`。 |
| GREEN Tasks | RED 后恢复实现，重复冻结 cursor 命令 | 2026-12-10 20:02:43Z / 0 | 目标 1 passed；日志 `evidence/target-green-cursor-final.log`，1,798 bytes，20 行，SHA-256 `90cee8a8dc0e5ba66aaf79cb34b23766634b7026e89e4441e077a3c4a93359ea`。 |
| GREEN Activity | 同一测试源码运行 activity 目标过滤命令 | 2026-12-10 20:02:56Z / 0 | ASC、DESC 2 passed；日志 `evidence/target-green-activity-final.log`，1,036 bytes，13 行，SHA-256 `5b5cd7412acacd9608ebebd3de05b29d77715052a1950da80eef8bd65a4fb3c4`。 |

期间第一次 typecheck 报测试参数 `string | null | undefined` 不符合 `exactOptionalPropertyTypes`。在已断言 cursor 存在后收窄为 string；更新 RED 版本并重新取得相同精度 RED，之后 GREEN 和全门禁均使用最终测试 blob。保留首错，不把它算成产品精度失败。

## 其余验证

| 命令 | UTC 时间 / exit | 结果 | 原始日志 |
| --- | --- | --- | --- |
| `npm ci --no-audit --no-fund` | 19:26:59–19:28:48Z / 0 | 安装 285 packages；一个已有 eslint deprecated 警告 | `evidence/npm-ci.log`，163 bytes，3 行，SHA-256 `dbb03e1369830782d746651ff92af9c11b0a14dd46b39fc72ff5344ef84c8b7d` |
| cursor + activity 两文件全跑 | 19:54:09–19:54:10Z / 0 | 2 files、15 tests 全通过 | `evidence/tasks-unit-green.log`，2,550 bytes，24 行，SHA-256 `9da77ae5a676a300d9decd652eeac9b6e3fa87295b70094b9781b1fa6ebb8fb3` |
| remediation + replay safety | 19:54:21–19:54:22Z / 0 | 2 files、29 tests 全通过 | `evidence/remediation-replay-green.log`，5,435 bytes，38 行，SHA-256 `36dfe4ac2a2cdc2c799ea0026f4045fecbb02285ce5442764cea1a7149afac3e` |
| `npm run test:contract` | 19:51:47–19:51:59Z / 0 | 15 files、141 tests 全通过 | `evidence/test-contract.log`，393 bytes，13 行，SHA-256 `e2a5739e5be54df92bed3b5faee0c1ce17ef2f6d91a14f96b8e8694e224d05e1` |
| `npm run typecheck:node` | 19:52:20–19:52:27Z / 2；修复后 19:54:35–19:54:43Z / 0 | 首次为上节所述测试类型错误；最终通过 | `evidence/typecheck-node.log`（335 bytes / SHA-256 `ac222ec6347caf3b0f1f5d08f98e8ec9a81fe95b1caf5d9b393f51ed92e14a4c`）；`evidence/typecheck-node-final.log`（79 bytes / SHA-256 `6238b2db3a69c14a5543ca478cd17ecfac715517edcd275d4495a4f00eadc442`） |
| `npm run build:node` | 19:54:54–19:54:57Z / 0 | 通过 | `evidence/build-node.log`，72 bytes，4 行，SHA-256 `83f075b10ca4b049f6222c517decd72ce9a2540acd20aa07b944aa36f8f6dda6` |
| `npm run lint` | 19:55:10–约 19:55:46Z / 0 | `--max-warnings=0` 通过；遵循包脚本既定 8 GiB ESLint heap，不设置全局 NODE_OPTIONS | `evidence/lint.log`，123 bytes，4 行，SHA-256 `eebd715cda431682b5613f4918cd6a1e7540dad3b86ddf02cebf6a1e77fc0863` |

`dist/` 是 build 产生的本地输出，已从仓库移到私有 evidence 目录保留；没有把它纳入源码路径或提交。`git diff --check` 多次通过。私库 `git fsck --full --strict --no-reflogs --connectivity-only` exit 0；`rev-list --objects --missing=print` 无缺失对象。fsck 同时报告 3 个早期 amend 形成的 unreachable 本地 RED 草稿；它们没有 refs，不在最终 start→RED→GREEN 链中，也不进入交付 bundle。

## Reviewer 退回补证（RC1-RV-01/02/03）

本次 JOYHO-70 续接 run `01a261a3-c9c6-787e-9548-77fafcb69ea2` 沿用本人已验私库和精确 4808 输入。复审补证 branch 为 `joyho-65-review-fix-v2`；start `4808b76730c3aad55976f56f5231e4c82a793377`，原 RED `6adf72d923aee6b02f106e0db02af1346a00d3bc`。新增 test-only RED `7060eb81efb1cdfde83beff64fad544f190432fc` / tree `6db98e006cb5af4bd3673e6c73fee9e5ff4e78a2` / parent `6adf72d923aee6b02f106e0db02af1346a00d3bc`；GREEN `3d2da90d0e4229ea80cc19970f0ec5978d1dcd35` / tree `1425e95c477f3ace0e30b1f2f9047e8f34744199` / parent 为新增 RED。GREEN 仅重放先前已审 Store blob `faed5b6c61d0dd5d66a6092f7cf17a8bacf4c2fd`；cursor 与 activity 测试在 RED/GREEN 的 blob 分别同为 `46db14c7b287915409c25a27c5642780121e1103`、`f377afcbe4c81ac314b25b7a7f6dca32ed0969f9`。

补测只在原两份目标测试中完成：拒绝被改签名与 organization、actor、authzVersion、scope、时区、filter、size、sort 绑定的 cursor，错误均为 `VALIDATION_FAILED/400` 且不发起后页列表 SELECT；activity 跨同组织且可见的另一 Task 时，允许先读该父 Task，随后以 `VALIDATION_FAILED/400` 拒绝且不发起 activity SELECT；重复 filter 的等价 query 仍可续页。priority ASC/DESC 续页分别验证整数 rank 与最后返回 id。raw key 的非字符串输入走内部错误，未回退到 Date。两个精度 oracle 只接受明确 fixture 查询分支，未知 SQL 显式报错。没有修改 Store 语义、remediation/其他测试、合同、lock 或 migration。

最终同源 RED/GREEN 使用 Node `v22.22.3`、Vitest `4.1.12`、同一测试 blob。旧 Store RED：cursor exit 1，5 failed / 3 passed / 7 skipped（四种精度场景和非字符串 raw 失败，priority 两方向与签名/绑定检查通过）；activity exit 1，3 个精度断言失败。已审 Store GREEN：cursor 8/8、activity 3/3 通过；两文件完整 suite 19/19 通过；`npm run typecheck:node` exit 0。最终原始日志及 SHA-256：

| 证据 | bytes | SHA-256 |
| --- | ---: | --- |
| `evidence/rc1-review-red-cursor-final.log` | 7,499 | `8c88e90a71b8d389bef9f68026a2c2a862133862975d97729c89ce55b551ef63` |
| `evidence/rc1-review-red-activity-final.log` | 4,075 | `a90fbc1bb46b61efea3bb8034be84f00430740358014357d6e6ef63f4add90f6` |
| `evidence/rc1-review-green-cursor-final.log` | 2,424 | `5faa2739ab2ff7a6a29dfb42b7fe0499ad57838d5598ec23aeb7f13864de0667` |
| `evidence/rc1-review-green-activity-final.log` | 1,049 | `c86b138ec2a2304addbed5921d150562c0da842b56f8e6327ca5968a21000926` |
| `evidence/rc1-review-green-final-suites-v2.log` | 3,165 | `994e9b3efad3770c59fdc021fa495edec69c3119a8bbbc38a5429a66fe9f3d56` |
| `evidence/rc1-review-typecheck-node-v2.log` | 79 | `6238b2db3a69c14a5543ca478cd17ecfac715517edcd275d4495a4f00eadc442` |

本次新增测试的首次 typecheck 因 status fixture 字面量类型扩大而失败；已收窄为字面量类型并重跑通过，失败日志 `evidence/rc1-review-typecheck-node.log` 已保留。上一条 JOYHO-65 交付评论中的旧 bundle SHA 有一字符误植：认证附件实际为 13,491,393 bytes，SHA-256 `6591721e7b692f2ad0914ecda3f061da14acafaee247b2a3cff730e6b1f4ea7b`（旧评论误写为 `6591726e…`）。最终相对已送审 tip `e6470a74180ed68083e6ef83407ca4118481e317` 的差异仅两份目标测试和此账本；Store 与 `e6470a7` 的 blob 相同。

## 未验证项与接续

- 未连接数据库、未执行真实 SQL/PG16；`to_char` 表达式、实际数据库排序/比较与全页序列仍待 R-D 的已授权 PG16 runner 验收。没有运行 integration suite、迁移或生产操作。
- 未执行独立代码 Review、独立 QA、部署或最终业务验收；LB3-04 P1 保持 OPEN，原有 R-D、R-B 及其他 HOLD 不因本交付改变。
- 实施和本地补充验证已完成，当前交高级 Web 后端架构师对原退回项、同源 RED/GREEN、累计 diff 和保护集独立复审；复审通过前不启动 QA。
