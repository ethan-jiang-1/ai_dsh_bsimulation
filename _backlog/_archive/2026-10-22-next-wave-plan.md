# Next-wave plan after the first-wave framework

- date: 2026-10-22
- status: archived 2026-10-22; partly executed (HITL landed), the cockpit and
  later cards are still pending
- first wave: framework is complete enough (G9 complete)

## Cards

| Card | Type | Changes | Owner capability | Why |
|---|---|---:|---|---|
| [sample-2 H1 adjudication](../issues/2026-10-22-sample-2-h1-adjudication.md) | human decision | **0** | none | existing run; no repo behavior change |
| [headless HITL answerer](../_archive/2026-10-22-headless-hitl-answerer.md) | feature | **1** | `run-protocol` | one HITL answerer contract, one red test |
| [client cockpit](../issues/2026-10-22-client-cockpit.md) | feature | **1** | new `cockpit` | new UI capability; host projection + tab are one landing |

## Order

1. **H1 adjudication** — human-owned; do not code around it. The PEV gate now
   correctly blocks `runs/sample-2`.
2. **Headless HITL answerer** — unblocks real autonomous runs; choose this as
   the first code slice.
3. **Client cockpit** — makes the run visible; larger because it needs a host
   read projection and a client bundle.
4. Pack `lib/`/npm release and sandbox backend are separate later cards; they
   are not part of this three-card slice.

## Rules

- Start with `_backlog` card → OpenSpec change; no direct code.
- One change per card by default; split only at independent capability/contract
  or landing boundaries.
- H1/H2 remain human; an answerer or cockpit must not fake them.
- Keep `runtime/harness-home`; no global DSH writes.

## First slice acceptance

- `headless-hitl-answerer` change created and approved (L2).
- Red test for a headless `ask_user_question` with a run-scoped answer file.
- Missing answer fails closed.
- `pnpm verify`, `pnpm test`, `openspec validate --strict` green.
