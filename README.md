# DSH Desktop Pet | DSH 桌面宠物引擎与插件

**EVA Desktop Pets Series** · [Asuka](https://github.com/waynewayne893/asuka-desktop-pet) · [Rei](https://github.com/waynewayne893/rei-desktop-pet) · **DSH Desktop Pet (this repo / 本仓库)**

**An independent Electron desktop-pet engine, a DSH (DeepSeek Harness) Cordis adapter plugin and a config-driven character-pack system — now bundling all six released Asuka and Rei skins.**

为 DSH（DeepSeek Harness）桌面应用开发的桌宠工程：**独立桌宠渲染引擎**（不依赖 DSH 也可运行）+ **DSH Cordis 适配插件** + **角色资源包系统**。自 `0.2.0-rc.4` 起内置系列中已发布的六套明日香 / 绫波丽皮肤。

> **Project status / 项目状态（2026-12-10）：** **`0.2.0-rc.4` 预发布（pre-release）**，见 [Release `v0.2.0-rc.4`](https://github.com/waynewayne893/DSH-Desktop-Pet/releases/tag/v0.2.0-rc.4)。现可作为 **DSH 插件**安装：启用后自动拉起内置桌宠（六套皮肤），DSH 退出则桌宠退出。`npm test` 187/187；Xvfb 下已验证「模拟宿主加载插件 → 桌宠启动 → dispose 后退出」。**仍未验证**：在你本机真实 DSH 上的安装与事件联通、8 小时 soak、Windows 目视。安装步骤见 [`docs/guides/DSH_PLUGIN_INSTALL.md`](docs/guides/DSH_PLUGIN_INSTALL.md)。
>
> `0.2.0-rc.4` is a **pre-release** installable as a **DSH plugin** that auto-launches the bundled pet. 187/187 tests; plugin-host simulation under Xvfb verified launch+stop. Real-DSH install and event arrival on your machine, the 8-hour soak and Windows eyeballing are **still unverified**.

## ✨ Bundled skins / 内置皮肤

<p align="center">
  <img src="docs/previews/released-skins-headless-electron.png" alt="six bundled skins rendered by the engine (idle / wave / jump)" width="420" />
</p>

<sub>Captured from the engine's own window (headless Electron, Xvfb): idle · waving · jumping at 1.5×. 引擎窗口实拍（无头 Electron）。</sub>

| Pack id | 角色 · 形态 | Source / 来源 | 工作形态 |
| --- | --- | --- | --- |
| `asuka-school` | 明日香 · 校服（默认） | [asuka-desktop-pet](https://github.com/waynewayne893/asuka-desktop-pet) `delivery/asuka-v2_20261026` | – |
| `asuka-work` | 明日香 · 白色战斗服 | 同上 | ✓ |
| `asuka-summer` | 明日香 · 黄裙夏日版 | Release [`asuka-summer-v1.0`](https://github.com/waynewayne893/asuka-desktop-pet/releases/tag/asuka-summer-v1.0) | – |
| `rei-school` | 绫波丽 · 校服 | Release [`rei-v1.0`](https://github.com/waynewayne893/rei-desktop-pet/releases/tag/rei-v1.0) | – |
| `rei-white` | 绫波丽 · 白色战斗服00 | 同上 | ✓ |
| `rei-black` | 绫波丽 · 黑色战斗服09 | 同上 | ✓ |

The skins are **byte-identical** copies of the published Codex Pets v2 packages (SHA-256 pinned in [`characters/RELEASED_SKINS.json`](characters/RELEASED_SKINS.json); no redraw, no re-encode). 素材逐字节原样复制，未重绘。Mapping details: [`docs/released-skins/ADAPTATION_REPORT.md`](docs/released-skins/ADAPTATION_REPORT.md).

### States / 状态映射

| Atlas row（Codex state） | Engine | DSH |
| --- | --- | --- |
| 0 idle | `idle` | IDLE |
| 1 running-right / 2 running-left | `moving` / `movingLeft`（真实左跑帧，不镜像） | 手动 |
| 3 waving / 4 jumping | `waving` / `jumping` | 单击 / 双击 |
| 5 failed | `error` | ERROR |
| 6 waiting | `waiting` | WAITING_APPROVAL |
| 7 running（工作姿势） | `working` + 切换工作形态 | WORKING / THINKING / TOOL_CALLING |
| 8 review | `review` | SUCCESS |
| 9–10 look（16 方向） | `gaze`（`compass-cw`：000° 向上，顺时针） | 鼠标指针（仅待机时） |

宿主目前只发出 idle / running / error / approval 四类事件，`THINKING / TOOL_CALLING / SUCCESS` 暂无真实事件源（`docs/guides/USER_GUIDE.md` §6）。

## What it is / 这是什么

| | |
| --- | --- |
| Engine / 引擎 | 独立 Electron 桌宠渲染引擎（Electron `45.5.0`；Node.js ≥ 20；目标平台 Windows 10/11） |
| Plugin / 插件 | `@local/dsh-desktop-pet`：DSH Cordis 适配插件，零运行时依赖，本机只读路由 `/health`、`/version`、`/state`（协议 `dsh-desktop-pet-state/v1`） |
| Character packs / 角色包 | manifest 驱动；加载前校验路径、图集尺寸、行号、完整性哈希；外部包必须声明 SHA-256 |
| Atlas / 图集 | Codex Pets v2：1536×2288、8×11、192×208 单格；57 标准动作 + 16 注视方向 |

**Tray menu / 托盘菜单：** 暂停/恢复、点击穿透、注视线、状态来源（DSH 联动 / 手动）、挥手 / 跳跃、尺寸 50%–150%、角色与形态切换、退出。**DSH 联动：** 插件不可达时自动降级为独立动画，断线自动重连；多 Agent 聚合优先级 错误 > 审批 > 工作。

## Install & run / 安装与运行

### As a DSH plugin（推荐）

下载 [Release `v0.2.0-rc.4`](https://github.com/waynewayne893/DSH-Desktop-Pet/releases/tag/v0.2.0-rc.4) 的 `dsh-desktop-pet-plugin-0.2.0-rc.4.tgz`，按中文指南安装并启用：

**[`docs/guides/DSH_PLUGIN_INSTALL.md`](docs/guides/DSH_PLUGIN_INSTALL.md)**

```powershell
dsh plugin --profile pet-lab add .\dsh-desktop-pet-plugin-0.2.0-rc.4.tgz
# 然后在 Web Plugins 页启用，或使用 --patch（详见指南）
```

### Standalone source-run package / 独立源码运行包

**From the pre-release / 从预发布包：** 下载 [Release `v0.2.0-rc.4`](https://github.com/waynewayne893/DSH-Desktop-Pet/releases/tag/v0.2.0-rc.4) 中的 `dsh-desktop-pet-0.2.0-rc.4.tgz`（用 `SHA256SUMS.txt` 校验）→ 解压 → 双击 `install.cmd`（本地 `npm ci`）→ 双击 `start-pet.cmd`。这是**源码运行包**，需要 Node.js ≥ 20，不是独立 `.exe`。卸载：托盘退出后删除解压目录（可一并删除 `%APPDATA%\dsh-desktop-pet`）。

**From source / 从源码：**

```bash
git clone https://github.com/waynewayne893/DSH-Desktop-Pet.git
cd DSH-Desktop-Pet
npm ci
npm test                                   # 187/187
npx electron src/pet-engine/main.js        # 启动桌宠（默认明日香·校服）
node scripts/vendor-released-skins.mjs     # 可选：从 Release 重新下载并校验六套皮肤
npm run build:rc                           # 生成 releases/dsh-desktop-pet-0.2.0-rc.4.tgz
```

DSH 联动只在 DSH 实验 profile（pet-lab）里验证过，步骤见 [`docs/guides/USER_GUIDE.md`](docs/guides/USER_GUIDE.md) §4。

## Unfinished / 未完成事项（如实）

1. **在真实 DSH 上安装本插件并确认事件联通：** 插件包与自动拉起已在模拟宿主下验证；
2. **真实 DSH 事件到达：** `UNVERIFIED`，需要在 pet-lab 里产生一次真实 agent 活动（`docs/goal03/GOAL_03_DSH_REAL_EVENT_REPORT.md`）。断线重连闭环已用真实本地通信验证。
2. **8 小时 soak：** 未判定 PASS（`docs/goal03/GOAL_03_SOAK_REPORT.md`）。
3. **Windows 实机：** 内置皮肤只在 Linux 无头环境跑过；注视方向、左跑、工作形态切换需目视确认（见适配报告“未验证”一节）。
4. **多显示器** 未经真机验证；**独立 `.exe`** 不在范围内。

## Rights / 权利声明

**Unofficial, fan-made, non-commercial.** Neon Genesis Evangelion characters, names, designs and trademarks belong to their respective rights holders (khara, Inc., GAINAX and other licensors). This project is not affiliated with, endorsed by or sponsored by them, OpenAI or DeepSeek. Rights have **not** been cleared; nothing here is a license to the character material.

**非官方粉丝自制作品，非商业用途。** 《新世纪福音战士》角色、名称、设计及商标归其各自权利人所有（khara、GAINAX 及其他授权方）。本项目与上述权利人、OpenAI、DeepSeek 均无关联，也未获其认可或赞助。素材权利**未经核实**，本仓库不授予任何角色素材的许可。

**Takedown / 下架：** If you are a rights holder and want any content removed, please [open an issue](https://github.com/waynewayne893/DSH-Desktop-Pet/issues) or contact [@waynewayne893](https://github.com/waynewayne893) on GitHub — the owner will promptly remove the affected content upon receiving the notice. 权利人如需下架，请[提交 issue](https://github.com/waynewayne893/DSH-Desktop-Pet/issues) 或通过 GitHub 联系 [@waynewayne893](https://github.com/waynewayne893)，收到下架通知后将及时下架相关内容。

Code and docs: [`LICENSE`](LICENSE)（All Rights Reserved）. Character assets: [`ASSET_RIGHTS.md`](ASSET_RIGHTS.md).

## Repository map / 目录

| 位置 | 内容 |
| --- | --- |
| `src/pet-engine/` | Electron 引擎（主进程、渲染器、角色包扫描、DSH 轮询、设置） |
| `src/plugin/` | DSH Cordis 适配插件 |
| `src/shared/` | 动画状态机、图集布局、manifest 校验 |
| `characters/` | 内置角色包：六套已发布皮肤 + 占位角色；`RELEASED_SKINS.json` |
| `scripts/` | 构建、皮肤同步、导入、soak、重连演练、密钥扫描 |
| `tests/` | `node --test` 自动化测试 |
| `docs/` | P0–P4、GOAL-01/02/03、rei-integration、released-skins、治理与用户指南 |

Historical `phase/*` branches (goal-01 → goal-02 → goal-03 → asuka-rei-dual-pack) are kept for reference; `phase/asuka-rei-dual-pack` @ `a236d47` was merged into `main` on 2026-12-10.

## Credits and workflow / 制作流程

AI-assisted, staged engineering: plans, decision logs, test reports and an evidence index per phase; an agent's own "PASS" is never accepted as the only evidence. Skin art comes from the [Asuka](https://github.com/waynewayne893/asuka-desktop-pet) and [Rei](https://github.com/waynewayne893/rei-desktop-pet) projects and was accepted there by the owner; this repo only repackages it. 详见 [`docs/governance/VERSION_INDEX.md`](docs/governance/VERSION_INDEX.md) 与 [`AGENTS.md`](AGENTS.md)。
