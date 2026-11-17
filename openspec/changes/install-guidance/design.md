# Design

## Context

Two carriers tell a user how to install the pack, and both were written from the
checkout's point of view.

The pack `README.md` is npm-unconditional (a nested README cannot be excluded from a
tarball; the root one always ships), so it *is* a published install surface. Its
`## Install` block begins with `source tools/dev/env.sh` and uses `pnpm dsh`; the
"in this checkout" qualifier follows the block. The installed entry is `dsh --profile …`,
and the user has no `tools/dev/env.sh`.

`bsim setup` does not install; its no-row error correctly points at the Plugins page or
`dsh plugin --profile <p> add <spec>`. But when a user passes a removed install flag
(`--link`), the hint names only `add link:<pack>` and calls it "a development profile" —
the development form, with no user form beside it.

## Goals / Non-Goals

- Goal: the published README's Install section is runnable by an installed user, and the
  checkout commands are visibly separated and labelled.
- Goal: a removed-flag hint names the supported install; `link:` is marked
  development-only.
- Non-goal: change `bsim setup`'s behavior or `--json` output.
- Non-goal: change the release facts or the manual; the manual already shows the user form.
- Non-goal: rewrite the whole README. Only the install/dev sections and the repo-only
  inline reference in them.

## Decisions

1. **The Install section is user-first.** `dsh --profile bizsim --from-default-profile
   web --dump-config`, `dsh plugin --profile bizsim add <spec>`, `dsh --profile bizsim
   --dump-config`, `dsh --profile bizsim --port 3132`. No `source`, no `pnpm`.
2. **The checkout form gets its own `## Development` section.** It keeps
   `source tools/dev/env.sh` + `pnpm dsh`, prefixed with "from this checkout only"; the
   Install section does not contain those strings.
3. **The repo manual reference in the Install section is a URL.** `_dist/安装手册.md` is a
   handoff file, not shipped; a published README must not point at it relatively. (The
   full packed-doc path check lands with the artifact-surface change; this change removes
   the one repo path inside the install block.)
4. **The removed-flag hints name the user form and label the dev form.** The `--link` row
   reads: no longer installs; add the pack with `dsh plugin --profile <p> add
   <tarball-or-registry>`. For a development checkout only, `add link:<pack>`. The
   `--install`/`--from-tarball` rows already name the Plugins page / `file:<tarball>` and
   stay.
5. **Two pure predicates in `checks/gates/release.mjs`** (`packInstallBlockProblems`,
   `setupHintProblems`) so the rules are testable on the text that ships, not on a tarball.

## Alternatives

- **Ship a different README to npm** (e.g. a `README.pack.md` copied at pack time).
  Rejected: npm packs the root README unconditionally; a build-time copy is a second
  source that can drift.
- **Remove the Development section.** Rejected: contributors need the checkout form, and
  the repo's guides reference it; separating it is enough.
- **Make `bsim setup --link` work again.** Rejected: install is DSH-owned by design; the
  message is the defect, not the refusal.

## Risks / Trade-offs

- A reader who wants the dev form now scrolls one section; the guides and the repo README
  still point at it.
- The predicates match a small set of strings (`source tools/dev/env.sh`, `pnpm dsh`,
  `add <tarball-or-registry>`); a reworded section could slip past. They assert the
  carrier's *shape*, which is what the card names, and the README review still applies.
- The published README keeps absolute repository URLs for deeper docs; those are reachable
  from npm and do not claim to be local files.

## Migration Plan

No migration. Land the two regressions red, rewrite the Install/Development sections and
the CLI hint, re-cut the pack artifact, and archive with the cards.
