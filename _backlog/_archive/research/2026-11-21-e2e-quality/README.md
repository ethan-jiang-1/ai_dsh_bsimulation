---
status: 已定性
opened: 2026-11-21
review: agent
reviewed: 2026-11-25
reviewer: subagent:021c8904-ced1-4388-85bd-6a47479115b4
review_note: 独立复核（subagent:021c8904，2026-11-25）：30 卡按 7/7/8/8、P1×12/P2×18 逐张对归档卡核实；r1 J1–J14（BUG-189 系边跑 GUI 边跑全量暴露）、r3 BUG-215..222、r4 BUG-207..214 且 J20–J26 未系统执行，均与材料一致；消费者与产出卡全部已结/已修归档、live 池为空；复核要求搬迁前修正标题页与材料的父级相对链接，已修正。
---

# 端到端质量评估：在预防性单一拥有者改造之后，端到端用户旅程能否比探索测试更有效地暴露近期改动引入的回归？

> 问题：在预防性单一拥有者改造之后，端到端用户旅程能否比探索测试更有效地暴露近期改动引入的回归？
> 消费者：[2026-11-21-preventive-single-owners](../../issues/2026-11-21-preventive-single-owners.md)（已归档）
> 产出的卡：第一轮 BUG-184..190（7）；第二轮 BUG-192..198（7）；第三轮 BUG-215..222（8）；第四轮 BUG-207..214（8）；BUG-191 由用户发现；BUG-199..206、224–225 与 BUG-223 由修复 Agent 顺带开出。
> 结论：四轮共登记 30 个真实缺陷（P1 × 12、P2 × 18，按归档卡当前级别），全部已修归档；第一轮 7 个中 6 个由 J1–J14 走查捕获（BUG-189 来自边跑 GUI 边跑全量），第三轮 8 个集中在 destination 父路径、archive source、pack 输出、import 身份、空推荐 Brief 与 Cases current，第四轮 J20–J26 未系统执行、8 个改由命令面/模块矩阵扫出——J1–J19 走查饱和后纯 journey 收益下降。端到端仍是 controlled observation，未形成 keyless CI；并发、真实模型 turn、语言、Windows 与浅色/移动端仍是盲区。
> 修复计划：[2026-11-22-remediation-plan.md](2026-11-22-remediation-plan.md)（第一轮 7 卡，已执行）；
> 第二轮执行计划：[2026-11-22-repair-program-round2.md](2026-11-22-repair-program-round2.md)（7 卡 → 5 个 fix change + 1 个人类决策）。
> 第二轮结果（2026-11-22）：**5/5 change 归档，7/7 新卡归档**；BUG-185 保持 `需要人`，附只读诊断与三选一备忘（见 §结果）。
> 归档：2026-11-25

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-11-21-e2e-matrix.md](2026-11-21-e2e-matrix.md) | E2E 设计：入口、状态矩阵、断言、场景 J1–J19、证据分级与不承诺项 | 2026-11-21（J15–J18 于 11-22 扩充） |
| [2026-11-21-e2e-run.md](2026-11-21-e2e-run.md) | 第一轮执行记录：入口、观察、缺陷与盲区 | 2026-11-21 |
| [2026-11-22-e2e-round2.md](2026-11-22-e2e-round2.md) | 第二轮：上一轮修复回归、J15–J18、7 个新缺陷与盲区 | 2026-11-22 |
| [2026-11-23-e2e-round3.md](2026-11-23-e2e-round3.md) | 第三轮：192–214 修复回归、J19、8 个新缺陷与盲区 | 2026-11-23 |
| [2026-11-22-remediation-plan.md](2026-11-22-remediation-plan.md) | 修复次序、契约家族编组、流程门、系统视角、风险与 goal seed（草案） | 2026-11-22 |
| [2026-11-23-fourth-round-hunt.md](2026-11-23-fourth-round-hunt.md) | 第四轮：8–10 个真实缺陷，主攻 J20–J26 与未扫模块矩阵 | 2026-11-23 |
| [2026-11-22-third-round-hunt.md](2026-11-22-third-round-hunt.md) | 第三轮发现+修复：8–10 个真实缺陷目标、J1–J26 发现面、缺陷门槛、编组与预算 | 2026-11-22 |
| [2026-11-22-repair-program-round2.md](2026-11-22-repair-program-round2.md) | 第二轮 7 卡修复程序：本机复验、三类结构缺陷、5 个 change 的次序/契约/guard、流程保障、自主边界、完成判据 | 2026-11-22 |

## 第二轮结果（2026-11-22）

