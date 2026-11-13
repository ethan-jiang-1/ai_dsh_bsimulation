# Design

## Context

The pack ships five presets, their patches, twelve skill descriptions, a client
inject list, and a composition of 197 rows in a clean profile. All of it is
model-visible, and none of it had an assembled artifact: changes were caught by
regexes over source text, or not at all. DSH's answer is a recorded-session
transcript; a real recording needs a model, and this machine has no credential
(`MISSING_CREDENTIAL: llm-deepseek`, 2026-11-13). The keyless half — the
assembled menu — is still worth pinning, and it is the prerequisite for a replay
fixture.

## Goals / Non-Goals

**Goals.** One canonical JSON of the assembled surface, recorded from the
installed tarball; a part-level diff a human reviews; a unit check on the pack
half and a clean-install check on the composition; the review rule written down.

**Non-Goals.** A recorded model turn (owner `recorded-turn-baseline`, blocked on
a credential); an authored fixture; a replay harness without a recording; prompt
quality assertions; any product behavior.

## Decisions

**D1. The surface is host + pack + client + presets + composition.** `host.version`
and `pack.version` pin the two inputs; `client.platform/inject` pins the browser
face; `presets[role]` carries the **verbatim patch text** and each skill's
`description`; `composition.ids` is the ordered `--dump-config` id list and
`composition.rows` the BizSim-owned blocks. JSON, 2-space, sorted deterministically.

**D2. The clean tarball install is the only recorder.** `profile-smoke` already
packs, installs into a temp `DSH_HOME`, and reads the real `--dump-config`;
`--record-surface` writes the snapshot from that install. The dev home can run
`surface.mjs --home ... --check` for a fast local red, but it is not authority:
a symlinked dev pack and developer overlays are not what ships.

**D3. The diff names the part.** `surfaceDiff` compares format/host/pack/client,
the preset roster, each preset's patch text and skill catalog, and the
composition; the message is `preset lead: skill catalog changed`, not a JSON
wall. The snapshot file is never hand-edited.

**D4. Two checks, two costs.** `tests/contracts/surface.spec.mjs` compares the
repo pack half on every `pnpm test` (milliseconds); `pack-install` compares the
full surface from the installed tarball (the gate that already pays for the
install). The spec's diff cases also prove the diff can fail.

**D5. Review is the point of the asset.** Re-record is `profile-smoke
--record-surface`, then a human reads the diff. The snapshot comment and README
say so; an auto-refresh command would invite postmortem-0002 behaviour (accepting
a wrong expected value).

**D6. The recorded turn is deferred, not faked.** The exact blocker is recorded
in the card (`MISSING_CREDENTIAL`, no `DEEPSEEK_API_KEY`, no stored credential)
and the card is `需要人` with `blocked_by: human:owner`. No authored fixture is
substituted: it would prove the pipeline, not that a real model turn works.

## Alternatives

- **Keep regex pinning.** Rejected: it produced no reviewable diff and broke on
  every wording change.
- **Record from the dev home.** Rejected as authority: the dev pack is a
  symlink and the profile carries developer overlays; it is a fast local check
  only.
- **Author a session fixture.** Rejected: a synthetic transcript is the
  substitute DSH warns about; a real recording is the evidence.
- **Put the snapshot under `tests/fixtures/`.** Rejected: it is an evidence
  asset with a review ritual, not a throwaway fixture.

## Risks / Trade-offs

- **Host or pack bump changes 197 rows.** That is the intended signal; the
  snapshot pins both versions, and a re-record is reviewed.
- **Snapshot size.** ~30KB of JSON, diffed by part; acceptable for the value.
- **Review fatigue.** The part-level diff exists to keep it readable; if it
  becomes a rubber stamp, the `refresh` rule in the README is the stop signal.
- **Dev-home check can differ from the clean install.** It is labelled as a
  local fast check; the gate is `pack-install`.

## Migration Plan

1. `surface.mjs` + the unit spec land; the snapshot is recorded from the clean
   install.
2. `profile-smoke` compares it after `--dump-config`; `pack-install` gates it.
3. Docs point at the asset and the review rule; the recorded-turn card carries
   the rest.
4. Rollback removes the snapshot + check; no product state.
