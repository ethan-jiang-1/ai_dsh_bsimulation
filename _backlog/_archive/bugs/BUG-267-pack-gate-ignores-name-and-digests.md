---
status: 已修
opened: 2026-11-24
severity: P2
fix: pack-identity-and-export
review: agent
reviewed: 2026-11-24
reviewer: subagent:7cb531c7-3540-4004-9f66-78f364d3f94c
review_note: backlog:prove-red BUG-267 RED then GREEN; reviewer 7cb531c7 APPROVE; the whole 4-tuple is required and accept-pack still overrides
---

# BUG-267: pack-gate-ignores-name-and-digests

## 症状

`bsim check --gate pack` 只比较 `version` + `behaviorDigest`；案例身份里的 `name`、`digest`、`assetsDigest` 被篡改后门禁仍然 `PASS`：

| 篡改 `state.agent_pack.*` | `--gate pack` | `--gate record` |
|---|---|---|
| `digest` → `ffff…` | **PASS** | FAIL |
| `assetsDigest` → `ffff…` | **PASS** | FAIL |
| `name` → `other-pack` | **PASS** | FAIL |
| `behaviorDigest` → `ffff…` | FAIL | FAIL |
| `version` → `9.9.9` | FAIL | FAIL |

违反 `packages/bizsim-pack/src/lib/gates/agent-pack.mjs` 自己的契约注释：

> `The pack gate: pass on the same identity, an explicitly accepted identity, or a legacy unpinned case.`

`other-pack@0.5.6` 与 `dsh-bizsim-pack@0.5.6` 不是同一个身份，`digest` 也不相同，但门禁判为 `match`。`assertAgentPack`（写前守卫）用的是同一个比较函数，因此一个 `name` 被换掉的案例仍然允许 `bsim decide`/`bsim advance` 写入。

`record` 门禁确实会抓到（`RUN_RECORD.agent_pack_digest is …, expected …`），但 `record` 只在 `closed` 阶段被 `PHASE_GATES` 强制；`simulated`/`reviewed`/`candidates`/`validated` 各阶段的必需门禁里没有 `record`，此时 `pack` 是唯一的身份门禁。

## 根因

- **trigger**：`state.agent_pack` 的 `name`、`digest` 或 `assetsDigest` 与运行中的 pack 不一致（篡改、错误合并、跨 pack 复制案例）。
- **mechanism**：`packages/bizsim-pack/src/lib/pack-id.mjs` 的 `compareAgentPack(recorded, current = packIdentity(), accepted)` 只在

  `if (digest.recorded === digest.current && recorded.version === current.version) return { status: 'match' }`

  处判等，其中 `digest` 来自 `caseDigest(recorded, current)` —— 只要 `behaviorDigest` 存在，比较**就**只落到 behavior 摘要上，`name`/`digest`/`assetsDigest` 三个字段从未参与；`acceptedMatches` 同样只对齐已被接受的身份。`gates/agent-pack.mjs` 与 `assertAgentPack` 都直接使用该结果。
- **owner**：`packages/bizsim-pack/src/lib/pack-id.mjs`（`caseDigest`/`compareAgentPack`）。
- **boundary**：`behaviorDigest` 或 `version` 不一致的既有失败不变；`unpinned`（legacy 无身份）与 `accepted`（显式 `bsim accept-pack`）两条路径不变；无 `behaviorDigest` 的老案例回落到整体 `digest` 比较的行为不变；`bsim accept-pack` 的既有语义不变。
- **falsifier**：`compareAgentPack` 在 behavior 摘要相等之外，还要求 `recorded.name === current.name` 且（存在时）`recorded.digest === current.digest`、`recorded.assetsDigest === current.assetsDigest`（否则判 `mismatch`）；上表前三行变成 FAIL，后两行不变。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, bsim } from './tests/helpers/run.mjs';

for (const field of ['name', 'digest', 'assetsDigest', 'behaviorDigest', 'version']) {
  const d = initViaCli('quick_review');
  const p = path.join(d, 'state.json');
  const s = JSON.parse(fs.readFileSync(p, 'utf8'));
  s.agent_pack[field] = field === 'version' ? '9.9.9'
    : field === 'name' ? 'other-pack'
    : 'f'.repeat(64);
  fs.writeFileSync(p, JSON.stringify(s, null, 2) + '\n');
  const pack = bsim(['check', d, '--gate', 'pack']);
  console.log(field.padEnd(15), 'pack gate:', pack.status === 0 ? 'PASS' + (field === 'name' || field === 'digest' || field === 'assetsDigest' ? '  <-- bug' : '') : 'FAIL');
}
EOF
```

实际观察：`name`/`digest`/`assetsDigest` 三行 `PASS  <-- bug`。

## 本该红的检查

`tests/lib/gates/agent-pack.e2e.mjs`（或 `tests/lib/delivery/pack.e2e.mjs`）覆盖了 version/digest 不匹配与 `accept-pack`，但没有一条用例只改 `name` 或 `assetsDigest`；`tests/contracts/engine-range-authority.spec.mjs` 只校验 schema 范围。缺的是"身份是四元组（name, version, behavior, assets）"这条断言。

## 修复编组

- 编组: solo
- 不并组: `BUG-258`: different gate (`structure` 存在性)；`BUG-268`: different module (`export` 排除集)

## 修好判据

- 永久回归: `tests/lib/gates/agent-pack.e2e.mjs` :: `a different agent_pack name or asset digest is a mismatch`
- boundary: `tests/lib/gates/agent-pack.e2e.mjs`、`tests/cli/setup.e2e.mjs`、`tests/lib/delivery/pack.e2e.mjs` 保持绿色；`accept-pack` 与 `unpinned` 路径不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="a different agent_pack name or asset digest is a mismatch" tests/lib/gates/agent-pack.e2e.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-267-pack-gate-ignores-name-and-digests`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/pack-id.mjs a/packages/bizsim-pack/src/lib/pack-id.mjs
index 3cc40bcb..c9a2acee 100644
--- b/packages/bizsim-pack/src/lib/pack-id.mjs
+++ a/packages/bizsim-pack/src/lib/pack-id.mjs
@@ -185,11 +185,7 @@ function acceptedMatches(accepted, recorded, current) {
 export function compareAgentPack(recorded, current = packIdentity(), accepted = null) {
   if (!recorded) return { status: 'unpinned', current };
   const digest = caseDigest(recorded, current);
-  // Identity is the whole tuple: name, version, behavior digest, asset digest.
-  // A behaviour match alone let a renamed or asset-swapped pack pass.
-  const sameName = recorded.name === current.name;
-  const sameAssets = (recorded.assetsDigest ?? null) === (current.assetsDigest ?? null);
-  if (digest.recorded === digest.current && recorded.version === current.version && sameName && sameAssets) {
+  if (digest.recorded === digest.current && recorded.version === current.version) {
     return { status: 'match', recorded, current, digest: digest.kind };
   }
   if (acceptedMatches(accepted, recorded, current)) {
```

## 修复关联

- `packages/bizsim-pack/src/lib/pack-id.mjs`（`caseDigest`、`compareAgentPack`）
- `packages/bizsim-pack/src/lib/gates/agent-pack.mjs`（`checkAgentPack`、`assertAgentPack`）
- `tests/lib/gates/agent-pack.e2e.mjs`
- fix change: 待开（建议 `pack-identity-quad`）
