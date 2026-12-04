# Design: fix-egress-shell-fence-hardening

## Context

`packages/bizsim-pack/src/hitl/egress.mjs` gates `bash` tool invocations on runs declaring `restricted` or `secret` Basis sources. Conforms to `artifacts/basis::A restricted run fences the shell`.

## Goals / Non-Goals

- Goals: Refuse `\r`, `\n`, `<`, `>`, `<(`, `>(`, `&`, `;`, `|`, `` ` ``, and `$(` consistently in both `SHELL_CHAIN` and `SHELL_ALLOW`.
- Non-Goals: Do not run a shell parser or alter non-restricted runs.

## Decisions

1. Replace `/[;|`]|&&|\$\(/` with `/[\r\n;|&`<>]|\$\(/` so `\r`, `\n`, single `&`, `&&`, `;`, `|`, `` ` ``, `<`, `>`, `<(`, `>(`, and `$(` all fail immediately with `shell chaining or substitution is not allowed`.
2. Replace `\s` and `[^;&|`$]*` inside `SHELL_ALLOW` with `[ \t]+` and `[^\r\n;&|`$<>]*` so `\n` after `bsim`/`node` and redirection/process-substitution characters can never satisfy the allowlist fallback.

## Alternatives

- Quote-aware shell AST parsing: unnecessary complexity when single-line `bsim` CLI invocations never legitimately require newlines, redirections, background `&`, or subshells on restricted runs.

## Risks / Trade-offs

- Flag values passed to `bsim` on restricted runs must not contain `<`, `>`, `&`, or embedded newlines; normal CLI arguments and flags remain unaffected.

## Migration Plan

`none`
