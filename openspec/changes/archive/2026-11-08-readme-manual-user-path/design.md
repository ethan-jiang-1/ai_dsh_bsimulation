# Design

## Context

The current pages were written from the delivery contract inward, not from the
reader's task outward. The root README opens with the distribution model and
spends about half its 129 lines on layout, development, and status evidence; the
generated manual spends its first sections on the model, the runtime matrix, the
unpublished registry form, and the market before it reaches the first currently
installable path. The manual is the right carrier for the complete contract, but
its main path is drowned by reference material.

The constraints are real and shape the approach:

- D95 and `tests/checks/manual-shape.test.mjs` fix the manual's twelve headings.
  Changing the headings needs a recorded decision and a test change; reordering
  the content inside the headings does not.
- `tests/checks/manual-facts.test.mjs` requires the manual to repeat the facts
  from `checks/release/manual-facts.mjs`; the manual is generated from
  `checks/release/export-dist.mjs` and must not be hand-edited.
- `tests/checks/install-surface.test.mjs` already checks the pack README and the
  manual for the three-command install order and the optional `bsim setup`.
- `tests/contracts/doc-contract.test.mjs` requires `## Status` in the root
  README, a 130-line budget, the Plugins-page mention, and non-3080 dev ports.
- `AGENTS.md` links `README#install-dsh-plugins-page-or-dsh-plugin`; the old
  anchor changes if the README heading changes, so the same diff updates it.
- The DSH home resolves as `$DSH_HOME` then `~/.dsh`
  (`vendor/dsh/packages/util/home-paths/src/index.ts`). A user shell usually has
  no exported `DSH_HOME`, so the manual's `node "$DSH_HOME/profiles/..."`
  commands expand to `/profiles/...` unless the page defines the default.
- The sibling Deep Research project proved the user-facing split on 2026-11-07,
  but its repo has a `CONTRIBUTING.md`, a Chinese root README, and a different
  manual skeleton. Those parts are not transferable.

## Goals / Non-Goals

- Goal: the root README answers the seven questions for a DSH user who has never
  read this repository, and routes every other reader to an existing home.
- Goal: the generated manual keeps its twelve headings but puts the only
  currently installable path first, then the visible success signs, then the
  user settings, with reference material after them.
- Goal: the README and the manual cannot disagree about a command; a contract
  test fails when one teaches a command the other does not.
- Goal: a clean shell can run the documented data-CLI command because the page
  defines `$DSH_HOME` with the host's default.
- Goal: D113 records the owner rule so the next edit does not re-create the
  same three-way split.
- Non-goal: changing the product, the install channel, the profile ownership, or
  the runtime.
- Non-goal: translating the root README, creating `CONTRIBUTING.md`, or
  rewriting the 321-line pack README. Those are separate content decisions.
- Non-goal: a distribution spec delta. No observable behavior changes; the new
  test is a documentation contract, and the change is `skip_specs`.
- Non-goal: a fresh page probe. The two screenshots come from existing real
  page renders and are labelled with their dates.

## Decisions

1. **The README is the product page, not a navigation page.** It states the
   outcome, the install, the first simulation, the artifact tree, the three or
   four common failures, and one developer routing line. The distribution model
   moves back to 68, where it already lives. `## Status` survives as a short
   user-readable block because `AGENTS.md` and `doc-contract` own that anchor.
2. **Keep the twelve manual headings.** D95 and `manual-shape` are the skeleton
   contract; the change reorders content inside the sections. §4.2 starts with
   the local tarball, then the Plugins page, then the registry form marked
   "after publication"; §4.4 stays but is explicitly after publication. §五
   gains 5.1 open/choose, 5.2 first simulation, 5.3 token mechanics. §六 gives
   the visible signs first and `--dump-config` second. §七 gives the user
   settings first and the patch layers last. §十二 compresses the development
   evidence to a pointer.
