## FE39-A-LINT-01：修复 SessionRuntime 测试声明 lint

### 版本与变更

- Issue：JOYHO-114，按原作者整改请求处理。
- 起点 / parent：`40b20fc9fe1424541a41dc18b9597a98be45aa95`。
- 代码 final：`43f803be840bc6fc775285c1421a63b6cdfa1ea4`；tree `91de5619b61d74c32ca0b74c5c252f1c810316ce`。
- 分支：`agent/web/joyho-114`。
- 仅在 `apps/web/src/core/session-runtime.test.ts` 移除预声明的 `let runtime!`，并在构造时改为 `const runtime = new SessionRuntime(...)`。D1–D4 场景、闭包内容、初始化顺序、断言、helper 和历史证据均未改；无生产代码、配置、依赖或 lockfile 变更。

### 验证

| 检查 | 结果 |
| --- | --- |
| 修复前 Web lint | RED：exit 1，`1546:9 prefer-const`，1 error / 0 warnings。 |
| 修复后 Web lint | PASS，exit 0。 |
| Web typecheck | PASS，exit 0（`vue-tsc --noEmit`）。 |
| 全量 Web 单 worker | PASS：46/46 test files、349/349 tests；Vitest summary 未报告 skip。 |

验证使用 Node `v22.22.3` / npm `11.6.2`，两核限制、重命令串行。根和 Web 依赖分别从各自锁文件安装，忽略 install scripts；日志、UTC、argv、cwd、exit、CPU、wall time 和峰值 RSS 记录在 `command-ledger.json` 与 `evidence/`。Raw stdout/stderr 日志以 gzip 无损保存。

本次改动是 lint 声明修正，没有新增或改写测试行为。全量 suite 覆盖了该文件里的原 D1–D4 场景，并通过；未重跑 collector、observer 或独立 RED/GREEN 历史诊断。

### 状态边界

- L1 提出的单项 P2 lint 门禁已在代码 final 上修复并自测通过，等待原 L1 独立复审。
- 不启动 QA，也不冻结 C。F-I/B 仍待 JOYHO-119 提供独立 PASS 与签字 exact/runtime/manifest/consumer composition；G1–G4、I3、四次历史 FAIL 和 `STOP_AUTOMATIC_REWORK` 均保持原记录。

\n