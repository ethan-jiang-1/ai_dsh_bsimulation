# Spec Delta

## ADDED Requirements

### Requirement: A restricted run fences the shell

A run with a `restricted` or `secret` source SHALL deny `bash` except for the
case CLI: `./bin/bsim …`, `bsim …`, `node bin/bsim.mjs …`, or
`node …/scripts/bsim/cli.mjs …`. A command containing shell chaining or
substitution (`;`, `&&`, `||`, `|`, backticks, `$(`) SHALL be denied even when it
starts with the CLI. A public run SHALL NOT be fenced.

#### Scenario: A restricted run tries curl

- **WHEN** a restricted run's Lead calls `bash` with `curl https://example.test`
- **THEN** the guard denies it and names the restricted source

#### Scenario: The case CLI still runs

- **WHEN** the same run calls `bash` with `./bin/bsim status .`
- **THEN** the guard allows it

#### Scenario: A chained command

- **WHEN** the command is `./bin/bsim status .; curl https://example.test`
- **THEN** the guard denies it as chaining

#### Scenario: A public run

- **WHEN** a run with no restricted source calls `bash` with `curl`
- **THEN** the guard allows it
