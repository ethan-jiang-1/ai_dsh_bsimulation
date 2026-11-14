---
status: 已修
opened: 2026-11-12
severity: P2
fix: run-settings-custom-contract
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Empty custom refused at route/lib/component; POSTURE_MAP total over all enums; named_human selectable; component mount proves no save on empty custom and sanitized other-group save; live model H0 not run (recorded).
---

# BUG-020: 自定义档位与证据/交付自定义没有校验和 posture 映射

## 症状

设置页把 `custom` 当作「自定义 + 自由文本」提供，但这条分支没有消费契约：

1. **空的自定义档位会被保存**。选择「自定义」后不输入任何要求，POST 仍返回 200，
   `_run-settings.json` 留下 `pace: custom`、`pace_text: ""`；刷新页面仍是「自定义」。
   归档卡 B2/A4 说自定义要「写出你的要求」并被 H0 复述，`start` 技能也说
   `custom` uses `pace_text` and must be echoed；空文本时没有可复述的内容。
2. **证据 / 交付的枚举与 posture 枚举不一致**。设置页的 `evidence` 可选
   `custom`，`output` 也可选 `custom`；但 `frame/GOAL.md` 的 `## Run posture` 只接受
   `bp_only|public_research|internal_data|named_human` 和
   `brief|one_pager|board_memo`。`named_human` 反而是设置页没有的选项。
3. **没有映射规则**。`start` 技能只说「`evidence` and `output` feed the posture;
   `auto` lets you derive」，没有说 `custom` 的自由文本如何落成合法枚举、`named_human`
   从哪里来。模型如果照抄 `custom`，`frame` gate 直接红；如果模型自行猜，结果不可复现。

实测空自定义：

```json
{"status":200,"settings":{"pace":"custom","pace_text":""}}
```

实测把 `custom` 照抄进 posture（构造样本，模拟没有映射规则的 Lead）：

```text
FAIL frame
  - ## Run posture evidence value "custom" is not one of bp_only|public_research|internal_data|named_human
```

也就是说，用户选了设置页明确提供的选项，但 H0 没有一条确定的路径把它变成合法
posture；这不是「自定义本来就不支持」，而是「UI 可选、合同不可写」。

## 根因

- [`run-settings.mjs:28`](../../packages/bizsim-pack/src/lib/run-settings.mjs#L28) 的
  `textOf` 只 trim/slice，不要求非空；
  [`normalizeRunSettings`](../../packages/bizsim-pack/src/lib/run-settings.mjs#L33) 对
  `pace` / `evidence` / `output` 只查枚举，不查 `*_text` 与 `custom` 的组合。
- [`54-surfaces-settings.js:108`](../../packages/bizsim-pack/src/client/parts/54-surfaces-settings.js#L108)
  的 `change` 在选中 `custom` 时立刻 `save(next)`，此时 `*_text` 可能是空的；UI 没有
  required 校验，也没有「custom 需要文本」的错误态。
- 设置枚举在 [`run-settings.mjs:6`](../../packages/bizsim-pack/src/lib/run-settings.mjs#L6)，
  posture 枚举在 [`posture.mjs:9`](../../packages/bizsim-pack/src/lib/posture.mjs#L9)，
  两份表没有共享的映射或测试：`settings-only = ["auto","custom"]`，
  `posture-only = ["named_human"]`（evidence）；`output` 的 settings-only 是
  `["auto","custom"]`。
- [`start/SKILL.md:15`](../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md#L15)
  只定义了 pace 的 `custom` 用法，没有定义 evidence/output 的 `custom` 和
  `named_human` 的映射；`POSTURE_VALUES` 与设置选项之间没有单一映射表。

## 复现

```sh
# 1) 空 custom 被保存（用 runtime/tmp/explore/round1-settings.mjs 的 R1-H2）
node runtime/tmp/explore/round1-settings.mjs

# 2) 设置枚举 vs posture 枚举
node --input-type=module -e "
import { EVIDENCE_VALUES, OUTPUT_VALUES } from './packages/bizsim-pack/src/lib/run-settings.mjs';
import { POSTURE_VALUES } from './packages/bizsim-pack/src/lib/posture.mjs';
console.log('evidence settings-only', EVIDENCE_VALUES.filter(v => !POSTURE_VALUES.evidence.includes(v)));
console.log('evidence posture-only', POSTURE_VALUES.evidence.filter(v => !EVIDENCE_VALUES.includes(v)));
console.log('output settings-only', OUTPUT_VALUES.filter(v => !POSTURE_VALUES.output.includes(v)));
console.log('output posture-only', POSTURE_VALUES.output.filter(v => !OUTPUT_VALUES.includes(v)));
"

# 3) 照抄 custom 进 posture → frame gate 红
node runtime/tmp/explore/repro-custom-posture.mjs
# {"ok": false, "errors": ["## Run posture evidence value \"custom\" is not one of bp_only|public_research|internal_data|named_human"]}
```

实际首跑输出：

```text
R1-H2: custom persisted with empty text — status=200 pace=custom pace_text=""
R1-H9a: evidence enums diverge — settings-only=["auto","custom"] posture-only=["named_human"]
R1-H9b: output enums diverge — settings-only=["auto","custom"] posture-only=[]
R1-H9c: start skill has custom but no named_human guidance — custom=true named_human=false
```

## 修好判据

- **空自定义不落盘**：`custom` + 空 `*_text` 要么 400 并给可读错误，要么归一化为
  `auto`；UI 在空文本时禁用保存或显示行内错误。负例测试覆盖 pace / evidence / output。
- **单一映射**：建立一张 settings enum → posture enum 的表（或明确的 derive 规则）；
  每个设置选项要么映射到合法 posture 值，要么明确「由 H0 派生」。`named_human`
  必须有可达路径（选项或 `custom` 的映射规则）；`start` 技能写明 custom 文本如何
  进入 posture 的 `note` 或枚举。
- **一处错误面**：如果映射失败，H0 卡要告诉用户缺什么，而不是让 `frame` gate 在
  `bsim advance` 时才红；`frame` gate 的负例保留。
- **测试**：keyless 覆盖「每个 settings enum 都有映射」、空 custom 拒绝/归一化、
  `named_human` 可达；live 一次「自定义证据 → H0 写合法 posture 并复述」。
- `pnpm test`、`pnpm verify:fast` 绿。

## 修复关联

`fix: run-settings-custom-contract`（已归档，2026-11-13；review: agent）。修复：
空 `custom` 被库与路由拒绝（400 `custom-requires-text`，带 `field`，不创建
`runs/`），页面显示行内错误且不发送保存；evidence 增加一等 `named_human`；
`POSTURE_MAP` 覆盖三个枚举，`auto` 由 H0 派生，`custom` 落到最接近的合法枚举
并把文本写进该行 `note`；`start` 技能写明映射与 H0 错误面。证据：
`run-settings` / `cockpit-cases` / `cockpit-client` / `cockpit-settings-client`
测试（组件挂载证明空 custom 不落盘、另一组保存会替换为上次落盘值）；live
自定义证据 H0 未跑（交付记录已注明）。来源卡：
[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md)
R1-H2 / R1-H9。
