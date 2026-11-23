---
topic: preventive-coding-and-detection
intent: 综合问题一与问题二，给出投入产出比（ROI）排序、与本仓“克制治理（simple-reliable-control）”原则对齐的边界、明确不采纳的重型反模式，以及供后续拍板立项的分阶段候选路线
---

# 综合决策矩阵：高 ROI 组合、克制边界与分阶段候选路线

> 本文件汇总 [2026-11-23-post-single-owner-autopsy.md](2026-11-23-post-single-owner-autopsy.md)、[coding-practices-prevention.md](coding-practices-prevention.md)、[bug-finding-methods-beyond-e2e.md](bug-finding-methods-beyond-e2e.md) 与 [custom-domain-linter.md](custom-domain-linter.md) 的发现，并经 HEAD `2199c714` 三项只读定标（41 处 `fs` 三域切分、34 处真吞错清单、`tsc` `strictNullChecks` 41 错 vs `noImplicitAny` 445 错）后，收敛为两张顺序 Issue：[2026-11-23-domain-linter-and-chaos-matrix](../../_archive/issues/2026-11-23-domain-linter-and-chaos-matrix.md)（首发 `已结`）与 [2026-11-23-result-types-strict-null-and-reachability](../../_archive/issues/2026-11-23-result-types-strict-null-and-reachability.md)（次发 `已结`）。

---

## 一、核心诊断一句话总结

1. **为什么 `preventive-single-owners` 之后还要靠 E2E 不断找 bug？**
   因为第一轮改造做到了**“有单一拥有者”**，还没有做到**“拥有者不可绕过”**和**“对所有入口自动施加敌对输入”**。结果 42 张后续缺陷里有 **16 张（38.1%）** 是不同文件继续裸调 `fs` / 漏传 symlink 校验，**7 张（16.7%）** 是宽 `catch` 把损坏/越界吞成缺失，**9 张（21.4%）** 是兄弟命令/消费者不对称与遗留现场盲区。
2. **代码实践上还能做什么？**
   把防线前移三步：**对象能力 I/O + Default-Deny 禁裸 `fs`**（写不出越界代码）→ **Parse Don't Validate + 分层严格 `tsc` 品牌类型 + 判别式 Result**（编译期拦住空值/错位路径/吞错）→ **操作族高阶骨架 + 保守式 Fail-Closed + 正式词法状态机**（消除兄弟命令不对称与补丁式解析器）。
3. **除了 E2E，更好的找 Bug 手段是什么？**
   把 **E2E 从“主力找虫工具”降格回“真实宿主/浏览器集成探针”**，主力找虫交给四把 keyless 自动快刀：**AST 静态规则扫描（<1s）**、**跨命令/跨读者混沌 FS 与敌对输入矩阵（~5s）**、**属性/文法 Fuzz 与跨消费者差分测试（~2s）**、**状态机随机游走 + 双向可达性 + 脏现场快照（~5s）**。事后回溯验证，这组非 E2E 手段能直接拦截或捕获 42 张缺陷中的 **~39–40 张（93%–95%）**。

---

## 二、投入产出比（ROI）与复杂度对比矩阵

按「对本仓真实缺陷谱系的拦截力 × 实施/维护成本比」排序：

