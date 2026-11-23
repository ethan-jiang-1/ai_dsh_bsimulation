## ADDED Requirements

### Requirement: Case-domain commands and helpers read and write through contained channels

Case-domain reads and writes in `research.mjs`, `calc`, `rerun`, `runs` (`listRuns` and `index`), `new-case`, `check`, and cockpit `routes` SHALL route through `caseFiles`, `writeAtomic`, `assertRealPath`, `readState`, or shared kernel helpers rather than uncontained `node:fs` calls. `write.mjs#appendContained` SHALL open the target leaf with `O_NOFOLLOW` and verify `fstatSync(fd).isFile()`, refusing a symlinked or non-regular leaf with `GrammarError` (`G18` or `G19`).

#### Scenario: appendContained refuses a symlinked leaf at open time

- **WHEN** `appendContained` targets a leaf path inside the case that is a symlink (including when opened with `O_NOFOLLOW`)
- **THEN** `appendContained` refuses the write naming `G18` and writes nothing through the link

#### Scenario: rerun rotates directories through contained real paths

- **WHEN** `bsim rerun` moves iteration directories to `history/iter-<n>` and resets templates while a target directory or `history` segment is a symlink escaping the case
- **THEN** `bsim rerun` fails closed without writing outside the case

#### Scenario: bsim index writes INDEX.md through atomic contained write

- **WHEN** `bsim index --workspace <dir>` writes `INDEX.md` while `INDEX.md` is a symlink inside the run set
- **THEN** `bsim index` refuses to overwrite through the symlink
