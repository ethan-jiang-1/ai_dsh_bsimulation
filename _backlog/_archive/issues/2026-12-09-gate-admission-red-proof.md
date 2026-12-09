---
status: 已结
opened: 2026-12-09
type: Task
review: agent
reviewed: 2026-12-09
reviewer: subagent:gate-reviewer
review_note: 随 gate-ledger-self-proof 落地并归档；AC 坐标见卡内 ## 落地关联；独立复核 subagent:gate-reviewer 判 PASS-WITH-NOTES（四条发现已修）
---

# Issue: Make gate admission carry its own red proof

## 问题与期望结果

CHARTER §3 写得很硬："一个门禁必须能在它声称的形状上变红……一个从未抓住违规的门是装饰品"，Detector 一行点名
"每门一条负测试"。但这条纪律**没有机械落点**：

- `checks/test/suite-census.json` 只防"删套件 / 改用例数"，不防"加门禁不带红测"；
- `checks/gates/doc-maps.ts` 只要求 `checks/README.md` 点名每个门禁的名字；
- 于是注册一个新门禁的全部机械成本，是在 README 里加一个词。

今天 31 门每门都有负测试，靠的是人守。人的注意力是稀缺资源，而门禁数量只会增长。

期望结果：`GATE_LIST` 里每辩证都有且只有一条"红证"指针，指针不解析即红；新门禁无法在无红证的情况下
进树。这样"准入六问"里最难机械化的三问（防什么坏行为 / 裁判是否独立 / Agent 会怎么绕）至少在形状上
被逼着回答。

## 当前情况

- 注册表：`checks/gates/index.ts` 的 `GATE_LIST`，31 个 `[name, fn]` 二元组。
- 已有棘轮：`suite-census`（277 套件 / 2918 用例）、`spec-trace`（157 行需求→证明，`seamProofErrors`
  要求 proof 落在 public seam 上）、`baseline-guard`（账本不可放宽，但见 BUG-709：未接线）。
- 缺口：门禁 ↔ 红证 之间没有账。CHARTER §3 靠自觉，`doc-maps` 只见名字。

## 未决问题

1. **形状**：给 `GATE_LIST` 的二元组加第三字段 `redProof`（改 31 处 + 类型），还是单独一份数据账本
   （门禁名 → `path :: title`）由一条 policy test 读？后者与我们"豁免/证据数据化"的整体路数一致，且不动
   注册表签名。
2. **强度**：只断言"这个 test title 存在"，还是进一步要求"把门禁实现改坏，这条 test 必须红"？后者等于把
   变异测试扩展到 31 门（成本从 396s 涨到不可接受），只适合挑 5–8 门做样本。
3. **与 R-057 的边界**：R-057 禁止"在对抗测试里硬编码命令/门禁数组"。一份手写账本在形式上就是一张清单；
   允许它的前提是**双向校验**（缺一项红、多一项红），与 `censusErrors` 同构。

## 下一步

1. 定案未决 1–3（建议：数据账本 + 只校验存在性 + 双向校验）；
2. 随 `gate-ledger-self-proof` 落地（0 change，carried_by）；
3. 落地时一次性补齐 31 门的现有红证，避免出现"新规则只对新门禁生效"的双轨。

## 方案与取舍

先查禁区与挂起条件：

- `openspec/rejected/repo.md` **R-018**（在 carrier-consistency 测试里手写影子命令/门禁允许清单）——**部分命中**。
  本卡只有做成"手写清单"才违规；因此方案必须满足：账本只存**证明指针**（不复制门禁的可执行内容或谓词），
  且测试双向校验键集，与 `GATE_LIST` 严格相等。
- `openspec/rejected/repo.md` **R-052**（用内部 helper 套件证明 public 契约）——**同向**：红证必须落在
  public seam（`runAllGates` / CLI / 门禁入口），不能指 `*Problems(...)` 这种纯谓词。这条同时解释了
  BUG-709 为什么至今没被发现：它被证明的正是纯谓词。
- `openspec/rejected/repo.md` **R-057**（硬编码门禁数组）——**命中风险**，由"从 `GATE_LIST` 自动枚举 + 双向校验"
  化解，不引入第二份门禁名清单。
- `openspec/triggers.md`：无相关挂起项。

取舍：**不做 31 门变异**。变异测试的既有基线是 61 个代表性缺陷、396s；把它扩到"每门一个变异"会让
push 的成本翻倍以上，而收益（证明每条红证真的会红）有 80% 已被"指针必须落在 public seam 的精确 title 上"
拿到。剩余 20% 留给季度抽查（可挂到 T-028 的巡检节奏里，不新增门禁）。

## 验收标准

- AC1: 存在一份"门禁 → 红证"账本，键集与 `GATE_LIST` 双向相等：缺一侧红（少登一门）、多一侧红（孤儿条目）。
- AC2: 每个指针 `path :: title` 必须解析：文件存在，且该 title **精确匹配**一个 test（子串不算、注释里的
  不算），与 `spec-trace` 的判定强度一致。
- AC3: 反向自证：删掉账本里任一条目 → 红；把某个 title 改成不存在的文字 → 红。
- AC4: 落地时 31 门全部登记完毕，不留"待补"占位（占位必须是红的，不能是 TODO）。
- AC5: 新增门禁的引导：注册后若不登记，`pnpm test:checks` 的失败信息要同时指出"缺红证"与"缺 census 条目"，
  两条命令互相指名，避免作者在两个坑之间来回。

## Change map

- change_count: 0
- changes: none
- carried_by: gate-ledger-self-proof
- why_this_many: 与 [BUG-709](../bugs/BUG-709-baseline-guard-never-compares-against-base.md) 同一家族
  ——"门禁必须能证明自己会红"。BUG-709 证明的是账本，本卡证明的是门禁本身；两者共用一份
  `checks/test/*` 的 policy 面与同一次 review。
- not_split_because: 本卡只加一份账本 + 一条 policy test，和接线共用同一个 owner（`checks/`）与同一个 seam。
- landing_order: 随 `gate-ledger-self-proof`，排在最后（它给前三项提供"以后不会再退化"的形状保证）。

## 落地关联

- change: `gate-ledger-self-proof` (archived 2026-12-09)
- AC1: `checks/quality/gate-red-proofs.json` + `tests/checks/gates/gate-red-proofs.test.ts` :: the ledger covers the registry in both directions
- AC2: `tests/checks/gates/gate-red-proofs.test.ts` :: a pointer that names no declared title fails, and a substring is not proof
- AC3: `tests/checks/gates/gate-red-proofs.test.ts` :: a gate without a red proof fails, and an orphan row fails；另两条负测覆盖孤儿行与共用红证
- AC4: 31/31 门全部登记，无占位
- AC5: 失败信息同时点名 `pnpm test:census` 与红证登记两处
