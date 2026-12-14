## ADDED Requirements

### Requirement: The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard()

When `ctx.tools` is present, `bizsim-host` SHALL register ask-timeout, protected-file, shell-egress, web-egress, and five-role boundaries synchronously via `ctx.tools.guard()` inside `ctx.inject(['tools'], ...)` instead of `tools/pre-execute`. The guard SHALL dispose cleanly on fiber teardown, skip non-BizSim workspaces, fail closed with `BIZSIM_EGRESS_FAIL_CLOSED`, and close Bash ParseGap path-resolution escapes.

#### Scenario: Peer prepend hooks cannot bypass monotonic guard and Bash ParseGap stays closed

- **WHEN** a peer plugin prepends a `tools/pre-execute` listener returning `{ kind: 'allow' }` in a bound BizSim case, or when shell commands use `<>`, `cd <dir> && cp`, `work/../state.json`, `<RUN>/state.json`, `cp -a work/. .`, `python3 -m json.tool`, or `sed -n '1wstate.json'`
- **THEN** `ctx.tools.guard()` monotonically blocks unauthorized protected writes, shell escapes, unapproved web calls, and cross-role violations with coded `BizSimPolicyError` entries logged to `bizsim:egress`
- **AND** benign `echo`/`printf` writes to unguarded working files pass and `fiber.dispose()` unloads all host guards cleanly
