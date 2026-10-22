# BUG-003: PEV gate reads the wrong iteration

> 严重级别: P1 | 发现: 2026-10-22 | 状态: 已修
> 修复: 2026-10-22-acceptance-satisfiable

## 症状

`bsim check --gate pev` accepts a lane whose newest iteration failed, whenever
the iteration count crosses a digit boundary.

```text
iter-2/VALIDATE.md  -> validation_verdict: pass
iter-10/VALIDATE.md -> validation_verdict: fail
runGate(runDir, 'pev') => { ok: true }
```

## 根因

`src/lib/gates/pev.mjs:20-23` selects `iters.sort().at(-1)` — a lexicographic
sort, so `iter-10` sorts before `iter-2`. Tests only use `iter-1`
(`tests/lib/run.test.mjs:56-79`), so the boundary is never crossed.

The repair loop is capped at two rounds (`docs/design/20-roles.md:55`), which is
why the bug has not surfaced in a real run yet; the gate is still wrong for any
lane with a re-opened iteration.

## 复现

Create `pev/a/iter-2/VALIDATE.md` with `pass` and `pev/a/iter-10/VALIDATE.md`
with `fail` (plus the four required files per iter); run the gate.

## 修好判据

- Iterations sort by their numeric suffix; a malformed name is an error, not a
  silent ordering.
- A regression test pins `iter-2 pass` + `iter-10 fail` => gate red.
- The chosen iteration is named in the failure message so the agent can see
  which round failed.

## 修复关联

- change: `2026-10-22-acceptance-satisfiable` (archived 2026-10-22)
- proof: `tests/lib/run.test.mjs` pins `iter-2 pass` + `iter-10 fail` => red, and
  a `decision_review` at `candidates` without a PEV-C lane => red.
