# GIT_INITIALIZATION_REPORT｜本地 Git 初始化报告

日期：2026-11-27。授权依据：GIT-01 任务书（T1/T3）。

## 1. 项目根目录

`<LOCAL_DESKTOP>\EVA桌宠\dsh-desktop-pet\`（图例见 GIT_SECURITY_REVIEW §6；仓库内一律使用项目相对路径）。

## 2. Git 状态检查（初始化前，2026-11-27）

| 检查项 | 结果 |
|---|---|
| 是否已有 Git 仓库 | 否（`git rev-parse --show-toplevel` 报 "not a git repository"） |
| 父级链嵌套仓库 | 无：`EVA桌宠/`、`Desktop/`、`Users/<USER>/`、`<DATA_ROOT>/` 均无 `.git` |
| 嵌套仓库/子模块 | 无（全树 `find -name .git -o -name .gitmodules` 零命中） |
| 结论 | 可安全执行 `git init`，无覆盖风险 |

## 3. 初始化执行记录

```text
$ git init -b main
Initialized empty Git repository in ...\dsh-desktop-pet\.git\

$ git rev-parse --is-inside-work-tree   → true
$ git branch --show-current             → main
$ git log --oneline                     → fatal: your current branch 'main' does not have any commits yet
$ git config --local --list             → 仅默认条目（repositoryformatversion/filemode/bare/logallrefupdates/symlinks/ignorecase）
```

- **未执行**：`git add` / `git commit` / `git push` / `git reset` / `git clean`；未修改全局 Git 配置；未创建/关联远程。
- 本地 config 无任何自定义写入。

## 4. 工作区体量（初始化时点）

| 区域 | 文件数 | 体积 | 入库状态 |
|---|---|---|---|
| 全工作区 | 32 | 约 205 KB | — |
| 入库候选（git 可见未跟踪） | 14（另有 5 份治理文档写入后为 19） | 54,549 B（14 文件） | 候选，见 GIT_TRACKED_FILE_CANDIDATES |
| 已忽略 | references/、assets/、artifacts/、releases/、sandbox/（五目录） | 约 150 KB | 本地专用 |

## 5. P0 报告完整性

`docs/p0/` 共 9 份，全部存在且非空（3,757–6,502 B）：ENVIRONMENT_INVENTORY / DSH_PLUGIN_CAPABILITY_MATRIX / ASUKA_ENGINE_REUSE_ANALYSIS / ARCHITECTURE_DECISION_RECORD / AGENT_STATE_LINKAGE_MATRIX / CHARACTER_PACK_SCHEMA / SECURITY_RISK_REGISTER / DEVELOPMENT_ROADMAP / EXECUTION_SUMMARY。
勘误情况见 `docs/p1/P1_P0_CORRECTIONS.md`（9 vs 8 差异 = 对话索引遗漏，文档集合完整；个人路径已脱敏）。

## 6. P1 当前执行状态

- P1 授权已下达（主方案 B + 降级 C-1）；**T1—T7 尚未开始执行**（本轮被 GIT-01 插入）。
- 已有 P1 前置产物：`docs/p1/P1_P0_CORRECTIONS.md`（P0 修正记录）。
- 后续 P1 产物（插件源码/测试/pet-lab 记录）将按 VERSION_INDEX 归入 `v0.1.0-alpha.1` 候选。

## 7. 第三方参考资料及角色素材许可边界

| 项 | 边界 |
|---|---|
| `references/`（18 个样本文件） | 本地专用，**已列入 .gitignore 不入库**；来源与权利状态见 `references/README.md` |
| `assets/`（未来角色素材） | EVA 同人衍生素材仅限私有本地使用，**严禁入库**；入库候选清单中不得出现任何 spritesheet/母版图片 |
| 官方工具脚本（hatch-pet 等） | MSIX 专有组件，从未复制进本工作区，仓库内仅有文档级名称引用 |
| 仓库自身许可 | 新增 `LICENSE` = All Rights Reserved，并显式排除第三方素材权利 |
| 代码复用 | P1 插件将参照 GitManager/eva-skins 的**机制与规范**（结构模式），不复制其业务代码；两插件代码分别为用户自有（MIT for eva-skins 代码部分）——仍按"不引入业务代码"原则独立实现 |

## 8. 推送执行记录（2026-11-27，主控指令"推送分支"）

| 项 | 值 |
|---|---|
| 入库前复扫 | 0 命中（凭据模式 + 个人路径模式，与 GIT_SECURITY_REVIEW 同口径） |
| 基线提交 | `646558f3dfef000943e5b3d6d55e57c2e9d42b12`（root-commit，19 文件 / 873 insertions） |
| 提交信息 | `chore: initialize dsh-desktop-pet repo with P0 baseline and governance docs` |
| 推送 | `git push -u origin main` 成功：`* [new branch] main -> main`，`main` 已跟踪 `origin/main` |
| 远端核验 | `git ls-remote origin refs/heads/main` = `646558f…b12`，与本地 HEAD 一致；本地 0 ahead / 0 behind |
| 仓库规范名 | **`waynewayne893/DSH-Desktop-Pet`**（GitHub 提示 repository moved——用户创建时采用大写形式；小写 URL 会重定向） |
| remote 配置 | `origin = https://github.com/waynewayne893/DSH-Desktop-Pet.git`（已从小写 URL 更正为规范地址，消除重定向） |
| Tag | `p0-baseline` 未创建（本轮指令仅"推送分支"；待主控明示后补） |
| 隐私提示 | 仓库 Private 与否需用户网页确认；本会话仅完成推送，未核验仓库可见性设置 |
