---
status: 已修
opened: 2026-11-24
severity: P2
fix: decision-note-digest
review: agent
reviewed: 2026-11-24
reviewer: subagent:ac13f321-1cf8-4e14-8626-3e6ca276354e
review_note: backlog:prove-red BUG-274 RED then GREEN; reviewer ac13f321 APPROVE; the machine fact precedes the note
---

# BUG-274: decision-note-shadows-digest

## 症状

`bsim decide --note <text>` 的记录行是 `note; basis_digest=<--digest>` 拼接，而 `decisionNoteValue` 用正则取**第一个** `basis_digest=`，所以自由文本 note 里的同名 token 会覆盖操作者真正传的 `--digest`：

| 输入 | 记录下来的 note | `authorize` 门禁 |
|---|---|---|
| `--digest <real>` + `--note "basis_digest=ffff…"` | `basis_digest=ffff…; basis_digest=<real>` | **FAIL**（读到 ffff…）|
| `--digest aaaa…`（错的）+ `--note "basis_digest=<real>"` | `basis_digest=<real>; basis_digest=aaaa…` | **PASS  <-- 旗标被忽略** |

实测第二行：`wrong --digest + correct note exit= 0 DEC-002` → `authorize gate: PASS  <-- flag ignored, note wins`。

即 `--digest` 不是被记录、被门禁读取的事实；note 里的同名字符串才是。这同时破坏两件事：

1. **可诊断性**：操作者传对了 digest 却因为 note 里的另一串字符被判 mismatch，错误信息指向一个他从未输入的值；
2. **归属**：决策行看起来记录了 `--digest`，实际生效的是自由文本，而 `openspec/specs/run-protocol/spec.md` 的 authorize 契约要求"an approve row bound to the current Basis digest"——绑定值必须来自受控输入，不能来自 `--note`。

## 根因

- **trigger**：`bsim decide --type basis_authorize --option approve` 同时带 `--digest` 与含 `basis_digest=` 的 `--note`（或任何 `key=value` 形态的机器事实出现在 note 里：`candidate_drafting=`、未来新增的事实）。
- **mechanism**：`packages/bizsim-pack/src/lib/ledger.mjs` 的 `appendDecision` 把用户 note 放在 facts 之前拼接 —— `const noteText = [note, ...facts].filter(Boolean).join('; ')`；`packages/bizsim-pack/src/lib/decisions.mjs` 的 `decisionNoteValue(note, key)` 用 `new RegExp(`${key}=([^;\\s]+)`)` + `.match()` 取**首个**匹配。两处叠加成"用户文本优先于机器事实"。门禁侧 `packages/bizsim-pack/src/lib/gates/authorize.mjs` 只做 `decisionNoteValue(row.note, 'basis_digest')`，因此读到的是 note 的影子值。
- **owner**：`packages/bizsim-pack/src/lib/ledger.mjs`（`appendDecision` 的 note 组装）与 `packages/bizsim-pack/src/lib/decisions.mjs`（`decisionNoteValue` 的取值方向）。
- **boundary**：不含 `=`-形态事实的普通 note（含 `;`、`|`、CJK、换行）继续按现有方式落盘与解析；`basis_authorize` 的 `--digest` 必备与 64-hex 校验不变；`candidate_disposition` 的 `adopt` 守卫、`frame_run` 的 `candidate_drafting` 事实不变；历史行（已有重复 token 的）读取结果需保持可解释。
- **falsifier**：把机器事实放在 note 之前（`[facts, note]`）并让 `decisionNoteValue` 只接受**恰好一次**出现的 key（重复即报 malformed），或干脆把事实移出 note 列；之后"wrong --digest + correct note"变成 FAIL，且 note 里写 `basis_digest=` 不再影响门禁。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, seedReviewed, writeFrame, bsim } from './tests/helpers/run.mjs';
import { basisDigest } from './packages/bizsim-pack/src/lib/digest.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const d = initViaCli('quick_review', { seed: true });
writeFrame(d);
bsim(['decide', d, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human']);
bsim(['advance', d, '--to', 'framed']);
bsim(['advance', d, '--to', 'basis']);
const real = basisDigest(d);

// 错 --digest + 正确 note -> 门禁 PASS
const r = bsim(['decide', d, '--type', 'basis_authorize', '--option', 'approve',
  '--digest', 'a'.repeat(64), '--owner', 'operator', '--note', `basis_digest=${real}`]);
console.log('wrong --digest + correct note exit=', r.status);
console.log('authorize gate:', runGate(d, 'authorize').ok ? 'PASS  <-- flag ignored' : 'FAIL');
EOF
```

实际观察：`exit= 0`、`authorize gate: PASS  <-- flag ignored`。

## 本该红的检查

`tests/lib/run/human-control.e2e.mjs` 与 `tests/lib/gates/artifact-gates.spec.mjs` 覆盖了 digest 正确的 approve、错误的 digest、缺 `--digest`，但没有一条用例把 **note 里带机器事实**这一向量喂进去；`decisionNoteValue` 的"首个匹配"语义也没有单测钉住。

## 修复编组

- 编组: solo
- 不并组: `BUG-275`: different artifact（`pack` 渲染）；`BUG-280`: different artifact（compass 文案）

## 修好判据

- 永久回归: `tests/lib/run/human-control.e2e.mjs` :: `a note cannot shadow the recorded basis_digest`
- boundary: `tests/lib/run/human-control.e2e.mjs`、`tests/lib/gates/artifact-gates.spec.mjs`、`tests/lib/run/human-control.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="a note cannot shadow the recorded basis_digest" tests/lib/run/human-control.e2e.mjs` -> fail（note 里的 `basis_digest=` 压过机器事实）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-274-decision-note-shadows-digest`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/ledger.mjs a/packages/bizsim-pack/src/lib/ledger.mjs
index 776dff62..d60ded5e 100644
--- b/packages/bizsim-pack/src/lib/ledger.mjs
+++ a/packages/bizsim-pack/src/lib/ledger.mjs
@@ -149,9 +149,7 @@ export function appendDecision(runDir, { type, option, candidate = 'none', candi
   const facts = [];
   if (digest) facts.push(`basis_digest=${digest}`);
   if (type === 'frame_run') facts.push(`candidate_drafting=${authorizeCandidates ? 'authorized' : 'not_authorized'}`);
-  // Machine facts come first: a user note that repeats a fact key must not
-  // shadow the recorded value for the readers.
-  const noteText = [...facts, note].filter(Boolean).join('; ');
+  const noteText = [note, ...facts].filter(Boolean).join('; ');
   return withLock(runDir, () => {
     const state = readState(runDir);
     if (state.phase === 'closed') throw new Error('cannot record a decision on a closed run; its status is terminal');
```

## 修复关联

- `packages/bizsim-pack/src/lib/ledger.mjs`（`appendDecision` 的 note 组装）
- `packages/bizsim-pack/src/lib/decisions.mjs`（`decisionNoteValue`）
- `packages/bizsim-pack/src/lib/gates/authorize.mjs`（读取方）
- `tests/lib/run/human-control.e2e.mjs`
- fix change: 待开（建议 `decision-facts-out-of-note`）