3. **One canonical data-CLI form.** The page defines
   `export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"` and invokes the installed pack by
   `node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs"`.
   The old shell function is removed because it hides the home assumption. The
   manual keeps one explicit `node .../scripts/bsim/cli.mjs` line so the existing
   `manual-shape` assertion still has a real subject; in the troubleshooting
   table, `bsim` is a defined shorthand for that path, never a PATH command.
4. **The local tarball is the only current install path.** The registry form is
   shown as "after publication"; the market/Discover step is shown as available
   only after the first published release. This follows D92, D98, and T-024 and
   matches the generated manual's own facts.
5. **Commands are a contract.** A new `readme-manual-commands` test extracts
   `dsh` and `node .../scripts/bsim/cli.mjs` commands from the root README code
   blocks, strips trailing comments, and requires each command to appear
   byte-for-byte in the manual. It separately asserts the shared default
   `$DSH_HOME` line, the README's DSH floor/ceiling against the manifest, the
   three-command install triplet order, and `## Status`. It is red first against
   the current README, whose shell function and `bsim init/list` commands are
   not in the manual.
6. **Developer surface stays in its existing homes.** The README gets one line
   pointing at `AGENTS.md`, `docs/guides/60-dev-loop.md`, and
   `docs/00-index.md`. No `CONTRIBUTING.md` is created; the trigger for creating
   one is recorded in the issue. D113 records the owner rule.
7. **The 66 bootstrap order is fixed in the same change.** Its first block
   currently runs `bsim setup` before the host installs the pack, so a clean
   machine fails on the first command. The host three commands move first; the
   optional setup block follows them. The pack README keeps its
   development-install-first order for phase 2, when npm publication is decided.
8. **Screenshots are real page evidence, not mockups.** Two existing probe
   renders (first screen and decision brief, 2026-11-03/05, no token) go to
   `docs/assets/` with alt text and a date label. They are evidence of
   rendering, not a claim that the UI is frozen.
9. **No spec delta.** The change is documentation, tests, and one guide reorder;
   `skip_specs: true` is the correct shape. If review finds the README is a
   distribution requirement rather than a docs surface, a follow-up change can
   amend the distribution spec with a scenario; this change does not pre-empt
   that decision.

## Alternatives

- **Keep the README as a navigation page.** Rejected: the reader still jumps
  once, and the GitHub first screen remains an internal engineering page.
- **Add a separate user-guide page under `docs/` and point the README at it.**
  Rejected: the generated manual is already the user guide; a new page adds a hop
  and a second place for commands to drift.
- **Create `CONTRIBUTING.md` for the developer surface.** Rejected: AGENTS,
  60-dev-loop, and 00-index already own the three developer questions; a fourth
  file would be the third developer entry the repo's rules warn about.
- **Rewrite the pack README in the same change.** Rejected: it is a 321-line
  package page with its own install-surface test; changing it now doubles the
  review surface before npm publication is decided.
- **Amend the distribution spec's install-surface requirement.** Rejected for
  this change: the requirement currently owns the pack README and the manual,
  and no product behavior changes. A docs contract test is the right detector;
  a spec delta would claim a behavior change that does not exist.
- **Keep the `bsim()` shell function.** Rejected: it documents a function that
  expands an unset `$DSH_HOME` to `/profiles/...`; defining the default is
  smaller and testable.
- **Regenerate fresh screenshots.** Rejected: the existing probe renders are
  real, token-free, and dated; a fresh probe adds a live-run dependency without
  improving the documentation contract. The images are labelled as dated
  evidence.
- **Translate the README to Chinese now.** Rejected: the canonical docs and the
  pack README are English, the manual is Chinese, and there is no reader
  evidence for a switch. Language stays a separate content decision.

## Risks / Trade-offs

- **Command duplication across README, manual, pack README, 66, and 68** → the
  subset test covers README/manual; the owner rule and D113 keep the other
  carriers as pointers. The pack README remains phase 2.
