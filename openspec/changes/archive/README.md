# Archived changes

History, not current authority. Archived changes are dated by the OpenSpec CLI
and never edited to change their conclusion. Current behavior lives in
`openspec/specs/`.

## Lifecycle note

The first eleven archives predate the born-in-git rule (2026-10-22): they enter
history already under `archive/` in one commit. The two latest
(`check-failure-audit-row`, `panel-gate-content`) show the open → land → archive
three-commit lifecycle. `pnpm openspec:audit` checks the archived closeout; a
missing add-commit is grandfathered, not a shape error.
