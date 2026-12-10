# USER_GUIDE｜DSH Desktop Pet 用户指南（V0.1.0 RC）

## 1. 系统要求

- Windows 10/11（x64）
- Node.js ≥ 20（含 npm）
- 无需管理员权限；无全局安装；无系统配置修改

## 2. 安装（绿色免安装分发）

> **RC 形态声明（GOAL-02 F06）**：当前 RC 是**源码运行包**（source-run package）——随包分发源码 + 锁定依赖清单，`install.cmd` 在本机执行 `npm ci` 还原依赖后由本机 Electron 运行。它**不是**独立 Windows 可执行程序（standalone .exe 打包未包含在本轮范围，见 FINAL_REPORT 未解决事项）。

### 安装步骤

1. 解压 `dsh-desktop-pet-0.1.0-rc.1.tgz` 到任意用户目录。
2. 双击 `install.cmd`（工作区内 `npm ci`，版本锁定还原依赖）。
3. 双击 `start-pet.cmd` 启动桌宠（Independent Mode）。
4. 自 0.2.0-rc.3 起，六套已发布皮肤（明日香·校服 / 白色战斗服 / 黄裙夏日版，绫波丽·校服 / 白色战斗服00 / 黑色战斗服09）随包内置于 `characters/`，无需导入；默认启动明日香·校服。旧的本地导入脚本（`import-asuka.cmd` / `import-rei.cmd`）仍保留，用于导入你自己的其他素材。

## 3. 托盘菜单

| 菜单项 | 说明 |
|---|---|
| 暂停/恢复动画 | 冻结当前帧 |
| 开启/关闭点击穿透 | 穿透后鼠标点击穿过桌宠；托盘始终可关闭（GOAL 保障项） |
| 关闭/开启注视线 | 指针注视 16 方向 |
| 状态来源：DSH 联动 | 开启后每 5s 轮询 DSH 插件状态；插件不可达自动降级手动 |
| 动作：挥手/跳跃 | 手动触发单次动画（播完自动回默认） |
| 尺寸 | 50%–150% |
| 角色/形态 | 明日香（校服 / 白色战斗服 / 黄裙夏日版）、绫波丽（校服 / 白色战斗服00 / 黑色战斗服09）、占位角色 |
| 退出 | 释放全部自身资源 |

## 4. 与 DSH 联动（可选）

1. 在 DSH 实验环境（pet-lab）安装插件：`dsh plugin --profile pet-lab add <插件 tgz>`，并在 profile patch 中启用 `dsh-desktop-pet` 行。
2. 启动 pet-lab（`dsh --profile pet-lab --no-open`）→ 托盘勾选"状态来源：DSH 联动"。
3. 真实状态：agent 运行→工作动画+战斗服；空闲→校服；错误/审批请求→对应动画。DSH 退出/插件卸载 → 桌宠**自动降级手动模式**，永不白屏崩溃。

## 5. 卸载与回滚

- **卸载桌宠**：托盘退出 → 删除解压目录（userData：`%APPDATA%\dsh-desktop-pet` 可一并删除，含 settings.json 与日志）。
- **卸载 DSH 插件**：`dsh plugin --profile pet-lab remove @local/dsh-desktop-pet`（残留=可 rmdir 的空 scope 目录）；profile patch 行复位 disabled。
- **回滚**：本 RC 不写入系统任何位置；删除目录即完全回滚。DSH 侧若 patch 行异常，删除 `cordis.patch.yml` 中对应行即可。
- **设置损坏**：`%APPDATA%\dsh-desktop-pet\settings.json` 可直接删除——下次启动自动恢复安全默认值。

## 6. 已知限制

- 内置角色素材为非官方粉丝作品，权利未核实，仅供个人非商业使用；权利人要求时将下架（见仓库 `ASSET_RIGHTS.md`）。
- THINKING/TOOL_CALLING/SUCCESS 等状态当前无真实宿主事件源（宿主仅发 idle/running/error/approval）→ 这些状态保留手动控制（协议支持，联动 PARTIAL）。
- 8 小时长时运行门限未在本轮完成（已做 10 分钟缩短版）——见 PERFORMANCE_REPORT。
- 单显示器环境实测；多显示器代码路径已实现但未经真机多屏验证。
- 注视方向 16 扇区与图集行的视觉对应关系待人工校准（逻辑与协议已验证）。
