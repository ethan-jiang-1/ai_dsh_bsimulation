# PEV DISPOSITION — <lane> / iter-<n>

## Disposition

| finding_id | disposition | reason | landing |
|---|---|---|---|
| F-001 | accept / reject / defer |  |  |

## Next

- Repair path: new PLAN -> new EXECUTE -> new VALIDATE.
- Max 3 attempts (initial + 2 retries); then `bsim block` and a human `block_disposition`.
