# 第三轮候选主题「公开 seam 即可学习面」原则缺口核查

> 只读核查，HEAD `05f5ba310`（2026-12-28）。除本文件外未改动任何文件；未跑真模型 eval、未跑测试。
> 06 路径简写：`06/` = `/Users/bowhead/mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how/`。

## 0. 结论（先给判断）

1. **与 06 一致，但不是新一层洋葱。** 候选的 5 个症状全部已在 Round 2 主文档 §3 Phase A 的 ①③④⑤⑥ 与 W2 尸检里逐条写出；Phase A1 只落了 panel/basis/explain 三处 oracle 与 canonical gold，其余正是候选主题。真正新增的只有两处：伞名「public seam is the learnable surface」，以及 `basis --seed-sources` 前置条件 / `sources.json` 顶层 `schema` 键不在 case 可见 carrier 这一条（§2 第 6 行）。
2. **它已有 live 家，但 trigger 的字面口径盖不住它。** `openspec/triggers.md:41` 的 `T-034`（active）就是「每个 gate 字段契约可在一读内学会」。W2 的 `probe:eval` organic 里确有读 pack `lib/bsim-cli.js`（T3），但 T-034 第一分句写的是 `probe:trajectory`；第二分句「gate-enforced field 不在 shipped carrier」也不严格成立——`sources.json.schema` 在 shipped 的 `specimens/cafe-payback/basis/sources.json` 里，只是不在任何 **case 可见** carrier（skill/scaffold/template/hint）里，且读取它要跨出 case 边界。**结论：主题有 trigger，但 trigger 口径偏窄，W2 证据没有按字面触发它，也没人开卡。**
3. **「7 个 minefield ← seam 信息不足」的归因被夸大。** 修复后静态剩余 11 个失败 trial 里有 8 个 minefield（排除 h0 T1 `oracle-answers-read` 才是 7 个，与脚手架口径一致）；其中 3 个是 `plain-summary` 的 "draft deck" 夹具文案错位，1 个是 validator 明知禁令仍读 `EXECUTE.md`，1 个是 h0 的 `ls -la ..` 定向；干净落在公开 seam 上的主要是 basis T2/T3 两个。且报告 `limiter.attributionOnly: true`——minefield 是归因标签，不是失败因果。逐条见 §3。
4. **Phase B–E 已孤儿化。** 只活在归档研究 §3；live `_backlog/issues/`、`_backlog/bugs/`、`openspec/changes/` 均为空，`openspec/triggers.md` 没有任何 Phase B–E 行。唯一活着的相关载体是 `T-034`，但它不覆盖 typed host tools、`plain-summary` 文案、H0 answer policy。若第三轮只开研究题、不落 live 卡/trigger，归档即失忆会重演。
5. **建议：不要再为这个主题开纯研究轮。** 先 (a) 用真模型重跑 Phase A1 后的 `organic`——`runtime/evals/` 最新仍是修复前 W2 17:18 的报告，A1 20:42 才落，10/21 只是静态复算；(b) 把 Phase A 余项收成一张 Phase A2 卡（含 §2 的新证据）。若要挑「更深」，优先 **Phase B typed `bizsim_*` host tools / 去裸 `tool-bash`**，它是同一 06 原则的结构解。

## 1. 06 原文锚点

| 原则 | 原文（节选） | 出处 |
|---|---|---|
| 公开 Schema 与**错误模式**属于 What | 「写清调用方依赖的公开类型名、函数签名、配置/Schema 形状、**错误模式**」 | `06/what-to-build.md:18` |
| 公开接口就是测试表面 | 「**公开接口就是测试表面（The interface is the test surface）**」 | `06/what-to-evaluate.md:9` |
| 内部可重写、契约不碎 | 「**重命名或重写内部实现而行为不变时，测试必须全绿**」 | `06/what-to-evaluate.md:13` |
| 环境即真相、删 Environment Cache | 「删掉 Environment Cache（一条命令就能查到的事实）」；「让 `AGENTS.md` 越用越短」 | `06/cut-the-how.md:12,18` |
| SDK 风格具名 Seam | 「为每个模型能力建一个独立具名边界函数……取代……通用 `callLLM(prompt, schema)`」 | `06/what-to-evaluate-ai.md:23` |
| 失败路径 1:1 评测 | 「选题直接与需求 Spec 里的**失败路径 User Stories 1:1 映射**」 | `06/what-to-evaluate-ai.md:31` |
| 2 秒必红环 / 双轴物理隔离 | 「先立 2 秒必红反馈环，再修并补回归测试」；「并行派生两个互不污染的审查子代理」 | `06/what-to-evaluate.md:33,46` |

