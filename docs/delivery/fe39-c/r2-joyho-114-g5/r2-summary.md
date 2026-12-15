## JOYHO-114 F-I/B 同版组合交付

本包已完成 F-I/B 的本地消费接线，交原前端 L1 独立复审。代码提交 `4a8297c8c8c6a52302d122a7a87c65a7fe0746d9` 的直接父为 `d29101a5ab03367ffeaf76d002ab086ef0bbdb80`，tree 为 `4b215a79b118704fcced332084616a69cd480449`。该提交只含 Stage 9 review adapter、其测试和签字 sidecar 的三个原始文件；锁、配置、generated/client、routes、AppShell、formal/v1 和其他冻结区域未改。

## 输入与内容身份

- A `9c41b0f6d279a3c0a4c2b0f47e7f4ebc91f706fb`，tree `1ae17538541839ce78d4dcc6fda5ebf8efcd343c`；F `9055b3cc2f762e5e79996eef1a9e839e822453c5`，tree `711944d937d9207cf68750f587bd93e63cf3079e`；G `896180c287c41b3683723a9fd6b9d82588d818c2`，tree `88c432484a8dd72da5f620c901e981fd77a1115c`；R `1da9c1ec3042de1858941fd702220e90683a0946`，tree `95dc73f83494c126b32bef44208792603ef6b7a5`。G 对象从认证 `candidate.bundle` 的私有 Git 对象库读取。
- R 内两份签字记录与认证附件逐字节匹配；后端独立评审结论为 PASS，subject 绑定 F/G、manifest、runtime document 和 build ID。评审记录、身份输入与映射随本包保存。
- 对 A 的 21 个旧内容文件及 F/G 的 3 个 sidecar 文件逐路径检查实际字节、SHA-256 和 Git blob。当前 24 项升序内容摘要重算为 `655ec284c164517ef028b25ca4ae39d3531dff514f3e90f7b27d914a706c57c6`。旧 `legacy.bundleSha256`、后端 `build.id`、后端 `compositionId` 分别按各自算法重算，均匹配签字记录。逐项身份与命令原始结果见 `r2-consumer-composition.json` 和 `evidence/composition-verification-r5.log`。
- 物化的三份 sidecar 原字节为：manifest 219,231 B / `0e77b5db0b0f5be321c3a41910ea58290bce7e2d16f5fabe04fc12529b2d0b25`；runtime document 429,829 B / `e1bb01cedad2ccd8b35a86a495956595a2e807146d6d023b54364ef8fa721ac1`；generator 107,722 B / `c0cd70014ac824cca7e08d46b7f744f56aae27845089c8ab459ff843adfdeb70`。

## 实现与验证范围

`stage9-review-adapter.ts` 默认从签字 sidecar runtime document 创建 validator，并允许测试通过 adapter options 注入 document；请求继续复用已接受的 generated client、validator 和 AJV 配置。测试将 controlled fetch 接到 `SessionRuntime → createGeneratedContractAdapter → Stage9ReviewAdapter → generated client/validator`，覆盖 36 个 mutation × 4 种初因（202、真实 AbortSignal timeout、502、503），同 idempotency key 的 status 恢复、36 个 operation × 4 个 status state、36 个跨 operation 拒绝，并逐项核对 method、body、operation、ETag、request identity 和 mutation/POST 次数。focused 最终结果为 327/327；其中 144 个失败初因场景、144 个 status state 场景和 36 个跨 operation 场景均执行。

依赖 preflight 核实 Node 22.22.3/npm 11.6.2、root 与 Web lock SHA、Vitest/tsx/vue-tsc 均来自本 exact 的本地安装。完整 Web 单 worker 为 46/46 文件、674/674 用例通过；typecheck、lint 和 production build 均 exit 0。构建报告 456 modules transformed，另有 Vite 大 chunk 提示（最大 chunk 1,447.18 kB），未阻断构建。

标准 production boundary 检查通过，核了 47 个产物文件。独立 Rollup observer 的实际 modules 表含 390 个模块；production module membership 复验确认 Stage 9 review adapter、fixture、legacy candidate catalog 和新 sidecar 的六类文件均未进入产物，同时保留 `web-v1-client.ts`、`audit-api.ts`、`domain-api.ts` 与 `v2-runtime-adapter.ts`。完整模块表和原始日志均在 `evidence/`。

## 过程结果与边界

依赖未就绪时的首次 adapter 发现失败为环境问题（AJV 缺失、0 tests），随后在同锁依赖就绪后获得同断言 RED，再获得 GREEN。矩阵开发期间两次 test harness 迭代失败，最终 327/327 通过；历史 raw logs 保留。首次 typecheck 的测试辅助类型错误也保留，修正后 typecheck 和 build 通过。产物成员检查脚本与组合核验脚本各有一次修复记录，均为本地证据工具问题，修复后的最终检查通过；没有因此改动产品断言或生产行为。

F-I/A 复用代码提交 `43f803be840bc6fc775285c1421a63b6cdfa1ea4` 及独立复审 `f6e441af42825e020a1f9d8d0f875200461bbac1`；其先前 evidence-only 交付 `d29101a5ab03367ffeaf76d002ab086ef0bbdb80` 保持原样。C-L1-03/05 的既有局部签字证据按原边界复用，本 exact 全 Web suite 作为受影响回归；02/04/06 复用既有适用性签字。未重做 G1–G4、collector 或 I3 observer，未覆盖四次历史 FAIL 或 `STOP_AUTOMATIC_REWORK`。

本交付不是 C 最终验收，也不启动前端 QA；F-I/B 仍待原前端 L1 独立复审后按门禁接续。真实 API/PG、浏览器/E2E、migration、部署和业务验收未验证。没有 C 冻结或模块 QA 启动。

临时输入附件仓库与两份本地产物目录已清理；清理后再次运行身份核验仍通过，结果见 `evidence/composition-verification-final.log`。
