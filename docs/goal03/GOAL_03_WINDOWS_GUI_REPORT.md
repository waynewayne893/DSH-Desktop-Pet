# GOAL_03_WINDOWS_GUI_REPORT｜Windows 真机 GUI 报告

环境：Windows 10 x64，200% DPI（scaleFactor 2.01），单显示器。

| 项 | 验证方式 | 结果 |
|---|---|---|
| 启动/透明/置顶 | 真机截图（透明背景+前景置顶帧） | PASS（PROJ-RT） |
| 拖拽 | 渲染器 pointerdown→主进程 OS 光标追踪 | 代码就绪；人工清单项（自动化不可模拟手感） |
| 挥手/跳跃/注视 | 功能链 + 截图（挥手帧目检确认） | PASS |
| 暂停恢复/显示隐藏/穿透恢复/尺寸 | 功能链 17 步 | PASS（17/17 ×2 形态） |
| 托盘图标 | 运行时 PNG（真实可见，GOAL-02 F08） | PASS |
| 设置持久化 | 退出同步保存（settings-saved-on-quit 日志）+ settings.test | PASS |
| 单实例 | 二次启动 4ms 拒斥（GOAL-01 证据） | PASS |
| DPI 适配 | canvas 按 devicePixelRatio；1.5x 演练截图 | PASS（本机 200% 环境） |
| 休眠/恢复 | 无自动化模拟手段 | UNVERIFIED（人工清单） |
| 多显示器坐标 | workAreaFor/display-matching 逻辑 + clamp 单测；**真实多屏 UNVERIFIED** | PARTIAL |

坐标逻辑可复现测试：clampX/clampY 依赖 screen API（Electron）；多屏语义由 `screen.getDisplayMatching` 保证，真机多屏待验（不伪造）。
