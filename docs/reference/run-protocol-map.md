# Run-protocol reading map

> Read when: you need one `run-protocol` requirement but do not want to scan the
> whole spec.

This is a **derived reading map**, not authority. The normative text is
[openspec/specs/run-protocol/spec.md](../../openspec/specs/run-protocol/spec.md);
the requirement→proof table is [spec-trace](spec-trace.md). The map groups
the requirements by the concern a task usually starts from, so a reader can load
one section and then open only the named requirement(s).

## State, phase, and identity

Read with [run-state](../architecture/run-state.md).

- `Phases advance only through bsim`
- `state.json has exactly one writer`
- `A writer's lock wait is a deployable budget`
- `A malformed wait budget is refused before the writer waits`
- `BP and Basis are frozen`
- `State mutation commits state.json and derived CURRENT.md atomically`
- `A frozen BP copy names its source`
- `Runs are listed without selecting a latest`
- `The run index is derived data`
- `The run-set index is manual and derived`
- `A run's identity record is write-once`
- `A current run's rerun is a material iteration`
- `Rerun directory rotation rejects target collisions and rolls back partial moves`
- `A rerun commits as one transaction`
- `A case archive excludes DSH session logs`
- `An accepted question reads back verbatim`
- `A machine fact precedes the user note in a decision row`
- `A command names a missing or unreadable artifact`
- `A CLI command refuses a malformed flag or a wrong-kind artifact by name`
- `A path target is a string without NUL`
- `A decision id is issued once and never reused`
- `init refuses a question that would break RUN.md structure`

## Human control and decisions

Read with [run-state](../architecture/run-state.md) and [roles-and-pev](../architecture/roles-and-pev.md).

- `Headless HITL answers are run-scoped and fail closed`
- `Decisions carry provenance`
- `H2 disposition is recorded at the review route`
- `H0 writes a confirmed frame`
- `A v11 run declares a run posture`
- `H0 creates the case from the BP it read`
- `Run posture values are closed enums`
- `The Basis is authorized before simulation`
- `The review route is a human decision`
- `Decision options are finite and phase-bound`
- `Candidate decisions are finite and name a real candidate`
- `A block is a human-routed control state`

## Case entry and navigation

Read with the case manual, [scaffold/AGENTS.md](../../packages/bizsim-pack/scaffold/AGENTS.md).

- `The case compass is derived`
- `The compass names the run posture`
- `A case records its delivery language`
- `The entry skill resolves from the case state`
- `The H0 question is the cover question`
- `The case entry is bounded`
- `The run-set view uses case language`

## Evidence, PEV, research, and feedback

Read with [traces-and-feedback](../architecture/traces-and-feedback.md).

- `Evidence names the iteration and digest it used`
- `PEV follows the active candidate`
- `PEV binds the digest it verified`
- `Feedback carries a finite route`
- `Research results are recorded with provenance`
- `Current research is one approved, frozen batch`
- `HITL web egress guard fails closed on non-object research/plan.json`
- `Session-log access uses one supported-generation adapter`
- `Session log streaming readers skip non-object JSONL rows without crashing`
- `A closed run keeps a frozen trace summary`
- `The effective agent preset is the last selection event`
- `The trace gate identifies a Lead run without prompt prose`
- `The trace projection reports child sessions`
- `Multi-role trajectory diagnosis analyzes a run's session tree read-only from its bucket or a DSH export ZIP`
- `Full runs use fixed subagent roles`
- `A run has one durable goal`
- `The run goal yields at every human checkpoint`

## Portability, pack, and publish

Read with [data-and-storage](../architecture/data-and-storage.md) and [standalone](../distribution/standalone.md).

- `A run records and enforces its agent pack`
- `A case entry and discovery are relocatable`
- `A closed run is unpublished until publish`
- `Publish accepts a portable present receipt`
- `A case continues under a compatible pack by explicit acceptance`
- `A case migrates by copy-forward`
- `A case cannot be created inside a DSH-owned root`
- `Persisted case evidence carries portable paths`

## Lifecycle and method

Read with [standalone](../distribution/standalone.md) and [release](../distribution/release.md).

- `bsim calc reads only numeric basis values`
- `Formula calculation accepts only finite numbers and non-empty numeric strings`
- `Basis digest calculation fails closed on corrupt state or non-object sources ledger`
- `Export writes a verifiable case package`
- `Import verifies a package and creates a new case`
- `An imported case carries no foreign session pointer`
- `Archive, restore, and purge are explicit lifecycle commands`
- `The archive move is a real-directory operation`
- `Case-domain commands and helpers read and write through contained channels`
- `Case lifecycle moves, identity transfers, and external outputs use shared operation skeletons`
- `Case and JSON readers return discriminated ReadResult states without swallowing escapes`
- `Calc, research, and archive import readers reject non-object JSON explicitly`
- `Core boundary modules declare nullable signatures, branded path types, and exhaustive switches`

## Human-facing protocol

- `User-facing run output follows the case language`
- `Each completed phase ends with a five-line executive brief`
- `Each human checkpoint is one decision card`

## See also

- The normative spec: [run-protocol](../../openspec/specs/run-protocol/spec.md)
- The requirement-to-proof table: [spec-trace](spec-trace.md)
- Phases and the state writer: [run-state](../architecture/run-state.md)
