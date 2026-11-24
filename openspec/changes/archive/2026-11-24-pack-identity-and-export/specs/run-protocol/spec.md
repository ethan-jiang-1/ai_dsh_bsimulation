## ADDED Requirements

### Requirement: A case archive excludes DSH session logs

`bsim export` SHALL NOT include a file whose name is a DSH session log (`session.v<N>.jsonl` or its `.zstd` form), wherever it sits in the case tree, and the manifest's `excluded` list SHALL describe the bytes.

#### Scenario: A log inside the case

- **WHEN** `session.v19.jsonl` sits at the case root
- **THEN** the exported archive omits it
