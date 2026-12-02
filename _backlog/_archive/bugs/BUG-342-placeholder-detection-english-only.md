---
status: 已修
opened: 2026-12-02
severity: P2
fix: locale-invariant-gate-and-placeholder-rules
review: agent
reviewed: 2026-12-02
reviewer: subagent:d78f1fb4-00f0-443b-af7d-8d43323835f7
review_note: independent review PASS on 01a1e4b2; backlog:prove-red BUG-342-placeholder-detection-english-only RED then GREEN
---

# BUG-342: gate placeholder detection misses 待定 and TBD. while catching TBD

## 症状

占位符字典只匹配少量英文裸 token，同一个"未填"语义换个写法或语言就绕过门禁：

| 写法 | `bsim check --gate frame` 的额外错误 |
|---|---|
| `TBD` | `frame ## Objective is empty or a placeholder` |
| `待定` | 无（与真实内容等价） |
| `TBD.`（带句号） | 无 |
| 真实内容 | 无 |

FINAL 同理：`Open gaps = TBD` → 7 个错误；`Open gaps = 待定` → 6 个（等同干净版本）。

即：中文占位符（默认 `language=zh` 的案最常用）和带标点的英文占位符都能把"未填"伪装成已填。

契约出处：CHARTER §3「prose where a section is required must fail」——门禁必须能在它声称的形状上变红；占位符检测的意义正是"没填就红"。owner 初判：`packages/bizsim-pack/src/lib/gates/frame.mjs`、`src/lib/gates/final.mjs`，以及共用的 `src/lib/posture.mjs` / `src/lib/brief-core.mjs` 里的占位符判定。

## 根因

- **trigger**：在 `frame/GOAL.md`（正文段或表格单元）、`## Run posture`、`panel/PANEL.md` 或 `deliverables/FINAL.md`（含 `## Open gaps`）中填写中文占位符（如 `待定`、`待补充`、`待定。`）或带标点英文占位符（如 `TBD.`、`TODO.`）。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/frame.mjs`、`packages/bizsim-pack/src/lib/posture.mjs`、`packages/bizsim-pack/src/lib/gates/panel.mjs`、`packages/bizsim-pack/src/lib/gates/final.mjs` 与 `packages/bizsim-pack/src/lib/brief-core.mjs` 各自维护英文裸 token 正则（如 `/^(<.*>|TBD|TODO)$/i`），未剥离尾随标点也未覆盖中文占位词。
- **symptom**：`TBD` 触发门禁报错，而等价的 `待定`、`TBD.` 静默通过门禁，导致未填字段被伪装为已填。
- **boundary**：正常中文与英文业务句（含 `pending ...`、`as needed` 等具体上下文表述）不得被误杀。

## 复现

```sh
node --test --test-name-pattern="placeholder detection catches Chinese 待定 and punctuated TBD across frame, posture, panel, and final" tests/lib/gates/bilingual-gates.spec.mjs
```

## 本该红的检查

- **输入面**：占位符检测没有"同一语义的不同书写/语言"的负例；`待定`、`TBD.` 从未进过 fixture。
- **契约**：`run-playbook.md` 只举例 `TBD/TODO`，没有说明"占位符必须按语言覆盖"，门禁因此无从对照（文档缺口一并记）。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的语言、标点与占位符判定必须双语等价且严格区分占位符与正常业务正文（Family F4）
- 同组: BUG-341, BUG-342, BUG-417, BUG-418, BUG-419, BUG-420, BUG-424
- 不并组: BUG-343/BUG-421/BUG-422（数值计算与 scenario 模型契约）；BUG-415/BUG-416/BUG-423（brief/pack/structure 渲染与多候选结构契约）

## 修好判据

- 永久回归: tests/lib/gates/bilingual-gates.spec.mjs :: placeholder detection catches Chinese 待定 and punctuated TBD across frame, posture, panel, and final

## 红绿证据

- 先红: `node --test --test-name-pattern="placeholder detection catches Chinese 待定 and punctuated TBD across frame, posture, panel, and final" tests/lib/gates/bilingual-gates.spec.mjs` -> FAIL (`frame ## Objective="TBD." must fail`)
- 后绿: 同一命令 -> pass (1/1); 11 套门禁套件 173/173 pass
- 变异: `pnpm backlog:prove-red BUG-342-placeholder-detection-english-only`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/frame.mjs
+++ b/packages/bizsim-pack/src/lib/gates/frame.mjs
@@ -1,6 +1,5 @@
 import path from 'node:path';
 import { caseFiles } from '../read.mjs';
-import { isPlaceholderText } from '../document.mjs';
 import { sectionBody, sectionTable } from '../md.mjs';
 import { latestDecision } from '../ledger.mjs';
 import { readQuestion } from '../run-question.mjs';
@@ -8,7 +7,8 @@ import { readState } from '../state.mjs';
 import { parsePosture } from '../posture.mjs';
 
 function placeholder(value) {
-  return isPlaceholderText(value);
+  const text = String(value ?? '').trim();
+  return text === '' || /^(<.*>|TBD|TODO)$/i.test(text);
 }
 
 /** The required prose sections a filled GOAL.md must declare. */
```

## 修复关联

- 修复 change：`locale-invariant-gate-and-placeholder-rules`
- 落地系统路径：`packages/bizsim-pack/src/lib/document.mjs`、`packages/bizsim-pack/src/lib/gates/frame.mjs`、`packages/bizsim-pack/src/lib/posture.mjs`、`packages/bizsim-pack/src/lib/gates/final.mjs`、`packages/bizsim-pack/src/lib/gates/panel.mjs`、`packages/bizsim-pack/src/lib/brief-core.mjs`
- 回归测试：`tests/lib/gates/bilingual-gates.spec.mjs`
- 删掉了哪份事实副本或调用者义务：删除分散在 `frame`/`posture`/`panel`/`final`/`brief-core`/`plan` 中的 6 份英文裸正则副本，统一收敛至 `document.mjs::isPlaceholderText`。
