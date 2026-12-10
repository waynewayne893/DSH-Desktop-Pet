# 把 DSH Desktop Pet 装进你自己的 DSH｜安装指南（0.2.0-rc.4）

本仓库从 `0.2.0-rc.4` 起可以作为一个**完整的 DSH 插件**安装：插件负责上报 agent 状态，并**自动启动**内置的桌宠引擎（含六套明日香 / 绫波丽皮肤）。DSH 退出或禁用插件时，桌宠会跟着退出。

> 这是预发布（pre-release）。真实 DSH 事件联通、8 小时稳定性仍未在本机以外完整验证；请先在你自己的 profile 上试。

## 你需要什么

- Windows 10/11，已安装 **Node.js ≥ 20**
- 已安装可用的 **DeepSeek Harness（DSH）** 桌面版（本工程开发时对照版本约 `0.2.2-rc.5`）
- 一个**专用测试 profile**（强烈建议，不要直接动你日常用的 desktop profile）

## 1. 下载插件包

打开 [Release `v0.2.0-rc.4`](https://github.com/waynewayne893/DSH-Desktop-Pet/releases/tag/v0.2.0-rc.4)，下载：

- `dsh-desktop-pet-plugin-0.2.0-rc.4.tgz`
- `SHA256SUMS.txt`（校验用）

在 PowerShell 里校验（把路径换成你的下载目录）：

```powershell
Get-FileHash .\dsh-desktop-pet-plugin-0.2.0-rc.4.tgz -Algorithm SHA256
# 对照 SHA256SUMS.txt 里同一文件名的哈希
```

## 2. 准备一个测试 profile（推荐）

```powershell
dsh --from-default-profile web --profile pet-lab
```

（若你已有 `pet-lab` 可跳过。名字可自定，下文用 `pet-lab`。）

## 3. 安装插件

```powershell
dsh plugin --profile pet-lab add "C:\path\to\dsh-desktop-pet-plugin-0.2.0-rc.4.tgz"
```

首次安装会拉取 `electron@45.5.0`（体积较大，需联网，可能要几分钟）。装完后插件以**禁用**状态写入 bundle（安全默认）。

## 4. 启用插件

两种方式任选其一。

### 方式 A：Web Plugins 页面

1. 启动：`dsh --profile pet-lab`
2. 打开本机 Web UI（地址形如 `http://127.0.0.1:<port>`，端口以 DSH 实际为准）
3. 进入 **Plugins** 页，找到 `dsh-desktop-pet` / `@local/dsh-desktop-pet`
4. 启用该行，并确认配置大致为：

```yaml
enabled: true
launchPet: true
routePrefix: /dsh-desktop-pet
agentEvents: true
```

5. 保存后重启该 profile（或按页面提示重载）

### 方式 B：启动时 patch（不改 profile 文件）

新建一个 `pet-enable.yml`：

```yaml
- update:
    - id: dsh-desktop-pet
      disabled: false
      config:
        enabled: true
        launchPet: true
        routePrefix: /dsh-desktop-pet
        agentEvents: true
        # 可选：formId: asuka-school
        # 可选：characterId: asuka
        # 可选：scale: 1.0
```

```powershell
dsh --profile pet-lab --patch pet-enable.yml
```

## 5. 怎么确认成功

1. **桌宠窗口出现**（默认明日香·校服）。托盘图标可切换六套皮肤。
2. 浏览器打开：`http://127.0.0.1:<DSH端口>/dsh-desktop-pet/health`  
   应返回 `"ok": true`。
3. `http://127.0.0.1:<DSH端口>/dsh-desktop-pet/state`  
   应返回协议快照（`protocolVersion: dsh-desktop-pet-state/v1`）。
4. 在 DSH 里跑一个真实任务，看桌宠是否切到工作服 / 工作动画（**此项仍需你目视确认**；若状态一直是 `UNAVAILABLE`/`MOCK`，把 `/state` 的 JSON 发我）。

## 6. 禁用 / 卸载

- **只关桌宠、保留插件**：配置里设 `launchPet: false`，或托盘退出（注意：插件仍在时可能会按策略再拉起——彻底关掉请禁用插件）。
- **禁用插件**：Web Plugins 页关掉该行，或 patch 里 `disabled: true` / `enabled: false`。
- **卸载**：

```powershell
dsh plugin --profile pet-lab remove @local/dsh-desktop-pet
```

然后删掉 profile 里残留的 patch 行（如有）。用户数据目录：`%APPDATA%\dsh-desktop-pet`（可选手动删除）。

## 7. 安全说明（为什么可以自动启动）

插件**只**启动自己安装包内的引擎：Electron 二进制来自本包依赖的 `node_modules/electron`，引擎脚本固定为包内 `src/pet-engine/main.js`。配置里**不能**写 `enginePath` / `electronPath` / `extraArgs`（写了会直接报错）。这是对旧「禁止按配置路径 spawn」规则的收紧替代方案（所有者授权 t42u）。

## 8. 和手动 `start-pet.cmd` 的关系

独立源码包（`dsh-desktop-pet-0.2.0-rc.4.zip`）仍可用 `install.cmd` + `start-pet.cmd` 手动启动。引擎有单实例锁：若插件已经拉起桌宠，再双击 `start-pet.cmd` 不会出现两只，只会唤起已有窗口。

## 权利

非官方粉丝自制、非商业；素材权利未核实；权利人可开 issue 或联系 @waynewayne893，收到下架通知会及时下架。详见 [ASSET_RIGHTS.md](../../ASSET_RIGHTS.md)。