| 优先级 | 候选组合（编程实践 + 找虫手段联动） | 需新依赖？ | 预估改造量 | 维护负担 | 消除的缺陷类（回溯 42 卡） | 是否契合本仓“少门禁、零重框架”原则 |
|---|---|---|---|---|---|---|
| **P0（最高 ROI）** | **1. Default-Deny `fs` AST 规则 + 收口剩余裸 FS 调用**（把 `document-only.mjs` 从 5 文件白名单翻转为全仓 TS-AST 默认拒绝，只豁免 4–5 个 I/O 内核文件） | 否（复用 `typescript`） | 小–中（收口 `research`/`calc`/`rerun`/`runs`/`new-case` 等） | 极低（一次立规，永久锁死） | 家族 A（**16/42**） | **高度契合**：扩强已有门禁，不新建门禁层 |
| **P0（最高 ROI）** | **2. 跨命令/跨读者「混沌 FS + 敌对输入」自动枚举矩阵**（自动遍历 `COMMANDS`/`GATES`/Cockpit 路由，统一施加 symlink/损坏 JSON/权限/越界/无参环境回退夹具） | 否（纯 Node） | 中（1 个共享夹具库 + 2 个枚举套件） | 极低（新增命令/门禁自动被测） | 家族 A + B + C（**23/42**） | **高度契合**：进既有 `spec`/`e2e` 车道，自动随成员扩张 |
| **P1（高 ROI）** | **3. 判别式 `ReadResult` + 单一 `readJsonObject` + 宽 `catch` AST 规则**（彻底拆开 `absent` vs `corrupt` vs `escaped` vs `unreadable`，标出并收口无差别 `catch { return null }`） | 否（复用 `typescript`） | 中 | 低 | 家族 B（**7/42**）+ `read.mjs:stat` 等现存隐患 | **高度契合**：删掉 52 处散落 `JSON.parse` 与盲吞 |
| **P1（高 ROI）** | **4. 兄弟操作高阶骨架 + 跨消费者/兄弟操作差分测试**（抽 `withCaseMove`、`withExternalCaseOutput`、`transferCaseIdentity`；加 CLI vs Cockpit vs Host 差分语料测试） | 否 | 中 | 低（反而减少重复代码） | 家族 A + C（**17/42**，消灭“修一个忘兄弟”） | **高度契合**：直接落实 FAQ 30“删调用者义务” |
| **P1（高 ROI）** | **5. 校验器 ↔ 渲染器双向可达性矩阵 + 脏现场快照夹具**（穷举每个展示/终态/错误分支验证上游可通+下游可达；加旧版/遗留 session 快照） | 否 | 小（1–2 个 spec 套件 + 数 KB 快照） | 极低 | BUG-187, 197, 220, 222, 223（**5/42**） | **高度契合**：极低成本补齐长期盲区 |
| **P2（中高 ROI）** | **6. 分层严格 `tsc --checkJs` 棘轮 + 品牌路径类型 + `assertNever`**（在 `static-shapes.mjs` 增加 `STRICT_FILES` 列表，先锁核心 `paths`/`read`/`write`/`case-*`/`brief-core`） | 否（复用 `tsc 6.0.3`） | 中（逐步加 JSDoc `@typedef`） | 低 | 家族 A + B + C 编译期提前拦截（**10/42**） | **契合**：不迁移 `.ts`、不改构建流、可单文件渐进 |
| **P2（中高 ROI）** | **7. `document.mjs` 词法状态机重构 + 确定性文法/JSON Fuzz（+ 可选 GFM 差分）** | 否（或 devDep 引入 `fast-check`） | 中 | 低 | 家族 E（**2/42**，均为 P1）+ 预防未来文法逃逸 | **契合**：取代补丁式 `indexOf` 扫描 |
| **P2（中 ROI）** | **8. 基于状态机的随机操作序列测试（Model-Based Stateful Testing）** | 否（或 devDep `fast-check`） | 中–大 | 中 | 多步交互与跨操作状态漂移（**5–6/42**） | **契合**：适合放在 `spec`/`e2e` 固定 seed，本地可加大迭代 |
| **P3（按需扩展）** | **9. 增量自动变异测试（Diff-scoped TS-AST 变异器或 StrykerJS）** | 否（AST）或 StrykerJS | 中 | 中（注意运行时间，仅放 pre-push/按需） | 主动发现弱断言模块与“假绿测试” | **谨慎可控**：放 `mutants` 体系内，不进 commit 热路径 |
| **P3（零代码成本）** | **10. 触面触发式对抗盲审清单**（写入 `_backlog/methods/bug-fix.md` 或评审指引，不建新门禁） | 否 | 极小 | 极低 | 兜底全部人工/Subagent 审查漏网（如 BUG-214/225） | **高度契合**：零运行成本，立刻可用 |

