# CHANGELOG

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
