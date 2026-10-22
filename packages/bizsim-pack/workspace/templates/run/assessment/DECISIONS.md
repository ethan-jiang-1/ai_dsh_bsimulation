# Decision register (D-*)

Every row is a settled or working judgment. `status` is
`draft|accepted|revised|rejected`; `reviewer` is a real `DEC-*` or
`human:<name>` for accepted/revised, and `lead`/`none` for a draft. An
accepted/revised row cites at least one `SRC-*` with `evidence_ready`.

| D-ID | claim / judgment | basis_refs | evidence_refs | confidence | impact | status | reviewer | plan_effect |
|---|---|---|---|---|---|---|---|---|
