# PEV-C DISPOSITION — <candidate-id> / iter-<n>

- validator verdict:
- disposition owner: Lead
- repair budget used:

## Finding Dispositions
| finding_id | severity | disposition | reason | landing |
|---|---|---|---|---|

## Adoption Conditions
1.

## Next
- `./bin/bsim check . --gate pev`
- on fail: repair (new PLAN/EXECUTE/VALIDATE) or `bsim block` + human `block_disposition`; never a forced pass
- `./bin/bsim advance . --to validated` only on a current-round pass
