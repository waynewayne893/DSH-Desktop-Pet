# GOAL_01_MASTER_PLAN｜V0.1.0 全周期执行总规划

- 启动：2026-11-27。执行分支：`phase/goal-01-v0.1.0`（自基线 `7da4db7a994455ccf8a209b3cdb974538e75abc4` 创建）。
- 架构：方案 B（Independent Pet Engine + DSH Cordis Adapter Plugin + Character Pack System）+ 降级 C-1。
- 环境实测：Windows；node v24.19.0 / npm 11.17.0 / python 3.14.6 + Pillow 12.3.0；**DSH 0.2.2-rc.5**（exe FileVersion + `dsh --version` 双源一致）；dsh CLI 位于应用 resources/runtime/cli/bin/dsh.cmd。

## 里程碑地图

| 里程碑 | 内容 | 退出条件 | 状态 |
|---|---|---|---|
| A | F01–F04 修正 + GOAL 持久化记录 + 分支建立 | 全部修正落盘并推送 | **完成**（`94f5986`） |
| M1 | DSH 插件基础设施 + pet-lab 隔离 + 三轮安装循环 + 探针 | 插件真实安装/启停/卸载 ×3 通过；desktop profile 哈希不变；探针三值结论 | **完成**（2026-11-27：26 单测/循环×3/哈希一致/探针 A-D 结论；docs/p1/×3） |
| M2 | 独立渲染引擎 + 图集动画状态机 + Asuka 接入 + GUI 实证 | Windows 真机窗口显示与动画证据（截图/录制） | **完成**（2026-11-27：61/61 单测；三角色 × 三帧真机截图；Managed 27ms 自退；单实例拒斥；docs/p2 选型记录） |
| M3 | Agent 状态协议 + 联动与降级 + 多角色平台 + 占位角色 | 多角色切换实测；状态协议测试通过；真实联动以探针结果定级 | 待执行 |
| M4 | 测试矩阵 + 性能/故障演练 + 安全审查 + RC 打包 + 结项报告 | RC 包 + SHA256 清单 + FINAL_REPORT | **完成**（2026-11-27：78 单测；perf 全阈值 PASS；soak 10min PASS；安全审查 0 阻断；RC `dsh-desktop-pet-0.1.0-rc.1.tgz` sha256 `a9acfa2c…`；GOAL_01_FINAL_REPORT 结项=**PARTIAL**） |

## 交付结构（规划）

```text
src/plugin/          @local/dsh-desktop-pet Cordis 插件（零依赖 ESM）
src/pet-engine/      Electron 独立渲染引擎（M2 技术选型确认后实施）
src/shared/          状态协议/角色包校验等共享模块（纯 JS，双侧复用）
characters/          角色包目录（占位角色入库；asuka 本地导入不入库）
assets/characters/   本地素材（gitignore；asuka 从原工程哈希核验后复制）
tests/               node --test 自动化测试
scripts/             scan-secrets / build / verify 等零依赖脚本
artifacts/           本地证据（tgz、日志、截图；不入库，摘要哈希入库）
docs/goal/           持久化执行记录（六件套 + FINAL_REPORT）
```

## 关键约束回指

- 授权/禁止边界：GOAL-01 任务书 §5；desktop profile 与既有工程只读；禁 merge main / 正式 tag / 公开发布。
- 证据分级（F04）：HIST-RT（既有插件历史运行证据）/ STATIC（静态源码证据）/ PROJ-RT（本项目运行时证据）/ MOCK / REAL / INFERENCE / UNVERIFIED——入库文档一律标注。
- 素材红线：EVA 同人素材仅本地（assets/ 已 gitignore）；RC 包只含原创占位角色。
