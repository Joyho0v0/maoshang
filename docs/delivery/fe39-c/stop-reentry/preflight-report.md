## 一次性证据采集预检报告

### 结论与边界

本报告只记录 Leader 授权的证据采集预检，不是七项整改、第四轮实现评审、B 消费绑定或 QA。采集能力与一个未修改的既有单文件正例已取得可审查证据，预检结论为 **PRECHECK PASS / HOLD_IMPLEMENTATION 仍保持**。本地局部 PASS 不改变 `THIRD_CONSECUTIVE_FAIL / STOP_AUTOMATIC_REWORK`，不自动恢复编码、Review、C 或 QA；114 保持 `in_progress`。

应用 exact final 为 `a0835711f03fe06c026f1753b2f675e2b46c0d92`，tree `cbea5c6950a6648f24e1ab26f58d4037503c0a85`。本次只新增采集器输入提交 `f4ff3e6a8b1fccc22829494b6c4c7dfe1fa98a74`，其 parent 为应用 final，tree 为 `e89f2ee4a2f355e4c4273784f17f484b37a9cc4e`。所有 capture metadata 的 `sourceRevision/sourceTree` 均绑定该采集输入提交；应用实现/test 与 prescribed base 相对 diff 为零。

本 run：`01a2568d-7059-72fc-85cc-2575d7675609`；actor role：`frontend developer / self-test`；工具链为 Node `v22.22.3`、npm `11.6.2`、Python `3.10.12`。采集器使用真实 `argv`、绝对 `cwd`、UTC 起止、单调时长、child/wrapper exit、source/tree、输入 bytes/SHA256/Git blob、合并 raw stdout/stderr、CPU affinity、进程组 RSS 样本和 CPU accounting；RSS 仅为 `/proc` 采样，不是内核硬限制。

### 采集结果

| label | 真实结果 | 统计/资源 | 证据位置 |
| --- | --- | --- | --- |
| `collector-pass-skip` | child/wrapper exit `0`，collectionErrors 空 | 1 file / 2 cases / 1 pass / 0 fail / 1 skip / 0 todo；CPU `[0,1]`；5 samples；peak RSS `16,646,144` bytes | `evidence/capture-demo/collector-pass-skip.json`、同名 `.log`、`collector-pass-skip-results.json` |
| `collector-child-exit-7` | 预声明 child exit `7`，wrapper exit `7`，透传正确；不是产品失败 | 非测试命令，统计 null；CPU `[0,1]`；1 sample；peak RSS `6,520,832` bytes；raw 0 bytes | `evidence/capture-demo/collector-child-exit-7.json`、同名 `.log` |
| `author-toolchain-resource` | exit `0`，collectionErrors 空 | Node/npm 实际版本、可执行路径/摘要、root/app lock/package 摘要、free `567,527,870,464` bytes、CPU affinity `[0,1]` | `evidence/preflight/author-toolchain-resource.json`、同名 `.log` |
| `web-dependency-prepare` | exit `0`，只准备 apps/web 自有锁定依赖，未改 lock/package | 非测试；CPU `[0,1]`；27 samples；peak RSS `346,632,192` bytes | `evidence/preflight/web-dependency-prepare.json`、同名 `.log` |
| `root-dependency-prepare` | exit `0`，只准备 root 自有锁定依赖，未改 lock/package | 非测试；CPU `[0,1]`；34 samples；peak RSS `439,279,616` bytes | `evidence/preflight/root-dependency-prepare.json`、同名 `.log` |
| `stage9-l1-r1-single-file` | 首次 exit `127`：无自有 `vitest`；raw 与采集 metadata 保留，统计文件未产生 | 环境前置缺失，不归因产品；不作 PASS | `evidence/vitest/stage9-l1-r1-single-file.json`、同名 `.log` |
| `stage9-l1-r1-single-file-after-deps` | exit `1`：依赖可运行但 root `ajv/dist/2020.js` 尚未解析；不改断言，保留真实失败 | 1 file / 12 cases / 11 pass / 1 fail / 0 skip / 0 todo；raw/JSON 保留 | `evidence/vitest/stage9-l1-r1-single-file-after-deps.json`、同名 `.log`、`stage9-l1-r1-results-after-deps.json` |
| `stage9-l1-r1-single-file-final` | exit `0`，collectionErrors 空 | 1 file / 12 cases / 12 pass / 0 fail / 0 skip / 0 todo；39 samples；peak RSS `906,203,136` bytes；observed CPU `[0,1]` | `evidence/vitest/stage9-l1-r1-single-file-final.json`、同名 `.log`、`stage9-l1-r1-results-final.json` |

第一次 Vitest 缺失依赖和第二次 root 解析缺口均作为真实预检过程证据保留；最终单文件结果只证明采集器、锁定工具、依赖准备和该既有测试文件的统计链可工作，不证明七项整改或完整应用。没有运行全 Web、build、完整 API 恢复、真实服务、browser、PG、部署或 QA。

### 输入与保护面

- 采集器 `probes/capture.py` 和 `capture_demo.py` 与复核 exact `d1ca1cfa16b7a8c124a94223f4782eccb28c4cad` 的原字节相同；来源 SHA256 分别为 `a6842e28f12d0037eaf579d19cda09c121cf8c303946795c45c6cb6c975d3e89`、`954b7df1b85bf888363815ed705342255943c90ddf5cdbfa066f066eed1fdfe3`。
- 新增 `probes/toolchain_probe.py` 只读检查可执行文件、锁文件、磁盘和 CPU，不导入应用代码；其 SHA256 为 `0040e66bc0d5d452f5daa63cc742fc36a8a28a1a839bdbf4fc4824090e544b0d`。
- `apps/web` 实现/test、types、冻结 client、候选/formal/v1、旧账本/oracle、页面、全局配置、package/lock 均未修改；新增文件全部位于 `docs/delivery/fe39-c/stop-reentry/**`。
- 预检输入绑定保留了 `apps/web/src/core/stage9-l1-r1.test.ts`、app/root package 与 lock 的 bytes/SHA256/Git blob；依赖安装仅使用 Node22/npm11、自有 lock 和当前工作树，不借他人工具或 node_modules。

### 预检后的准入状态

本报告交 Leader 核验。预检 PASS 不授予编码授权；若要恢复有界编码，必须由 Leader 另行明确一次性激活，并继续保留七项反例、第三次失败记录、B NOT READY、C 不冻结、T/W 局部等待 C、QA 不开放及所有真实服务/PG/browser/E2E/部署未验证边界。
