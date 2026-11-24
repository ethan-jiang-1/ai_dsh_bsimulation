# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-257` | `--question` is a bare fence, an unclosed `<!--`, or a pipe row | `bsim init` exits 0 with a RUN.md that fails its own grammar; the case reads `INVALID` and intake cannot pass | `tests/cli/lifecycle.e2e.mjs :: bsim init rejects a question that would change RUN.md structure and leaves no case directory` |

## Context

`initRun` and the CLI check the question for emptiness and newlines only. `writeRunMd` interpolates it and writes; the first structural read happens later in `readQuestion`, and only after H0 confirm (before that the `(H0 pending)` short-circuit hides the damage).

## Goals / Non-Goals

- Goals: refuse a structurally hostile question at init, name the cause, publish nothing; keep a legal question byte-for-byte.
- Non-Goals: sanitizing the text (the question is the user's), the template, the reader.

## Decisions

- Validate the *rendered* RUN.md rather than the question string: the document is the contract, and the check then covers every placeholder value.
- Reuse `assertStructuralClean(parseDocument(text))` from the grammar owner instead of a bespoke regex: one grammar, one verdict.

## Alternatives

- Escaping the question (fence in a code block, comment markers as entities): rejected — it silently rewrites the user's question, and the run gate would then read a different question than the one asked.
- Only rejecting the three known shapes: rejected — the shapes are symptoms; any future structure-changing input would slip through.

## Risks / Trade-offs

- A question that happens to contain a lone `|` at the start of a line is refused rather than stored; the error names `question` and the fix (rephrase) is obvious. The alternative is a case that can never advance.

## Migration Plan

- None: no existing case is rewritten.
