# CHANGELOG

## 0.2.0-rc.4（2026-12-10，DSH 插件一键拉起桌宠）

- **Managed Mode 交付（所有者授权 t42u）**：插件启用且 `launchPet: true`（默认）时，自动启动包内 Electron 引擎；DSH/插件卸载时经 stdin EOF 结束桌宠
- 固定路径启动器 `src/plugin/src/launcher.js`：Electron 与 `src/pet-engine/main.js` 均从包内解析，**拒绝**配置里的 enginePath/electronPath/extraArgs
- 引擎识别 `DSH_PET_STATE_URL` / `DSH_PET_STATE_SOURCE` / `DSH_PET_FORM_ID` 等环境变量；插件传入当前 webServer 的 loopback `/state` URL
- 新增 fat 插件包构建：`npm run build:plugin` → `releases/dsh-desktop-pet-plugin-0.2.0-rc.4.tgz`（含引擎 + 六套皮肤 + electron 依赖声明）
- 安装说明：`docs/guides/DSH_PLUGIN_INSTALL.md`（中文）
- 测试：187/187；`scripts/sim-plugin-host.mjs` 在 Xvfb 下验证「插件拉起 → dispose 后桌宠退出」（非真实 DSH）


## 0.2.0-rc.3（2026-12-10，已发布皮肤适配）

- 内置六套已发布 Codex Pets v2 皮肤（逐字节原样，未重绘 / 未重编码）：`asuka-school`、`asuka-work`、`asuka-summer`、`rei-school`、`rei-white`、`rei-black`（来源与 SHA-256 见 `characters/RELEASED_SKINS.json`；再生成：`node scripts/vendor-released-skins.mjs`）
- manifest 新增 `states.gaze.convention`：`compass-cw`（Codex v2：000° 向上、顺时针，090° = 屏幕右）/ `math-ccw`（旧默认，不变）；内置皮肤使用 `compass-cw`
- 所有内置皮肤使用真实 running-left 行（`movingLeft`，不镜像）
- 默认角色改为明日香·校服；占位角色保留为兜底
- 测试：178/178（新增 `tests/engine/released-skins.test.mjs` 25 项）；六套皮肤在 Xvfb 下以真实 Electron 窗口跑通功能链（各 17/17 步）
- 版本统一 0.2.0-rc.3（产品 + 插件 + 锁文件 + build-rc）
- 权利说明：新增 `ASSET_RIGHTS.md`（粉丝自制、非商业、权利未核实、收到下架通知即下架）；LICENSE 第三方素材条款更新

## 0.2.0-rc.2（2026-11-28，分支 phase/asuka-rei-dual-pack；2026-12-10 合并进 main）

> 补录：本条目在合并进 `main` 时依据提交 `9d7ff57`、`1fb0b2f`、`a236d47` 与 `docs/rei-integration/` 报告补写。

- Asuka + Rei 双角色集成（GOAL-REI-01 M1–M4）：Rei 三形态（rei-school / rei-white / rei-black）本地导入脚本 `scripts/import-rei-local.mjs` + `scripts/compose-rei-atlas.py`
- 引擎协议扩展：manifest `states.movingLeft`（真实左移帧行，缺失时回退镜像右移）；manifest `character` 段（角色身份 / 形态标签 / 工作形态）
- DUAL-PACK-HOTFIX：角色身份与形态统一、移动方向接口、发布完整性、证据加固
- 测试：合并时在 `a236d47` 复跑 `npm test` = 153/153 通过（部分历史报告中的 146/146 为当时数字）

## 0.1.0-rc.5 / rc.6（2026-11-27，GOAL-03 FINAL-PATCH / FINAL-HOTFIX）

- 详见 `docs/goal03/GOAL_03_FINAL_REPORT.md` 与 `GOAL_03_FIX_MATRIX.md`（soak --check 接线、重复 ID / VP8L 修复、版本统一；rc.6 冻结）

## 0.1.0-rc.4（2026-11-28，soak 可行性修复）

- 诊断模式（soak/verify/func）下托盘退出项禁用——三轮无人值守 soak 均在 10-12 秒被 tray-menu 点击退出（诊断日志定位），产品正常模式不受影响

## 0.1.0-rc.3（2026-11-28，closeout 收尾）

- 稳定性判定工具重写（soakverdict：正常完成标记/采样连续性/退出原因/子进程内存）
- 通信边界收尾：give-up 后重启用可用；恢复时重同步实际状态（含安全待机后同状态）；安全待机走完整 apply 路径
- 角色包安全收尾：解码前 PNG/WebP 头尺寸检查、动画行号/gaze 行列边界（vs 图集）、跨目录重复 ID、异步加载竞争防御、IPC 来源校验、外部包默认要求完整性哈希
- 版本对应：rc.2 soak 证据因运行时代码变更失效（T5 规则），rc.3 新 8h soak 启动

## 0.1.0-rc.2（2026-11-28，GOAL-03 分支 phase/goal-03-final-delivery）

### 修复（主控 GOAL-02 源码审查 G02-F01—F06 + 自主发现）
- 异步轮询竞争：generation 绑定在途请求，stop/restart/quit 不再被旧结果污染（dshpoll 新模块 + 8 回归测试）
- 自动重连：任意成功响应即恢复；5min 故障后安全独立动画；连续失败上限转手动；畸形响应计失败
- 瞬态动画残留：播放完成即清除欲望槽，换装不再重放已结束动作；tick 返回帧与绘制 rect 同帧（真实渲染缺陷）
- 角色包安全：manifest 自身 realpath/symlink/尺寸边界、包级含界、重复 packId 隔离、IPC 校验、loopback fetch 禁重定向、坏包回退防死循环
- 日志卫生：argv/token 不入日志；插件初始化失败清守卫；部分监听失败回收
- Windows 启动器：Node≥20 检查、npm ci 失败传播、electron 二进制自动补装、不虚报运行、卸载数据边界

### 功能
- 功能链自验证钩子（17 步 × 双形态截图证据）
- 真实重连演练脚本（scripts/reconnect-drill.sh）
- 独立 8h soak 脚本（scripts/soak-test.mjs，detached + --check 判定）

### 版本
- 产品与插件统一 0.1.0-rc.2；协议 dsh-desktop-pet-state/v1 不变
