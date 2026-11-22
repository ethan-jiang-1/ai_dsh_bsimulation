# Spec Delta — decision-brief

## ADDED Requirements

### Requirement: The pack output is never the case

`bsim pack <runDir> --out <file>` SHALL refuse a target that is inside the case it
renders — spelled inside it, or reaching it through a symbolic link — before
writing anything, and SHALL name the target. The case SHALL stay byte-identical and
an ordinary target outside the case SHALL still be written.

#### Scenario: A target inside the case

- **WHEN** `bsim pack <case> --out <case>/state.json` runs
- **THEN** the command refuses naming the target, `state.json` keeps its bytes, and
  no file is created

#### Scenario: A link that resolves into the case

- **WHEN** `--out` names a path outside the case that is a symbolic link resolving
  inside it
- **THEN** the command refuses and writes nothing through the link

#### Scenario: A target outside the case

- **WHEN** `--out` names an ordinary path outside the case
- **THEN** the rendered page is written there and the command reports the path

#### Scenario: No `--out`

- **WHEN** the command runs without `--out`
- **THEN** the page goes to stdout and the case is byte-identical
