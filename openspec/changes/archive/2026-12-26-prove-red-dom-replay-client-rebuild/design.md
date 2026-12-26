# Design

## Context

- Touched plane: repository-side backlog falsifier `tools/backlog/prove-red.ts` (`tooling`), zero changes to `packages/bizsim-pack/` or `vendor/dsh/`.
- Checked rejected: R-061

## Goals / Non-Goals

- Goals: Ensure `dom-replay` reverse-patch proofs rebuild `lib/client.js` inside the isolated worktree whenever `target.touched` touches `packages/bizsim-pack/src/` or `tools/build/client.ts`, without mutating the main tree.
- Non-Goals: Changing `tools/build/client.ts`, changing non-client `dom-replay` runs, or changing Vitest batch runs.

## Decisions

1. **Predicate (`touchesClientBundle`)**: Export `touchesClientBundle(touched)` matching `normalizeRel(file).startsWith('packages/bizsim-pack/src/') || normalizeRel(file) === 'tools/build/client.ts'`.
2. **Isolated copy instead of symlink**: When `needsClientBundle && rebuildClientBundle`, `linkWorktreeSupport` copies `root/packages/bizsim-pack/lib` with `fs.cpSync(built, target, { recursive: true })` (or creates an empty dir if absent), keeping sibling files such as `index.js` present while preventing writes from touching `root`.
3. **Read-only vendor symlink during rebuild**: Pass `runner.needsVendorSymlink || rebuildClient` so `tools/build/client.ts`'s `readPlatformModules` resolves against `vendor/dsh` inside the worktree.
4. **Fail-closed rebuild**: After `git apply`, invoke `tsx` (`worktree/node_modules/.bin/tsx` with fallback to `root/node_modules/.bin/tsx`, `.cmd` on win32) on `<worktree>/tools/build/client.ts` (or fallback `<root>/tools/build/client.ts`) with `--root <worktree>`, throwing immediately on non-zero exit.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `touchesClientBundle` | empty `touched` -> `false` (keeps read-only symlink) | path backslashes normalized via `normalizeRel` | non-client `probes/e2e/` patch -> `false` | `packages/bizsim-pack/src/**` or `tools/build/client.ts` -> `true` | stateless | deterministic |
| worktree `client.js` rebuild | absent `root/lib/` -> `mkdirSync` before build | non-zero bundler exit -> throws error | stale `root/lib/client.js` overwritten only in worktree copy | rebuilt from reverted worktree | isolated temp worktree | worktree dropped in `finally` |

## Alternatives

- Rebuilding directly inside the main checkout: rejected because it mutates the main tree and violates worktree isolation (`R-061`).
- Deleting the symlink and running without copying `lib/`: rejected because sibling built files (e.g., `lib/index.js`) may still be expected by probes.
- Promote to openspec/rejected/: no (local fix implementing existing worktree-isolation contract R-061)

## Risks / Trade-offs

- Adds a fast client bundle rebuild only when a `dom-replay` card's reverse patch touches `packages/bizsim-pack/src/` or `tools/build/client.ts`.

## Migration Plan

none (`tools/backlog/prove-red.ts` is a repo-side tool; zero schema or profile impact).