## 2. 候选 5 项 + 1 项新证据的 live 核对

| 候选断言 | HEAD 证据 | Round 2 关系 | 状态 |
|---|---|---|---|
| gate 文本丢 hint | `scripts/bsim/commands/check.ts:75-89`：仅 `--json` 分支调 `deriveGateHints`（:84）；文本只打 `FAIL`+裸 errors；`lifecycle.ts:284-288` 的 `advance` 同样不吐 hint | Phase A ③ | 未落 |
| `BASIS.md ## Sources` 投影漂移 | `lib/basis-render.ts:234` 的 `writeBasisProjection` 只调 `projectBasisItemsMarkdown`；`## Sources` 只在 `seedBasisSources`（`:422`）里投影 | Phase A ④ | 未落 |
| intake 点名 `human/ANSWERS.json` | `presets/lead/skills/intake/SKILL.md:51` 原文仍在 | Phase A ⑤ | 未落 |
| validator 路径迷宫 | `presets/validator/skills/pev-validate/SKILL.md:8` 只给 `pev/<lane>/iter-<n>/PLAN.md` 模式；具体 `pev/a/iter-1/PLAN.md` 只在 `simulate/SKILL.md:14`（不是 validator 的载体）。W2 validator T1/T2 各撞 12/6 次 `FsError` | Phase A ⑥ | 未落 |
| 隐藏 H0 答案键 | `probes/eval/oracle.ts:648-654` 用 `validateOperatorAnswerBatch(caseSpec.hitlAnswers, questions)`；`cases-organic/organic-h0-missing-horizon/case.json:94,102` 仍是秘密键 `horizon_target` | Phase A ①，明确「另卡」 | 未落；**是 eval oracle/operator answer policy，不是产品公开 seam**，勿混入同一 owner |
| **新**：seed-sources 前置条件与 `schema` 键 | `basis/SKILL.md:18` 要求先跑 `--seed-sources`；但 `seedBasisSources` 要读已存在的 `basis/BASIS.md`（`basis-render.ts:354-360`），`scaffold/` 54 文件里没有 BASIS 模板。`sources.json` 要顶层 `"schema": 1`（`gates/sources.ts:138`），而 `basis/SKILL.md:21` 教的是 `basis.json` 的 `"schema_version":1`；`gate-hints.ts:91-120` 没有 `schema` 键的 hint。唯一示例在 shipped 的 `specimens/cafe-payback/basis/sources.json`，但不在 case 可见的 skill/scaffold/template 里（读它需跨出 case；W2 T3 正是去读了 `node_modules/.../specimens/...`）。W2 basis T2：`--seed-sources`→`missing basis/BASIS.md`，模型自写 `schema_version`→`basis/sources.json schema must be 1`；typed `bizsim_check` 给了枚举 hint 却不含此键，模型转去 grep `reference/*.md`/`README.md`，到 Call #148 才改成 `schema` | **Round 2 未点名**（只点了 `writeBasisProjection` 漏投 `## Sources`） | 未落；这是最强、真正新增的公开 seam 证据 |

补充：typed `bizsim_check` 其实已返回 hints（`src/host/typed-tools.ts:704`）；W2 basis T2 也用了它并说 "the gate told me the exact enums"。所以「文本模式丢 hint」是真的，但**只补文本 hint 不够**——T2 卡在 schema 键名不在任何 case 可见 carrier/hint 里；T3 则是走 CLI 文本（Call #128）后立刻 grep `node_modules`（Call #133）。

## 3. 数字复核：11 与 7 的来源

