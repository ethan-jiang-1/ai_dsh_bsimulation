# Testing policy

> Read when: you are choosing the evidence for a change, adding a suite, or
> deciding whether a green run proves anything.

Green means "the product was proven", not "the tests I wrote passed". Four rules
keep it meaningful; a test that cannot fail on its target regression is
decoration, not evidence.

## Lanes: the suffix declares the cost and the entry

| Lane | Suffix / path | Command | What it may do | Budget |
|---|---|---|---|---|
| unit | `*.test.mjs` | `pnpm test:unit` | in-process; no child process | milliseconds |
| proc | `*.proc.test.mjs` | `pnpm test:proc` | spawn the product or a script | seconds |
| entry | `*.entry.test.mjs` | `pnpm test:entry` | real browser, host, or tarball | one per seam |
| checks | `tests/checks/` | `pnpm test:checks` | exercise the dev gates themselves | seconds |

`pnpm test` runs every lane. The runner (`checks/test/run.mjs`) is the only
entry: it discovers the tree, assigns each suite to exactly one lane, and refuses
an orphan, a lane with no owner, or a unit-lane suite that spawns. Rename the
file — do not silence the runner. An empty lane is a visible state and must name
its owner (`entry` → `client-module-graph`).

A suite that starts a child process is a `proc` suite even when it lives under
`tests/lib/`. The directory names the subject; the suffix names the evidence.

## Which evidence for which change

The left column is what you changed, not which file you edited. One change can
cross rows; give each row its own evidence.

| Change | Minimum evidence | Assembly / entry evidence | Anti-pattern |
|---|---|---|---|
| pure logic / state machine | unit: boundaries, malformed input, exact limits | none | spawn `bsim` to test a function |
| a gate's predicate | unit + one negative case per rejection path | `bsim check` on a real run bundle | testing only the accepting input; an empty input passes |
| CLI command surface | proc: exit code, stderr, file effects in a temp workspace | one real command through the tarball or entry lane | importing the handler and skipping the exit code |
| client UI (`src/client/**`) | contract (`accepted-contract consistency`) | real browser entry: four tabs, settings label, one error state | asserting effects through a fake React runtime |
| preset / skill / scaffold (model-visible) | structure contract (YAML, description, inject) | assembled surface snapshot + human diff review | a regex over the prompt text |
| pack / install / release | `pack-artifact` (identity, digest, version) | `pack-install`: real tarball → real profile → doctor | testing install logic and claiming an install |
| docs / templates / process | doc gates (`docs-links`, `terms`, `doc-contract`) | shape gate (`openspec:check`) | running the full suite for one sentence |
| the tests / harness themselves | their own suite + one red-capable guard | none | changing the preload without proving it runs |

## Four rules

1. **Real entry.** Take the evidence from the shape that ships: the tarball, the
   real Loader, the real browser. A hand-mounted fixture proves the contract,
   not the entry — label it `accepted-contract consistency`.
2. **Verify the world.** Assert the file, the log, the durable state; a keyword
   on the agent's own report lets a cheating agent pass.
3. **Prove it red.** Introduce the target regression, watch the check fail,
   restore. Record the red you saw, not the test you wrote.
4. **Visible skip.** A skipped case is a hole, not a pass. The runner fails a
   required lane when a case is skipped; an empty lane names its owner.

## Commands

```sh
pnpm test:unit      # the cheap lane; every commit
pnpm test           # all lanes, one process
pnpm test:coverage  # all lanes + the floor in checks/test/run.mjs
pnpm verify         # structure, pack, install, docs
```

## See also

- Run mechanics, the hermetic home, and the coverage scope: [tests/README](../tests/README.md)
- The five acceptance faces and evidence classes: [evaluation](evaluation.md)
- Which test proves which requirement: [spec-trace](spec-trace.md)
