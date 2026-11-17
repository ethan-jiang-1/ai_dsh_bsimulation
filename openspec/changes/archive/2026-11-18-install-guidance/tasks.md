# Tasks

## 1. Red tests

- [x] 1.1 `tests/checks/release/install-literals.test.mjs` :: `the published install block uses the installed dsh, not the checkout wrapper`
- [x] 1.2 `tests/checks/release/install-literals.test.mjs` :: `bsim setup's no-row error names the supported user install, not only link:`

## 2. Implementation

- [x] 2.1 `checks/gates/release.mjs`: `packInstallBlockProblems({readmeText})` and `setupHintProblems({setupText})`
- [x] 2.2 `packages/bizsim-pack/README.md`: user-first Install block; checkout commands move to `## Development`; the repo manual reference becomes a URL
- [x] 2.3 `scripts/bsim/commands/setup.mjs`: the removed-flag hints name the supported install and mark `link:` development-only

## 3. Sighting

- [x] 3.1 Real entry: the pack README Install block runs with `dsh` (no `tools/dev`, no `pnpm`); `bsim setup --link` prints a hint that names the user install and labels link: dev
- [x] 3.2 Falsifier: restore `source tools/dev/env.sh` inside the Install block; the named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added cases
- [x] 4.2 `pnpm backlog:prove-red` for BUG-108/115; record RED then GREEN per card
- [x] 4.3 `pnpm export-dist` re-cut; `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`

## Delivery Record

- 外部行为: the published pack README's Install section uses the installed `dsh` (and `dsh plugin --profile … add <spec>`), the checkout commands live in a `## Development` section, and `bsim setup`'s removed `--link` hint names the supported tarball/registry install while marking `link:` as development-only.
- 影响面: `packages/bizsim-pack/README.md`, `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `checks/gates/release.mjs`, `tests/checks/release/install-literals.test.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `tools/backlog/card.mjs`, `checks/gates/docs-links.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new tests run by name before the fix (both red: the README install block used the checkout form, the `link` hint named only `link:`); after the fix `node --test tests/checks/release/install-literals.test.mjs` (9 pass, including the artifact record after the re-cut); `pnpm test:census` (174 suites; install-literals +2); `pnpm test:checks`, `pnpm verify:fast` after the re-cut; `pnpm backlog:prove-red` for BUG-108/115; both predicates are wired into `checkRelease`, so the gate enforces them (not only the tests); a real `bsim setup --link` probe prints the user install and labels link development-only.
- 证据坐标: `tests/checks/release/install-literals.test.mjs` :: `the published install block uses the installed dsh, not the checkout wrapper`, `bsim setup's no-row error names the supported user install, not only link:`.
- 先红检查: before the fix `packInstallBlockProblems(pack README)` returned the checkout-form problem and `setupHintProblems(setup.mjs)` returned the link-only problem; both tests failed at their first assertion, and the negatives (a doctored dev block, a link-only row, a README without an Install section) keep their red.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (documentation and CLI text).

## Review and corrections

The independent review found: the card's reverse patch carried a fragment link to `#development` that `docs-links` read as a card-local anchor (blocking); the predicates were test-only; the checkout needles were narrow; and the README kept a pre-existing `## Development install` section above Install that led a published reader with the checkout form and duplicated the new section. All were fixed before archive: the README now has one user-first Install section, one `## Development` section, and a `## Agent Teams and profile limits` section; the predicates reject `source ./tools/dev/…`, `tools/dev/…`, `pnpm dsh`/`pnpm --dir`, and an `add link:` install spec, and `checkRelease` calls both.

## Deviation Register

- deviation: `tools/backlog/card.mjs` changed inside this change's window as its own fix change (`evidence-fence-parse`, BUG-116) — this change's README reverse patch needed the parser to read a fenced line. It is listed in 影响面 so the window reconciles; the parser has its own card, change, and review. `checks/gates/docs-links.mjs` changed in the same window as its own change (`evidence-vs-prose`, BUG-117) — this card's README reverse patch quotes a pack-relative link, which that change stops resolving as prose.
