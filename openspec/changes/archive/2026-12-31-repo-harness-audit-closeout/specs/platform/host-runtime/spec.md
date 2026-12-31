# Delta for platform/host-runtime

## MODIFIED Requirements

### Requirement: The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard()

`bizsim-host` SHALL register ask-timeout, protected-file, shell/web egress, and five-role boundaries synchronously via `ctx.tools.guard()`, dispose cleanly, skip non-BizSim workspaces, fail closed with `BIZSIM_EGRESS_FAIL_CLOSED`, resolve read-only output flags uniformly, and refuse arbitrary interpreter scripts and Python `-m` code loading (direct or common carriers); awk keeps its write predicate.

#### Scenario: Peer prepend hooks cannot bypass monotonic guard and Bash ParseGap stays closed

- **WHEN** a peer plugin prepends a `tools/pre-execute` listener returning `{ kind: 'allow' }` in a bound BizSim case, or when shell commands use `<>`, `cd <dir> && cp`, `work/../state.json`, `<RUN>/state.json`, `cp -a work/. .`, `python3 -m json.tool`, `python3 -m pydoc work/evil.py`, `PYTHONPATH=work python3 -m json.tool`, `sed -n '1wstate.json'`, `base64 -D -o state.json`, `base64 -i /tmp/a -o human/ANSWERS.json`, `uniq work/a.txt state.json`, or `less -o state.json decisions/DECISIONS.md`
- **THEN** `ctx.tools.guard()` monotonically blocks unauthorized protected writes, shell escapes, Python module code loading, unapproved web calls, and cross-role violations (including `base64 -D -o panel/verdicts/cfo.json`) with coded `BizSimPolicyError` entries logged to `bizsim:egress`
- **AND** benign `echo`/`printf` writes to unguarded working files, `uniq decisions/DECISIONS.md`, and `base64 decisions/DECISIONS.md` pass and `fiber.dispose()` unloads all host guards cleanly

#### Scenario: Opaque dynamic and metaprogramming Bash constructs fail closed inside a bound case

- **WHEN** a shell command inside a bound BizSim case uses unquoted process substitution (`<(` or `>(`), indirect parameter expansion (`${!`), `exec` redirection, `declare`/`typeset`/`local` `-n`, `alias`, `shopt`, `enable`, shell function definitions, or a dynamic variable/substitution command head (outside comments, single-quoted literals, and heredoc data bodies)
- **THEN** `answersWriteDecision` and `evaluateHostToolGuard` fail closed and deny the command
- **AND** benign simple commands, heredoc data bodies, and inert single-quoted literals mentioning `${!}`, `exec`, `alias`, `declare -n`, or function syntax continue to pass (`hasOpaqueShellMetasyntax` also ignores single-quoted `<(`/`>(`; `egress.ts`'s existing `nestedShellBodies` still fails closed on unquoted `<(` after quote stripping)

#### Scenario: Interpreter script files are refused as a class

- **WHEN** a bound case runs a Node/Python/Perl/Ruby/PHP script file, including stdin/preload code, auto-discovered test files (`node --test`, `python3 -m unittest`), or a read-only script, versus the governed `bsim` CLI
- **THEN** `answersWriteDecision` and `evaluateHostToolGuard` deny every such script file and discovery invocation before execution; shell scripts and the governed `bsim` CLI keep their existing paths; an awk script with no write predicate stays allowed

#### Scenario: Inline, stdin, piped, preload, and discovery interpreter invocations are refused as a class

- **WHEN** a bound case runs a Node/Python/Perl/Ruby/PHP/Deno inline/heredoc/stdin/pipe/preload/discovery invocation (including dynamic string concatenation, `node -e`/`-p`, `python3 -c`, `perl -e`, `ruby -e`, `php -r`, `deno eval`, or `printf '...' | node`), versus the governed `bsim` CLI (without disallowed flags)
- **THEN** `answersWriteDecision` and `evaluateHostToolGuard` deny every such invocation before execution; only governed `bsim` CLI calls and bare interpreter version/help queries stay allowed

#### Scenario: Python -m module loading through direct and common carrier forms is refused

- **WHEN** a bound case runs `python3 -m json.tool`, `python3 -m pydoc work/evil.py`, `python3 -I -S -m json.tool`, a local module shadow, `PYTHONPATH`/`sitecustomize` startup hooks, or the same module form through `env -S`, xargs, or shell `-c`, with or without write flags or protected operands
- **THEN** the guard denies with `BIZSIM_SHELL_INTERPRETER_DENIED` naming Python module code loading and the read/typed-tool replacement; it does not consult or add a module-name allowlist, and no target file is written

#### Scenario: Restricted runs deny arbitrary shell commands and chaining while allowing case CLI

- **WHEN** a restricted run invokes `curl` or `./bin/bsim status .; curl ...` versus `./bin/bsim status .`
- **THEN** arbitrary commands and chained invocations are denied naming the restricted source, while bare case CLI commands and public-run commands are allowed

#### Scenario: bp_only posture denies web fetch and unreadable GOAL.md fails closed

- **WHEN** a `v2+` case declares `evidence: bp_only` (even with an approved plan) or has a corrupt/symlinked/invalid `frame/GOAL.md` posture, versus `evidence: public_research` with an approved plan
- **THEN** `webEgressDecision` denies with `BIZSIM_WEB_BP_ONLY` or `BIZSIM_WEB_POSTURE_UNREADABLE`, while `public_research` with an approved plan passes

#### Scenario: Model-facing denial reasons stay self-contained and never recommend host-denied commands

- **WHEN** `PROTECTED_WRITE_FILES`, `webEgressDecision`, or `typed-tools` returns a model-facing denial reason
- **THEN** the reason omits repository-internal rule IDs and never instructs the agent to execute a command that `caseCliVerdict` denies (such as `bsim research approve`)
