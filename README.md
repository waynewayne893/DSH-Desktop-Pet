# DSH Desktop Pet | DSH 桌面宠物引擎与插件

**EVA Desktop Pets Series** · [Asuka](https://github.com/waynewayne893/asuka-desktop-pet) · [Rei](https://github.com/waynewayne893/rei-desktop-pet) · **DSH Desktop Pet (this repo / 本仓库)**

**An independent Electron desktop-pet engine plus a DSH (DeepSeek Harness) Cordis adapter plugin and a config-driven character-pack system. Asuka and Rei packs are imported locally; no copyrighted character art is stored in this repository.**

为 DSH（DeepSeek Harness）桌面应用开发的桌宠工程：**独立桌宠渲染引擎**（不依赖 DSH 也可运行）+ **DSH Cordis 适配插件** + **角色资源包系统**（配置驱动，明日香 / 绫波丽通过本地导入接入）。

> **Project status / 项目状态（2026-12-10）：** 工程处于 **候选版（release candidate）阶段，尚未发布正式版本**：没有 Tag、没有 GitHub Release；`main` 目前只包含 P0 调研与治理文档，**全部源码与测试在分支 [`phase/asuka-rei-dual-pack`](https://github.com/waynewayne893/DSH-Desktop-Pet/tree/phase/asuka-rei-dual-pack)**（领先 `main` 25 个提交，尚未合并）。该分支 `package.json` 版本为 `0.2.0-rc.2`，自动化测试 153/153 通过（2026-12-10 在分支 HEAD `a236d47` 上复跑 `npm test`）。真实 DSH 事件到达验证、8 小时稳定性测试（soak）、Rei 素材美术终审仍**未完成**，见下文“未完成事项”。
>
> This is a **release candidate** that has **not been released**: no tags, no GitHub Releases. `main` holds only the P0 research and governance docs; all source and tests live on the unmerged branch `phase/asuka-rei-dual-pack` (25 commits ahead of `main`, version `0.2.0-rc.2`, 153/153 tests passing when re-run on HEAD `a236d47` on 2026-12-10). Real-DSH event arrival, the 8-hour soak and the Rei art review are still open.

## What it is / 这是什么

| | |
| --- | --- |
| Engine / 引擎 | 独立 Electron 桌宠渲染引擎（Electron `45.5.0` 锁定；Node.js ≥ 20；目标平台 Windows 10/11） |
| Plugin / 插件 | `@local/dsh-desktop-pet`：DSH Cordis 适配插件，零运行时依赖，本机提供 `/health`、`/version`、`/state` 三个只读路由（协议 `dsh-desktop-pet-state/v1`） |
| Character packs / 角色包 | 清单（manifest）驱动：校验路径、图集尺寸、动画行号、完整性哈希；仓库内只提交占位角色 |
| Atlas / 图集 | 1536×2288、8×11、192×208 单格；每套 73 个有效帧 = 57 标准动作 + 16 个注视方向 |
| Characters / 角色 | 占位角色（入库）；明日香·校服 / 战斗服、绫波丽·校服 / 白色战斗服 / 黑色战斗服（**仅本地导入**） |

### Features (as implemented on the branch) / 已实现功能

- **托盘菜单：** 暂停/恢复动画、点击穿透开关、注视线开关、状态来源（DSH 联动 / 手动）、挥手 / 跳跃、尺寸 50%–150%、角色与形态切换、退出。
- **DSH 联动（可选）：** 引擎轮询 DSH 插件状态；插件不可达时自动降级为手动 / 独立动画，断线后自动重连。多 Agent 状态聚合优先级：错误 > 审批 > 工作。
- **角色包安全：** 路径穿越、非图片、图集越界、重复 ID、哈希格式等均在加载前校验；外部包默认要求完整性哈希。
- **Rei 真实左移帧：** manifest 支持 `states.movingLeft`；Asuka 未提供时回退为镜像右移。
- **工程门禁：** `node scripts/scan-secrets.mjs` 提交前密钥扫描；`npm test`（`node --test`）。

### States / 状态映射

DSH 协议状态到动画的统一映射（`docs/rei-integration/CHARACTER_COMPATIBILITY_MATRIX.md`）：`IDLE → idle`，`WORKING / THINKING / TOOL_CALLING → working`，`WAITING_APPROVAL → waiting`，`ERROR → error`（瞬态），`SUCCESS → review`（瞬态）。**注意：** 宿主目前只发出 idle / running / error / approval 四类事件，`THINKING / TOOL_CALLING / SUCCESS` 暂无真实事件源，只能手动触发（见 `docs/guides/USER_GUIDE.md` §6）。

## Install & run / 安装与运行

当前候选版是**源码运行包**，不是独立的 `.exe`。以下步骤取自分支上的 [`docs/guides/USER_GUIDE.md`](https://github.com/waynewayne893/DSH-Desktop-Pet/blob/phase/asuka-rei-dual-pack/docs/guides/USER_GUIDE.md) 与 [`docs/rei-integration/BUILD_RELEASE_REPORT.md`](https://github.com/waynewayne893/DSH-Desktop-Pet/blob/phase/asuka-rei-dual-pack/docs/rei-integration/BUILD_RELEASE_REPORT.md)：

```bash
git clone https://github.com/waynewayne893/DSH-Desktop-Pet.git   # 仓库为私有，需要访问权限
cd DSH-Desktop-Pet
git checkout phase/asuka-rei-dual-pack
npm ci
npm test                    # 预期 153/153 通过
npm run build:rc            # 生成 releases/dsh-desktop-pet-0.2.0-rc.1.tgz（本地产物，不入库）
```

- 分发包里的 `install.cmd` 执行 `npm ci`，`start-pet.cmd` 以独立模式启动；`import-asuka.cmd "<素材目录>"` 导入明日香素材（SHA-256 对账后写入本地 `assets/characters/`）；Rei 用 `node scripts/import-rei-local.mjs "<素材目录>"`（需要 Python Pillow 合成图集）。
- 卸载：托盘退出后删除解压目录；`%APPDATA%\dsh-desktop-pet` 可一并删除。本包不写入系统其他位置。
- 联动 DSH：仅在 DSH 实验 profile（pet-lab）中验证过，步骤见用户指南 §4。

## Unfinished / 未完成事项（如实）

1. **尚未发布：** 无 Tag、无 Release；`main` 未包含源码（所有阶段的 `phase/*` 分支均未合并）。
2. **真实 DSH 事件到达：** `UNVERIFIED`——需要在 pet-lab 内产生真实 agent 活动才能确认（`docs/goal03/GOAL_03_DSH_REAL_EVENT_REPORT.md`）。断线重连闭环已用真实本地通信验证。
3. **8 小时稳定性测试：** 未判定 PASS（`docs/goal03/GOAL_03_SOAK_REPORT.md` 记录为 `UNVERIFIED-pending`）；仅有 10 分钟缩短版参考数据。
4. **Rei 素材为 `CANDIDATE`：** 三套 Rei 包的人工美术终审在素材源工程中进行，不在本仓库完成。
5. **多显示器：** 代码路径存在，仅在单显示器环境实测。
6. **注视方向：** 16 扇区与图集行的视觉对应关系待人工目检校准。
7. **独立 `.exe` 打包：** 不在已完成范围内。

## Rights / 权利与发布范围

This is an unofficial fan project, not affiliated with or endorsed by the EVA rights holders, OpenAI or DeepSeek. Character names, designs and franchise trademarks remain subject to their respective owners' rights. **No third-party character art is committed to this repository** — only a generated placeholder character is tracked; Asuka and Rei art must be imported locally from the user's own assets and is for private local use only (see `AGENTS.md` §4).

本仓库**不含任何第三方角色素材**（仅提交脚本生成的占位角色）；明日香 / 绫波丽素材需用户自行本地导入，仅限私人本地使用，不得再分发。素材权利**仍未核实**。

本仓库 [`LICENSE`](LICENSE) 为 **All Rights Reserved**，并明确写明：未经所有者明确批准且完成第三方权利审查，不得公开本仓库。截至 2026-12-10 本仓库仍为**私有（Private）**；本 README 仅是展示用文档，不等于权利审查完成、开源许可或公开发行。

## Repository map / 目录

| 位置 | 内容 |
| --- | --- |
| `docs/p0/`、`docs/p1/` | P0 可行性调研（9 份）与 P1 修正（`main` 与分支均有） |
| `docs/governance/` | Git 治理、版本索引、验收证据索引、安全审查 |
| 分支 `phase/asuka-rei-dual-pack` | `src/pet-engine/`、`src/plugin/`、`src/shared/`、`tests/`、`scripts/`、`characters/placeholder/`、`docs/goal*/`、`docs/rei-integration/`、`CHANGELOG.md` |

### Branches / 分支（线性历史，逐级包含）

| 分支 | HEAD | 相对 `main` | 内容 |
| --- | --- | --- | --- |
| `phase/goal-01-v0.1.0` | `1f9b9ce` | +5 | GOAL-01：插件、引擎、Asuka 接入、RC |
| `phase/goal-02-rc-hardening` | `bfd4f12` | +7 | GOAL-02：RC 加固 F01–F08 |
| `phase/goal-03-final-delivery` | `a30bd61` | +22 | GOAL-03：最终收敛，冻结 `0.1.0-rc.6` |
| `phase/asuka-rei-dual-pack` | `a236d47` | +25 | Asuka + Rei 双角色集成（最新） |

## Credits and workflow / 制作流程

由 AI 辅助的分阶段工程流程完成：每阶段有计划、决策日志、测试报告与证据索引；红线是“Agent 自述 PASS 不得作为唯一验收依据”。详见 [`docs/governance/VERSION_INDEX.md`](docs/governance/VERSION_INDEX.md) 与 [`AGENTS.md`](AGENTS.md)。
