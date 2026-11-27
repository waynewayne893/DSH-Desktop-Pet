# GOAL_01_DECISION_LOG｜关键工程决策

格式：D编号 / 日期 / 决策 / 依据 / 影响。

## D1（2026-11-27）｜F01 双生命周期冲突解决方案
**决策**：Managed Mode 采用"父进程句柄 + stdin 生命周期绑定的进程自管理"，插件不做 PID 扫描式清理。
- 插件以 `stdio: ['pipe',…]` spawn 桌宠引擎，并在命令行注入 `--managed --owner <pluginInstanceId> --token <uuid>`；插件持有 ChildProcess 句柄，dispose 时直接 `child.kill()`。
- 引擎在 Managed Mode 下监视 stdin：stdin 关闭（父进程退出/崩溃/被杀）→ 引擎在 ≤3s 内优雅自退。
- 归属可核验性：引擎启动时把 `{owner, token, pid, startedAt}` 回写至插件指定的受控目录文件；插件 dispose 时仅对**自己 spawn 返回的句柄**执行清理，并写审计日志。
- Independent Mode（用户手动启动，无 `--managed`）永不自退、不依赖任何外部文件。
- 禁止事项落实：插件不遍历系统进程、不按名字匹配杀进程 → 不会误杀用户手动启动的桌宠（其 stdin 是控制台而非管道，且无 owner 标记）。
**依据**：GOAL-01 §3；GitManager/eva-skins 均证明 `ctx.effect` 清理钩子可靠（HIST-RT）。
**影响**：M1 在插件侧实现 spawn 管理接口（M3 接入引擎）；M2 引擎实现 stdin 监视与 owner 回写。

## D2（2026-11-27）｜渲染技术主选 Electron（待 M2 spike 实测确认）
**决策**：默认主选 Electron；spike 失败或资源严重超标时的备选序列：pywebview(WebView2) → Python+Qt。
**依据**：透明/置顶/无边框/点击穿透/托盘/单实例/多显示器/DPI 在 Electron 全部为一等 API（`transparent`, `setAlwaysOnTop`, `setIgnoreMouseEvents`, `Tray`, `requestSingleInstanceLock`, `screen`）；本机 DSH 自身即 Electron（0.2.2-rc.5 实证同栈可运行）；node/npm 24/11 在位；GOAL §7 T1 要求"不为理论轻量化引入未经验证工具链"。Python+Qt 保留为备选（Pillow 在位可生图，但 WebP 托盘/穿透需额外验证）。
**影响**：M2 安装版本锁定 electron devDependency 于工作区；性能阈值按 GOAL §9 T2 实测后固化。

## D3（2026-11-27）｜证据分级制度（F04）
**决策**：全部入库文档的每条能力断言标注来源等级：`HIST-RT`（既有插件历史运行证据，如 GitManager 桌面部署、eva-skins 真机反馈）、`STATIC`（静态源码/类型/配置证据）、`PROJ-RT`（本项目运行时实测证据）、`MOCK`、`REAL`、`INFERENCE`（工程推断）、`UNVERIFIED`。P0 报告原文保留，以标注层修正；新文档从起草即分级。
**依据**：AUDIT-01 F04。
**影响**：P0_DSH_PLUGIN_CAPABILITY_MATRIX.md 增补分级修正表；T4 联动矩阵后续以 PROJ-RT 为唯一升级依据。

## D4（2026-11-27）｜敏感文件排除与提交前扫描机制（F02）
**决策**：.gitignore 扩充凭据类条目（.credentials.yaml、agent-proxy.json、ext-bridge-token、.npmrc、*.session、*.pfx、secrets* 等）；新增 `scripts/scan-secrets.mjs`（零依赖 Node）作为每次 commit 前的强制门禁，扫描暂存与候选文件；扫描结果写入阶段证据。
**依据**：AUDIT-01 F02；DSH 数据根 `<USER_HOME>\.dsh\` 下已确认存在 .credentials.yaml / ext-bridge-token / agent-proxy.json（P0 仅记录名未读取）。
**影响**：M1 起 scripts/scan-secrets.mjs 纳入 test 矩阵；漏扫不得提交。

## D5（2026-11-27）｜dsh CLI 实测能力边界（M1 前置侦察）
**决策（事实记录）**：`dsh --version`=0.2.2-rc.5；CLI 支持 `--profile <name>` 启动任意 profile、`--from-default-profile <tpl>` 从内置模板重建 profile、`--patch <yml>` 启动级覆盖（不改 profile 文件）、`--dump-config(-schema)` 只读输出、`dsh plugin --profile <p> <pnpm-args>` 插件管理、`dsh headless/web/tui` 预置入口。
**依据**：CLI --help 实测（PROJ-RT）。
**影响**：M1 的 pet-lab 可由内置模板最小创建（不克隆 desktop）；启停/启用测试可用 `--patch` 与 profile 两条路径；`--dump-config-schema` 用于插件契约对齐。

## D6（2026-11-27）｜M1 探针结论与插件路由安全边界
**决策（事实记录 + 风险接受）**：
- 探针 A：宿主未向插件暴露原生窗口 API（候选键全 access-thrown，PROJ-RT）→ 浮窗降级路径生效，架构 B 不变。
- 探针 B：`events` 服务存在（tapable 风格 emit/on/dispatch/bail），但无已命名的 agent 状态事件 → M3 继续静态 dump 调查；此前状态源保持 MOCK/UNAVAILABLE，不虚构事件名。
- 探针 C/D：`dsh plugin remove` 可用；webServer 仅绑定 127.0.0.1（netstat + CLI 拒绝通配 + 外部接口 curl exit 7 三证据）。
- **风险记录**：插件 4 个只读端点不受宿主 `?token=` 围栏保护，本机任意进程可读。**接受理由**：载荷仅为最小状态元数据（结构上无会话正文/用户输入/文件内容），暴露面=仅本机进程；随机前缀不作为认证（红线维持）。缓解预留：M3 如需写操作，必须增加共享密钥校验，不得依赖前缀混淆。
**依据**：P1_CAPABILITY_PROBE.md（全部 PROJ-RT/STATIC 实证）。
**影响**：M3 通信层按"本机 HTTP 拉模式"实施，无需 IPC 备选；写通道设计须带显式凭证。

## D7（2026-11-27）｜dsh CLI 自定义 profile 启动语法（事实记录）
**决策（事实记录）**：自定义 profile 启动为 `dsh --profile <name> [options]`（app 已组合于 profile）；`dsh web` 仅等价 `dsh --profile web`，自定义 profile **不接受** `web` 位置参数（实测报 "too many arguments"）。
**依据**：pet-lab cycle4 启动实测（PROJ-RT）。
**影响**：恢复命令与自动化脚本按此语法执行。
