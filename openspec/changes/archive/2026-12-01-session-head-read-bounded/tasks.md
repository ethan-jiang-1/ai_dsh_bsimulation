# Tasks

## 1. Read what the answer needs

- [x] 1.1 Red first: `tests/lib/evidence/session-log-cost.spec.mjs` builds a candidate
  whose first frame is a valid subagent header and whose tail is not a frame; the
  candidate must be listed (a whole-file scan rejects it) (`.spec.mjs`, lib lane)
- [x] 1.2 `forEachSessionHeadEvent` and `readSessionHeader` read a prefix via
  `readHeadBytes`; `scanFrames(..., { allowTruncated: true })` keeps complete frames of a
  truncated prefix; `readHeadFrames` grows the cap up to 8 MiB when the first frame does
  not fit
- [x] 1.3 `findWorkspaceSessions` reads the header first and summarizes only the logs
  whose `cwd` matches the run or workspace
- [x] 1.4 Docs: none required — the module comments now say what the head read costs

## 2. Sighting

- [x] 2.1 Real entry: `DSH_HOME=~/.dsh bsim trace --json` on `case-reviewed`
  (session id not in that home): **1m58s -> 3.1s**, user CPU 1m7s -> 0.3s; output JSON
  parses; `DSH_HOME=<empty>` stays ~0.07s
- [x] 2.2 Falsifier: revert the head read (strict `scanFrames` over `readFileSync`);
  the named regression goes red (`0 !== 1` children listed)

## Delivery Record

- 外部行为: a lookup over a populated session store returns the same listing in a
  fraction of the time; no log's tail is read to decide whether it belongs here (a
  readable header with a corrupt body now surfaces as `unavailable`)
- 影响面: `openspec/changes/session-head-read-bounded/`,
  `_backlog/bugs/BUG-335-session-lookup-scans-whole-home.md`,
  `packages/bizsim-pack/src/lib/session-log.mjs`,
  `packages/bizsim-pack/src/lib/trace.mjs`,
  `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/README.md`,
  `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: session discovery and projection output — a reader that skips a valid
  candidate or lists an unrelated one; no state, schema, or browser surface
- 选层理由: the contract is "one candidate is read from its head", which a fixture
  store answers exactly; the 4.3 GB home only confirms the magnitude and is not
  reproducible in CI
- 台阶: n/a (pack library)
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test
  tests/lib/evidence/session-log-cost.spec.mjs` (red 0/1 -> green 2/2, including a
  first frame larger than the row head);
  `tests/lib/evidence/{session-log,trace,trace-run}.spec.mjs` (15/31/3 green);
  `bsim trace --json` against `~/.dsh` and an empty home; `pnpm backlog:prove-red BUG-335-…`
- 证据坐标: `tests/lib/evidence/session-log-cost.spec.mjs :: a candidate log is read
  from its head, not to its end`
- 先红检查: with the whole-file read the junk tail makes `scanFrames` return null, the
  candidate is dropped, and the listing is empty — the named case reads exactly that
- 未执行的检查: a home with tens of thousands of candidates (the candidate-count axis
  belongs to the issue, not here)

## Deviation Register

- The card's 修好判据 first named `session-lookup-cost.spec.mjs`; the file landed as
  `tests/lib/evidence/session-log-cost.spec.mjs` beside the suite it extends, and the
  card records the final coordinate.
