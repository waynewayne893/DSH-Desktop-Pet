# GOAL_01_PROGRESS｜执行进度（滚动更新）

> 恢复指引：新会话先读 GOAL_01_HANDOFF.md 的"恢复执行所需命令"，再读本文件"下一任务"。

## 当前快照（每次提交后更新）

- 里程碑：**M1 完成**（2026-11-27）→ **M2 进行中**（独立渲染引擎 + Asuka）
- 分支：`phase/goal-01-v0.1.0`
- 基线核验：2026-11-27，本地 main = origin/main = `7da4db7a…bc4`；远程分支无并发漂移（fetch + 对比 HEAD）
- 环境：node 24.19.0 / npm 11.17.0 / python 3.14.6（Pillow 12.3.0）/ DSH 0.2.2-rc.5

## 已完成

- [x] A 阶段：F01–F04 修正 + GOAL 六件套（commit `94f5986`）
- [x] M1：插件源码（7 模块，零依赖 ESM）+ 26 单测全过（exit 0）
- [x] M1：tgz 打包（SHA `fcc096f2…`）+ 内容白名单核验
- [x] M1：pet-lab 三轮安装/启用/停用/卸载循环（全 exit 0，残留=良性空目录）
- [x] M1：desktop profile 哈希三轮对照一致（零影响）
- [x] M1：监听边界三证据（127.0.0.1 绑定/CLI 拒绝通配/外部连接拒绝）
- [x] M1：探针 A/B/C/D 结论（P1_CAPABILITY_PROBE.md）
- [x] M1：docs/p1/ 三份验收报告入库

## 进行中

- [ ] M2-T1：Electron spike（透明/置顶/无边框/穿透/托盘/单实例真机实测，验证 D2 选型）

## 下一任务

1. M2-T1 spike：工作区锁定安装 electron devDependency，跑最小窗口能力验证（记录内存/启动指标）。
2. M2-T2/T3：渲染引擎主进程 + 图集加载器 + 动画状态机（含 73 帧协议常量）+ 单测。
3. M2-T4：Asuka 素材复制 + SHA-256 对账（源：`Desktop\Codex_Asuka\delivery\asuka-v2_20261026\`，对照其 SHA256SUMS.txt）。
4. M2-T5/T6：交互与设置（拖拽/穿透开关/托盘/单实例/设置持久化）+ 真机 GUI 证据（截图）。
5. M2 提交（受控清单）→ M3。

## 里程碑历史

| 日期 | 里程碑 | Commit | 备注 |
|---|---|---|---|
| 2026-11-27 | A | `94f5986` | F01–F04 + GOAL 记录建立 |
| 2026-11-27 | M1 | （见 VERSION_INDEX alpha.1 行） | 插件+隔离+探针全过；报告 docs/p1/×3 |
