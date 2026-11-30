# PEV VALIDATE — <lane> / iter-<n>

- source_iteration: <n>
- source_basis_digest: <64-hex>
- validated_by: validator

validation_verdict: fail

## Hook results

| hook_id | result | evidence |
|---|---|---|
| H-001 |  |  |

## Findings

| finding_id | severity | basis_refs | required_action |
|---|---|---|---|
| F-001 | CRITICAL/MAJOR/MINOR |  |  |

## Uncovered

- none | <what could not be checked + why>

## Notes

- PASS only when zero CRITICAL and every hook passes.
- Do not read `EXECUTE.md` reasoning.
- Keep header values plain (no backticks); use exact `## Hook results` (`result` = `pass` or `fail` only) and `## Findings` headings with one table per section. Lead never modifies `VALIDATE.md`.
