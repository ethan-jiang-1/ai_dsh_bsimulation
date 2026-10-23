# Issue: basis digest guard `cells.length >= 8` is dead code for the 7-column Sources table

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

`canonicalBasisText` intends to keep `readiness` out of the frozen Basis digest, so
that a legal `reference_only -> evidence_ready` promotion (the `research accept`
path) does not change an already-authorized Basis. The guard never fires, so
`readiness` **does** enter the digest and a legitimate research-accept silently
invalidates `basis_authorize --digest` and every downstream
`source_basis_digest` reference.

Expected: promotion of a source's readiness leaves the Basis digest unchanged.

## 当前情况

`packages/bizsim-pack/src/lib/digest.mjs:26-47`:

```js
const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
if (/^SRC-\d+$/.test(cells[0]) && cells.length >= 8) {
  cells[5] = '<readiness>';
  lines[i] = `| ${cells.join(' | ')} |`;
}
```

The `## Sources` table required by the `sources` gate is 7 columns
(`source_id | kind | locator | owner | sha256 | readiness | sensitivity`). After
stripping the two edge pipes, such a row yields exactly **7** cells, so
`cells.length >= 8` can never hold. `>= 8` and a conforming 7-column table are
mutually exclusive; the branch is unreachable.

Observed (node reproducing the exact split logic, both cases):

- `runs/case-acme-lead`: `4140b129…` -> `dc29c6af…` on a `readiness` flip.
- `runs/case-acme-ai-cost`: `0c1bce74…` -> `4a788e0b…`. Its own PEV-A iter-3
  recorded F-06 as "digest guard remains product backlog" while holding the
  Basis frozen at `0c1bce74…`, i.e. the run is exposed to exactly this leak.

Both returned to the original digest on revert; the gate stayed PASS throughout,
so no existing check detects this.

## 未决问题

- Is the intended column index 5 (`readiness`) still right if a future Sources
  table gains a column, or should the guard resolve the index from the header row?
- Should `bsim digest` fail loudly when it cannot find a `readiness` column,
  instead of silently hashing it?

## 下一步

1. Red test: flip a `readiness` value in a conforming Basis pair and assert the
   digest is unchanged.
2. Fix the guard to locate `readiness` by header name (fall back to the current
   positional rule only for a legacy 8+-cell table).
3. Decide whether `basis_authorize` should warn when the Basis contains any
   non-`evidence_ready` source whose promotion could change the digest.

## 方案与取舍

- **(A) header-driven index (preferred).** Parse the `## Sources` header row,
  find `readiness`, blank that cell. Robust to column changes; needs the header
  cached across rows in the section.
- **(B) relax to `>= 7`.** One-character change, but re-hardcodes positional
  index 5 and breaks again on any column added before `readiness`.
- **(C) canonicalize `sources.json` only, drop the Markdown pass.** The ledger
  already exists in JSON; but the Markdown table is the human/hash surface and
  today it is what drifts, so this loses the intended protection.

## 验收标准

- A `readiness`-only change to a conforming Basis pair leaves `bsim digest`
  byte-identical.
- A content change (value, locator, sha256, source count) still changes the digest.
- The `sources` gate still requires and accepts a 7-column `## Sources` table.
- Regression coverage runs against both `case-acme-lead` and
  `case-acme-ai-cost` Bases.

## Change map

- change_count: 1
- changes: 2026-10-23-basis-digest-readiness-versioned
- why_this_many: one localized fix in `digest.mjs` plus its regression test; no
  contract surface changes outside the digest module.
- not_split_because: the test is meaningless without the fix, and the fix is
  unsafe without the test.
- landing_order: red test -> guard fix -> run the two frozen Bases to confirm.

## 落地关联

- change: `2026-10-23-basis-digest-readiness-versioned` (archived 2026-10-23)
- evidence: `runs/case-acme-lead/basis/BASIS.md` "两条方法与结构说明 (2)";
  `runs/case-acme-ai-cost/pev/a/iter-3/DISPOSITION.md` (F-06 deferral)
