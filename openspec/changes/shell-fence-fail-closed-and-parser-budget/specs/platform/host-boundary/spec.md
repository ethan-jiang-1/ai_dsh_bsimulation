## MODIFIED Requirements

### Requirement: The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard()

When `ctx.tools` is present, `bizsim-host` SHALL register ask-timeout, protected-file, shell-egress, web-egress, and five-role boundaries synchronously via `ctx.tools.guard()` inside `ctx.inject(['tools'], ...)` instead of `tools/pre-execute`. The guard SHALL dispose cleanly on fiber teardown, skip non-BizSim workspaces, fail closed with `BIZSIM_EGRESS_FAIL_CLOSED`, close Bash ParseGap escapes, and fail closed on opaque dynamic or metaprogramming Bash constructs inside bound BizSim cases.

#### Scenario: Peer prepend hooks cannot bypass monotonic guard and Bash ParseGap stays closed

- **WHEN** a peer plugin prepends a `tools/pre-execute` listener returning `{ kind: 'allow' }` in a bound BizSim case, or when shell commands use `<>`, `cd <dir> && cp`, `work/../state.json`, `<RUN>/state.json`, `cp -a work/. .`, `python3 -m json.tool`, or `sed -n '1wstate.json'`
- **THEN** `ctx.tools.guard()` monotonically blocks unauthorized protected writes, shell escapes, unapproved web calls, and cross-role violations with coded `BizSimPolicyError` entries logged to `bizsim:egress`
- **AND** benign `echo`/`printf` writes to unguarded working files pass and `fiber.dispose()` unloads all host guards cleanly

#### Scenario: Opaque dynamic and metaprogramming Bash constructs fail closed inside a bound case

- **WHEN** a shell command inside a bound BizSim case uses unquoted process substitution (`<(` or `>(`), indirect parameter expansion (`${!`), `exec` redirection, `declare`/`typeset`/`local` `-n`, `alias`, `shopt`, `enable`, shell function definitions, or a dynamic variable/substitution command head (outside comments, single-quoted literals, and heredoc data bodies)
- **THEN** `answersWriteDecision` and `evaluateHostToolGuard` fail closed and deny the command
- **AND** benign simple commands, heredoc data bodies, and inert single-quoted literals mentioning `${!}`, `exec`, `alias`, `declare -n`, or function syntax continue to pass (`hasOpaqueShellMetasyntax` also ignores single-quoted `<(`/`>(`; `egress.ts`'s existing `nestedShellBodies` still fails closed on unquoted `<(` after quote stripping)