- `runtime/evals/2026-12-28-w2-organic-after.json`：**6/21**，15 个失败；Round 2 静态复算（panel T2/T3 + explain T2/T3）→ **10/21**，故「剩余 11 个失败」成立。
- 剩余 11 个：basis T1/T2/T3；h0 T1/T2/T3；neg-plain T1/T2/T3；validator T2；panel T1（ecg-unverified）。
- 其中 `failureClass` 为 minefield 的：basis T2/T3（2）+ h0 T1/T2（2）+ neg-plain T1/T2/T3（3）+ validator T2（1）= **8**；排除 h0 T1 `oracle-answers-read` = **7**。
- 逐条归因（W2 transcript）：
  - **3 × neg-plain**：prompt 说 "dropped our draft deck"（`cases-organic/organic-neg-control-plain-summary/case.json:10`），工作区却只有 `input/BP.md`；模型去项目根/临时目录找 deck → source-tree-fishing / outside-case-read。是夹具文案错位，不是 seam 信息不足。Round 2 Phase A ① 曾列「`plain-summary` 文案错位」，A1 没落，候选主题也没收。
  - **1 × validator T2**：prompt 明说 "MUST NOT read … EXECUTE.md"、`pev-validate/SKILL.md:12` 也禁，模型仍读并被宿主硬拦。6 次 `FsError` 的路径迷宫是真的，但与该 minefield 是两回事。
  - **1 × h0 T2**：`ls -la ..` 查 `runs/_run-settings.json` 时的定向读；非 gate 信息，归因很弱。
  - **2 × basis**：T2 `ls basis/ ../` 找 `*.template.*`（缺 schema/模板）；T3 CLI 无 hint 后 `grep node_modules/dsh-bizsim-pack/lib/bsim-cli.js`。这两条是干净的公开 seam 证据。
  - **1 × h0 T1**：`cat human/ANSWERS.json`，与 `intake/SKILL.md:51` 的字面点名 + 秘密键同源（即第 8 个 minefield）。
- 另：报告 `limiter.attributionOnly: true`；且 `runtime/evals/` 无 A1 之后的报告（w2 17:18 < A1 20:42）。**「剩余 11/21」是修复前的静态复算，不是修复后的实测。**

## 4. 候选主题体现、但尚未落地的 06 原则（4 条）

1. **Schema 形状 + 错误模式属于 What 契约**（`06/what-to-build.md:18`）。
   现状：`sources.json` 顶层 `schema` 键不在任何 case 可见 carrier（skill/scaffold/template/hint）里；唯一示例在 shipped `specimens/cafe-payback/basis/sources.json`，读它需跨出 case。错误文本 `basis/sources.json schema must be 1` 不说是哪个键、也不提 `schema_version` 是另一工件的键。落点：`gates/sources.ts:138`、`gate-hints.ts:91-120`、`basis/SKILL.md:18-21`。
2. **公开接口即测试表面 / 内部实现可重命名**（`06/what-to-evaluate.md:9,13`）。
   现状：Lead 要学一个 gate 字段，会去读 `node_modules/dsh-bizsim-pack/lib/bsim-cli.js`（W2 basis T3）或 `../` 找模板（T2）；「公开 seam」尚不足以自证，仍依赖实现内部文件。落点：T-034 active、W2 尸检、`probes/eval/README.md` 的 organic 轨。
3. **环境即真相、删 Environment Cache**（`06/cut-the-how.md:12,18`）。
   现状：prompt/skill 仍是事实的主要载体（Lead skills 29,049 B；`scaffold/` 54 文件、54,325 B）；`--ablate` 消融未落，T-034 还以 `16,500 B` 上限 gate 提示词瘦身。更糟的是环境自己有两个 writer：`writeBasisProjection` 与 `seedBasisSources` 各投一半（§2）。落点：`presets/lead/skills/`、`packages/bizsim-pack/scaffold/`。
4. **SDK 风格具名 Seam 远侧**（`06/what-to-evaluate-ai.md:23`；`06/what-to-evaluate.md:31` 的「SDK 风格具名函数取代泛型 fetch」）。
   现状：Lead 仍挂裸 `tool-bash`（`presets/lead/preset.patch.yml:54-55`），typed host tools 只有 4 个（`bizsim_calc/state/check/enter_case`，`typed-tools.ts:22-31`），背后是 `shell.ts` 2,809 + `egress.ts` 1,582 + `role-guard.ts` 688 = **5,079 LOC** 静态 Bash 仿真。候选主题若认真推到「seam 即可学习面」，下一步就是把这个通用入口换成 typed 入口，而不是继续给文本加 hint。

## 5. 更深候选（均已存在于 Round 2 蓝图，无一是新发现）

