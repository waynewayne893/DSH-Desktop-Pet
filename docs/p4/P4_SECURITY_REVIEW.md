# P4_SECURITY_REVIEW｜M4 安全与供应链审查报告（2026-11-27）

证据分级：`PROJ-RT`（本项目实测）/ `STATIC` / `INFERENCE`。审查范围：GOAL-01 §9 T4。

## 1. 供应链

| 项 | 结果 | 证据 |
|---|---|---|
| 依赖面 | 根：0 运行时依赖 + devDependencies 仅 `electron@45.5.0`（精确锁定）；插件：0 依赖 0 peer | package.json / package-lock.json（PROJ-RT） |
| 已知漏洞 | `npm audit` → **0 vulnerabilities** | 实测 exit 0（2026-11-27） |
| 版本锁定 | `npm ci` 可复现安装（lockfile 入库，8KB——electron 无传递依赖） | lockfile 审查 |
| 来源 | electron 官方 npm registry（postinstall 下载官方 GitHub release 二进制） | STATIC |

## 2. 本地网络边界

- 插件状态 API 挂载于宿主 webServer：**仅绑定 127.0.0.1:3080**（netstat 实测 + CLI 拒绝通配符 + 外部接口连接被拒，三证据 PROJ-RT/STATIC，见 P1_CAPABILITY_PROBE 探针 D）。
- 引擎→插件通信：仅 `http://127.0.0.1:3080/dsh-desktop-pet/*` 只读 GET，5s 限频。
- 随机路由前缀**不**作为认证机制（红线维持）；安全边界=仅本机绑定+最小元数据载荷（无会话正文/用户输入/文件内容，结构保证：state.js 只输出枚举字段）。
- D6 风险接受：端点不受宿主 token 围栏保护 → 本机任意进程可读 4 个只读端点。接受理由（最小化暴露面 + 无敏感内容）；M3 写通道（若有）必须加共享密钥——当前无写端点。

## 3. 任意执行/注入面

| 面 | 防御 | 证据 |
|---|---|---|
| 角色包（外部输入） | 纯数据：manifest 严格 Schema（未知键拒绝）+ 路径穿越/绝对路径/非图片扩展名拒绝 + spritesheet SHA-256 拒载 + 目录名=id 一致性 | manifest.test 10 用例 + 真机 pack-manifest-invalid / hash-mismatch 日志（PROJ-RT） |
| 渲染进程逃逸 | contextIsolation + sandbox:true + 无 nodeIntegration；preload 仅 7 个窄接口 | preload.cjs（STATIC） |
| CSP | `default-src 'none'; img-src file: data:; script-src file:` | renderer/index.html |
| 插件对宿主 | 零子进程调用；只写 tmp logDir/ownershipDir；effect 清理全部副作用 | 源码审查（STATIC） |
| 命令行注入 | 引擎参数白名单解析（--managed/--owner/--token/--ownership-dir），缺参 fail-fast | managed.test（PROJ-RT 单测） |

## 4. 进程归属与清理（D1）

- Managed Mode：插件 spawn 持句柄 + stdin EOF → 引擎 **27ms** 自退（实测，限 3s）；ownership 文件回写 {ownerId,token,pid}。
- Independent Mode：无 --managed 永不自退、不读外部文件；TTY stdin 不挂监听。
- 无系统进程扫描/按名杀进程——用户手动桌宠不可能被误杀（结构保证）。

## 5. GitHub 入库范围

- `git ls-files` 71 文件，0 个凭据/profile/素材路径命中（模式扫描实测）。
- `scripts/scan-secrets.mjs` 提交门禁：71 候选文件 0 命中（每提交强制）。
- `assets/`、`references/`、`artifacts/`、`sandbox/`、`releases/`、`.dsh/`、`*.log` 全部 gitignore；pet-lab 启动日志含会话 token → 仅存本地 artifacts/。
- LICENSE 未变更（保持原仓库权利边界）；EVA 同人素材仅本地。

## 6. P0 风险登记册 R1–R13 状态更新（GOAL-01 后）

| R# | 风险 | 状态 | GOAL-01 证据 |
|---|---|---|---|
| R1 | 插件依赖冲突致宿主无法启动 | **已缓解** | 零依赖设计 + pet-lab 3 轮安装卸载 + cycle5 禁用态启动正常（PROJ-RT） |
| R2 | 桌宠/插件崩溃影响 DSH 主程序 | **已缓解** | 事件处理器 try/catch 隔离（agent-events 真实载荷崩溃不冒泡）+ 路由错误 404 包装（PROJ-RT 单测） |
| R3 | 卸载后残留桌宠进程 | **已缓解** | D1 stdin 27ms 自退 + ownership 回写（PROJ-RT） |
| R4 | 状态端点暴露 | **缓解+接受** | 仅回环三证据 + 最小元数据（D6） |
| R5 | 重复启动多进程 | **已缓解** | 单实例锁，第二实例 4ms 退出（PROJ-RT） |
| R6 | 内存泄漏/资源占用 | **部分验证** | 60s 采样 RSS -0.8MB、CPU 0.2%；10min soak 本轮执行；8h 未完成（UNVERIFIED，见 PERF 报告） |
| R7 | 状态高频更新动画异常 | **已缓解** | 拉模式 5s + 同态去重 + 迟滞 2 确认（PROJ-RT 单测） |
| R8 | 影响原有 Codex 桌宠 | **维持** | 无进程/文件交集（STATIC） |
| R9 | 用户配置损坏 | **已缓解** | 设置损坏恢复默认（单测）+ desktop profile 四文件哈希三轮一致（PROJ-RT） |
| R10 | 素材版权分发 | **维持** | RC 只含原创占位；asuka 走本地导入（不入库） |
| R11 | 敏感凭据接触 | **维持** | 全程未读取凭据；扫描门禁 0 命中（PROJ-RT） |
| R12 | DSH 升级失配 | **部分缓解** | engines.dsh 范围声明 + 0.2.2-rc.5 实测；未来升级需回归 pet-lab 循环 |
| R13 | 插件权限过强 | **维持+加强** | 插件无子进程/无宿主文件写入/只读路由；防御清单见 §3 |

## 7. 结论

无未解决的阻断性安全问题（GOAL DoD #10）。遗留观察项：插件端点 token 围栏缺失（D6 接受）、8h soak（R6）。
