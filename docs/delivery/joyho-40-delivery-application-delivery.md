# DLV-APP-01 application prepare 交付账本

## 精确输入与范围

- 业务基线：`6d34d5eaff2f3e82631cb73ef59ecf842f30565d`，tree `ed198bf0cc320263f2189f98b4fb9e07acc0dcbf`，parent `6a768b1865fbefd18ca51121b8867b72ac31677d`。
- branch：`agent/web/joyho-40-1c3ef0adc935`。本轮保留基线祖先；只新增 ports、service、本测试和本账本四条授权路径。
- 专属资源：`/media/dongli911/Software2/ZhuYunhao/delivery-app-01a23f1a-5fee-7617-8b80-97dacc6fa49c`，启动前核验根目录 absent，父目录 uid=1000/device=2065/非 symlink，可用 `446017130496` bytes；根与子目录 0700。npm cache、TMPDIR、XDG、Vite、build、test/coverage/evidence、依赖均映射到该根；工作树仅使用 ignored `node_modules` symlink 指向该根的 deps。
- Node `v22.22.3`、npm `11.6.2`；fresh `npm ci --no-audit --no-fund` exit 0，285 packages；`DATABASE_URL` 与 `NODE_OPTIONS` 未设置。无 HTTP、PG、browser、migration、部署或 PR 操作。

## 实现

- `delivery.ports.ts`：定义必需 `DeliverySnapshotReader.load(organizationId, deliveryId)`、`DeliveryPreparationContext`、`PreparedDeliveryTransition` 及两个内部输入类型；不提供 Store、写 port、默认 adapter 或公开 DTO。
- `delivery.service.ts`：`prepareStart` 与 `prepareCompleteMilestone` 均按“principal 资格 → 单次 reader load → organization/id 与 DELIVERY scope → 完整 `Delivery.fromSnapshot` → expectedVersion → 单次真实 domain mutation → 未提交 proposal”顺序执行。
- 只使用 `delivery.progress` 与 DELIVERY grant，不添加 `delivery.read`，不借 coarse/TASK scope。OWN、GROUP_SET、ALL_ORG、空组、组外、跨组织、未分派及 undefined target 均按设计分别处理；不可见目标不泄露状态。
- proposal 保留 operationId、原 expectedVersion 与真实 transition；domain 的深拷贝保持 reader 输入和返回 proposal 隔离。stale 返回 412 VERSION_CONFLICT；正常领域状态错误返回 409 STATE_CONFLICT 原 reason/currentState；complete 非法 actualAt 返回 400 VALIDATION_FAILED；reader/snapshot/内部前提错误返回 500。未注册路由、未接 AppModule/Store/HTTP。

## RED → GREEN 证据

先在未实现权限/version guard 的可运行内部骨架上执行本轮目标测试：

```text
node node_modules/vitest/vitest.mjs run tests/unit/operations/delivery-application.test.ts --reporter=verbose
exit=1; 1 file; 2 failed / 1 passed
```

两个失败分别是“仅 delivery.update 应 403、load/domain 应为 0”和“expectedVersion=99 应 412、domain 应为 0”；合法 start 正向已通过。该 RED 不是 module-not-found、编译失败、非法 fixture 或统一 NOT_IMPLEMENTED。stdout SHA-256 `8d03f03a769b89a184c95f5c187378cb079b0620ab1027cbf9eaa3d3f2ab1541`，stderr SHA-256 `9afb76e0ae726c3588da6962d4770005697dab70f078ac25c905abfcdbab5088`。

最终风险匹配定向回归：

```text
node node_modules/vitest/vitest.mjs run tests/unit/operations/delivery-application.test.ts tests/unit/operations/delivery.test.ts --maxWorkers=1 --no-file-parallelism --reporter=verbose
exit=0; 2 files; 47 passed / 0 skipped
```

应用测试覆盖正常 start、三步 complete 到 version 5、四类授权范围与无 `delivery.read`、401/403/404/412/409/400/500、reader/snapshot 错误、scope 隐藏、领域异常、调用次数、输入 bytes 与 proposal 深隔离。原 Delivery 22 tests 保持通过。最终 stdout SHA-256 `add2ffc4fbff06fb24b2a17d3ef224840f1e3941204a92dd946e0da18a700d87`，stderr SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。

## 工程门禁

- `npm run typecheck:node`：exit 0；stdout SHA-256 `6238b2db3a69c14a5543ca478cd17ecfac715517edcd275d4495a4f00eadc442`，stderr SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。
- 三个新增 TypeScript 文件 ESLint `--max-warnings=0`：exit 0；stdout/stderr 均为 SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。
- `npm run build:node`：exit 0，输出写入专属资源根 build；stdout SHA-256 `83f075b10ca4b049f6222c517decd72ce9a2540acd20aa07b944aa36f8f6dda6`，stderr SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。
- `git diff --check`：交付前执行；package/lock、domain、原 domain test、旧账本、142 契约、root 工具链、001–018、Files/Orders/Tasks/Web/Worker 与旧报告/probe 均保持只读。

## 状态与未验证边界

状态：`AUTHOR_READY_FOR_REVIEW`，待 Leader 核验精确 Git 对象后交高级 Web 后端架构师独立代码 Review；作者不自审、不派 QA。

本交付只证明 L-A 的真实 domain + application + 受控只读 reader。真实 Nest/session/CSRF/filter/validator/client、Store/SQL/PG 锁与事务、audit/outbox/持久化事实、migration、并发和生产/API 纵切仍 `NOT VERIFIED`。不将内存 proposal、spy 调用次数或本地 bytes 视为持久化原子性证据；不因本包关闭任何 Task6/API/QA 门禁。
