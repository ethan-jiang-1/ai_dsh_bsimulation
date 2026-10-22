# BUG-006: the final gate accepts an empty evidence map

> 严重级别: P1 | 发现: 2026-10-22 | 状态: 已修 
> 修复: 2026-10-22-final-evidence-map

## 症状

`openspec/specs/decision-brief/spec.md` says every material FINAL claim cites a
`B-*`, a `D-*`, or a named evidence file, and the scenario "A claim has no
source" says the final gate fails. The gate does not look at citations at all:
it checks section headings, `TBD/TODO`, and the H2 row. A FINAL whose
`## Evidence map` section is empty passes.

## 根因

`src/lib/gates/final.mjs` matches section names with a substring test
(`has(text, section)`), so the heading satisfies the section check. Nothing reads
the body under `## Evidence map`, and the requirement never defined what "every
material claim" means in a keyless check.

## 复现

```sh
T=$(mktemp -d); R="$T/run"; B=packages/bizsim-pack/scripts/bsim/cli.mjs
node $B init "$R" --bp tests/fixtures/bp/sample.md --type quick_review
# write FINAL with all 12 headings, each body empty
node $B check "$R" --gate final   # passes today
```

## 修好判据

- A FINAL with an empty `## Evidence map` body fails the final gate, and the
  error names the section.
- A FINAL whose evidence map carries at least one reference passes.
- The spec states what is mechanically checked and what stays a human review
  point; the two cannot drift.

## 修复关联

- change: `2026-10-22-final-evidence-map` (archived 2026-10-22)
- proof: `tests/lib/artifact-gates.test.mjs` rejects an empty evidence map and
  accepts a cited one; the historical `sample-1` FINAL still passes `--gate final`.
