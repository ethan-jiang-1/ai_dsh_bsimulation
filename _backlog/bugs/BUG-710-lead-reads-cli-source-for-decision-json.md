---
status: 修就绪
opened: 2026-12-09
severity: P2
fix: lead-reading-surface
family: none
---

# BUG-710: Lead 靠 grep/sed 读自家 CLI 源码来学 DECISION.json 字段

## 症状

**契约（被违反的行）**

1. `openspec/specs/agent/orchestration/spec.md` · 需求 *The Lead reads and searches only the workspace, the attachment store, and human-given paths*：
   > The Lead persona SHALL confine `bash` searches and file reads to the project workspace, the host attachment store, and paths a human explicitly provides.
2. 同能力 · 需求 *Shipped carriers stay aligned with phase and gate contracts*：
   > every shipped gate template SHALL match the exact required headings its gate enforces
   
   与案件手册 `reference/PHASES.md` 开头三规则之一 `template = schema instance`。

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

不在本卡、另记（不同契约）：这 59 次调用的工具描述是英文，而案件语言是中文（违反交付语言规则）。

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
# 写 $W/runs/case-demo/assessment/DECISION.json：只用 synthesize 技能与 OPERATIONS.md
# 点名的九个块及其列出的少数字段，其余填自然值
node packages/bizsim-pack/scripts/bsim/cli.mjs check "$W/runs/case-demo" --gate brief
```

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
- **mechanism**：没有任何已发布载体把**安装包自身的实现**放到 Lead 的读取面之外。案件手册把读取限定在「技能点名的案件内文件」；persona 的限定句（`搜索与读取只在工作区、附件库与人类显式给出的路径内`）语境是找材料；技能交给 Lead 的包路径只用于**执行**（`node …/scripts/bsim/cli.mjs`、`./bin/bsim`）。于是当 Lead 想要一条门禁的完整规则时，实现源码是唯一一次就能读全的陈述，而没有任何规则说它不可读。
- **载体完整性不能预测该行为（对照）**：① basis 技能的枚举自 BUG-691（`991f1a92`，早于本会话）起已完整，Lead 仍把 basis / sources 门禁读了 11 次；② 研究计划的必填字段当时在 `intake` 技能里逐项齐全（与 `validatePlan` 对得上），Lead 仍去读了 `src/lib/research.ts`。所以「给载体补字段」不是这条机制的修法；缺的是边界本身。DECISION.json 只是这条边界缺失时代价最不对称的一个产物：载体写了 9 个块和少数字段，门禁却用 27 条提示约束约 40 个字段/枚举，且它没有模板。
- **owner**：读取边界——`packages/bizsim-pack/scaffold/AGENTS.md`（案件手册的读取规则，由 `bsim init` 拷入每个案件并作为 workspace 指令注入）；卡面产物的样例实例——`scaffold/templates/run/assessment/`（缺 `DECISION.template.json`）。
- **boundary（必须不受影响）**：从包路径**执行** CLI（`start` 技能的 `cli.mjs`、案件内 `./bin/bsim`）照旧；读取案件内已随附的 `reference/*` 与 `*.template.*` 照旧；`brief` 门禁的规则与提示文字不改；Lead 常驻 patch 的字节预算（R-015）不破——persona 不动。
- **falsifier**：(1) 删掉手册里的读取边界句 → `tests/contracts/lead-reading-surface.spec.ts` 红；(2) 删掉 `DECISION.template.json`，或从模板里去掉任一受校验字段/把某个枚举清单改窄 → `tests/contracts/template-skill-gate-conformance.spec.ts` 中对应测试红。活体 falsifier（未采集）：修复后的手册下 n≥3 次运行仍读 `$PACK/lib`，则说明一句边界不够，回到根因。
- **禁区核对**（`pnpm openspec:rejected --domain agent`）：R-015——不改常驻 prompt，正文进案件手册与模板；R-018——不翻译结构化标题/ID，不手写影子清单（模板里的枚举清单由测试拿门禁自己的提示来比对）；R-014 / R-016——工具面与 ask 超时不动；R-017——不改检查点数量与顺序。

## 本该红的检查

P2。**space**：没有任何检查面覆盖「Lead 的读取面」——载体类套件断言的是载体对命令/门禁/字段*说了什么*，从不断言模型*可以在哪里读*。**visibility**：`probe:trajectory` 的 smell 集合里没有「读取落在案件/包源码之外」的探测器，这 59 次是人工翻日志才发现的。两者都需要新的测试/探针空间，按方法另开 issue，不并入本修复。模板那一半原本有检查面（`template-skill-gate-conformance`），只是从未覆盖 `DECISION.json`——本修复把它接上。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom (reads leave the case to learn a gate's rules), one contract (the Lead's reading surface; the carded artifact's schema instance)
- 同组: none（诊断时唯一在册的 bug 卡）
- 不并组: `assessment/DECISIONS.md` 登记规则的读取（同一边界失效；其列与规则已在 `synthesize` 技能写明并由一致性套件钉住——由手册规则覆盖，不加模板）；英文工具描述（不同契约：交付语言）→ 另开 issue。

## 修好判据

- 永久回归: `tests/contracts/lead-reading-surface.spec.ts :: the case manual keeps the Lead's reads inside the case and the phase contract names the gate message as the field source`
- 永久回归: `tests/contracts/template-skill-gate-conformance.spec.ts :: the shipped DECISION template instantiates into a brief every run type accepts and its enum lists match the gate's own messages`
- 必须保持绿色的 boundary：`tests/contracts/presets.spec.ts`（R-015 预算）、`tests/contracts/template-skill-gate-conformance.spec.ts` 首个测试与技能对齐测试（不改）、`tests/lib/run/on-demand.e2e.ts`（`init` 把模板拷进新案）、`tests/lib/gates/brief.e2e.ts`（门禁不变）、`tests/contracts/executive-language.spec.ts`、`tests/contracts/carrier-consistency.spec.ts`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
