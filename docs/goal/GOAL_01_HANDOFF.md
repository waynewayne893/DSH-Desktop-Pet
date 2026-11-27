# GOAL_01_HANDOFF｜会话恢复交接

## 恢复执行所需命令（新会话从这里开始）

```bash
cd "<LOCAL_WORKSPACE>"   # 本机项目根（占位符图例见 docs/governance/GIT_SECURITY_REVIEW.md §6）
git fetch origin && git status --short --branch          # 核对分支与远程
git log --oneline -5                                     # 当前基线
cat docs/goal/GOAL_01_PROGRESS.md                        # 看下一任务
node scripts/scan-secrets.mjs                            # 提交前门禁（存在后）
node --test "tests/plugin/*.test.mjs"                    # M1 回归（26 用例）
```

DSH CLI（不在 PATH，用全路径；`%LOCALAPPDATA%` 为 Windows 标准环境变量）：
```powershell
$DSH_CMD = "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"
& $DSH_CMD --version        # 2026-11-27 实测 0.2.2-rc.5
& $DSH_CMD --profile pet-lab --no-open   # 启动 pet-lab（自定义 profile 不接受 'web' 位置参数，D7）
```

## 固定事实（免重查）

- 仓库：https://github.com/waynewayne893/DSH-Desktop-Pet（Private，main=7da4db7…）
- 开发分支：phase/goal-01-v0.1.0；M1=`d04015b`
- DSH 0.2.2-rc.5；`inject=["webServer"]` 是 Cordis 服务注入的正确写法（eva-skins 实证，HIST-RT）
- 路由挂载用 `kind:"prefix"` 单挂载+内部分发；`kind:"exact"` 两段路由宿主不解析（PROJ-RT）
- Cordis ctx 未知键访问会抛异常（fiber 代理）：任何 ctx 探查必须 try/catch 包裹
- 插件路由不受宿主 token 围栏保护（D6 风险已接受：只读+最小元数据+仅本机）
- M1 tgz：`artifacts/m1/local-dsh-desktop-pet-0.1.0-alpha.1.tgz`，SHA256 `fcc096f2a207a99e95b3d1239b05414146ddbb76a46dcd9810c207e9297897e6`
- desktop profile 四文件哈希基线：`artifacts/m1/desktop-profile-hashes-*.txt`（本地）；三轮实测一致
- pet-lab 终态：插件已卸载、patch 行 disabled（安全态）；M3 重测时先 add tgz 再改行启用
- 素材：Asuka 源=Desktop\Codex_Asuka\delivery\asuka-v2_20261026\（SHA256SUMS.txt 对账）；assets/ 不入库
- **M2 引擎**：Electron 45.5.0 锁定；引擎入口 `src/pet-engine/main.js`；GUI 证据开关 `DSH_PET_VERIFY=1`（自动截帧后退出）
- 引擎 userData = `<APPDATA>\dsh-desktop-pet`（代码内 setPath 钉定；settings.json + logs/engine-*.jsonl 在此）
- piped-stdio 场景 spawn 必须用 `node_modules/electron/dist/electron.exe` 直接调用（Windows 拒绝 .cmd + 管道组合）
- 暂停模式管道 stdin 不发 `end` → watchParentStdin 已 resume（D1 27ms 自退实测）
- 引擎动画调度 draw-then-advance；瞬态动画 repeat 计数在 transient 实例上（`transient.totalPlays`）

## 安全限制速查

- 禁：merge main、正式 tag、公开发布、部署 desktop profile、改 DSH 主程序/既有插件/Asuka/Rei 工程、凭据读取、破坏性 git 操作。
- 允许：工作区内依赖安装（版本锁定）、pet-lab 全生命周期、本项目进程启停、受控 commit/push 至开发分支。
- 日志卫生：pet-lab 启动日志含 `?token=` 会话串 → 永不入库（artifacts/ 已 gitignore）；入库摘要必须脱敏。
