# GOAL_01_HANDOFF｜会话恢复交接

## 恢复执行所需命令（新会话从这里开始）

```bash
cd "<LOCAL_WORKSPACE>"   # 本机项目根（占位符图例见 docs/governance/GIT_SECURITY_REVIEW.md §6）
git fetch origin && git status --short --branch          # 核对分支与远程
git log --oneline -5                                     # 当前基线
cat docs/goal/GOAL_01_PROGRESS.md                        # 看下一任务
node scripts/scan-secrets.mjs                            # 提交前门禁（存在后）
```

DSH CLI（不在 PATH，用全路径；`%LOCALAPPDATA%` 为 Windows 标准环境变量）：
```powershell
$DSH_CMD = "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"
& $DSH_CMD --version   # 2026-11-27 实测 0.2.2-rc.5
```

## 固定事实（免重查）

- 仓库：https://github.com/waynewayne893/DSH-Desktop-Pet（Private，main=7da4db7…）
- 开发分支：phase/goal-01-v0.1.0
- DSH 0.2.2-rc.5；dsh CLI 全路径见上；`inject=["webServer"]` 是 Cordis 服务注入的正确写法（eva-skins 实证）
- pet-lab 从内置 web 模板创建（`dsh pet-lab --from-default-profile web`），禁止克隆 desktop
- desktop profile 四文件哈希基线：M1 开始时记录到 artifacts/m1/（本地）
- 素材：Asuka 源=Desktop\Codex_Asuka\delivery\asuka-v2_20261026\（SHA256SUMS.txt 对账）；assets/ 不入库

## 安全限制速查

- 禁：merge main、正式 tag、公开发布、部署 desktop profile、改 DSH 主程序/既有插件/Asuka/Rei 工程、凭据读取、破坏性 git 操作。
- 允许：工作区内依赖安装（版本锁定）、pet-lab 全生命周期、本项目进程启停、受控 commit/push 至开发分支。
