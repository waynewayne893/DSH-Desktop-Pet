# GOAL_01_FINAL_REPORT｜V0.1.0 Release Candidate 结项报告

日期：2026-11-27。执行分支：`phase/goal-01-v0.1.0`（Private：waynewayne893/DSH-Desktop-Pet）。结果分级：**PARTIAL**（完整可运行产品已交付；真实联动的事件到达验证与 8h soak 为待真机确认项，详见 §6）。

## 1. Git 交付链（本地=远程逐次核对）

| 里程碑 | Commit | 内容 |
|---|---|---|
| A（F01–F04） | `94f5986` | 审计修正 + GOAL 治理记录 |
| M1 | `d04015b` | Cordis 插件 + pet-lab 隔离验证 + 探针 |
| M2 | `e5e85a3` | 独立渲染引擎 + Asuka 双形态 + GUI 证据 |
| M3 | `8ef8ac4` | 真实事件适配器 + 轮询降级 + 多角色闭环 |
| M4（结项） | （本次提交，SHA 见分支 HEAD） | 稳定性/安全/RC/结项报告 |

远程核对：每次 push 后 `git rev-parse HEAD` == `git ls-remote origin refs/heads/phase/goal-01-v0.1.0`。

## 2. 功能完成矩阵（DoD 对照）

| DoD # | 要求 | 状态 | 关键证据 |
|---|---|---|---|
| 1 | 桌宠 Windows 真实运行 | **PASS** | 真机窗口 ×3 角色 ×3 状态帧证据（artifacts/m2+m3，哈希互异） |
| 2 | Asuka 已验收素材本地加载播放 | **PASS** | 导入 SHA-256 对账一致（51ecce00/0d402494）+ 校服/战斗服真机渲染目检 |
| 3 | 双形态真实功能测试 | **PASS** | settings.formId 切换两套图集 + 工作态锁定映射（switchFormForWorking）；事件驱动切换待真机活动（P-B2） |
| 4 | 交互与设置可用 | **PASS** | 拖拽/点击/双击/gaze/穿透开关/托盘/尺寸/设置持久化+损坏恢复（78 单测内含） |
| 5 | 多角色资源包机制实测 | **PASS** | 三包注册表/切换/manifest 防御/哈希拒载/缺失降级（真机演练） |
| 6 | DSH 实验 profile 安装卸载验证 | **PASS** | M1 三轮 + M3 v0.2 循环，无异常残留；desktop profile 哈希三轮一致 |
| 7 | 真实验证的 DSH 状态联动 | **PARTIAL** | 事件名契约 STATIC 证据 + 适配器 pet-lab 注册成功（ctx.on×5 PROJ-RT）+ 端到端轮询管道单测；**真实 agent 事件到达待真机活动验证**（BLOCKERS P-B2，无 LLM 调用不可自证） |
| 8 | 插件失效安全降级 | **PASS** | 降级演练 dshDegradeObserved=true（3 失败→手动模式） |
| 9 | 自动化测试与稳定性测试 | **PASS(部分)** | 78/78 单测 exit 0；perf 全阈值 PASS；10min soak PASS；**8h soak UNVERIFIED** |
| 10 | 无阻断安全问题 | **PASS** | npm audit 0 漏洞；扫描门禁 0 命中；P4_SECURITY_REVIEW §7 |
| 11 | desktop profile 与原工程未受影响 | **PASS** | 四文件哈希三轮一致；Asuka/Rei/Codex Pets 工程只读 |
| 12 | 构建/安装/卸载可复现 | **PASS** | npm ci 锁定还原 + RC 脚本（install/start/import-asuka/uninstall 指南）+ build-rc.mjs |
| 13 | 交付物与证据完整 | **PASS** | 见 §3/§4 |
| 14 | 合规源码与证据已推送 | **PASS** | 分支 HEAD + 全部入库文档（证据摘要入库、原始日志本地 artifacts/） |

## 3. 真实 DSH 状态联动矩阵（GOAL §8 T2 定级）