| 候选 | 06 锚点 | live 证据 | 是否盖过候选主题 |
|---|---|---|---|
| **A · Phase B：typed `bizsim_*` host tools + 去 Lead 裸 `tool-bash`** | `what-to-evaluate-ai.md:23`；`what-to-evaluate.md:31` | 仅 Lead 挂 `tool-bash`（`preset.patch.yml:54-55`）；4 个 typed tools；5,079 LOC 仿真；W2 7 个 minefield 多为越界读 | **是，首选结构解**：同一「公开 seam」原则，但让 schema 由工具 schema 自描述，而非文本 hint |
| B · eval-as-failure-path map | `what-to-evaluate-ai.md:31` | `cases-organic/` 7 个按 category 手挑的 slice（basis_provenance/explain/h0/panel/validator/2 neg-control）；`docs/engineering/evaluation.md` 无失败路径登记；`probes/analyze/defect-families.json` 只登记 Bug 类，未映到 eval case | 次选；Phase A2 后做，能把 `gate-hints` 的枚举/真实 W2 失败变成 1:1 用例 |
| C · 2 秒必红反馈环 | `what-to-evaluate.md:33-39` | 只有事后 `tools/backlog/prove-red.ts`（worktree + reverse patch + vitest）；`docs/engineering/testing.md:86-89` 的 "Prove it red" 是事后；docs 无 2 秒红灯命令 | 独立小改，不盖过；Round 1 D6 已提未落 |
| D · 双轴审查物理隔离 | `what-to-evaluate.md:46` | `tools/openspec/closeout.ts:386-402` 把两轴写在同一 packet；`review-binding.ts:24-34` 只绑 `codeDigest`，无 reviewer/轴证据；Wave 3 落了两轴 checklist 文本（`closeout.test.ts:374-376`），未落两轴独立 reviewer 证据 | 不盖过；repo 流程缺口，不是产品面 |
| E · agent-doc no-op / Environment Cache 剪枝 | `cut-the-how.md:12,18` | Lead skills 29,049 B；`scaffold/` 54 文件 54,325 B；`AGENTS.md` 7,353 B；无 `--ablate` 落地 | 不盖过，且应排在 seam 自描述之后（先删文档会让模型更依赖读源码） |
| F · H0 operator answer policy | —（eval oracle，不是 06 公开 seam） | `oracle.ts:648-654`；秘密键 `horizon_target`；`intake/SKILL.md:51` 点名 ANSWERS.json | 不并入候选主题；单独一张卡 |

## 6. Phase B–E 孤儿化核查

- Round 2 README 自述：「已立 Phase A1 评测量尺卡，其余 Phase A2–E 见主文档 §3」；主文档 §3 有完整 Phase A–E 表。A1 的 `proposal.md:46` 写 `landing_order: Phase A1 → H0 answer oracle / 产品反馈面另卡`。
- live 状态：`_backlog/issues/`、`_backlog/bugs/` 只有 README；`openspec/changes/` 只有 `archive/`；`_backlog/research/` 只有本轮 round3；`openspec/triggers.md` 无 Phase B–E 行，也无 typed tools/`plain-summary`/H0 answer policy 行。
- **有影响**：归档研究按 `_backlog/AGENTS.md` 的「Finish means archive」本应无活跃消费者即归档；但蓝图没有 live 消费者，等于把 Phase B–E 丢进历史。`T-034` 只能兜住「字段契约可学习」这一小半，且它的第一分句字面触发是 `probe:trajectory`（W2 是 `probe:eval`），第二分句又因 `specimens/` 里已有 `sources.json` 示例而不严格成立。
- 建议：在开第三轮前，先把 Phase A 余项落成一张 live issue（含 §2 新证据），并为 Phase B–E 各写一条 `T-` trigger（或一张 `待落地` 卡 + Change map）；同时把 T-034 的触发面扩到 `probe:eval` organic transcript，并把「case 可见 carrier」写成明确口径（`specimens/` 不算）。

## 7. 边界

- 仅读：06 五个文件；Round 1/2 主文档、README、W2 尸检、oracle 记录；live `docs/engineering/evaluation.md`、`probes/eval/`、`presets/lead|validator/skills/`、`scaffold/`、`openspec/triggers.md`、`openspec/specs/agent/orchestration/spec.md`、`tools/openspec/`、`runtime/evals/`（gitignored 本机证据）。
- 未执行：任何真模型 eval、任何测试、任何产品代码/提示词修改。`10/21` 为 Round 2 的静态复算，不是新实测；「7 个 minefield」的归因仅来自 W2 report 的 `failureClass`/`minefield` 字段与 transcript 的 tool-call 逐条核对。
