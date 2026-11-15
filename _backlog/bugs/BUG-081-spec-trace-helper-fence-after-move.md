---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: proof-seam-fence
---

# BUG-081: The run-gates helper fence no longer covers `env` at `tests/cli`

## 症状

`18cd741` moved `env.spec.mjs` from `tests/lib/core/` to `tests/cli/env.spec.mjs`. After that
move, a `run-gates` proof can point at this internal helper suite and the fence passes:

```text
| run-gates | PEV gate requires a passing verdict |
  `tests/cli/env.spec.mjs` :: resolveHome follows flags, env, and the default |
```

`node --test tests/contracts/spec-trace.spec.mjs` -> 5 pass / 0 fail, including
`run-gates proofs and canonical mutants exercise public gate/CLI seams, never an
internal helper suite`.

Contract: that test owns the “run-gates proofs must use a public gate/CLI seam” fence.
`INTERNAL_HELPER_SUITES` still lists `env`; the fence’s own comment says the list is
“by name, not by directory” because the tree regrouped once already.

## 根因

`internalHelperSuites` (`tests/contracts/spec-trace.spec.mjs`) extracts only matches of
`/[\w./-]*tests\/lib\/[\w./-]+\.(?:spec|e2e)\.mjs/`. The set membership is by basename,
but the path regex is `tests/lib`-scoped, so a moved internal helper outside `tests/lib`
is never extracted and never compared. `env` was moved to `tests/cli` precisely because
its subject is `scripts/bsim/env.mjs`, so the fence lost that member silently.

Boundary to keep green: `tests/cli/calc.e2e.mjs` is a public CLI seam and must remain
allowed even though `calc` is also in the set; `tests/lib/method/calc.spec.mjs` is an
internal helper and must stay rejected.

## 复现

```sh
python3 - <<'PY'
p='docs/spec-trace.md'
s=open(p).read()
old='| run-gates | PEV gate requires a passing verdict | `tests/lib/run/comparison-set.e2e.mjs` :: the third failed attempt exhausts the retry cap and terminal-blocks the route |'
new='| run-gates | PEV gate requires a passing verdict | `tests/cli/env.spec.mjs` :: resolveHome follows flags, env, and the default |'
open(p,'w').write(s.replace(old,new,1))
PY
node --test tests/contracts/spec-trace.spec.mjs
# 5 pass / 0 fail
git checkout -- docs/spec-trace.md
```

Evidence: `runtime/tmp/explore/move-audit/probe-spec-trace-env.log`.

## 本该红的检查

`none: P2.` The fence’s unit cases use `tests/lib/core/` paths; there is no case for a
moved internal-helper suite outside `tests/lib`, and no case that separates an internal
`.spec.mjs` from a public `.e2e.mjs` with the same basename.

## 修复编组

- 编组: solo
- 不并组: BUG-079/080 are lane discovery; this is proof-seam validation.

## 修好判据

- 永久回归: `tests/contracts/spec-trace.spec.mjs` :: `the helper fence follows an internal suite moved outside tests/lib`
- A `run-gates` proof at any `tests/**` path whose basename is in the set and which is an
  in-process `.spec.mjs` fails; `tests/cli/calc.e2e.mjs` passes; the original `tests/lib`
  cases still fail.
- Boundary: `calc` public e2e, `env` internal spec, other `INTERNAL_HELPER_SUITES`.

## 红绿证据

未落地：修复后补先红/后绿/变异。

## 修复关联

- `tests/contracts/spec-trace.spec.mjs` (`internalHelperSuites`)
- `docs/spec-trace.md` (proof paths)
- `tests/cli/env.spec.mjs` (moved by `18cd741`)
