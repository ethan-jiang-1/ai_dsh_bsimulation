# Tasks

## 1. Red test

- [x] 1.1 `tests/checks/backlog/prove-red.test.mjs` :: `a reverse patch that contains a fenced code line is read whole`

## 2. Implementation

- [x] 2.1 `tools/backlog/card.mjs::redGreenEvidence`: the closing fence is an own-line ``` (optional trailing whitespace), so an inner ` ```sh ` does not truncate the patch

## 3. Sighting

- [x] 3.1 Real entry: `pnpm backlog:prove-red BUG-108-pack-readme-install-dev-commands` reads the README patch whole once the card is written
- [x] 3.2 Falsifier: restore the sub-string close; the named regression truncates and its apply fails

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added case
- [x] 4.2 `pnpm backlog:prove-red BUG-116-evidence-fence-truncation`; record RED then GREEN
- [x] 4.3 `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`

## Delivery Record

- 外部行为: a card's `## 红绿证据` reverse patch is read to the card's own closing fence even when the patch quotes a code fence (` ```sh ` in context or a `-```sh` change), so `pnpm backlog:prove-red` can prove documentation fixes.
- 影响面: `tools/backlog/card.mjs`, `tests/checks/backlog/prove-red.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new test run by name before the fix (red: the patch truncated at the inner ` ```sh ` line); after the fix the extracted patch applies end to end to a README that quotes a fence, a longer outer fence (the Markdown escape) parses with its matching close, and `node --test tests/checks/backlog/*.test.mjs` (27 pass); `pnpm test:census` (174 suites; prove-red +1); `pnpm test:checks`, `pnpm verify:fast`; `pnpm backlog:prove-red BUG-116-evidence-fence-truncation`; the install-guidance README patch now parses whole.
- 证据坐标: `tests/checks/backlog/prove-red.test.mjs` :: `a reverse patch that contains a fenced code line is read whole`.
- 先红检查: before the fix `redGreenEvidence` returned a patch that ended before `+pnpm dsh …` (the first inner fence), and `git apply` on it reports `corrupt patch`; the new test failed on `evidence.patch.includes('+pnpm dsh …')`.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (card tooling).

## Deviation Register

- none: no deviation; the capture still ends at the section boundary, and a bare ``` line cannot occur inside a valid unified diff.
