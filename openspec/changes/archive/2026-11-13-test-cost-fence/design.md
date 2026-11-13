# Design

## Context

Five files need the same two things: evaluate the browser loader wrapper in
`client.js` with a React stub, and turn an element tree into text. Their stubs
differ in three ways that matter: whether the React id is asserted, whether hooks
exist, and whether text joins with a space and reads `label`/`value`/`title`
props. The differences are real; the duplication around them is not. The five
copies have already drifted, so the next edit has five homes.

`client-hooks` is a separate, larger harness: a fake hooks runtime for data-flow
tests. It is not a renderer and says so; the classification problem is in how the
docs read it, not in the code.

## Goals / Non-Goals

**Goals.** One loader, one text extractor, five call sites, no assertion changes;
one static fence that makes a returning local copy red; a cost table and a D-class
rule in `tests/README`; `client-hooks` labeled `accepted-contract consistency`.

**Non-Goals.** No timer conversion, no type-level refactor of the fake hooks, no
CLI down-shift, no branch units, no product code.

## Decisions

**D1. `loadClientBundle({ react, assertReactId })` returns `{ exported, source }`.**
That is the union of the five shapes. A caller that only wants the export
destructures; a caller that asserts the React id keeps the default; the documents
suite, whose stub never asserted the id, passes `assertReactId: false`.

**D2. `textOf(node, { separator, props })` reproduces both extractors.** The
default (`''`, children only) is the surface/client/settings shape; the documents
shape is `{ separator: ' ', props: true }`. A local one-line wrapper in the
documents suite keeps its call sites readable, but the implementation is shared.

**D3. The fence is static, not a lint rule.** `client-harness.test.mjs` reads the
five files and fails if one defines its own `function loadBundle` / `function
textOf` or stops importing the helper. It is cheap, deterministic, and names the
file; it does not forbid a local wrapper that delegates.

**D4. Classification is documentation plus a code comment.** `client-hooks`'
header says data-flow, not rendering; `tests/README` says its tests are
`accepted-contract consistency`; `docs/evaluation.md` already owns the rule that a
fixture mount cannot claim `deterministic test` for a `ui` seam. No third policy
file.

**D5. Do not convert the real timers in this change.** Five waits (~2.9s) sit
below the cost of the two trace cases this release removed; `mock.timers` would
change how promise chains settle and risks weakening the assertions. It is an
optional card task and is recorded as a deviation, not silently dropped.

## Alternatives

- **Keep the copies and add a lint rule.** Rejected: a rule that forbids
  duplication without a shared implementation leaves the drift.
- **One "universal" React stub for all five.** Rejected: the documents stub
  deliberately does not assert the id and the client stub needs inert hooks;
  hiding both behind a flag makes the tests less explicit.
- **Move the fake hooks runtime into the shared helper.** Rejected: it is a
  different abstraction (stateful render loop), not a loader; merging would make
  the loader carry behavior it does not need.
- **Convert the timers now.** Rejected for this landing: optional, low value,
  non-trivial promise/timer interaction; record a deviation instead.

## Risks / Trade-offs

- **A wrapper hides the shared call.** The fence checks imports and local
  definitions; a wrapper that delegates is allowed, so the shared implementation
  still wins.
- **`textOf` options add a branch.** Two shapes, one function; the documents
  wrapper names the options once, so a reader does not repeat them at every call.
- **`client-hooks` remains a large harness.** Classifying it does not shrink it;
  it is the right tool for store data-flow tests, and the README now says so.

## Migration Plan

No data migration. Land the helper, the five call sites, the fence, and the two
documentation notes together. Prove the fence red by re-adding a local loader to
one file, then restore. Archive with `--skip-specs`.
