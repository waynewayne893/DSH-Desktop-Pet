# P0-5｜Agent 状态联动能力矩阵（T4）

范围：DSH 插件视角（主方案 B）。另附 Codex Pets 原生路线对照。
等级：VERIFIED / PARTIAL / UNVERIFIED / UNSUPPORTED（按 P0 任务书定义；"UNVERIFIED"≠"不可能"，仅为当前无证据）。

## 1. DSH 侧：插件可获得的信号源（按证据强度）

| 信号源 | 等级 | 说明 |
|---|---|---|
| S1 插件自身工具被调用（`ctx.tools.register` 的工具被执行） | VERIFIED | GitManager 8 工具运行时注册并被真实调用（桌面验收）。这是"agent 主动告知"的唯一已验证通道 |
| S2 插件 HTTP 端点被渲染进程轮询 | VERIFIED（通道本身） | `ctx.webServer.register` 已验证；状态内容由插件产生 |
| S3 DSH 会话/任务生命周期事件总线 | UNVERIFIED | 两个样本插件未使用；无文档/代码证据。P1 探针 |
| S4 会话文件/状态目录观察（`~/.dsh/sessions`、`state`） | UNVERIFIED | 未调查内部格式（P0 无授权）；即使可行也属脆弱的未文档化依赖，默认不采用 |
| S5 客户端 UI DOM 观察（CDP/注入脚本） | UNVERIFIED | eva-skins 证明了 DOM 操控能力，但把桌宠状态建立在抓取 DSH 界面上属高脆弱方案，不推荐 |

## 2. 状态矩阵（目标：9 状态）

| 状态 | DSH 插件路线 | 依据 / 备注 | Codex Pets 原生路线对照 |
|---|---|---|---|
| IDLE | UNVERIFIED | 无事件证据；可实现启发式兜底（"长时间无任何信号"） | VERIFIED（idle 行 0，默认态，用户实测长期可见） |
| THINKING | UNVERIFIED | 无证据；若 S3 探针失败则与 WORKING 合并表现 | UNSUPPORTED（无独立"思考"行；设计上归入 running 行） |
| WORKING | PARTIAL | 机制类已验证（S1：agent 调插件工具=任务活动的确证），但依赖模型配合、且无被动事件 | PARTIAL（running 行 7 静态证据：活动任务触发；20.3 秒实测一次保持战斗服） |
| TOOL_CALLING | PARTIAL | 插件只能感知**自己**的工具调用，无法感知其他工具 | UNSUPPORTED（无独立行） |
| WAITING_APPROVAL | UNVERIFIED | 无证据 | UNVERIFIED（waiting 行 6 存在且静态证据指"等待批准/用户输入"，但本机从未专项触发过） |
| SUCCESS | UNVERIFIED | 无证据 | PARTIAL（无独立成功行；静态证据 review 行 8 映射"未读 turn 或成功通知"） |
| ERROR | UNVERIFIED | 无证据 | UNVERIFIED（failed 行 5 静态证据"失败 turn/系统错误"，本机未专项触发） |
| SLEEPING | UNVERIFIED | 无证据（无节奏感知 API） | UNSUPPORTED（无对应行） |
| USER_INTERACTION | VERIFIED（桌宠自身窗口交互）/ PARTIAL（DSH 窗口内交互） | 渲染进程拥有自己的窗口事件；DSH 窗口内经客户端注入可响应 DOM 事件（eva-skins 先例） | PARTIAL（waving/jumping 行存在；触发条件静态证据薄弱，first-awake 之外待实测） |

## 3. 结论与设计规则

1. **九状态中 DSH 插件路线无一达到完整 VERIFIED**——P0 不承诺任何"开箱即用的全状态联动"；P4 交付范围以探针结果为准。
2. 设计规则（写入 P1/P4 验收标准）：
   - 桌宠基础功能（显示/动画/拖拽/托盘/手动切换状态）**零状态接口依赖**，插件不存在时必须完整可用（降级=C-1）。
   - 状态更新采用**拉模式 + 节流 + 迟滞**：轮询 ≥1s 间隔、同态去重、高优先态（ERROR/WAITING）可打断低优先态动画但不互相抖动（对应任务书"高频更新导致动画异常"风险）。
   - 状态映射表外置在角色包 Schema（T5），未知状态一律落回 IDLE 行，不白屏不崩溃。
3. P1 探针清单（只读、沙箱 profile）：S3 事件面是否存在（检查 ctx 属性清单/官方包类型定义）；`dsh plugin` 卸载子命令；desktop profile 当前 DSH 版本号。每项产出"存在/不存在/无证据"三值结论，**不因此修改任何配置**。
