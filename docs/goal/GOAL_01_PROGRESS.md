# GOAL_01_PROGRESS｜执行进度（滚动更新）

> 恢复指引：新会话先读 GOAL_01_HANDOFF.md 的"恢复执行所需命令"，再读本文件"下一任务"。

## 当前快照（每次提交后更新）

- 里程碑：**M3 完成**（2026-11-27）→ **M4 进行中**（稳定性/性能/安全/RC 打包）
- 分支：`phase/goal-01-v0.1.0`
- 提交链：A=`94f5986` → M1=`d04015b` → M2=`e5e85a3`（本地=远程已核对）
- 环境：node 24.19.0 / npm 11.17.0 / Electron 45.5.0（锁定）/ DSH 0.2.2-rc.5

## 已完成

- [x] A / M1 / M2（见里程碑历史；M2 含 62 单测+真机 GUI 三角色证据）
- [x] M3-T2：P-B 突破——宿主真实事件名（STATIC：agent/status={agent,status:idle|running}、agent/error、approval/request、agent/created/disposed、agent/inbox/*、turn/*）；插件 v0.2 适配器落地（ctx.on ×5 注册成功 PROJ-RT）
- [x] M3-T3：引擎 stateclient（限频/超时/去重/迟滞 2 确认/3 失败降级）+ 10 态→动画/形态映射 + 真机降级演练（dshDegradeObserved=true）
- [x] M3-T4：多角色平台闭环（三包注册表/切换/导入防御/哈希拒载）；pet-lab v0.2 安装→验证→卸载无残留
- [x] M3-T5：Rei 适配指南（docs/p3/P3_REI_ADAPTER_GUIDE.md；规范就绪，素材等待终审）
- [x] 78/78 单测全过

## 进行中

- [ ] M4-T1：测试矩阵收口 + 性能测试（阈值先行）

## 下一任务

1. M4-T1/T2：性能测量（冷启动/内存/CPU/帧调度）——阈值定义后实测，不得事后降标。
2. M4-T3：故障恢复演练（设置损坏/角色包损坏/插件失效/重复启动——部分已在 M2/M3 演练）。
3. M4-T4：安全与供应链审查（依赖审计 npm audit / 版本锁定核对 / R1–R13 更新）。
4. M4-T5：RC 打包（引擎分发方案 + 插件 tgz + 占位角色包 + 安装/卸载/回滚指南 + SHA-256 清单）。
5. GOAL_01_FINAL_REPORT.md 结项。

## 里程碑历史

| 日期 | 里程碑 | Commit | 备注 |
|---|---|---|---|
| 2026-11-27 | A | `94f5986` | F01–F04 + GOAL 记录建立 |
| 2026-11-27 | M1 | `d04015b` | 插件+隔离+探针全过；docs/p1/×3 |
| 2026-11-27 | M2 | `e5e85a3` | 引擎+双形态+GUI 证据；docs/p2 选型记录 |
| 2026-11-27 | M3 | （见 VERSION_INDEX beta.1 行） | 联动+降级+多角色+Rei 指南；78 单测 |
