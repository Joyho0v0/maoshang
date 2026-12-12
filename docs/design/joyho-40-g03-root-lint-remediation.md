# G03-E 本地 root lint 门禁接线

## 范围与输入

依据Leader评论01a206bd-9248-70f3-b6c7-43e99d1ffa96，仅修改eslint.config.mjs、package.json的scripts.lint，新增本文。精确前置62fc6b19fdb1eaf225c5faa1c17ee0e69bd2b9bd / tree df5e9bde65975587b2fca9d6c122cf7528425e2c，分支agent/web/joyho-40，强制起点保持。

带入c91b9744f3f2ced4b0f4aec2f256b8804865f8f0中精确旧probe的process/console readonly globals块；lint仅改为Node为同一ESLint进程设置--max-old-space-size=8192，目标`.`、--max-warnings=0及全部规则/ignores保持。不是产品stack或全局NODE_OPTIONS变更，不改依赖/lock、其他scripts或任何candidate。

落笔前HEAD/tree匹配，active无等价G03-E owner；当前只有本任务及Leader协调。旧候选/报告/probe、API/Web/Worker/migrations及其他root工具链只读，AGENTS.md/.multica为预存runtime修改不提交。作者不自判独立通过，只回Leader供首席后续核验；不触发开发/QA/LB02。

## 执行步骤

- [x] Node22.22.3/npm11.6.2、移除NODE_OPTIONS/DATABASE_URL，原lock fresh依赖；在未修配置上实际完整扫描取得RED。默认OOM已有作者/首席历史独立证据，不无意义重跑，不把OOM写成仅三错。
- [x] 精确带入G4同一globals块；package其他字节只变scripts.lint。
- [x] 正式npm run lint实际exit0；print-config确认process/console readonly且no-undef error；临时stdin未知标识仍被拒绝。
- [x] 核对规则/ignores/范围不减，package其余字段/scripts、lock、142个既有契约文件及旧probe字节保护；只提交三允许路径及实际证据。

## 停止与接受边界

8GB仍不足、资源不足或需要更改其他scope时，停该路径回最小缺口，不盲增容量/关规则。此工程门禁通过不等于独立接受、artifact晋升、完整R-B或服务器S-01通过。LB01三次4P1/3P2、循环暂停、QA/LB02、G01/G02、generic comparator、真实HTTP/PG仍各自保留。无DB/凭证/端口探测、迁移、部署、PR或远端发布授权。

## 实际结果

**作者本地工程验证：PASS；独立工程接受：PENDING。** 正式npm run lint在本完整前置树实际exit0。仅解决本次批准的配置接线与工具容量执行策略，不自判首席独立核验通过、不晋升候选或恢复业务。

## 精确修改与保护

| 文件 | 实际差异 |
| --- | --- |
| eslint.config.mjs | 仅增加精确files=['docs/reviews/joyho-40-lb01-ed95f714.probes.mjs']块，languageOptions.globals为process:'readonly'、console:'readonly'。全文件与c91b974的已接受配置字节相同；移除此9行块后与62fc原配置字节相同。没有扩大Node globals、改rules/ignores或忽略目录。 |
| package.json | 仅scripts.lint从eslint . --max-warnings=0改为node --max-old-space-size=8192 node_modules/eslint/bin/eslint.js . --max-warnings=0。raw文本精确替换一处及JSON结构比对均通过，其他字段/dependencies/devDependencies/其他scripts完全不变。 |
| 本说明 | 新增本轮范围、命令/日志、RED/GREEN与独立门禁；由交付commit绑定，不改任何旧设计/报告或candidate manifest。 |

新eslint配置SHA-256为`7b583e85b59183b2d1b1fd68948ca62cfc180e2a716682ad49e6c483469660a3`，Git blob与c91均为bbfa0d313884b07cd6465c456bdffcd21256808e。新package.json SHA为`ea1dfd0033cd7c0f9c2ac849e7f35644a61c7cc0af9ee959c7d94edc180e3537`。

从62fc Git树重新枚举packages/contracts/openapi全部**142个文件**，另加package-lock.json与精确旧probe共144个保护文件；修改前逐个核对实际Git blob OID/SHA-256/长度，修改后再次核对，并比对实际契约目录集合无额外/缺失。所有candidate、formal/v1、历史契约/manifest/digest均不变。完整lint在此真实工作树执行，没有改用较小报告树或删减候选。

- package-lock.json仍为Git OID585b08abb75b11cda73287eb7b7838eb5f171986，SHA `c3272301cf1fbfc17af23b63a15d239e9256aead9a3f202cbf8af5e1b2e1a79c`。
- 旧probe仍为OID58fa6d6720b59611d305f71d3ab7df5d66498b8e，SHA `81bd81794ad9f020dda7d4820004fae39119edca349cbf6fba9f9be85e3d8a98`，13,653字节，与62fc及c91相同。
- 2.2.3 OpenAPI SHA仍`5b0a6596af0feabb40f1892bf8259e6f0191e71b84fb7905d42ae93093547419`，bundle仍`290f81d816a00da786c004e19e2aca1085d276879e5659a969d9df1f29bbb14c`，manifest仍`dca2b3ba2352ad0dba32a3dd63cb31d797954d069512b24595187fca9a4d57ed`。不生成新候选/新digest或改写历史PENDING。

