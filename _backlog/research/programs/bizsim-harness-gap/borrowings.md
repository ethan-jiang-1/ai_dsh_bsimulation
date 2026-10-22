---
topic: bizsim-harness-gap
intent: what to borrow and what to refuse from the old harness and deep research
---

# Borrowings — what to take, what to refuse

> Status: research. The old harness is reference, not a dependency. The
> deep-research repo is a structure/presentation reference, not a product to
> merge.

## From the old <old-harness>

### Take the semantic safety rails

| Idea | Why it is worth taking | Landing |
|---|---|---|
| H0 frame (GOAL fields) | A BP alone does not state the human's success measures, fixed constraints, or decision preferences | [human control](../../../issues/2026-10-22-h0-h1-decision-frame.md) |
| Pre-simulation authorization | The Basis is the material basis; it should be authorized before silent simulation | same card |
| D-ID accepted/revised | Only settled judgments may support a conclusion | [D-ID/FINAL](../../../issues/2026-10-22-did-acceptance-and-final-provenance.md) |
| Source kind/readiness/sensitivity | A file, a URL, a human statement, and a guess are not the same evidence | [source ledger](../../../issues/2026-10-22-source-ledger-and-handling.md) |
| Bounded public research | One approved, finite, auditable batch; no silent egress | [bounded research](../../../issues/2026-10-22-bounded-public-research.md) |
| Candidate minimum | A plan needs workstreams, KPIs, triggers, and owners, not strategy prose | [candidate minimum](../../../issues/2026-10-22-candidate-plan-minimum.md) |
| Hard stop / blocked | A true blocker must be routable without faking progress | [failure/rerun](../../../issues/2026-10-22-failure-and-rerun-surface.md) |
| Pure calculator | The model should not do mental arithmetic | [calculator](../../../issues/2026-10-22-deterministic-calculator.md) |
| Run record/index | Continuation should be a lookup, not archaeology | [run identity](../../../issues/2026-10-22-run-identity-and-index.md) |

### Refuse the ceremony

| Idea | Why not |
|---|---|
| 10-node H/A graph + 10×7 stage matrix | One `phase` + `status` + NODES table is enough for one BP; the graph adds combinations without a second consumer. |
| 7-column gate log, operation ids, `recover`, freshness table | `advance` recomputes every gate and `bsim` writes atomically; a stale PASS cannot exist. DSH session log is the event source. |
| Full knowledge library (K/KM/SRC revisions, map algebra, derived-extract DAG) | The old flagship run did not use it; a run-local source ledger is the cheap 80%. |
| Multi-tenant Project Runtime / shared revisions | One user; portable bundles are an advantage; revisit only via [T-006](../../../triggers.md). |
| 15-field FINAL metadata + descriptor/event binding | A five-line header plus a source map carries the value; the rest is audit ceremony. |
| 17 playbooks | One playbook with a failure table and an H-node table. |
| Error-code registry + repair-spec tree | Clear prose plus the audit row is enough for this repo; a small code table is optional (`watch`). |
| 14k-line charter/ops/playbook | The current CHARTER + specs + skills are the DSH-native carrier; do not add a second authority. |

## From `<local-research>`

### Take the research organization

The useful part is not its Deep Research product; it is how it stores research:

```text
research-workspace/
  <topic>/
    question.md
    plan.md
    topics.md
    leads.md
    findings.md
    evidence/…
    review.md
    final.md
  templates/run/…
  method-library.md
  NODES.md
```

and its `_backlog/research/README.md` contract:

- research material is **indexed**, not dumped;
- multiple materials on one topic live in a **topic subdirectory**; a single
  material may stay at the root;
- frontmatter uses `topic` + `intent`, not a second `status`;
- lifecycle follows the consuming card; archive when the last consumer closes.

We adopted exactly that shape:

- this program lives in `programs/bizsim-harness-gap/`;
- existing evidence moved to `evidence/`; the dated review moved to `reviews/`;
- candidates are **not issues** until promoted;
- the research README is the single index.

### Borrow lightly, not now

- **Run driver / one-command observation** — the deep-research repo has a
  `dev/run-driver.mjs up` that starts/reuses a channel, verifies the browser,
  and prints the URL. Our `probes/e2e/session.mjs` already starts the GUI and
  Chrome and joins the page to the session log; keep ours, borrow the
  “one command, one observation” framing.
- **Project map / task-entry matrix** — a single page that routes “run / debug /
  change / install” to the right command. Our `00-index` is close; a future
  `docs/project-map.md` can be added if the index grows.
- **Dynamic research DAG / breadth-depth cells** — relevant only when a BizSim
  run needs multi-branch evidence acquisition; watch, do not build.

### Refuse

- Its four research presets, client surface, pack, search-provider A/B, and
  evaluation harness; those solve a different product.
- Its DAG/worker scheduling until a real BizSim research workload exists.

## From DSH itself

Keep the existing carriers: preset + skills + Agent Team + subagent + ask-user +
present + session log + client slots + probes. The DSH host is the skeleton; do
not invent a parallel runtime, a second event store, or a second state writer.

## How this surpasses the old project

Not by being smaller for its own sake; by being **more honest per artifact**:

1. **Fewer carriers, stronger gates**: one phase graph, one state writer, one
   event source; each gate can go red on a malformed artifact.
2. **Reproducible observation**: the real page + session log join, not a
   screenshot alone; the old harness did not have this.
3. **Evidence identity**: source ledger + D-ID status + iteration binding; the
   old harness had the concepts but its flagship run did not use them.
4. **Research before issue**: this program keeps the broad gap map, and only
   promotes candidates after review; the old harness's plans often became
   ceremony.
5. **Tests as the contract**: every promoted candidate carries a negative test;
   no “green but hollow” gate.

## See also

- [Inventory](inventory.md)
- [Project goals](project-goals.md)
- [Old blueprint](../../../_archive/research/2026-10-21-dsh-bizsim-plugin-blueprint.md)
