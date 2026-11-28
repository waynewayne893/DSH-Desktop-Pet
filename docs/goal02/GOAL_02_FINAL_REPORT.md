# GOAL_02_FINAL_REPORT｜RC 工程收敛结项报告

日期：2026-11-28。分支：`phase/goal-02-rc-hardening`。验收基线：`1f9b9cef0627c08c732d692a570db3ff3fba7f61`（GOAL-01 结项）。
**结果分级：PASS（RC 收敛目标内）**——F01–F08 全部处置完毕；3 项外部依赖/环境受限项如实标记 UNVERIFIED（见 §4），不影响本轮收敛目标。

## 1. 提交链（本地=远程核对）

| 提交 | 内容 |
|---|---|
| `5b181f60138c2397002e6eec5181ada0ae3a1903` | F01–F08 代码修复（20 文件，+1159/−170） |
| （本次提交） | docs/goal02/ 四报告 + USER_GUIDE RC 声明 |

每次 push 后 `git rev-parse HEAD` == `git ls-remote origin refs/heads/phase/goal-02-rc-hardening`。

## 2. F01–F08 修复状态汇总

| # | 状态 | 代码位置 | 实际测试 |
|---|---|---|---|
| F01 动画/服装解耦 | **FIXED** | `src/pet-engine/petcontroller.js`（新）+ `main.js` | 14 集成用例（真实机器+真实 manifest；全换装调用链） |
| F02 状态协议 | **FIXED** | `stateclient.js` validateSnapshot + `plugin/src/state.js` TTL 刷新 + 适配器心跳 | 15+ 用例（时间边界/畸形计数/TTL 刷新/MOCK 不冒充 REAL） |
| F03 自动重连 | **FIXED** | `main.js` DSH 区块（递归调度/故障降级不改用户意图/可配置回环 URL） | 真机 verify（dshDegradeObserved=true 且继续渲染）+ settings 清洗测试 |
| F04 托管生命周期 | **AUDITED→EXPERIMENTAL** | 审计记录 + `main.js` 日志去 token | 插件不 spawn 引擎（任意执行接口禁止）→ Managed Mode 标记实验性/未交付；Independent Mode 保持交付；stdin 契约 6 用例保持 |
| F05 角色包/接口安全 | **FIXED** | `characters.js`（realpath/symlink/限制）+ `manifest.js`（gaze 边界）+ `plugin.js`（405/probe-off/reload）+ 渲染器解码校验 | routes 13 用例（+405/probe-off/reload）+ 真机扫描/演练 |
| F06 测试构建闭环 | **FIXED** | `package.json` test 全覆盖 + `build-rc.mjs` 自产 tgz + USER_GUIDE RC 声明 | 干净副本 7 步全流程 exit 0（TEST_REPORT §2）；npm test=109/109 |
| F07 多 Agent 聚合 | **FIXED** | `plugin/src/agents.js`（新）+ 适配器接线 | 9 场景用例（要求的五个场景全覆盖）；无 id 事件折叠 'unidentified'（不伪造身份，限制已记录） |
| F08 Windows 体验 | **FIXED（多屏 UNVERIFIED）** | `trayicon.js`（真实图标）+ `main.js`（显示隐藏/多显示器 clamp/退出同步保存） | 真机 verify captures；多屏路径保留 UNVERIFIED；人工清单 §6 |

## 3. 构建产物与 SHA-256

| 产物 | SHA-256 |
|---|---|
| 主仓 RC 归档 `releases/dsh-desktop-pet-0.1.0-rc.1.tgz` | `a2d1dc4706cd2d2e0ddc2d9ea4085238c3a1281e48a9895f055951ad9a78156e` |
| 干净副本重建 RC 归档 | `c75c64e3364627f0d73e0cbb5218e4851426d69985a88ab08e8f4d8463da16a5`（归档含 mtime → 批次间不同；内容权威=包内逐文件 `SHA256SUMS.txt`） |
| 插件 `local-dsh-desktop-pet-0.2.0-alpha.2.tgz` | npm shasum `f2c476d96a4dafb36e3f683210d1f6fd7de0a829`（integrity sha512 见 pack 输出） |

完整构建命令（干净副本实测）：
```
git archive phase/goal-02-rc-hardening | tar -x -C <dir>
cd <dir> && npm ci && npm test && npm pack ./src/plugin --pack-destination artifacts/plugin && npm run build:rc
cd releases && tar -xzf dsh-desktop-pet-0.1.0-rc.1.tgz -C <rc-dir>
cd <rc-dir> && npm ci && (若 dist/ 缺失: node node_modules/electron/install.js)
DSH_PET_VERIFY=1 node_modules/electron/dist/electron.exe src/pet-engine/main.js   # 自验证启动
```
**RC 形态：源码运行包**（非独立 Windows 可执行程序；声明见 USER_GUIDE §2，未解决事项见 §4-5）。

## 4. 未解决事项（如实清单）

1. 真实 agent 事件到达验证（沿承 P-B2）：适配器/聚合器 mock 全覆盖；真实到达需 pet-lab 内真实 agent 活动（如需新增模型调用授权→留 Codex 真机验收）。
2. 8 小时 soak：**保持 UNVERIFIED**，未缩短门禁（GOAL-01 的 10 分钟版仅供参考）。
3. 真实多显示器位置恢复：代码就绪、单屏实测——UNVERIFIED（人工清单）。
4. 独立 Windows 可执行程序打包（electron-builder 等）：本轮范围外（GOAL-02 禁止扩大范围），RC 保持源码运行包形态。
5. electron postinstall 在个别 npm ci 下未自动执行：手动 `node node_modules/electron/install.js` 补跑即可（已写入构建命令），根因待查。

## 5. 运行证据索引（本地 artifacts/，不入库；摘要入库）

- `artifacts/goal02/gui-placeholder/`：GOAL-02 全链真机三帧（哈希互异）+ verify 输出。
- `artifacts/goal02/rc-start/`：干净副本 RC 启动 captures。
- `sandbox/clean-copy/`：完整闭环日志（ci/test/pack/rc/start）。
- 全部测试命令与退出码见 GOAL_02_TEST_REPORT §1–§2。

## 6. Codex 真机人工验收清单（F08 收尾）

1. 托盘图标可见性（真实 PNG，非空槽）。
2. 显示/隐藏切换；点击穿透开启后经托盘可靠恢复。
3. 多显示器环境下移动→退出→重启的位置恢复。
4. 尺寸 50%–150% 在 200% DPI 下的清晰度。
5. 退出后 `%APPDATA%\dsh-desktop-pet\settings.json` 位置字段与退出前一致。
6. 托盘角色/形态切换：DSH 工作期手动换装→动画保持 working（F01 主修复的人工确认）。
7. DSH 联动开→杀 pet-lab→观察独立运行与 30s 重连；重启 pet-lab→联动自动恢复。
