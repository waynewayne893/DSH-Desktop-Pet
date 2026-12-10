# GOAL_02_SECURITY_REVIEW｜GOAL-02 安全复审（2026-11-28）

范围：GOAL-02 F04/F05 及全部加固改动对 GOAL-01 安全基线（docs/p4/P4_SECURITY_REVIEW.md）的增量复审。证据分级：`PROJ-RT` / `STATIC`。

## 1. F05 新增防御面（角色包 = 纯数据维持）

| 防御 | 实现 | 验证 |
|---|---|---|
| realpath 目录含界 | `withinRoot(rootReal, packRoot|spritePath)`——realpath 后强制前缀匹配（大小写不敏感，Windows 盘符友好） | characters.js STATIC + 真机扫描通过（现有包全部在界内） |
| 符号链接/联接拒绝 | 扫描层 `readdirSync(withFileTypes)` 过滤 symlink 目录；逐级 `lstatSync` 检查 packRoot→spritePath 链路任何符号链接段 | 代码 STATIC（构造性拒绝；真机无符号链接样本，演练路径见 TEST_REPORT） |
| manifest 大小限制 | ≤256KB（超限拒载 `pack-manifest-oversize`） | 代码 STATIC |
| 图集文件大小限制 | ≤64MB（`pack-sprite-oversize`） | 代码 STATIC |
| 解码尺寸限制 | manifest 推算预算（≤8192²）+ 渲染器实际 naturalWidth/Height 双校验；不符→`pet:sprite-error`→主进程自动回退其他角色包 | renderer.js STATIC；真实图集（1536×2288=精确一致）通过 |
| 动画行/帧/注视边界 | framesPerRow 1..64×64 行（既有）+ 新增 gaze.sectorDegrees 1..90 | manifest.test（既有断言）+ 占位/明日香 manifest 均在界内 |
| 异常图片降级 | img.onerror + 尺寸不符 → spriteImg=null → 回退其他包；角色包仍无任何代码执行能力 | renderer.js STATIC（回退真机路径：缺失 spritesheet 演练 GOAL-01 M4） |

## 2. 插件 HTTP 接口收敛（F05）

- **方法白名单**：GET/HEAD 之外一律 405——写路径在协议层不存在（`routes.test` F05 用例 POST/PUT/DELETE/PATCH 全 405）。
- **/probe 默认关闭**：服务/类型枚举端点仅在 `config.probeEnabled=true` 时可达（默认 404，根索引不再通告）——诊断面从默认暴露面移除。
- **重载安全**：dispose 清除重复应用守卫（applied WeakSet），宿主停用→启用→重载不产生守卫误报，旧挂载经 unregister 清理（`routes.test` reload 用例）。

## 3. F04 托管生命周期安全裁定

- **审计发现**：插件从未 spawn 引擎；`lifecycle.js` 仅为 D1 契约辅助函数（引擎侧 stdin 监视已实测 27ms 自退）。
- **裁定**：按配置路径 spawn 引擎 = 任意命令执行接口（GOAL-02 明令禁止增加）→ **不实现插件侧 spawn**；交付路径 = Independent Mode；DSH Managed Mode 标记为**实验性/未交付**（engine 端契约保留供未来安全实现评估）。
- **禁项核查**：无任意命令接口 ✓；无按进程名杀进程 ✓（无任何进程扫描代码）；辅助函数单测不再被当作完整托管能力声明 ✓（FIX_MATRIX F04 行明确标注）。
- **日志卫生**：引擎 managed-mode 日志不再包含 ownership token（原 `ownershipFile` 文件名含 token，已改记 ownershipDir）；全库 grep 无 token 输出点。

## 4. F02/F03 状态面安全

- MOCK≠REAL 不变量加固：`validateSnapshot` 拒绝 `state=UNAVAILABLE && source≠UNAVAILABLE`；来源仅枚举三值；REAL 唯一生产者为 agent 事件适配器。
- 状态 URL 仅回环：`configuredStateUrl()` 拒绝非 127.0.0.1/localhost/::1 与非 http 协议（记录 `state-url-rejected`）；settings 清洗层同样丢弃非回环值——**双关卡**。
- 防旧值回写：仅 `ok && changed` 才 applyDshState；degrade 期间不写任何状态（保持当前动画独立运行）。

## 5. 门禁与入库范围

- `node scripts/scan-secrets.mjs`：83 候选文件 0 命中（GOAL-02 提交前实测）。
- 入库文件 0 个凭据/profile/素材路径命中（`git ls-files` 模式扫描）。
- 依赖面不变：0 运行时依赖 + electron 45.5.0 锁定；`npm audit` 0 漏洞（干净副本 ci 复核）。

## 6. 结论

GOAL-02 加固未引入新的攻击面；新增防御关闭了 GOAL-01 复审指出的缺口（probe 暴露、方法面、路径穿越/链接、尺寸炸弹、身份伪造）。
遗留：真实 agent 事件到达（P-B2）、真实多屏路径（F08）——均如实标记 UNVERIFIED，不阻塞本轮收敛。
