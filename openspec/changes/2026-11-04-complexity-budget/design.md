# Design

## Context

Cyclomatic complexity is a review proxy: it counts the decision points a reader
must hold. On the shipped files (client excluded) the first real run found 8
functions over 40:

| Function | Own-body cx |
|---|---|
| `src/lib/brief-core.mjs::validateBrief` | 111 |
| `scripts/bsim/commands/doctor.mjs::run` | 78 |
| `src/lib/gates/pev.mjs::checkPev` | 57 |
| `src/lib/ledger.mjs::appendDecision/anonymous#1` | 50 |
| `src/lib/gates/basis.mjs::checkBasis` | 47 |
| `src/lib/state.mjs::validateState` | 46 |
| `src/lib/session-log.mjs::summarizeSessionLog/anonymous#1` | 42 |
| `src/lib/gates/scenario.mjs::checkDerivedV6` | 42 |

The counts are **own-body**: a nested function is counted separately. That is
why `appendDecision` is not on the list while its `withLock` callback is; the
old whole-subtree count conflated them.

## Goals / Non-Goals

**Goals:**

- a function's own-body complexity cannot exceed 40 without a budget entry;
- an allowlist entry can only shrink; a missing function, a grown function, or
  an entry already under the max is an error;
- keys survive line moves (`path::name`, enclosing name for anonymous
  functions);
- a red fixture and a green real tree in `pnpm test`/`pnpm verify`.

**Non-Goals:**

- paying the 8 debts in this change (W4 pays `validateBrief`);
- full CRAP (needs function-level coverage from W5);
- ESLint or a new dependency;
- counting client parts (DOM code, generated bundle).

## Decisions

### D1 — own-body cyclomatic, counted from the TypeScript AST

The gate parses each product file with the already-installed `typescript`
compiler API. It counts `if`, `case`, `catch`, `for`/`for-in`/`for-of`, `while`,
`do`, `?:`, `&&`, `||`, and `??`, starting at 1 per function. A nested function
is a separate row and is not folded into its parent.

### D2 — a budget of 40, not 10

The skill's CRAP target is 10, but 95 functions are ≥10; a hard 10 would fail
the repository and invite exclusion. Start at 40: it names the eight functions a
reviewer already avoids. The budget only moves down after a paydown.

### D3 — the allowlist is the debt register

`complexity-budget.json` is a map of `path::function` to the current maximum.
The gate fails when:

- a function is over `max` and has no entry;
- a function exceeds its entry;
- an entry names no function (stale/renamed);
- a function is already at or under `max` but still has an entry (paid debt must
  be removed).

Anonymous functions are keyed by their enclosing named function plus an ordinal
(`...::appendDecision/anonymous#1`); the line number is reported for fixing but
is not part of the key.

### D4 — one product file list

`checks/gates/product-files.mjs` owns the walk and the client exclusion;
`static-shapes` re-exports it for compatibility, and `complexity` imports it.
The two gates must agree on what "the product" is.

## Alternatives

- **ESLint `complexity` rule.** Rejected: a new dependency and config surface,
  and the allowlist would live in a second syntax. The TypeScript AST is already
  in the tree and gives the exact own-body semantics.
- **Whole-subtree complexity (the first probe).** Rejected: it folds callbacks
  into their parents, so `appendDecision` looked like the debt while its
  `withLock` callback was the actual 50-branch function. Fixing the parent would
  not fix the callback.
- **Full CRAP now.** Rejected: `pnpm test:coverage` has file-level numbers only;
  W5 adds lcov, then CRAP can be a second ratchet. Doing both at once couples
  two tools and two failure modes.
- **No gate, only a decision row.** Rejected: coverage stays green while the
  next function grows; the 8 debts would stay invisible.

## Risks / Trade-offs

- **Heuristic, not a readability proof.** A 40-branch function can be clear and
  a 10-branch one can be tangled. The gate is a floor, not a verdict.
- **Allowlist friction.** A legitimate new branch in one of the eight needs a
  budget bump; that is visible in review and counts as debt. The alternative
  (silent growth) is worse.
- **Anonymous keys.** The enclosing-name + ordinal key is stable across line
  moves but changes if a function is renamed or a new anonymous function is
  inserted before it. The latter is visible as a stale entry, not a silent pass.
- **False sense at 0.1s.** The gate is cheap because it parses only ~100 files;
  it does not prove behavior.

## Migration Plan

None. No product artifact or schema changes; the budget file is new and every
entry is a named debt.