计划在 [2026-11-22-repair-program-round2.md](2026-11-22-repair-program-round2.md)；执行按 goal 静默完成。

| change（已归档） | 卡 | guard / 删掉的义务 |
|---|---|---|
| `workspace-runset-containment` | BUG-193 | `runSetDir` 是 `<workspace>/runs` 唯一 owner；14 处手拼收口；cases 读 400；`doctor` 仍按 `run-set` 报坏路径 |
| `case-read-containment` | BUG-192 primary ← BUG-198 | `caseFiles` 是唯一 case 读入口（G17/G18）；`finalFile` 是唯一 FINAL 谓词（gate/route/projection/process/publish/pack 一致）；`document-only` 的 `raw case read` 规则 |
| `read-failure-attribution` | BUG-194 primary ← BUG-195 | `readRunSettingsResult` 区分缺失/不可读；GET 500 `settings-unreadable`；entry `未读取`；`readBrief` 非对象 → `unreadable:brief` |
| `case-row-error-visibility` | BUG-197 | 卡片渲染 row.error + 禁用 Open + 闭包短路；双语 key；`client.js` 重建 |
| `retired-entry-carrier-guard` | BUG-196 | guard 从手写清单改为 `git ls-files` 全树扫描 + 字典派生 label；spec Purpose / README 模块表修正；一个 MODIFIED one-entry requirement |

- 每张卡都有自己的 `prove-red` **RED → GREEN**；每个 change 经独立 subagent 评审后归档。
- 收口证据：`pnpm verify` **21 gates PASS**；`pnpm test` **182 files / 0 fail**；工作树干净；
  `openspec:index` 由归档工具重生成。
- **BUG-185** 仍 `需要人`：只读诊断在 65/121 个缓存会话上复现“`blank:true` 但有效目录是案件”，
  根因是 vendor `createInWorkspace` 只比 `summary.blank && summary.cwd`，不比 effective directory；
  卡内已附三选一备忘（上游 DSH / pack 改开 owner 会话 / 接受预期），等用户拍板。
- 残差（已记录、非阻塞）：卡片错误详情只在 `title`（键盘不可达）；`readRunSettings` 仅测试调用；
  census 对 `.test(` 的计数 quirk；`openspec/specs/` 的扫描只对 one-entry requirement 豁免。

## 第三轮结果（2026-11-22）

目标 8–10 个真实新缺陷；**实际 8 个（BUG-199..206），全部修复归档；0 个凑数**。执行的发现面与结果：

- **代码审计（containment/写/谓词）**：pack 附录、receipt、host owner、manual drift 四处裸读
  （199/200/201/204，一个读包含 cluster）；host/cockpit 的 run-bundle 谓词同名两义（202）；
  引导文件悬空 symlink 跟随写（203）。
- **真实 CLI / e2e 探针**：brief gate 把不可读 brief 说成 missing（206）；探针 KNOWN 指向
  已归档卡 + J17 断言反契约（205）。
- **J1–J18 真实 dev GUI + Chrome**：第二轮修复在页面上无回归；J12 的 BUG-185 由并行
  `case-view-transient` 修复；J17 的 KNOWN 成为 BUG-205。**J20–J26 新旅程未执行**（8 张卡达成
  下限后停止扩展），这是本轮明确未覆盖的面。
- **change**：`case-read-containment-residuals`、`run-bundle-predicate`、`run-set-bootstrap-write`、
  `brief-gate-unreadable`、`probe-known-guard`（5 个契约家族；计划估 2–3，实际按家族拆为 5）。
- **证据**：每卡 own `prove-red` RED→GREEN；每个 change 独立 subagent REVIEW PASS 后归档；
  `verify` 21 gates、`test` 182 files 全绿；`openspec:index` 已重生成。
- **残差**：`raw case read` 只扫 `lib`+`cockpit`；`isBizSimCase` 折叠被篡改 state；manual 的
  EACCES 仍归 missing；`cockpit/cases.mjs` 过滤 state-only 目录未测；`case-archive` 的
  `_audit.jsonl` append 仍可能跟随 symlink。

## 边界

- 本轮只做 **观察与登记**：发现缺陷写 `_backlog/bugs/`，不改产品、不改测试、不开 fix change。
- “端到端”按本仓证据分级理解：真实浏览器/真实 npm 包/真实 `bsim` 入口的 **controlled observation**，
  不是 `pnpm verify` 的确定性门禁；不把一次绿色旅程写成 release 证据。
- 不评估模型答案质量（L3/L4 与人类评审），只评估页面、路由、CLI、安装和回放的**行为一致性**。
