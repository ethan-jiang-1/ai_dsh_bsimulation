# 61 — Run playbook (P1)

This page will be the operator path for a real BP run. The P0 framework only
provides the CLI skeleton.

Planned flow:

```sh
# 1. create a run workspace (install-time scaffold, later)
# 2. open a Web session in that workspace and select the Lead preset
# 3. Lead runs H0, basis, simulation, H1
# 4. Lead runs PEV-A / panel / PEV-C as applicable
# 5. Lead publishes FINAL with present
```

CLI skeleton today:

```sh
pnpm bsim init ./runs/example --bp ./tests/fixtures/bp/sample.md --type stress_test
pnpm bsim status ./runs/example
pnpm bsim check ./runs/example --gate structure
```

Do not claim a product run until a real Web session has produced a `FINAL.md`
and `present` has been observed.
