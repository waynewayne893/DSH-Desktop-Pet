# GOAL_01_BLOCKERS｜阻塞与降级登记

> 规则：每项阻塞必须包含"现象/证据/降级路径/解除条件"。UNVERIFIED 项不等于阻塞，单独列在"待探针"。

## 当前阻塞

（无）

## 待探针（非阻塞，M1 内完成）

| # | 项 | 计划方法 | 失败时的降级 |
|---|---|---|---|
| P-A | DSH 是否向插件暴露原生窗口创建 API | 静态：`--dump-config-schema` + 主包 dump（本地既有调查留档）中 ctx 服务面；运行时：pet-lab 内枚举 ctx 键 | 不走浮窗主路径；Independent/Managed 模式不受影响（GOAL 已裁定） |
| P-B | DSH 是否暴露会话/任务/工具调用事件 | 静态：schema 与主包 dump 关键词（session/task/tool/event）；运行时：pet-lab ctx 枚举 + dsh headless 任务观察 | 联动降级为 MOCK/手动（C-1 允许）；协议仍交付 |
| P-C | `dsh plugin` 的 remove/卸载子命令存在性 | `dsh plugin --help` 实测 | 用 pnpm remove 转发路径；保留 profile 备份回滚 |
| P-D | pet-lab 启动后的 webServer 端口与绑定 | 启动 pet-lab（web 模板）+ 日志/netstat 实测 | 进程内模拟测试（GOAL §6 允许），并标注真实联动阻塞 |

## 历史阻塞（已解除/转决策）

（无）
