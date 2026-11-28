# DSH Desktop Pet（`dsh-desktop-pet`）
> **当前状态（2026-11-28）**：V0.2.0-rc.1 源码运行包（Asuka+Rei 双角色，0.2.0-rc.2 修正中）已交付（`releases/final-candidate/`）。独立引擎 + Asuka 双形态本地导入 + DSH Cordis 插件（真实事件适配/多 Agent 聚合/断线自动重连）。安装见 `releases/final-candidate/app/install.cmd` 与用户指南。


为 DSH（DeepSeek Harness）桌面应用开发的桌宠插件与独立桌宠引擎工程。目标版本 V0.1.0。

- 当前阶段：**GOAL-01 自主工程开发**（M1 插件基础设施 → M2 独立渲染引擎与 Asuka → M3 联动与多角色 → M4 稳定性与 RC）
- 开发分支：`phase/goal-01-v0.1.0`（Remote：`waynewayne893/DSH-Desktop-Pet`，Private）
- 执行模型：GLM-5.3-Flash；开发环境：Windows；DSH 实测版本 0.2.2-rc.5

## 工程定位

- 本项目为独立工程，不属于 AI Workflow V4.0 关键路径，不影响现有项目运行。
- 架构（已批准方案 B）：**独立桌宠渲染引擎**（不依赖 DSH 可独立运行）+ **DSH Cordis 适配插件**（状态适配/生命周期）+ **角色资源包系统**（Asuka 首个接入，占位角色验证通用性）。
- 复用对象：现有 Codex Pets 明日香素材（73 有效帧 = 57 标准动作 + 16 注视；1536×2288，8×11，192×208 单格）——仅本地导入，不入库不分发。
- 降级路径（C-1）：DSH 插件受阻时，独立引擎照常交付并明确标注联动限制。

## 目录结构

| 目录 | 用途 |
|---|---|
| `references/` | 经确认的非敏感参考资料（本地专用，不入库） |
| `docs/p0/` | P0 调研报告（9 份，已脱敏） |
| `docs/p1/` | P1 修正与报告 |
| `docs/governance/` | Git 治理、版本索引、验收证据索引、安全审查 |
| `docs/goal/` | GOAL-01 持久化执行记录（总规划/进度/决策/阻塞/测试矩阵/交接） |
| `assets/` | 本地角色素材（EVA 同人衍生，仅限私有本地使用，不入库） |
| `characters/` | 角色资源包（占位角色入库；Asuka 本地导入） |
| `src/` | 插件与引擎源码 |
| `tests/` | 自动化测试 |
| `scripts/` | 零依赖工程脚本（含提交前 `scan-secrets.mjs` 门禁） |
| `sandbox/`、`artifacts/`、`releases/` | 本地实验区/证据/发布包（不入库） |

## 阶段授权边界（GOAL-01 生效中）

- 已授权：M1—M4 自主开发、测试、修复；版本锁定依赖安装；pet-lab 实验 profile 全生命周期；本项目进程启停；开发分支受控 commit/push。
- 禁止：merge main；正式发布 Tag；公开发布；部署 desktop profile；修改 DSH 主程序/既有插件/Asuka/Rei 工程；凭据读取；破坏性 git 操作。
- 提交门禁：`node scripts/scan-secrets.mjs` 必须先跑，0 命中才可提交。
