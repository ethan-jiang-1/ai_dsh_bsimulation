# Design

## Context

`importCase` in `packages/bizsim-pack/src/lib/case-export.mjs` previously set `withCaseMove({ targetAnchor: path.dirname(path.dirname(candidate)) })`. For CLI invocations targeting `<workspace>/runs/<case>`, `dirname(dirname(candidate))` resolved to `<workspace>`, causing `assertRealPath` to canonicalize `<workspace>` before walking segments and missing when `<workspace>` itself was a symlink (`BUG-226`).

## Goals / Non-Goals

- **Goals**: validate `<workspace>` itself via `assertRealPath` whenever `targetDir` is `<workspace>/runs/<case>`, while preserving direct non-`runs` unit-test paths such as `base/a/b/case-imported` in `case-export.spec.mjs`.
- **Non-Goals**: changing `adopt`, `migrate-case`, or `restore` (already anchored above `<workspace>`).

## Decisions

1. Anchor at `path.dirname(path.dirname(path.dirname(candidate)))` when `path.basename(path.dirname(candidate)) === 'runs'`, else `path.dirname(path.dirname(candidate))`.

## Alternatives

- Always anchoring 3 levels up: rejected because unit tests passing `/tmp/case-x` directly would lift anchor above `/tmp` (a symlink on macOS).

## Risks / Trade-offs

- Negligible: minimal one-expression anchor adjustment preserving all non-`runs` unit targets.

## Migration Plan

- Land bug-fix commit, re-cut `0.5.6`, run `pnpm backlog:prove-red`, independent blind review, then archive `fix-import-symlink-workspace` and `BUG-226`.
