# DLV-DOM-01 Delivery Domain 交付账本

## 范围与输入

本交付只实现 Task 6 Steps 1–2 的 Delivery 领域最小子集：从完整 FOB 来源快照恢复 Delivery，按固定顺序推进里程碑，并保证异常阻断、事件/状态一致、快照隔离和失败原子性。没有新增 API、Controller、Application Service、Store、migration、HTTP、PostgreSQL、浏览器或产品接线。

设计输入为首席领域包 `6505856694a20fd283ed9e6a8390f989c6d84267`（`docs/architecture/joyho-38-cross-module-contract-alignment.md`，SHA-256 `cd2e284202470e3933559a26952912ffacf66c173e1c351b0e7d1e63bc467174`）、后端设计/计划 `4a6786f189f5a67a94a8c610b0c97c24ca9e21d4`。本 run 为 `01a23e88-ea58-718f-b7df-a73d48370a10`，强制分支为 `agent/web/joyho-40-1c3ef0adc935`，基线为 `4808b76730c3aad55976f56f5231e4c82a793377`（tree `00899b84b4c2ec8e05a37ee88ad2db77e1588d6d`，parent `6aaaa5b6236351b972340d1a2e0f9a4ad57f5904`）。

本次只允许以下三条路径：

- `apps/api/src/modules/operations/delivery/domain/delivery.ts`
- `tests/unit/operations/delivery.test.ts`
- `docs/delivery/joyho-40-delivery-domain-delivery.md`

所有历史树、原 65 目录、契约、产品接线、migration、依赖和 lockfile 保持只读。没有 migration owner，也没有修改共享 refs。

## 资源与工具链证据

本 run 使用独立资源根 `/media/dongli911/Software2/ZhuYunhao/dlv-01a23e88-ea58-718f-b7df-a73d48370a10`，目录权限 `0700`，与工作区同属设备 `2065`；创建时 `df -B1 -P` 可用 `449117196288` bytes。`tmp`、`npm-cache`、`xdg-cache`、`coverage`、`build`、`logs` 均绑定在该根下。未设置 `DATABASE_URL` 或 `NODE_OPTIONS`，未启动 HTTP、PostgreSQL 或浏览器。

依赖按原 lock 使用 Node `v22.22.3` 与 npm `11.6.2`。`npm ci --no-audit --no-fund` exit 0，新增 285 packages；原始日志 SHA-256 为 `7b1d31fc7116aa9c2806662c671445a1564b8cf15c283b41041c35237fd945f0`。首次仓库工具调用是完成平台/技能读取后的只读身份与状态核验，随后才进入依赖准备，未将其误报为编码工具。

## RED → GREEN

先在允许测试文件中建立 9 个领域行为断言。未有源模块时的 module-not-found 是准备边界，不作为产品 RED；日志 SHA-256 为 `4ec4e95289b48114fcde3a8dcad25a63f660f116d66280ff476ee44184f18bfb`。加入最小占位源后，运行

```text
npm exec -- vitest run tests/unit/operations/delivery.test.ts --reporter=verbose
```

得到真实领域 RED：1 file、9 tests failed，失败原因为 `NOT_IMPLEMENTED`，exit 1；日志 SHA-256 为 `06ba61247806f9351e4cdb2340fd80f961f48ae9c4686074bff52027315d49a9`。该 RED 没有使用非法 fixture、权限失败或统一 HTTP 错误替代目标行为。

实现后同一命令 exit 0，1 file、9 tests passed；最终日志 SHA-256 为 `17db2cf826a91e8f4dad6512bf99c59b1f6f94976b2e4f8925388628bbb9b8c5`。

## 实现与测试矩阵

`Delivery.fromSnapshot` 要求完整 Delivery 身份、组织/订单归属、已完成 FOB 来源、四个有序里程碑、异常集合、事件集合和有效版本；输入会深拷贝。生命周期仅提供批准范围内的 `start` 与 `completeMilestone`：

- `PLANNED → IN_PROGRESS` 需要显式 `actualAt`，并记录 `DELIVERY_STARTED`。
- FOB 已完成后，里程碑只能按 `SHIPPED → ARRIVED_PORT → RECEIVED` 顺序完成；`RECEIVED` 后进入 `COMPLETED`。
- OPEN 的 HIGH/CRITICAL 异常或已标记 `BLOCKED` 时拒绝推进；LOW、MEDIUM、RESOLVED 不阻断。
- 重复、越序、终态、缺 FOB、未完成/错误顺序输入和非法时间均拒绝；拒绝前后快照、版本、事件和已完成事实不变。
- 完成时间由输入提供，既有 `actualAt` 不被覆盖；事件的状态、里程碑、版本与返回快照一致。
- 返回快照及其嵌套数组/对象与内部状态隔离，未提供 skip、correct、reopen、cancel、reassign 或 evidence 能力。

测试文件逐项覆盖正常全生命周期、HIGH/CRITICAL 阻断与低风险/已解决例外、重复/越序原子性、FOB/输入/顺序校验、COMPLETED 与 BLOCKED/CANCELLED 终态、显式时间及不可变快照/事件一致性。

## 其余验证与边界

已执行并通过：

- `npm run typecheck:node`，exit 0；日志 SHA-256 `6238b2db3a69c14a5543ca478cd17ecfac715517edcd275d4495a4f00eadc442`。
- 两个允许源码/测试文件的 ESLint（`--max-warnings=0`），exit 0；无输出日志 SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。
- `npm run build:node`，exit 0；日志 SHA-256 `83f075b10ca4b049f6222c517decd72ce9a2540acd20aa07b944aa36f8f6dda6`。构建生成的 `dist/` 已确认是本次临时产物并从工作树移除。
- `git diff --check`，通过。

本轮没有真实 HTTP/session/CSRF、PostgreSQL/SQL、migration/catalog、持久化 Store、并发连接、生产部署或浏览器验证；也没有宣称 API 已完成。未执行内容保持 NOT VERIFIED，需后续在明确授权的集成环境由相应角色验证。

当前交付状态：`AUTHOR_READY_FOR_REVIEW`，等待 Leader 核验后由独立后端 Reviewer 评审；作者不自审、不派 Reviewer/QA，不把领域自测结果当作独立验收。