| 协议状态 | 宿主事件源 | 定级 | 映射 |
|---|---|---|---|
| IDLE | `agent/status` idle | **VERIFIED-STATIC + 注册 PROJ-RT**（到达待 P-B2） | idle 行 |
| WORKING | `agent/status` running | 同上 | working 行 + 战斗服锁定 |
| ERROR | `agent/error` | 同上 | error 瞬态（repeat 3） |
| WAITING_APPROVAL | `approval/request` | 同上 | waiting 行 |
| THINKING / TOOL_CALLING / SUCCESS / SLEEPING / USER_INTERACTION | 无 1:1 宿主事件 | **UNVERIFIED/UNSUPPORTED**（协议占位，保留手动） | 默认映射已定义 |
| UNAVAILABLE | 无事件（初始/超时/过期） | **VERIFIED-STATIC**（协议推导） | UNAVAILABLE→idle |

红线执行：未虚构事件名（全部来自宿主自带 API 目录 STATIC 证据）；未注入生产进程；未读取会话/凭据；未调用付费模型 API（事件到达验证因此列为 P-B2 待真机项）。

## 4. 构建产物与 SHA-256

| 产物 | SHA-256 |
|---|---|
| 插件 `local-dsh-desktop-pet-0.2.0-alpha.2.tgz` | `9cd6b202ec30d22a5faaedd2fc0debeb109947e6d7b5aa92517dd376f25611ec` |
| RC 归档 `dsh-desktop-pet-0.1.0-rc.1.tgz` | 见 `releases/dsh-desktop-pet-0.1.0-rc.1.tgz.sha256`（构建时生成） |
| RC 内容清单 | `releases/dsh-desktop-pet-0.1.0-rc.1/SHA256SUMS.txt`（逐文件） |

RC 内容：引擎/插件源码 + 78 测试 + 原创占位角色包 + 锁定依赖清单 + install/start/import-asuka 脚本 + 用户/开发者指南 + 本报告。**不含**任何 EVA 衍生素材（合规红线）。

## 5. GUI 运行证据位置（本地 artifacts/）

- `artifacts/m2/`：占位角色三态、asuka-school、asuka-work（各 3 帧哈希互异 PNG）+ spike 数据。
- `artifacts/m3/`：v0.2 pet-lab 启动日志、引擎降级演练输出、asuka-school 复验帧。
- `artifacts/m4/`：perf 60s/soak 10min JSON、故障演练日志、损坏包日志。
- `artifacts/m1/`：desktop profile 哈希三轮、M1 启动循环日志（含 token，永不入库）。

## 6. 未完成/待真机项（如实清单）

1. **P-B2**：真实 `agent/status` 事件到达（需真实 agent 活动——主控可在 pet-lab 中发一次真实任务后查插件日志；插件侧已就绪无需改动）。
2. **8h soak**：本轮 10min 缩短版；建议 Codex 真机验收期间挂机复测。
3. 多显示器真机路径（代码就绪、单屏环境实测）。
4. gaze 16 扇区视觉校准（协议/逻辑已验证，方向序需人工比对原图集）。
5. 托盘菜单/拖拽手感人工验收（可自动化的部分已验证）。

## 7. 独立审查材料索引

- 治理：`docs/goal/`（六件套）、`docs/governance/`（证据索引/版本索引）。
- 阶段报告：`docs/p1/`（隔离/测试/探针）、`docs/p2/`（选型）、`docs/p3/`（Rei）、`docs/p4/`（性能/安全）。
- 复现命令：全部阶段报告内含真实命令+退出码；测试 `node --test "tests/shared/*.test.mjs" "tests/engine/*.test.mjs" "tests/plugin/*.test.mjs"`；扫描 `node scripts/scan-secrets.mjs`；RC `node scripts/build-rc.mjs`。

## 8. Codex 真机验收建议

1. 真实联动验证：pet-lab 安装插件 tgz → 启动 → Web UI 打开一次会话（产生 agent/created 或 status 事件）→ 查 `%TEMP%\dsh-desktop-pet\plugin.log.jsonl` 是否记录事件到达 + `GET /dsh-desktop-pet/state` source=REAL。
2. GUI 人工清单：拖拽、托盘逐项、穿透开关、双击跳跃、尺寸切换、角色切换。
3. 挂机 8h 观察 `%APPDATA%\dsh-desktop-pet\logs` 无异常增长。
4. RC 包在新机器按 USER_GUIDE §2 全流程安装验证。
