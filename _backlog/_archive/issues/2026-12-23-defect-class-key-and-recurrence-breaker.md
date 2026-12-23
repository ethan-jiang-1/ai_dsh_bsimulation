---
status: 已结
opened: 2026-12-23
type: Task
review: agent
reviewed: 2026-12-23
reviewer: subagent:review-change-a
review_note: Reviewed by subagent:review-change-a APPROVED after 3 review rounds (commits e05f2950 82079e59 ab476f7b eeaa9c33). AC1: tests/checks/analyze/defect-class.test.ts + tests/checks/backlog/backlog-move.test.ts (wave-scoped/unregistered family and a ledger-contradicting round refused); AC2: probes/analyze/defect-class.ts + probes/analyze/defect-families.json (50 classes, 331 bugs, 243 archived cards, 29 classes span 2+ dates; probe:defect-class --card BUG-910); AC3: tools/backlog/defect-class.ts classGateErrors wired into backlog:move and the openspec gate (round 3 local patch refused, escalation asset must exist); AC4: pnpm verify PASS 30 gates (1 pre-existing archive-capacity warning blocks --strict-warnings), pnpm test:spec 1830 pass, pnpm test:docs 150 pass, pnpm test:checks 945/947 (2 pre-existing failures), pnpm openspec:check, lint, typecheck PASS.
---

# Issue: 缺陷类稳定键与复发熔断：让「同一类第 N 次漏网」可见并强制升格

> 来源研究：[recurring-bug-prevention](../../research/2026-12-23-recurring-bug-prevention/README.md)（根因 R1/R2；实测：[2026-12-23-ledger-evidence.md](../../research/2026-12-23-recurring-bug-prevention/2026-12-23-ledger-evidence.md)）

## 问题与期望结果

### 问题

1. **缺陷类没有稳定标识，跨波次复发在结构上不可见。** 在盘 243 张卡（BUG-878..1129）里，44 个
   `family` 值有 42 个带 `round<N>-` 前缀（覆盖 201 张）；**没有任何具名 family 跨两个日期**；
   「复发」一词在 243 张卡里出现 **0** 次；103 张卡的永久回归落在 16 个 `roundN-` 命名的测试文件里。
   因此「同一机制第 N 次漏网」既不能统计，也不能被门禁拦。
2. **跨日期同机制真实存在，只是被命名切碎。** shell 守卫 `BUG-910`（12-21，
   `round3-shell-guard-bash-semantics`）与 `BUG-981`（12-23，`round6-shell-guard-parsegap`）根因同为
   「手写 tokenizer 与真 bash 不一致」；PDF 解析 `BUG-928`（12-21，`round3-untrusted-parser-bounds`）与
   `BUG-1016`（12-23，`round6-pdf-parser-bounds`）根因同为「未闭合结构导致正则回溯至末尾」；
   `case-truth-hardening` 43 张被切成 round2(14) + round3(29) 两个 family。
3. **复发机制不是「没加回归」，而是上一轮回归的输入空间太窄。** 约 50/243 张卡的 `## 本该红的检查`
   明说既有回归太窄（如 `BUG-994`：「现有 `writeTransaction` 测试均为互不相同的目标路径，未覆盖
   别名/重复目标的 `append: true`」）。
4. **「同族 ≥2 次必须升格」早已提出、从未落地。** 12-14 研究写明「同族 ≥2 次复发强升格……禁止只追加
   第 2 条字面 `.spec.ts`」（`single-agent-harness-borrowing.md:144-148`）；`defect-family-loop` 落地当天
   即 100% `family: none`（`post-ux-escape-autopsy.md:78`）。

### 期望结果

1. 缺陷类有**与波次无关的稳定键**，且只读聚合器能回答「该类已修几次、跨几个日期、上一轮永久回归
   文件是哪个」。
2. 开卡与归档两个消费点各有一道**必答判定题**：这是该类第几次？若 ≥2，本轮删掉了哪份事实副本 /
   升格成什么类级资产（输入空间矩阵、故障矩阵、PBT、差分 oracle、变异体）？第 3 次局部补丁不通过。
3. 历史映射走 R-050 指定的正本 `probes/analyze/defect-families.json`，**不改写冻结归档卡**。
4. 升格判定题在至少一个真实跨日期类上被演练过（shell parsegap 或 case truth），不是空转字段。

## 当前情况

- `_backlog/bugs/` 当前为空（活卡 0 张）；243 张卡全在 `_backlog/_archive/bugs/`，按 R-050 冻结。
- `tools/backlog/move.ts:286-289` 已要求 cluster 卡在 `修就绪` 填非 `none` 的 family；但 `## 修复编组`
  **不在** `checks/gates/openspec.ts:1785-1787` 的必需节列表里，solo 卡完全不受约束。
- `probes/analyze/defect-families.json`：23 个 family、`bugs` 映射 88 条，scope 自述停在 BUG-424 +
  Round 1/3；而 `escape-stats.byFamily` 已出现 64 个键——注册表与台账脱节。
- `probes/analyze/escape-rate.ts:5-9` 自述是 `show` 不是门禁；`docs/engineering/dev-loop.md:161-164`
  把「每波结束登记新 family」写成文字职责，无机械消费。

## 未决问题

已由本轮自行判定（依据见 `## 方案与取舍`）；只剩一条留作后续：