- **The manual is generated** → every edit goes through
  `checks/release/export-dist.mjs` and `pnpm export-dist`; the release gate
  checks the four header facts only, so a body hand edit is not detected — the
  rule is edit the source and regenerate.
- **D95's twelve headings are fixed** → reorder content, not headings; a future
  heading change needs its own decision and test update.
- **The README install anchor changes** → update `AGENTS.md` in the same diff;
  `docs-links` would catch a stale anchor.
- **Screenshot rot** → two dated probe images, alt text, and a recorded re-shoot
  trigger when the UI changes; no claim that they are current UI.
- **Cold-read proxy is not a human** → the review records it as a controlled
  observation and leaves L4/user acceptance as a named open check; the card's
  user acceptance remains the close gate.
- **Language mismatch** → README English and manual Chinese is the current
  deliberate state; D113 records the owner rule, not a language decision.
- **Scope creep** → 66 is the only extra guide edit; pack README, spec delta,
  new CONTRIBUTING, and a fresh probe are explicitly out.

## Migration Plan

1. Add the red `readme-manual-commands` test and capture its failure against the
   current README.
2. Copy the two dated probe screenshots to `docs/assets/` and add alt text.
3. Rewrite the manual template in `checks/release/export-dist.mjs`, regenerate
   `_dist/安装手册.md`, and run the manual-shape, manual-facts, and
   install-surface tests.
4. Rewrite the root README, update the `AGENTS.md` anchor, fix the 66 bootstrap
   order, add the 68 owner sentence and the 00-index route, and add D113.
5. Run the command-subset test (green), the cold-read proxy, and the clean-shell
   `$DSH_HOME` check; record the observations in the Delivery Record.
6. Run `pnpm verify`, `pnpm test`, and `pnpm openspec:check`; perform the
   independent review; archive with `--skip-specs` after the card's acceptance
   is satisfied.

## Cold-read evidence

**Method:** an agent proxy (not a human) was given only the README text, no tools
and no repository context, on 2026-11-08. The proxy answered all seven questions
correctly: the product, the outcome, the prerequisites, the first command, the
first simulation, the artifact tree, and the troubleshooting/manual route. It
identified the local tarball as the only available install path and npm/registry
as explicitly "after publication"; it did not treat an unpublished path as
current. This is a controlled observation, not the card's human reader
(acceptance #1), which remains open.

**Gaps it named, and their disposition:**

- Tarball provenance → README now says the tarball is the received file or
  `_dist/` in a checkout, and the manual pins its name and SHA-256.
- Unnumbered steps / "skip step 1" → the install commands now carry 1/2/3
  comments.
- Restart procedure / stop command → README says stop the running process
  (Ctrl-C) and start it again.
- Port 3132 → "the default; pass another free port if it is busy".
- Node "22.19+ or 24+" → "22.19+ on 22.x or 24+".
- Model credential location → "DSH Settings or the environment".
- Activation evidence → "no `did not activate` on startup stderr", plus the
  real start as the positive check.
- Undefined BP/H0/H1/H2 → glossed in the install section before the first
  simulation.
- CLI scope → "`init` only creates the run bundle; the phase skills drive it,
  and the run-local `bsim status` shows the next step".
- Manual language/availability → "Chinese install manual, ships beside the
  tarball".
- Support route → "open an issue in this repository".
- Status jargon → "automated page probe", "recorded observation", "no human
  end-to-end walkthrough".

**Remaining gaps, deliberately deferred to the manual:** the exact
`--from-default-profile` copy/repair semantics, the review-type CLI slugs beyond
`decision_review`, no-workspace behavior, publish destination/reversibility,
slug-collision detail, the `state.json` schema, and the panel-independence
mechanics. These gaps do not block the proxy pass; the manual is the complete
contract, and the card's human acceptance #1 remains open. The agent proxy is a
controlled observation, not the card's human
acceptance #9; that acceptance remains open.
