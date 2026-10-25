# 65 — Release: one version, one tag

> Read when: bumping a version, cutting a tag, or publishing the pack.

A release is one fact carried by three places. They must agree byte for byte.

| Carrier | Role | Rule |
|---|---|---|
| `packages/bizsim-pack/package.json` → `version` | **canonical** — the publish unit | the only version you edit |
| `package.json` → `version` | mirror | must equal the pack version |
| git tag | release name | exactly the same string, **no `v` prefix**, annotated |

`vendor/MANIFEST.json` → `tag` is the pinned **DSH host**
(`dsh-v0.2.1-rc.2`), a different project. Never compare it with this repo's
version.

## Current state

- Tag `0.1.0` is annotated and points at `df29e35`; both package files are
  `0.1.0`.
- The GitHub repository is still private, so there is no public release yet.
- `dsh-bizsim-pack` still has `"private": true`, so npm publish is intentionally
  blocked. Removing that flag is a release decision, not a side effect.

## Cutting a release

1. Pick the number (semver; the pack is the publish unit).
2. Bump **both** `package.json` versions to the same string in one commit; keep
   `docs/design/50-run-state.md` examples consistent only if they claim a
   current version (an illustrative `created_with` may lag).
3. Run `pnpm verify` and `pnpm test`. The `release` gate fails if the two
   versions differ or a version-like tag disagrees.
4. Commit as `Release X.Y.Z`.
5. Tag the release commit: `git tag -a X.Y.Z -m "BizSim on DSH X.Y.Z"`.
6. Push the branch and the tag: `git push origin master` then
   `git push origin X.Y.Z` (or `git push origin master --follow-tags`).
7. Create the GitHub Release from the tag once the repository is public. The
   release title is the tag; notes come from
   [`openspec/changes/archive/INDEX.md`](../../openspec/changes/archive/INDEX.md)
   plus `README.md#status`.
8. For npm, only when the pack is ready to be public: remove `"private": true`
   from `packages/bizsim-pack/package.json`, run
   `pnpm --dir packages/bizsim-pack pack --dry-run` to inspect the `files`
   surface, then `pnpm --dir packages/bizsim-pack publish`. The tag, the npm
   version, and both `package.json` files stay identical.

## Tag rules

- **Exact string.** `0.1.0` is correct; `v0.1.0` fails the release gate.
- **Annotated.** A lightweight tag warns; release tags carry a tagger and a
  message.
- **Immutable.** Never move or delete a pushed tag; cut a new patch instead.
- **One commit.** The tag points at the commit whose two `package.json` files
  carry that version — not at a later infrastructure commit.

## What the gate checks

`checks/gates/release.mjs`, wired into `pnpm verify`:

- the root and pack versions are valid semver and equal;
- every version-like tag (`X.Y.Z`, with optional pre-release/build) is read at
  its own commit, and **both** `package.json` versions there equal the tag;
- a `v`-prefixed tag is rejected (the convention is no prefix);
- a lightweight tag is a warning.

The gate reads tags from `.git`; a source archive without tags simply checks the
two versions.

## See also

- [64-repo-hygiene.md](64-repo-hygiene.md) — what is tracked, and why
- [README status](../../README.md#status) — what is actually shipped
- [OpenSpec archive index](../../openspec/changes/archive/INDEX.md) — what changed
