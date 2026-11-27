# P2_TECH_SELECTION｜M2 渲染技术选型记录（GOAL-01 §7 T1）

日期：2026-11-27。结论：**Electron 45.5.0（精确锁定）确认为主选型**（DECISION_LOG D2 由"待确认"升级为"已确认"）。备选序列（pywebview/WebView2 → Python+Qt）保留但未启用。

## 1. 选型依据（真机 spike 实测，PROJ-RT）

spike：`scripts/spike-electron-capabilities.mjs`（`npx electron scripts/spike-electron-capabilities.mjs` 可复现），结果 `artifacts/m2/spike-result.json`：

| 能力（GOAL §7 T2） | Electron 实测 | 结论 |
|---|---|---|
| 透明窗口 | cornerAlpha=0（像素级验证），精灵区 alpha 与 CSS 透明度精确一致 | ✓ |
| 置顶 | `setAlwaysOnTop(true,'screen-saver')` → isAlwaysOnTop=true | ✓ |
| 点击穿透 | `setIgnoreMouseEvents(true,{forward:true})` set/unset 无异常 | ✓ |
| 系统托盘 | Tray + 非空图标创建成功 | ✓ |
| 单实例 | `requestSingleInstanceLock()` = true | ✓ |
| 多显示器/DPI | `screen.getAllDisplays()` 可用；本机 scaleFactor **2.01**（200% DPI） | ✓（引擎 canvas 按 devicePixelRatio 适配） |
| 启动性能 | app ready **167ms**，spike 全程 1.1s | ✓ |
| 内存（空闲） | Browser 133 + GPU 50 + Utility 46 + Tab 66 ≈ **295MB**（软件渲染） | 记录为基线；M4 制定阈值 |

## 2. 关键实施决策（spike 中发现并修复）

1. **禁用硬件加速**（`app.disableHardwareAcceleration()`）：启用 GPU 合成时透明窗口 `capturePage` 抛 `UnknownVizError`；软件渲染下 2D 桌宠性能足够，且截帧取证可用。
2. **userData 显式钉定**：dev 方式（`npx electron src/pet-engine/main.js`）启动时 Electron 已按默认名解析 userData；`app.setName` 不回溯生效 → `app.setPath('userData', appData/dsh-desktop-pet)` 在任何 getPath 之前执行。
3. **stdin 生命周期（D1）**：暂停模式的管道 stdin 不发 `end` 事件 → `watchParentStdin` 必须 `resume()`；实测父进程 stdin 关闭后引擎 **27ms** 自退（门限 3s）。
4. **动画时序**：draw-then-advance（先绘制后推进）保证首帧不跳、重复播放的衔接帧不丢；瞬态动画计时用注入时钟，单测全覆盖。

## 3. 对比方案的落选理由（静态评估）

- **Tauri/WebView2**：更轻，但透明+穿透+托盘组合依赖 WebView2  runtime 版本碎片与 WinRT 互操作，工具链引入面大（GOAL 禁止未经验证工具链）。
- **.NET/WPF**：透明分层窗口（WS_EX_LAYERED）可用，但 C# 工具链与本项目 JS 共享协议模块（插件/引擎同构）割裂。
- **Python+Qt**：Pillow 在位，但 WebP 托盘/穿透/单实例需额外绑定验证，且无 Electron 的 `screen` 级 DPI/多屏一等 API。

## 4. 引擎结构（实现落位）

```text
src/shared/      atlas.js / anim.js / manifest.js —— 纯 JS 协议模块（引擎/插件/测试三方复用）
src/pet-engine/  main.js（窗口/托盘/调度/IPC/managed）
                 settings.js（损坏安全持久化）/ managed.js（D1 契约）
                 characters.js（注册表扫描+哈希拒载）/ logger.js
                 preload.cjs（沙箱桥）/ renderer/（画布渲染器）
characters/      placeholder/（原创几何占位角色包，入库）
assets/characters/  asuka-school / asuka-work（本地导入，SHA-256 对账，不入库）
```

角色包协议：`character-manifest-v1`（P0-5A 草案实现化），states→行映射、gaze 22.5°、fallback 降级链、assets_integrity 哈希拒载、source 来源/权利声明字段。

## 5. GUI 验收证据索引（M2-T6）

| 证据 | 位置（本地 artifacts/m2/） | 内容 |
|---|---|---|
| 占位角色三态 | gui-t4s/t6s/t8s.png（哈希 873b…/17ce…/3296…） | gaze / idle / waving 三帧互异 |
| 明日香·校服 | asuka-school/gui-*.png（a395…/ba7a…/5de8…） | 校服形态真实渲染（目检：蓝裙白衫红弓） |
| 明日香·战斗服 | asuka-work/gui-*.png（bd8f…/7916…/f046…） | 战斗服形态真实渲染（目检：白色战斗服） |
| Managed Mode | m2-managed 测试输出 | ownership 回写 + stdin EOF 27ms 自退 |
| 单实例 | engine-*.jsonl `single-instance-second-exit` | 第二实例 4ms 退出、第一实例存活 |

人工交互清单（真机终审用）：拖拽手感、托盘菜单逐项、点击穿透开关后鼠标行为、双击跳跃。