## 真实RED/GREEN与命令账本

本轮使用本worktree的原lock fresh npm ci，Node22.22.3/npm11.6.2。下面命令均显式PATH选该版本、env -u NODE_OPTIONS -u DATABASE_URL；所有foreground结果已收集，无后台等待。

**历史证据归属：** 62fc作者及首席ac50c0b2的默认npm run lint实际exit134/约4GB heapOOM未完成，另8GB工具完整扫描exit1/旧probe三错误；这是此前实际证据，不称本轮重跑结果。本轮避免再次无意义OOM，先用相同8GB工具上限对未修改配置取得有效RED。

| 顺序/实际命令 | exit与结果 | 日志 |
| --- | --- | --- |
| node -v、npm -v、npm ci --no-audit --no-fund | 0/0/0；22.22.3/11.6.2，原lock fresh安装285包 | /tmp/g03e-install.log |
| 未修配置：node --max-old-space-size=8192 node_modules/eslint/bin/eslint.js . --max-warnings=0 | **1，完整扫描3 errors**；process:9、console:179、process:180均no-undef；不是OOM或装配错误 | /tmp/g03e-red.log，SHA `c83d4c6d868307a7ff3664aa3f45921549d370e025c8219acaddd9b0bbc4c0e3` |
| 修复前--print-config 精确旧probe | 0；未声明process/console，no-undef=[2,{typeof:false}] | /tmp/g03e-config-before.json |
| 两处最小修复后正式npm run lint | **0，完整项目扫描，无error/warning**；执行批准的新scripts.lint，不是仅targeted lint | /tmp/g03e-green.log，SHA `eebd715cda431682b5613f4918cd6a1e7540dad3b86ddf02cebf6a1e77fc0863` |
| 修复后--print-config 精确旧probe | 0；globals恰为process/console readonly，no-undef仍[2,{typeof:false}]；去掉这两个globals后整份有效config与前置deepEqual | /tmp/g03e-config-after.json，SHA `e1906068dc6337d659d5ce55b97777cb86eb80f54edb98787c2e07855db0963f` |
| 临时stdin未知标识，--stdin --stdin-filename 精确旧probe --format json | **1，恰1个severity2 no-undef**，无fatal/warning；process/console本身不报错 | /tmp/g03e-negative.json，SHA `7e37ef95fad7b1d280bdf642df1bb78ac533ee3eff697c1158d6e8e20838756a` |
| 精确source差异、144文件及142契约集合保护 | PASS | Git树及逐文件hash比对；未创建镜像测试 |
| git diff --cached --check、branch/祖先/三允许路径 | 提交前执行 | 仅本说明与两个根文件纳入 |

RED完整错误摘要为：

```text
旧probe:9:24    'process' is not defined  no-undef
旧probe:179:1   'console' is not defined  no-undef
旧probe:180:1   'process' is not defined  no-undef
3 problems (3 errors, 0 warnings)
```

正式GREEN stdout（exit0）为：

```text
> autoflow-crm-platform@0.1.0 lint
> node --max-old-space-size=8192 node_modules/eslint/bin/eslint.js . --max-warnings=0
```

负向stdin仅为下列内容，没有写入旧probe或增加测试文件：

```javascript
console.log(process.version, joyhoG03UnknownIdentifier);
```

精确拒绝为`'joyhoG03UnknownIdentifier' is not defined.`，ruleId=no-undef、severity=2、line1/column30；只有该未知标识报错，证明规则仍执行。配置读取helper初版误假定旧config存在globals属性，报KeyError；按缺失属性=未声明读取后核验通过，不计CLI/产品RED，也未改变控制预期。

## 风险、结果与独立门禁

lint范围仍为原`.`，ESLint路径、--max-warnings=0、rules/ignores与包依赖不减。8192只约束该ESLint工具进程heap，不写全局NODE_OPTIONS、不增加stack、不改产品运行时；本轮未定位V8/ESLint底层内存原因，也不声称Node默认heap本身不再OOM。将来若8GB不足应回最小缺口，不继续盲增容量或忽略文件。

候选字节完全不变，因此按授权不重复91/165控制、fresh候选生成、业务测试或数据库流程；正式完整lint、有效配置与负向控制已实际完成。作者工程验证PASS仍须Leader检查、首席对exact diff与正式命令独立核验，不能自审。

没有新的artifact晋升或服务器S-01实现接受；LB01 source6726三次4P1/3P2、循环暂停、QA/LB02、完整R-B、G01/G02 future consumer、generic comparator与真实HTTP/PG门禁继续独立保留。无DB/账号端口/凭证探测、迁移、部署、PR/远端发布，Stage8只为本地业务基线，017/018原owner不变。
