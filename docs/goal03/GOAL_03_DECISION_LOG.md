# GOAL_03_DECISION_LOG

## D1（2026-11-28）｜Managed Mode 保持实验性未交付
插件按配置路径 spawn 引擎 = 任意命令执行接口（GOAL-03 明禁）。审计确认插件从不 spawn（lifecycle.js 无调用方）。裁定：Independent Mode 为唯一交付路径；engine 端 stdin 契约保留（27ms 自退实测）。**依据**：GOAL-03 §M1 F04。**影响**：插件 README/FIX_MATRIX 明确标注。

## D5（2026-12-10）｜Managed Mode 以「固定包内路径」交付（所有者授权 t42u）
**决策**：放松 GOAL-03 D1「插件不得 spawn 引擎」的禁令，改为允许插件启动**且仅启动**本插件安装包内的引擎：
- Electron 二进制：`createRequire(import.meta.url).resolve('electron')` 解析出的 `node_modules/electron` 二进制，禁止配置项覆盖。
- 引擎脚本：`<packageRoot>/src/pet-engine/main.js`（由 launcher 模块位置反推 packageRoot），禁止配置项覆盖。
- 配置允许：`launchPet`（默认 true）、`formId` / `characterId` / `scale`；**禁止** `enginePath` / `electronPath` / `extraArgs` / `command` / `shell` 等（schema 直接拒绝）。
- 生命周期：stdin pipe + `--managed --owner --token`；dispose 时结束 stdin，引擎 `watchParentStdin` 自退；只操作自己 spawn 的 ChildProcess。
- 状态 URL：插件把 `http://127.0.0.1:<webServer.port><routePrefix>/state` 经环境变量 `DSH_PET_STATE_URL` 传给引擎（仍仅 loopback）。
**依据**：用户 t42u「就这个仓库的做成插件就行」；dsh-git-manager 已有插件侧 `execFile` 先例；固定包内路径消除「可配置任意命令执行」攻击面。
**影响**：`src/plugin/src/launcher.js` 交付；`docs/guides/DSH_PLUGIN_INSTALL.md`；预发布 `v0.2.0-rc.4` 含 fat plugin tgz。Independent Mode（`start-pet.cmd`）保留。真实 DSH 安装/事件到达仍待所有者在本机验证。

## D2（2026-11-28）｜不引入 electron-builder
评估结论：新工具链（+依赖树、首次构建下载量大）、产出未签名 exe（SmartScreen 拦截，收益有限）、打包配置与沙盒环境磨合风险。源码运行包已 7 步闭环验证可用。**裁定**：保留源码运行包；RELEASE_MANIFEST 明确声明形态；不混淆 exe。**依据**：GOAL-03 §M4"不引入高风险依赖"。

## D3（2026-11-28）｜soak 阈值预先固化
PASS = 运行 ≥8h + 引擎日志 0 uncaught-exception + RSS 增长 ≤100MB + RSS 峰值 ≤500MB。判定工具 `node scripts/soak-test.mjs --check`（采样频率 5s，增量持久化）。

## D4（2026-11-28）｜soak 退出可观测性
GOAL-03 首轮 soak 于 ~5 分钟无日志退出（原因不可诊断）→ gracefulQuit 增加 reason+调用栈日志（修复）；soak 脚本改为 detached spawn（脱离会话存活）。首轮退出最可能为会话工具链对进程组的清理（环境因素，非产品缺陷——修复后 detached 实例持续运行）。
