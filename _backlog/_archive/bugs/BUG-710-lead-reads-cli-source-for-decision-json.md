---
status: 已修
opened: 2026-12-09
severity: P2
fix: lead-reading-surface
family: none
review: agent
reviewed: 2026-12-09
reviewer: subagent:bug710-reviewer
review_note: backlog:prove-red BUG-710 RED then GREEN (final reverse patch over 909b624c, cfaedd71, 2093eb76). Independent read-only review (subagent bug710-reviewer): pass-with-fixes, no CRITICAL; M1 (template taught H2 options while H1 review_route is pending) and M2 (cause wording: the persona's general read rule existed and was ignored 59 times; the fix is a more specific restatement) fixed before archive; minors m1-m10 addressed. Mechanical checks on the settled tree: pnpm verify, pnpm test (282 files / 2665 cases), test:coverage + posttest, test:mutants baseline, typecheck, lint. Carrier proof only — whether a model obeys the boundary is uncollected (live n>=3); residue parked as T-034..T-036.
---

# BUG-710: Lead 靠 grep/sed 读自家 CLI 源码来学 DECISION.json 字段

## 症状

**契约（被违反的行）**

1. `openspec/specs/agent/orchestration/spec.md` · 需求 *The Lead reads and searches only the workspace, the attachment store, and human-given paths*：
   > The Lead persona SHALL confine `bash` searches and file reads to the project workspace, the host attachment store, and paths a human explicitly provides.
2. 同能力 · 需求 *Shipped carriers stay aligned with phase and gate contracts*：
   > every shipped gate template SHALL match the exact required headings its gate enforces
   
   与案件手册 `reference/PHASES.md` 开头三规则之一 `template = schema instance`。说明：前一条约束的是**已发布**的模板要与门禁一致，并不要求每条门禁都有模板；给 brief 补模板的依据是 PHASES 的这条规则与 `panel/verdict.template.json` 的既有做法。

**观察 vs 期望。** 一次真实 Lead 会话（dev home，社区咖啡 BP，`decision_review`，HEAD=`50b6e232`）里，Lead 有 **59 次**工具调用来读**已安装包自身的实现**——`$PACK/lib/bsim-cli.js`、`$PACK/scripts/bsim/commands/*.ts`、`$PACK/src/lib/*.ts`（`$PACK=$DSH_PROFILE_DIR/node_modules/dsh-bizsim-pack`，在案件目录之外）。期望：0 次；Lead 的读取留在案件内，一条门禁的字段契约从已发布的载体与门禁提示获得。

| 读的内容 | 调用序号 | 次数 |
|---|---|---|
| basis / sources 门禁（列、枚举、账本规则） | 1–11 | 11 |
| 研究计划命令与 `validatePlan` | 12–14 | 3 |
| 情景、派生指标、公式表、单位规则、calc | 15–22 | 8 |
| panel / PEV 门禁、chair 一致性 | 23–30 | 8 |
| 摘要覆盖范围 | 31–32 | 2 |
| advance 转移表、authorize、rerun | 33–39 | 7 |
| record 门禁、dispositions | 40–42 | 3 |
| **DECISION.json 校验器与枚举、D-* 登记、adoption guards、`brief --write`** | **43–51** | **9** |
| plan / candidate plan 门禁、占位符定义 | 52–59 | 8 |

本卡最初按「≥8 次、只为 DECISION.json」立卡；复核会话日志后，卡面所指的产物只占少数，其余是同一机制的其它实例（见 `## 根因` 的对照）。

**卡面产物（DECISION.json）的额外事实。** 只按 `synthesize` 技能与 `reference/OPERATIONS.md` 写得出的一份 `DECISION.json`，过 `brief` 门禁报 **27 条**字段级错误（见 `## 复现` B）——即合规路径是「写 → 跑门禁 → 照提示改」至少两三轮。仓库自己的模板↔门禁一致性套件（`tests/contracts/template-skill-gate-conformance.spec.ts`）把每份已发布模板实例化并跑真实门禁，唯独 `assessment/DECISION.json` 用的是测试里的手写样例 `tests/helpers/brief.ts`（`sampleBrief`），不是发布给模型的模板：`scaffold/templates/run/assessment/` 下只有 `ASSESSMENT.template.md`。

不在本卡、另记（不同契约）：这 59 次调用的工具描述是英文，而案件语言是中文（违反交付语言规则）——登记为触发条件 T-036。

## 复现

全新克隆即可，不依赖 `runtime/`。

**A. 载体层（确定性）**

1. `grep -n 'lib/\|src/\|scripts/' packages/bizsim-pack/scaffold/AGENTS.md` —— 案件手册（每个已绑定案件的每一回合都作为 workspace 指令注入）里没有任何一句把安装包自身代码划为读取边界；唯一命中是 `./bin/bsim` 解析器那行（执行，不是读取）。手册现有的读取规则只有 `Read only the files that skill names. Do not scan the tree.`（指案件树）。
2. `ls packages/bizsim-pack/scaffold/templates/run/assessment/` —— 只有 `ASSESSMENT.template.md`，没有 `DECISION.template.json`。

**B. 已发布的 CLI 入口（确定性）**

```sh
W=$(mktemp -d); printf 'Any business plan text.\n' > "$W/bp.md"
node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace "$W" --slug demo \
  --bp "$W/bp.md" --type decision_review --question "Open 10 stores now or pilot 3 first?"
# 把下面这份「只按 synthesize 技能与 OPERATIONS.md 写得出」的内容存成
# $W/runs/case-demo/assessment/DECISION.json，然后：
node packages/bizsim-pack/scripts/bsim/cli.mjs check "$W/runs/case-demo" --gate brief
```

```json
{
  "schema": "decision-brief/1",
  "call": { "recommendation": "conditional go", "confidence": "Medium" },
  "criteria": [ { "criterion": "payback" } ],
  "crux": [ { "claim": "240 cups/day" } ],
  "change": [ { "variable": "cups", "current": "240", "source": "BP" } ],
  "against": { "dissent": [ { "lens": "finance", "claim": "x", "what_would_resolve": "y" } ], "red_team": [ { "failure_mode": "a", "kill_criterion": "b" } ] },
  "gaps": [ { "gap": "rent", "route": "human_now" } ],
  "instrument": { "inputs": "BP", "analysis": "scenarios", "not_done": "none" },
  "ask": { "question": "adopt?" },
  "provenance": { "decisions_recorded": [] }
}
```

修复后（模板随 `init` 进入新案）：同一命令下，把 `assessment/DECISION.template.json` 的每个 `<...>` 换成它列出的第一个合法值、`<DEC-*>` 换成账本里的 DEC 号，即可通过字段校验。

2026-12-09 实测：`FAIL brief`，27 条字段级报错，载体一个字都没提的包括
`call.confidence_reason`、`call.owner`、`call.clock`、`call.reversibility`（`one_way|two_way`）、`call.review_date`、
`criteria.opposite_branch`、`crux[].status`（`verified|not_verified|rejected`）与 `.refs/.owner/.route/.falsifier`、
`change[].unit/.period/.effect/.effect_kind`（`delta|ending_cash|level|ratio|duration`）与 `.threshold`、
`gaps[].impact/.owner/.due/.critical/.route_kind`（`evidence|decision`）、
`instrument.panel.{nature,confidence,scale}`、`instrument.validation.{assessment,candidate,conditions[]}`、
`ask.options[]`（`label/consequence/protocol_option`，至少两项）、`provenance.as_of/source_iteration/source_basis_digest`。
门禁提示本身是完整的：每条点名字段，枚举列出全部合法值（`must be go|conditional_go|no_go|insufficient_evidence`）。
同一案件上，Lead 读完源码后写出的真实 `DECISION.json` → `PASS brief`（一次通过）。

**C. 活体观察（无法无密钥重放）。** 上表的 59 次读取来自 dev home 的会话日志（不入库）；其中 DECISION.json 的那部分已记入
`_backlog/_archive/research/2026-12-09-kickoff-roadmap-ux/2026-12-09-live-session-autopsy.md`。

## 根因

- **trigger**：Lead 要产出一份受门禁校验的产物，而载体只写了门禁规则的一部分（有意为之——`synthesize`/`OPERATIONS.md` 原文：*the `brief` gate … own the fields*，*The `brief` gate names a missing or placeholder field*）。
- **mechanism**：读取限定**其实早已存在**——常驻 persona 的 `搜索与读取只在工作区、附件库与人类显式给出的路径内` 正是上面被引用的契约句，而且每个回合都在。但它是面向「找材料」的一般规则，从没在技能把包路径交给 Lead 的地方被重申；案件手册的读取规则只说「技能点名的案件内文件」；技能交给 Lead 的包路径只用于**执行**（`node …/scripts/bsim/cli.mjs`、`./bin/bsim`）。59 次读取说明这条一般规则被忽略：当 Lead 想要一条门禁的完整规则时，实现源码是唯一一次就能读全的陈述，而没有任何更具体的规则说它不可读。修复因此是一句**更具体的重申**，不是补一条缺失的规则；它是否改变行为只能由活体 falsifier 回答（未采集），载体测试不是症状消失的证据。
- **载体完整性不能预测该行为（对照）**：① basis 技能的枚举自 BUG-691（`991f1a92`，早于本会话）起已完整，Lead 仍把 basis / sources 门禁读了 11 次；② 研究计划的必填字段当时在 `intake` 技能里逐项齐全（与 `validatePlan` 对得上），Lead 仍去读了 `src/lib/research.ts`。所以「给载体补字段」不是这条机制的修法；缺的是边界本身。DECISION.json 只是这条边界缺失时代价最不对称的一个产物：载体写了 9 个块和少数字段，门禁却用 27 条提示约束约 40 个字段/枚举，且它没有模板。
- **owner**：读取边界——`packages/bizsim-pack/scaffold/AGENTS.md`（案件手册的读取规则，由 `bsim init` 拷入每个案件并作为 workspace 指令注入）；卡面产物的样例实例——`scaffold/templates/run/assessment/`（缺 `DECISION.template.json`）。
- **boundary（必须不受影响）**：从包路径**执行** CLI（`start` 技能的 `cli.mjs`、案件内 `./bin/bsim`）照旧；读取案件内已随附的 `reference/*` 与 `*.template.*` 照旧；`brief` 门禁的规则与提示文字不改；Lead 常驻 patch 的字节预算（R-015）不破——persona 不动。
- **falsifier**：(1) 删掉手册里的读取边界句 → `tests/contracts/lead-reading-surface.spec.ts` 红；(2) 删掉 `DECISION.template.json`，或从模板里去掉任一无条件必填字段 / 把任一枚举清单改窄或换错来源（含检查点选项清单） → `tests/contracts/template-skill-gate-conformance.spec.ts` 中对应测试红。活体 falsifier（未采集）：修复后的手册下 n≥3 次运行仍读 `$PACK/lib`，则说明一句边界不够，回到根因。
- **禁区核对**（`pnpm openspec:rejected --domain agent`）：R-015——不改常驻 prompt，正文进案件手册与模板；R-018——不翻译结构化标题/ID，不手写影子清单（模板里的枚举清单由测试拿门禁自己的提示来比对）；R-014 / R-016——工具面与 ask 超时不动；R-017——不改检查点数量与顺序。

## 本该红的检查

P2。**space**：没有任何检查面覆盖「Lead 的读取面」——载体类套件断言的是载体对命令/门禁/字段*说了什么*，从不断言模型*可以在哪里读*。**visibility**：`probe:trajectory` 的 smell 集合里没有「读取落在案件/包源码之外」的探测器，这 59 次是人工翻日志才发现的。两者都需要新的测试/探针空间，登记为触发条件 T-034 / T-035，不并入本修复。模板那一半原本有检查面（`template-skill-gate-conformance`），只是从未覆盖 `DECISION.json`——本修复把它接上。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom (reads leave the case to learn a gate's rules), one contract (the Lead's reading surface; the carded artifact's schema instance)
- 同组: none（诊断时唯一在册的 bug 卡）
- 不并组: `assessment/DECISIONS.md` 登记规则的读取（同一边界失效；其列与规则已在 `synthesize` 技能写明并由一致性套件钉住——由手册规则覆盖，不加模板）；英文工具描述（不同契约：交付语言）→ 触发条件 T-036。其它只写了部分规则的产物（SCENARIOS、BASIS / `basis.json` / sources、研究计划等）由手册边界覆盖；要不要逐门禁补样例或解释面，由 T-034 按活体证据决定。

## 修好判据

- 永久回归: `tests/contracts/lead-reading-surface.spec.ts :: the case manual keeps the Lead's reads inside the case and the phase contract names the gate message as the field source`
- 永久回归: `tests/contracts/template-skill-gate-conformance.spec.ts :: the shipped DECISION template instantiates into a brief every run type accepts and its enum lists match the gate's own messages`
- 条件字段（`call.trigger`、`criteria.risk_posture`、`change[].reason` 等）不是无条件必填：去掉它们不触发「填满即过」断言，由同一测试里的条件探针证明模板的每条条件提示都对应真实门禁规则；检查点选项清单对 `DECISION_OPTIONS`。
- 必须保持绿色的 boundary：`tests/contracts/presets.spec.ts`（R-015 预算）、`tests/contracts/template-skill-gate-conformance.spec.ts` 首个测试与技能对齐测试（不改）、`tests/lib/run/on-demand.e2e.ts`（`init` 把模板拷进新案）、`tests/lib/gates/brief.e2e.ts`（门禁不变）、`tests/contracts/executive-language.spec.ts`、`tests/contracts/carrier-consistency.spec.ts`。

## 红绿证据

- 先红: 把下面的反向补丁（只含修复，不含测试）打在 HEAD 上，`pnpm exec vitest run --config vitest.config.ts --project node tests/contracts/lead-reading-surface.spec.ts tests/contracts/template-skill-gate-conformance.spec.ts` 3 条失败：`the manual must place the installed pack's code outside the reading surface`、`assessment/DECISION.template.json must ship: the brief gate has no schema instance for the Lead to copy`、`synthesize/SKILL.md must point the Lead at the shipped DECISION template`（修复之前在未改动的树上实测到同样三条）
- 后绿: 同一命令在当前树 4/4 通过（反向补丁覆盖全部三个修复提交：`909b624c`、`cfaedd71`、`2093eb76`；独立评审 pass-with-fixes，M1/M2 已在归档前修复）
- 变异: `pnpm backlog:prove-red BUG-710-lead-reads-cli-source-for-decision-json` -> RED 后 GREEN（2026-12-09 实测）（跑第一条永久回归）；第二条永久回归的反向红见上，另有单点变异：去掉模板的 `call.owner`、把 `recommendation` 的枚举清单改窄、删掉技能指针——各自红在对应断言

```diff

diff --git b/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md a/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
index e4af043a..0bb8ab51 100644
--- b/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
@@ -31,10 +31,8 @@ conclusion` citation must be a settled D-ID.
 For a v9+ case (`run_schema_version >= 9`), before the reviewed advance:
 
 1. Write `assessment/DECISION.json` with `call`, `criteria`, `crux`, `change`,
-   `against`, `gaps`, `instrument`, `ask`, and `provenance`. Start from
-   `assessment/DECISION.template.json`: replace every `<...>` (an enum
-   placeholder lists the allowed values); an unfilled copy fails the gate.
-   Name the row fields: `against.dissent[]` uses `lens` + `claim` + `what_would_resolve`
+   `against`, `gaps`, `instrument`, `ask`, and `provenance`. Name the row
+   fields: `against.dissent[]` uses `lens` + `claim` + `what_would_resolve`
    (or `resolved_by`); `against.red_team[]` uses `failure_mode` +
    `kill_criterion`; `change[]` uses `current` + `source` (or `reason`);
    `gaps[].route` omits repeating `route_kind:`. Decisions belong in
diff --git b/packages/bizsim-pack/scaffold/AGENTS.md a/packages/bizsim-pack/scaffold/AGENTS.md
index a82c5651..3947a272 100644
--- b/packages/bizsim-pack/scaffold/AGENTS.md
+++ a/packages/bizsim-pack/scaffold/AGENTS.md
@@ -6,7 +6,7 @@ files here are.
 ## Start here
 1. Read `CURRENT.md` — it is also injected as a workspace instruction.
 2. Load the entry skill it names with the `skill` tool; if it says `none`, stop.
-3. Read only what the skill names, not the pack's code. Do not scan the tree.
+3. Read only the files that skill names. Do not scan the tree.
 4. If lost, read `README.md` (case map) or `reference/PHASES.md` (contract).
 `CURRENT.md` is derived; `state.json` is machine state; the skill is the
 procedure. Do not infer the phase from the directory listing.
diff --git b/packages/bizsim-pack/scaffold/templates/run/assessment/DECISION.template.json a/packages/bizsim-pack/scaffold/templates/run/assessment/DECISION.template.json
deleted file mode 100644
index 645cbe97..00000000
--- b/packages/bizsim-pack/scaffold/templates/run/assessment/DECISION.template.json
+++ /dev/null
@@ -1,116 +0,0 @@
-{
-  "schema": "decision-brief/1",
-  "call": {
-    "recommendation": "<go|conditional_go|no_go|insufficient_evidence>",
-    "confidence": "<low|medium|high>",
-    "confidence_reason": "<one line: what bounds the confidence>",
-    "owner": "<who decides>",
-    "clock": "<decision deadline or trigger; required unless quick_review>",
-    "reversibility": "<one_way|two_way|not_declared; not_declared only for quick_review>",
-    "review_date": "<when to re-review; required for decision_review>",
-    "trigger": "<what reopens the question; required when recommendation is no_go>"
-  },
-  "criteria": {
-    "used": ["<criterion actually applied>"],
-    "risk_posture": "<named posture; needed when used is empty outside quick_review>",
-    "opposite_branch": "<the branch not taken, and why>"
-  },
-  "crux": [
-    {
-      "id": "<K1>",
-      "claim": "<one testable claim>",
-      "why": "<why it decides>",
-      "status": "<verified|not_verified|rejected>",
-      "refs": ["<B-* or evidence file; verified needs refs or formula_ref; decision_review needs refs or owner+route>"],
-      "formula_ref": "<optional: registered formula id>",
-      "falsifier": "<what observation would break it; stress_test needs one>",
-      "owner": "<who checks it>",
-      "route": "<how it gets checked>"
-    }
-  ],
-  "change": [
-    {
-      "variable": "<driver>",
-      "current": "<number or text>",
-      "unit": "<unit>",
-      "period": "<period>",
-      "effect": "<number>",
-      "effect_kind": "<delta|ending_cash|level|ratio|duration>",
-      "threshold": "<number or decision rule; needed outside quick_review>",
-      "verification_step": "<or how the row is verified>",
-      "not_computed": "<boolean>",
-      "reason": "<reason when not_computed is true>",
-      "source": "<B-* or SRC-*>"
-    }
-  ],
-  "against": {
-    "dissent": [
-      {
-        "lens": "<lens>",
-        "claim": "<the disagreement>",
-        "what_would_resolve": "<what evidence resolves it>"
-      }
-    ],
-    "red_team": [
-      {
-        "failure_mode": "<failure mode>",
-        "kill_criterion": "<the criterion that stops the plan>"
-      }
-    ]
-  },
-  "gaps": [
-    {
-      "gap": "<missing input>",
-      "critical": "<boolean>",
-      "impact": "<what it conditions>",
-      "owner": "<who closes it>",
-      "route": "<action; an evidence route never names the candidate decision>",
-      "route_kind": "<evidence|decision>",
-      "due": "<date>"
-    }
-  ],
-  "instrument": {
-    "inputs": "<what went in>",
-    "analysis": "<what was run>",
-    "panel": {
-      "nature": "<who reviewed>",
-      "confidence": "<number>",
-      "scale": "<scale>"
-    },
-    "validation": {
-      "assessment": "<PEV-A result, or not run>",
-      "candidate": "<PEV-C result, or not run>",
-      "conditions": [
-        {
-          "id": "<condition id>",
-          "severity": "<major|critical|minor>",
-          "status": "<satisfied|open>",
-          "text": "<the condition>"
-        }
-      ]
-    },
-    "not_done": "<what was not done>"
-  },
-  "ask": {
-    "question": "<the decision question>",
-    "options": [
-      {
-        "label": "<option>",
-        "consequence": "<what choosing it does>",
-        "protocol_option": "<finalize|candidates|stop; review_route options, the checkpoint pending when this brief is first written (candidates only for decision_review)>"
-      },
-      {
-        "label": "<option>",
-        "consequence": "<what choosing it does>",
-        "protocol_option": "<finalize|candidates|stop; review_route options, the checkpoint pending when this brief is first written (candidates only for decision_review)>"
-      }
-    ],
-    "recommended": "<label of one option; null for no recommendation>"
-  },
-  "provenance": {
-    "as_of": "<ISO instant; UTC with seconds, shaped YYYY-MM-DDTHH:MM:SSZ>",
-    "decisions_recorded": ["<DEC-*>"],
-    "source_iteration": "<integer>",
-    "source_basis_digest": "<64-hex or null>"
-  }
-}
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md a/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
index 50d3c0a6..1aeea03e 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
@@ -92,8 +92,7 @@ via final output/`subagent-settled` without `bash sleep` polling); Lead owns
 
 ## Decision brief (v9+)
 
-A v9+ case (`run_schema_version >= 9`) authors `assessment/DECISION.json` as the only brief; start
-from the shipped `assessment/DECISION.template.json`. The blocks are
+A v9+ case (`run_schema_version >= 9`) authors `assessment/DECISION.json` as the only brief. The blocks are
 `call`, `criteria`, `crux`, `change`, `against`, `gaps`, `instrument`, `ask`,
 and `provenance`; the `brief` gate and the `decision-brief` spec own the fields.
 Each rendered row names its fields: `against.dissent[]` uses `lens`, `claim`,
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md a/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
index 70f11e87..0b3486b0 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
@@ -3,9 +3,6 @@
 Three rules: **file as interface**, **content = done** (presence is necessary,
 not sufficient), **template = schema instance**. A gate may check presence; the
 Lead owns the content. A phase minimum here is a contract, not a green check.
-**The pack's code is not a reading surface**: `lib/`, `src/`, and `scripts/`
-implement the gates; skills and `*.template.*` files are the contract, and a
-gate's `check` message names what it rejects; follow it.
 
 | Phase | Entry skill | Read | Produce | Gate to next | Next |
 |---|---|---|---|---|---|

```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->

`packages/bizsim-pack/scaffold/AGENTS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `packages/bizsim-pack/scaffold/templates/run/assessment/DECISION.template.json`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `tests/contracts/lead-reading-surface.spec.ts`, `tests/contracts/template-skill-gate-conformance.spec.ts`, `tests/lib/run/on-demand.e2e.ts`；fix change `lead-reading-surface`。

扫过并有意留下的同类位置：`assessment/DECISIONS.md` 登记规则的读取——列与规则已在 `synthesize` 技能写明并由一致性套件钉住，由手册边界覆盖，不加模板；Lead persona 的限定句——预算下还余 77 B，不改是因为案件手册同样每回合在场、且更适合放这条针对案件的规则（根因见上：那条一般规则本就被忽略了）；trajectory smell 与英文工具描述——不同契约或需要新的检查空间，登记为触发条件 T-034～T-036；活体 n≥3（模型是否服从边界）未采集。