1. **破壁验收（干净会话、只报不改、每条 finding 必须附可复现失败命令与真实输出、
   `no verified findings` 合法）不并入本卡**：它与活跃研究 `batch-bug-fix-velocity`（实现 25% /
   收尾 75%）的收尾预算直接冲突。本卡只落机械熔断；破壁验收是否作为熔断类的第二档评审，留给
   提速机制落地后再谈。

## 下一步

1. 落地顺序：本卡是
   [2026-12-23-rule-enforcer-column-and-subtraction](2026-12-23-rule-enforcer-column-and-subtraction.md)
   的前置——没有稳定键，「无强制器的规则再次翻车必须升维」就判不出复发。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/repo.md`（R-049 变更拆分、R-050 冻结归档与
> `defect-families.json`、R-057 不硬编码数组）、`openspec/triggers.md`（T-028 弃用清扫）、
> `CHARTER.md` §3 / §7、`openspec/methods/bug-fix.md`。

1. **「把 201 张归档卡的 `roundN-` 前缀重写」这条路线已被禁区否决**：R-050 明文拒绝
   「injecting `family:` into archived bug cards」，并指名 `probes/analyze/defect-families.json`
   作为历史家族的正本。因此迁移范围只剩「从今往后 + `defect-families.json` 回填」。
2. **不新增台账、不新增第 33 道门禁**：`GATE_LIST <= 32` 已冻结
   （`tests/checks/verify/local-gates.test.ts:132`），12-05 与 12-14 两份研究都判「再加元门禁 /
   流程字段负 ROI」。机制形态是**既有消费点上的必答判定题**（`backlog:new` / `backlog:move` /
   归档校验），不是新表。
3. **不把 `probe:escape-rate` 升成门禁**：12-02 已判「把探针升成 gate」是反模式；聚合器保持 `show`，
   变的是消费点。
4. **回归文件按规则归并（可选）**：103 张卡的永久回归落在 16 个 `roundN-` 文件里，是同一问题的第二个
   面。是否一并归并取决于是否愿意动测试文件名（会牵动 `prove-red` 的永久回归指针与 `docs-links`）。
5. **稳定键的取值来源 = 已登记的机制 slug**（判定 1）：`family` 必须是
   `probes/analyze/defect-families.json` `families` 里已登记的机制名；新机制就新登记一行
   （label/owner/asset/status 必须真实，占位即红）。不要求从 `共同契约` 自动派生——那无法机械判定，
   交给 review。
6. **熔断由门禁机械判**（判定 2）：轮次 = 该类跨了多少个不同 `opened` 日期（同一波开十张卡是一轮，
   不是十次复发）；卡上声明的 `第几轮` 必须与台账一致，不一致即红。理由：自报轮次正是 12-05 记录的
   「软约束 24 小时退化」根源；人工只判「升格成什么」。
7. **「降级自证」不并入本卡**（判定 4）：它需要与 `L0–L4` 验收面错开的词汇（`docs/glossary.md` +
   `checks/terms.ts`），且答案分布可能无分辨力（若 90% 是同一句话就应当撤掉）。留给后续。
8. **历史回填全量做**（判定 5）：把在盘 243 张卡的类映射写进 `defect-families.json` 的 `bugs`
   （R-050 允许并指名），归档卡正文一行不改。回填后 37 个类里有 29 个跨 ≥2 个日期——这正是稳定键
   让复发可见的证据。
9. **`调查中` 允许 `family: none`**：类在诊断前未知；`修就绪` 起才强制。消费点是
   `修就绪`（ready）与 `已落修`/`已修`（landing/archive）两道，而不是开卡——开卡时还没有根因。

## 验收标准

- `AC1`: `tools/backlog/*` 与 bug 卡模板使 family 键与波次无关；`tools/backlog/move.ts` 在
  `修就绪`/`已落修` 拒绝带 `round<N>-` 前缀或波次词的新 family 值，配先红单测
  （`tests/checks/backlog/`）。
- `AC2`: `probes/analyze/` 内的只读聚合器（保持 `show`）对给定 slug 输出「已修次数、跨日期集合、
  上一轮永久回归文件」，并对至少一个真实跨日期类（shell parsegap 或 case truth）给出 ≥2 的计数；
  `defect-families.json` 的 `bugs` 映射覆盖在盘 243 张卡且不改归档卡正文。
- `AC3`: `修就绪` 与 `已落修`/`已修` 两个消费点各有一道必答判定题（第几轮 + 升格什么 / 为什么仍可
  局部补丁），声明的轮次必须与台账一致；对「第 3 轮局部补丁」给出可复现的红（先红单测 + 一次真实
  演练记录）。
- `AC4`: `pnpm verify --strict-warnings`、`pnpm test:checks`、`pnpm openspec:check` 全绿；零
  `packages/bizsim-pack/src/` 与 `vendor/dsh/` 改动；`CHARTER.md` / `AGENTS.md` 行数预算不上升。

## Change map

- change_count: 1
- changes: defect-class-recurrence-breaker
- why_this_many: 本卡只碰 backlog 工具、bug 卡模板、`probes/analyze/` 与
  `openspec/methods/bug-fix.md`，是一个可独立验证的治理单元，落在 1 个 `skip_specs: true` 变更里
- not_split_because: 稳定键、聚合器与判定题必须同一次落地，否则键改了也没有消费点
- landing_order: 1/3

## 落地关联

- change: `defect-class-recurrence-breaker` (archived 2026-12-23)
