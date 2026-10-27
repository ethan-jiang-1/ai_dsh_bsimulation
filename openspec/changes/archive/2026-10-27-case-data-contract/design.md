# Design

## Context

`bsim setup` creates a home, a web profile, a case root, and a `setup.json`
record. The current default is `<home>/cases`; the record is written under
`$DSH_HOME/bizsim/setup.json`. `bsim doctor` checks the home, profile, pack,
workspace documents, cases root, and port. No command prints the ownership or
deletion story, and no command removes the deployment record. The case itself
is a self-contained directory; its `state.json` is written by `bsim` only.

## Goals / Non-Goals

- Goal: the default case root is user-visible and outside the DSH home.
- Goal: the deployment record is inspectable and removable without touching
  user content.
- Goal: one canonical data card states authority, scope, lifetime, visibility,
  deletion, and migration for every case/deployment fact.
- Non-goal: moving existing cases, deleting cases, or changing the case layout.
- Non-goal: a second storage service or `ctx.storageDomain` for the case.
- Non-goal: deleting session logs or profile rows.

## Decisions

- **Default root is `<home>/../BizSim/cases`.** It is outside `$DSH_HOME`,
  visible to the user, and easy to back up. `BSIM_CASES` is honored before the
  default; an explicit `--data` always wins. Existing setup records keep their
  recorded path because a setup rerun still reads the record.
- **An inside-home root is allowed but warned.** A user may intentionally pass
  `<home>/cases`; refusing it would break existing tests/scripts and remove a
  valid demo layout. `doctor` gets a `cases-root-in-home` warning with the
  deletion consequence.
- **`doctor --data` is a read-only inventory.** It reuses `readSetup`, the
  resolved home/profile, the installed pack identity, and the same path guards;
  it prints one row per fact with `path`, `exists`, `mode`, `owner`, and
  `delete`. `--json` includes the same rows under `data`.
- **`clean` removes only deployment metadata.** It deletes the `bizsim`
  registry entry (the whole `setup.json` when no `--profile` is given) and the
  empty `bizsim` directory. It refuses without `--yes`, refuses the global home
  unless `--allow-global`, and never follows a symlink out of the home.
- **The card is `docs/design/80-case-data.md`.** README, guide 67, and the
  generated manual link to it; the data-contract test checks the card covers
  every top-level case path and every deployment path the inventory prints.
- **The record stays schema 1 in this change.** The per-profile registry is the
  next change; this change must not add a second record shape while the
  doctor/cleanup contract is landing.

## Alternatives

- **Require `--data` and remove the default.** Cleaner in theory, but a
  first-run setup would fail without an extra flag and the existing manual's
  one-command path would break. A user-visible default keeps the product
  operable.
- **Refuse any case root inside the home.** Breaks existing setups/tests and
  removes the documented demo layout; a warning plus the card is the honest
  middle.
- **Use `ctx.storageDomain` for the inventory.** The CLI runs outside the Host
  and has no `ctx`; the inventory is a read of deployment files, not a domain.
- **Add a `delete-case` command.** Deletion needs archive/trash/retention
  semantics that are not in this change; a half-delete is worse than the manual
  directory removal the card documents.

## Risks / Trade-offs

- [A new default surprises an existing script] → Only new setups change; the
  record wins on rerun, and doctor prints the resolved path.
- [A user keeps a case root inside the home] → The warning names the fact that
  a home cleanup deletes it; the card is the durable explanation.
- [`clean` removes a record another profile still needs] → The per-profile
  registry is the next change; until then `clean` without `--profile` requires
  `--yes` and prints the single record it removes.
- [The card drifts from code] → The data-contract test checks the card against
  the case README and the doctor inventory rows.

## Migration Plan

No case/state migration. Existing `setup.json` records stay valid and are read
unchanged. A rerun of `bsim setup` keeps the recorded `casesRoot`; a user who
wants the new default passes `--data` or removes the old record first. The
per-profile schema-2 registry is planned as a separate change with a compatible
schema-1 reader.
