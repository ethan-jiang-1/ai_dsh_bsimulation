# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` — R-047 (single authority / no second decision
  ledger), R-048 (repo invariants live in `CHARTER.md` + policies), R-053 (baseline honesty),
  R-058 (`CHARTER.md` stays a compact index — no verbose tables), R-061 (no hand-copied
  machine-derivable fields). `openspec/triggers.md` — T-028 (periodic deprecation sweep) is adjacent
  but not fired.
- Plane: repo governance only. No deterministic product code and no model-visible asset moves.
- The precedent this change replaces is prose: `docs/engineering/testing.md:165-168` asks a class
  change to say which duplicated fact it deleted, and `dev-loop.md:185-192` asks every rule to record
  its removal condition; neither had a mechanical consumer.

## Goals / Non-Goals

**Goals**

1. The "rule ↔ enforcer" column exists, is derived from `CHARTER.md`, and names `无` explicitly.
2. A detector reference must resolve to a real gate / script / path / test; a prose-only detector is
   a red (or an explicit, reasoned `无`).
3. Exemptions carry an owner and an expiry that can actually go red.
4. A baseline relaxation is granted per baseline, not with one global reason.
5. Every rev-4 change answers `Delivery Record.删除项`.

**Non-Goals**

- No 33rd gate (`GATE_LIST <= 32` is frozen).
- No new ledger, no new doc page, no new `CHARTER.md` rows.
- No automatic rule ablation (A/B/C evaluation) — that needs a working eval signal, still weak.
- No rewrite of the `CHARTER.md` structure — only its 6 prose detector lines.

## Decisions

1. **The column is derived, not written.** `checks/gates/charter-detectors.ts` parses the 17
   `**Detector:**` lines out of `CHARTER.md` and resolves each backticked token / link target against
   the gates list, `package.json` scripts, repo paths, and `tests/` filenames. A hand-written table
   would be a second source of truth (R-061) and `CHARTER.md` has no line budget to spare (R-058).
2. **A detector reference resolves, or the line says `无（<reason>）`.** Silence is not a detector.
   This is the whole point of the change: a rule whose enforcement is prose is exactly the state in
   which a rule can fail twice without anyone noticing.
3. **Round the clock explicitly.** `coverageProblems`/`complexityProblems` accept an injected
   `now`; an expiry in the past is a red naming the date. Tests never depend on the wall clock.
4. **A pushed-out expiry is a relaxation.** `baseline-guard` compares the expiry dates too — kicking
   the can buys time the debt did not earn.
5. **The relax grant names the baseline.** `BSIM_ALLOW_BASELINE_RELAX` becomes `<path>: <reason>[; …]`;
   an unknown path is an error, not a no-op; a grant for one baseline must not waive another.
6. **`删除项` lives in the Delivery Record.** It is a judgement, not a git-derivable field (R-061
   does not forbid it): the gate only asks that the answer is present and not a placeholder.
7. **`CHARTER.md` keeps 134 lines.** Six detector lines were rewritten in place; §4 folded its
   `Owner` + `Detector` into one `Owner / Detector` line, leaving room for the others.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `charterDetectorProblems` | a `Detector:` line with no resolvable ref and no `无` → red | `无（）` with empty reason → red; a malformed JSON `package.json` → scripts set empty, refs unresolved → red | a pre-change `CHARTER.md` line naming prose only → red until it names a real detector | a newly added invariant must point at a resolving reference on its first commit | n/a | n/a |
| `exemptionLockErrors` | missing `owner` or `expires` → red | non-`YYYY-MM-DD` / non-`human:<name>` → red | a pre-change exemption without the two fields → red (that is the migration) | n/a | n/a | expired → red naming the date |
| `parseRelaxGrants` | a free-text relax value → error (no longer a grant) | unknown path / empty reason → error | a grant naming a single baseline only waives that one | n/a | n/a | n/a |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| charter detector reader | n/a (reads a constant repo file) | missing/unreadable `CHARTER.md` → no invariants → red (`no numbered invariant found`) |

## Alternatives

- **Write a standalone rule ↔ enforcer table in `docs/`** — rejected: a second source of truth next
  to `CHARTER.md`, and R-058 refuses stuffing tables into the charter itself.
- **A 33rd gate named `rule-enforcement`** — rejected: `GATE_LIST <= 32` is frozen and the predicate
  fits the existing `process` gate.
- **Make every exemption expire immediately / ban them** — rejected: the point is to make debt
  visible and dated, not to forbid it.
- **A global `BSIM_ALLOW_BASELINE_RELAX` reason** — rejected: one reason waived every relaxation.
- **Automated A/B/C rule ablation** — rejected for this change: the eval signal is still weak and the
  model-visible surface is ~2000 lines.
- Promote to openspec/rejected/: no (this change adds a mechanism; it forbids no route)

## Risks / Trade-offs

- **The `无（…）` escape hatch.** A rule can be marked `无` and the gate accepts it. The ceiling is
  that `无` is now a spoken decision with a reason, and the iron rule says the next repeat must
  escalate. This is deliberate: the alternative is a red that cannot be satisfied.
- **The resolve rules are name-based.** A gate name or a `tests/` basename resolves even if the test
  asserts something unrelated. The gate can only say "a named thing exists".
- **Leaving legacy shapes strict.** A relax grant without a path is now an error, and a complexity
  allowlist entry must be an object — both will fail the first time someone uses the old shape. That
  is the intended signal (they are read from an env var / JSON file in the repo).
- **`x-schema-rev: 4` needs one more Delivery Record line.** Existing rev-4 changes were never
  applied; archived ones are not checked.

## Migration Plan

- `complexity-budget.json`'s one live debt is rewritten from a bare number to
  `{limit, reason, owner, expires}` in this change; the expiry is explicit (2027-03-31).
- The existing reversion grants are not stored anywhere; the caller supplies one.

## Open Questions

- none: the card's five open questions were decided in its `## 方案与取舍`.
