# P0-1｜环境清单（P0_ENVIRONMENT_INVENTORY）

调查日期：2026-11-27。方式：纯只读调查；除 `dsh-desktop-pet` 工作区初始化外零写入。
证据等级标注：【已确认】=本机文件/目录直接核实；【记录】=现有工程文档转述（未独立复核原件）；【未验证】=无证据。

## 1. 两个桌面应用（必须区分）

| 项 | DSH（DeepSeek Harness） | Codex（OpenAI.Codex） |
|---|---|---|
| 角色 | **本项目目标宿主**（桌宠插件安装目标） | 现有明日香/未来绫波丽宠物包的**当前显示宿主**（与本插件无关） |
| 已确认版本 | 0.2.1-rc.3【记录：GitManager 安装计划】；0.2.2-rc.1【记录：eva-skins 运行反馈 2026-11-08】；当前实际版本【未验证，需 P1 核对】 | MSIX `26.1120.6357.0`【记录：Rei 工程 11 个文件的锁定证据】 |
| 安装位置 | `<USER_HOME>\AppData\Local\Programs\DeepSeek Harness`【已确认：目录存在】 | `C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\`【记录：Rei 工具链证据，未直接访问】 |
| 架构 | Electron 主进程 + Cordis 上下文（`_investigate/electron-main.js` 主包 dump 顶部 import：BrowserWindow/Tray/WebContentsView/ipcMain/`@deepseek-ai/cordis` Context/Service/ws/electron-updater）【记录：用户既有调查留档】 | 未调查（超出本项目需要） |
| 用户数据根 | `<USER_HOME>\.dsh\`【已确认：目录存在】 | `<USER_HOME>\.codex\`【记录：多份交接文档一致】 |
| 两者关系 | **互相独立**。DSH 不加载 `.codex\pets`；Codex 不加载 Cordis 插件。本工作区与两份既有工程的全部证据均无任何一处把二者等同 | 同左 |

## 2. DSH 用户数据根清单（`<USER_HOME>\.dsh\`，2026-11-27 目录名列取）

`profiles\{desktop, headless, web, git-manager-lab}`、`sessions\`、`skills\`、`memories\`、`state\`、`storages\`、`dsh-runtimes\`、`browser-extension\`、`llm-deepseek\`、`git-manager\`、`git-manager-lab\`、`backups\`、`attachments\`、`cache\`；存在凭据类文件（**未读取，仅记录文件名**）：`.credentials.yaml`、`ext-bridge-token`、`.anonymous-user-id`、`agent-proxy.json`。

桌面 profile：`<USER_HOME>\.dsh\profiles\desktop`（profile 内含 `package.json`（`dsh.profile.bundles`）、`cordis.yml`、`cordis.patch.yml`、`pnpm-workspace.yaml`、pnpm-lock、node_modules）【记录：GitManager 桌面部署验收】。

## 3. DSH 插件生态在场证据（两个已交付/已发布插件）

| 插件 | 版本 | 形态 | 状态 | 样本位置（只读复制于 `references/dsh-plugin/`） |
|---|---|---|---|---|
| `@local/dsh-git-manager` | 2.0.0-rc.1 | Cordis 宿主插件（注册 8 个只读 agent 工具） | 已安装进 desktop profile 并运行验证（8/8 只读工具注册、4 写工具缺席） | `Desktop\DSH插件\DSH-GitManager\` |
| `dsh-eva-skins` | 2.1.7 | 宿主插件（webServer 静态路由）+ 客户端 UI 注入插件（四套 EVA 皮肤/开机动画/胶囊菜单） | 已在 0.2.2-rc.1 真机日常使用；来自 GitHub `Iris-change/dsh-eva-skins` | `Desktop\dsh换皮\dsh-eva-skins\` |

## 4. 现有桌宠工程（只读，未做任何修改）

### 4.1 Codex_Asuka（明日香素材与验收档案）
- 性质：**不是独立桌宠程序**。= 静态素材 + QA 记录 + 少量本地脚本（用户 2026-11-27 补充授权中的技术背景修正与证据一致）。
- 交付物：`delivery/asuka-v2_20261026/`：asuka-school / asuka-work 两套包（`pet.json` + `spritesheet.webp`）+ `SHA256SUMS.txt` + 使用说明。
- 本轮实际资产核验【已确认】：三套图集 SHA-256 与交付记录逐字节一致——
  - asuka-school `51ecce0097b0…80c29`（1,971,788 B）
  - asuka-work `0d4024945ca4…5049`（2,017,070 B）
  - asuka-mixed-test `83aba6599245…5fcb`（1,988,930 B，位于 `work/phase3_20261025/mixed-test/final/`）
- 安装状态【记录】：三只宠物安装于 `<USER_HOME>\.codex\pets\`，用户确认可选择并播放（docs/07、docs/08）。
- Git 基线【已确认】：`main`，HEAD `1e52fc5`（4 commits，远端 origin/main）；工作区有既有改动（M AGENTS.md、M docs/08、D 一张母版 png）——**非本轮产生，保持原样**。

### 4.2 Rei Desktop Pet（绫波丽素材工程）
- 状态【记录】：`P4-B PARTIAL`（171 帧候选 = 3 形态 × 57 帧；三套 1536×1872 标准图集双重校验通过；8 帧 ACCEPTED、163 帧 CANDIDATE 待人工终审；P4-C/P4-D/P5/P6 未授权）。
- 交付目录 `08_正式交付\` 目前仅 `.gitkeep`（正式交付尚未开始）。
- 可复用工具：`06_共用工具/rei_atlas_tools.py`（洁净跨平台 verify/reassemble，不依赖 hatch-pet）。
- Git 基线【已确认】：`main`，HEAD `0b430a2`；未跟踪 `.codex/`、`rei-review-center-v1.0/`（非本轮产生）。

## 5. 角色素材权利状态【已确认（文件在案）】

- EVA 角色（明日香/绫波丽等）素材为同人衍生，仅限私有本地使用；不得公开、再分发、商用（Codex_Asuka `ASSET_RIGHTS.md`；eva-skins `NOTICE.md`）。
- Codex_Asuka 仓库 LICENSE = All Rights Reserved（不覆盖第三方素材）；公开发布前有专项检查清单且当前不满足。
- 官方 hatch-pet 脚本属 MSIX 专有组件，无再分发许可，**不得复制进本仓库**（Rei 工程多项红线）。

## 6. 缺失路径 / 未获授权访问项（本轮未读取）

1. `<USER_HOME>\.dsh\` 内部文件内容（credentials/sessions/state 等）——P1 插件开发如需 session 事件证据，需最小授权后只读查看。
2. `<USER_HOME>\.codex\pets\` 与 `.codex\plugins\cache\`——验证已安装宠物/官方 create-pet 技能包原件，需最小授权。
3. `C:\Program Files\WindowsApps\OpenAI.Codex_…\`——MSIX 内 hatch-pet 原件，已有 SHA-256 锁定证据，无需重复访问。
4. DSH 安装目录内部（`app.asar` 等）——P0 不需要；P1 若需确认宿主服务清单，建议只读查看。

## 7. 结论

- 目标宿主 DSH 的插件机制在本机有**两个已验证运行的真实插件样本**，P0 可以基于实物证据而非推测开展工作。
- 现有"明日香桌宠工程"的真实形态 = **已验收的 Codex Pets 素材包 + 制作/验收档案**，无独立渲染引擎可移植（与用户技术背景修正一致）。
- 素材、协议、状态映射三者的复用对象明确；渲染引擎需要新建。