---

## 三、明确建议「不做」的过度工程反模式（防越治越重）

对照本仓 [CHARTER.md](../../../CHARTER.md) 与 `simple-reliable-control` 策略，以下五类看似高大上的做法**明确不推荐**：

1. **不做全仓 `.mjs → .ts` 迁移**：包是零编译直跑的 Node ESM（除 client bundle），直接用现有 `tsc --checkJs` + JSDoc 品牌类型即可拿到 85% 的静态安全收益，避免引入编译产物同步和打包复杂度。
2. **不新增 5 个新仓库门禁或全仓守卫台账**：所有新静态 AST 规则直接并入现有 `document-only` / `static-shapes`；所有新测试直接落入现有 `.spec.mjs` / `.e2e.mjs` 车道（遵守 CHARTER §11）；不把 21 门禁膨胀成 30 门禁。
3. **不在 `pnpm verify:fast` 热路径跑全仓自动变异或长时 Fuzz**：commit 门禁必须保持秒级；Fuzz 在 CI 跑固定 seed 几百例（<2s），重度 Fuzz / 自动变异 / 并发压测归按需或 pre-push/发版诊断车道。
4. **不引入重型运行期 Schema 校验库（如 Zod/Ajv）或前端状态框架**：本仓运行期零第三方依赖是一大优势，100 行声明式描述表 + `readJsonObject` 足够清晰可控。
5. **不彻底抛弃 E2E，而是给 E2E 重新定位**：E2E 只负责验证**真实 DSH 宿主 + 真实浏览器 + 真实 tarball 安装**的端到端接线（例如 BUG-185 这种上游 `vendor/dsh` 行为）；**凡是能在进程内或无头 CLI 复现的路径、权限、JSON、状态机、文案、文法缺陷，全部下沉到非 E2E 自动资产，禁止靠 E2E 兜底！**

---

## 四、若后续决定立项：建议的三波有界切片（草案）

本轮不立卡、不动代码；供用户审阅后如认可，可按需切分为 2–3 张小而硬的 Issue（每张遵循 `issues-to-openspec` 有界落地）：

- **第一波（立竿见影封堵 60%+ 复发面，零新依赖）**：
  - **AST 默认拒绝裸 `fs` + 混沌 FS 敌对矩阵**：把 `document-only.mjs` 升级为 TS-AST 扫描并扩至全生产目录（收口 `research.mjs`/`calc.mjs`/`rerun.mjs`/`runs.mjs`/`new-case.mjs` 等遗留裸读/写），同步落地自动遍历所有 `COMMANDS`/`GATES`/Cockpit 路由的混沌 FS 矩阵，并抽 `withCaseMove` / `withExternalCaseOutput` 消除兄弟命令不对称。
- **第二波（消灭错误坍缩与类型盲区，零新依赖）**：
  - **显式 `ReadResult` + `readJsonObject` + 宽 `catch` AST 规则 + 核心模块严格 `tsc` 棘轮**：统一所有 JSON/案例读取的 5 态结果（修掉 `read.mjs:stat` 等隐蔽吞错），为 `paths`/`read`/`write`/`brief-core`/`case-*` 启用品牌路径类型与 `strictNullChecks`，补齐校验器↔渲染器双向可达性矩阵与脏现场升级快照。
- **第三波（根治文法与多步状态交互盲区）**：
  - **`document.mjs` 状态机化 + 属性 Fuzz / GFM 差分 + 工作区状态机随机游走 + Diff-scoped 自动变异**：把测试从“人想到的样例”升级为“机器穷举的组合与操作序列”，彻底告别无止境的手工探索抓虫循环。
