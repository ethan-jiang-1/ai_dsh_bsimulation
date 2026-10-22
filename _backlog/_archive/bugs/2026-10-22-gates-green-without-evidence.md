# BUG-002: gates report PASS without evidence

> 严重级别: P0 | 发现: 2026-10-22 | 状态: 已修
> 修复: 2026-10-22-acceptance-satisfiable

## 症状

A freshly initialized run — no Basis written, no assessment, no scenario work —
reports green on three of the eight gates:

```text
$ bsim check <fresh>              PASS structure      exit 0
$ bsim check <fresh> --gate all   PASS all            exit 0
$ bsim check <fresh> --gate basis PASS basis          exit 0
$ bsim check <fresh> --gate assessment PASS assessment exit 0
$ bsim check <fresh> --gate scenario FAIL scenario    exit 1
```

## 根因

Three independent defects share one symptom.

1. **A missing flag means `structure`.** `scripts/bsim/commands/check.mjs:8`
   defaults `--gate` to `structure`, so the shortest invocation checks one gate
   and prints `PASS`, which reads as a verdict on the run.
2. **`all` is not all.** `src/lib/check.mjs:56-59` implements `all` as
   `structure + basis + assessment`; `full` is the real all-gates mode. The
   usage string (`check.mjs:5,10`) lists both without distinguishing them.
3. **Placeholder rows satisfy the content gates.** The run template ships
   `B-001` (`workspace/templates/run/basis/BASIS.md:18`) and `D-001`
   (`.../assessment/DECISIONS.md:5`); `gates/basis.mjs:9-12` and
   `gates/assessment.mjs:9-16` assert only headers and a row-shaped regex, so an
   untouched scaffold passes. `tests/lib/run.test.mjs` codifies "templates pass"
   as correct.

## 复现

`bsim init` into an empty temp dir, then run the four commands above.

## 修好判据

- `bsim check` without `--gate` either requires the flag or evaluates every
  gate; it never reports a bare `PASS`.
- `--gate all` and `--gate full` have one documented meaning, or `all` is
  removed.
- The run template has no populated B-*/D-* row; a gate rejects a row whose
  `source_ref`, `value`, or claim cell is empty.
- A test asserts "blank run is red on every gate", and one asserts a filled run
  is green.

## 修复关联

- change: `2026-10-22-acceptance-satisfiable` (archived 2026-10-22)
- proof: `check` without `--gate` exits 2; `--gate all` covers eight gates;
  `tests/lib/run.test.mjs` makes blank templates red; `tests/cli.test.mjs`
  asserts exit codes.
