# P0-6｜安全与稳定性风险登记册（P0_SECURITY_RISK_REGISTER）

每项：风险 → 现状证据 → 缓解措施（落入后续阶段验收）→ 残余风险。
设计基线原则（任务书 T6）：桌宠插件**不拥有**执行任意命令、修改用户文件、访问模型凭据的权限。

## 1. 风险登记

| # | 风险 | 等级 | 证据/现状 | 缓解 |
|---|---|---|---|---|
| R1 | 插件依赖冲突导致 DSH 无法启动 | 高 | profile 是 pnpm workspace（GitManager 安装证据）；GitManager 特意"零依赖、无构建步骤"作为最佳实践 | 本插件遵循零依赖或仅 lockfile 锁定版本；声明 `engines.dsh` 范围（eva-skins 模式）；peerDependencies 全部 optional；发布前在 `git-manager-lab` 类隔离 profile 安装验证后才能进 desktop |
| R2 | 桌宠/插件崩溃影响 DSH 主程序 | 高 | 宿主插件与主程序同进程运行（Cordis in main）；eva-skins 经验：单条路由注册失败曾可能拖垮整个插件 → 2.1.7 改为逐条容错 | 插件侧：每个注册动作独立 try/catch；不在 apply() 内做重活；渲染进程独立（进程级隔离）；任何异常只降级不抛出 |
| R3 | 插件卸载后残留桌宠进程 | 中 | 渲染进程由插件 spawn（方案 B）时存在父子生命周期问题 | 互斥锁（命名 mutex/端口占用）防多开；插件 dispose 钩子通知退出（ctx.effect 清理，GitManager/eva-skins 先例）；渲染进程心跳：父通道断开 N 秒自退；卸载后人工验收清单含"无残留进程" |
| R4 | 状态端点暴露（IPC/HTTP 权限过大） | 中 | webServer 路由挂 DSH 内置服务上（已验证通道） | 只读 GET；仅返回宠物状态所需最小字段；路径含随机前缀；不提供任何 POST/写接口；不代理、不转发 |
| R5 | 重复启动多个桌宠进程 | 中 | — | 单实例锁启动即退出旧实例或拒绝新实例（P2 验收项） |
| R6 | 内存泄漏/资源占用异常 | 中 | eva-skins 教训：开机动画整页 DOM 快照在长会话卡主线程（2.1.5 加保险丝） | 渲染进程用 canvas/webp 直绘（无重型 DOM 操作）；帧缓存上限；P6 加 8 小时长跑 soak 验收（内存曲线阈值） |
| R7 | Agent 状态高频更新导致动画异常 | 中 | T4 矩阵：状态源未验证，但防御必须先行 | 拉模式轮询 + 节流 + 同态去重 + 迟滞；动画切换只在帧边界发生 |
| R8 | 插件异常导致"原有桌宠"无法运行 | 低 | 原桌宠=Codex Pets 包，属另一个应用，与 DSH 插件无进程/文件交集 | 结构性免疫；仍保留 C-0 基线说明 |
| R9 | 用户配置损坏 | 中 | 插件安装会写 desktop profile 四文件（package.json/cordis.patch.yml/cordis.yml/pnpm-workspace.yaml） | 安装前强制备份四文件到带时间戳目录（GitManager 安装计划门禁）；插件自身配置只存本插件目录，永不写 profile 其他内容 |
| R10 | 第三方素材版权及分发风险 | 高 | ASSET_RIGHTS.md / NOTICE.md：EVA 同人素材仅限私有本地使用；hatch-pet 脚本为 MSIX 专有组件不得复制 | 仓库私有；releases 发布包只含代码与占位素材；素材不入 releases；公开前必须过权利审查（复用 PUBLIC_RELEASE_CHECKLIST 思路） |
| R11 | 敏感凭据接触 | 高 | `~/.dsh` 下存在 `.credentials.yaml`、`ext-bridge-token` 等（P0 仅记录文件名未读取） | 插件代码级禁令：不读 `.dsh` 根下任何凭据类文件（GitManager 的敏感路径拒绝/脱敏先例）；本工程 AGENTS.md 已列入禁止事项；审计日志脱敏 |
| R12 | DSH 升级导致插件失配 | 中 | eva-skins 用 `engines.dsh` 版本范围声明；0.2.1→0.2.2 期间出现过 HMR/主题切换半挂载问题（CHANGELOG 2.1.7 自愈看门狗） | engines 范围声明；启动自检 + 健康端点（仿 `/eva-skins-health`）；失配时明确报错并引导降级（手动模式） |
| R13 | 插件拥有过强权限（任意命令/用户文件） | 高 | Node 侧全量能力客观存在（execFile/spawn/fs） | **自我约束清单写进代码与验收**：本插件不 spawn 任意命令（仅允许以固定参数拉起自家渲染进程）、不写插件目录与临时目录之外的任何位置、不触碰凭据路径；P6 用静态检查脚本固化 |

## 2. 隔离测试 / 回滚策略（进 P1 计划）

1. **隔离 profile**：先用 `dsh plugin --profile <pet-lab>` 安装（新 profile，与 desktop/headless 隔离），全量验收后才考虑 desktop。
2. **回滚链**：patch row `disabled:true`（不卸载即停用）→ 恢复 profile 四文件备份 → `dsh plugin` 移除依赖（子命令存在性属 P1 探针项）。
3. **故障恢复**：DSH 启动异常时的最坏路径=恢复备份后重启应用确认；该演练只在 P6 授权后于沙箱 profile 执行。
4. **审计**：插件生命周期与状态端点访问写本地 JSONL 日志（仿 GitManager audit 思路，含脱敏）。

## 3. P0 阶段安全底线执行情况

- 全程零写入（授权工作区除外）；未运行 `dsh` CLI；未读取凭据文件；DSH/Codex/两既有工程零修改。
- 本工程 `.gitignore` 已预置凭据排除；`AGENTS.md` 已固化禁止事项。
