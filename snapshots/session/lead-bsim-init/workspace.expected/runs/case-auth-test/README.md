# Case map

One case answers one business question. The runtime authority is `state.json`;
the content authority is the named artifact. This page is a static map: read it
only when lost. It is not a second state or a gate input.

| path | role | read | authority | created at |
|---|---|---|---|---|
| `AGENTS.md` | router | L0 (injected) | rules | init |
| `README.md` | this map | L1.5 | no | init |
| `CURRENT.md` | compass / cover | L0 (injected) | no | init/advance/status |
| `RUN.md` | identity + decision question | entry if the question is missing | question | init/H0 |
| `RUN_RECORD.md` | write-once identity | on demand | yes | init |
| `state.json` | machine state | on demand | yes | init |
| `reference/` | phase, owners, evidence, operations, communication | Ref / L1.5 | contract | init |
| `NODES.md` | v7 shim | old links only | no | init |
| `method-library.md` | v7 shim | old links only | no | init |
| `question-patterns.md` | v7 shim | old links only | no | init |
| `input/` | BP copy + provenance note (`BP.source.json`) | L2 | yes | init |
| `frame/` | H0 goal and frame | L2 | yes | init |
| `basis/` | B-* ledger and sources | L2 | yes | basis |
| `scenarios/` | driver tree and scenarios | L2 | yes | simulated |
| `work/` | analyst lenses and red team | L2 | yes | simulated |
| `research/` | approved research batch | L2 | yes | init |
| `panel/` | rubric, brief, verdicts | L2/L3 | yes | simulated |
| `assessment/` | assessment and D-* register | L2 | yes | simulated |
| `candidates/` | optional candidate plans and PEV-C | L2 | yes | candidates |
| `pev/` | bounded validation lanes | L3 | yes | simulated |
| `deliverables/` | FINAL | L2 | yes | closed |
| `decisions/` | human decision ledger | Ref | yes | init/H0 |
| `human/` | feedback and headless answers | Ref | yes | init |
| `logs/` | gate audit + present receipt | Ref | yes | init |
| `history/` | archived iterations | on demand | no | rerun |
| `journal.md` | curated run diary | Ref | yes | init |
| `TRACE.md` | derived execution projection | Ref | no | `bsim trace --write` |
| `bin/` | run-local `bsim` resolver (`BSIM_PACK`/installed profile/`PATH`) | when running commands | no | init |

Templates are scaffolds (`*.template.md`, `*.template.json`, `.example.json`):
copy one when the skill says so; a template is never evidence and never a pass.
A future phase's real artifact appears when the phase starts, not at `init`.
