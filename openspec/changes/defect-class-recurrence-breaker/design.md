# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` — R-049 (one change per issue; no file/layer splits),
  R-050 (frozen archived cards; `probes/analyze/defect-families.json` is the named home for historical
  defect families), R-051 (one verb per maintenance root), R-053 (no silent baseline relaxation),
  R-057 (no hardcoded arrays), R-058 (`CHARTER.md` stays a compact index), R-061 (no hand-copied
  machine-derivable fields). `openspec/triggers.md` — T-028 (periodic deprecation sweep) is adjacent
  but not fired.
- Plane: repo governance only. No deterministic product code and no model-visible asset moves.
- The mechanism this change replaces was prose: `docs/engineering/dev-loop.md` told a wave to
  register its family slug, `openspec/methods/bug-fix.md` told each card to record `## 修复编组`, and
  nothing consumed either.

## Goals / Non-Goals

**Goals**

1. A defect class has a stable, wave-free, registered key.
2. "This class was already patched" is countable from the ledger, and a card's declared round must
   match it.
3. Round 2 forces a written escalation or a written reason; round 3 refuses a local patch.
4. Historical cards are classified without editing them (R-050).

**Non-Goals**

- No 33rd gate (`GATE_LIST <= 32` is frozen; 12-05 and 12-14 both judged more meta-gates negative ROI).
- No new ledger: the registry already existed; this change gives it a consumer.
- No gate on `probe:escape-rate` (12-02 rejected promoting a probe to a gate).
- No cross-vendor review, no LLM judge (R-054), no doc ablation, no rule↔enforcer table — those are
  separate issues.

## Decisions

1. **A round is a distinct `opened` date, not a card count.** A wave that opens ten cards in one day
   is one round. Counting cards would have made every large wave look like a recurrence storm and
   would have made the number depend on how a wave was sliced.
2. **The ledger is the authority for both the class and the round.** `resolveClass` reads the
   registry's `bugs` mapping first, then frontmatter; the gate refuses a live card whose frontmatter
   disagrees with the registry. This is what makes the number non-self-reported — the exact failure
   that killed `defect-family-loop` in 24 hours.
3. **One reader, two callers.** `classGateErrors` lives in `tools/backlog/defect-class.ts`; both
   `tools/backlog/move.ts` and `checks/gates/openspec.ts` call it, and `probes/analyze/escape-rate.ts`
   resolves families through `resolveClass`. A second copy of "what is a class" is how the registry
   and the report drifted apart in the first place.
4. **Gate at `修就绪` / `已落修` / `已修`, not at card creation.** `调查中` may keep `family: none`:
   the class is unknown before diagnosis, and demanding it at creation would only produce a guess.
5. **`unclassified` is a historical bucket, refused on a live card.** Without that, an agent could
   dodge the recurrence gate by dumping every card into one bucket.
6. **A registered row must carry real metadata.** `label` equal to the slug, `owner`/`asset` equal to
   `-`, or `status: live` are placeholders and go red — a bare `live` row is a class nobody owns.
7. **Escalations are a closed set** (`input-space-matrix | fault-matrix | pbt | differential-oracle |
   mutant | single-owner`), and a named escalation must point at a file that exists. A free-text
   escalation would be a ritual field.
8. **Historical backfill is full, not incremental.** All 243 archived cards are mapped from their own
   `## 根因` into the registry's `bugs` map; 37 classes result and 29 of them span ≥2 dates. Without
   the backfill the first real exercise of the gate would have no history to count.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `classGateErrors` (live bug card) | `family: none` at `调查中` → allowed; at `修就绪`+ → red naming the registry | wave-scoped slug / non-kebab slug / date or ticket token → red with the mechanism-named example | archived card with a wave-scoped `family` → never reaches the gate (R-050); its class comes from `bugs` | a newly minted class row must carry real `label`/`owner`/`asset`/`status`, else red | n/a (no session state) | n/a (a card move is not retried; `backlog:move` is the only writer) |
| `resolveClass` (registry read) | missing file → empty ledger, every card `unmapped` → live card red | malformed JSON → empty ledger, same as missing | `BUG-074` vs `BUG-74` keys → padding-insensitive lookup | n/a | n/a | n/a |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| registry read (`loadClassLedger`) | not a path-taking guard; the file is a repo constant | unreadable/malformed JSON → empty ledger, and a live card then fails the "not registered" check rather than crashing the gate |

## Alternatives

- **Rewrite the 201 archived cards' `family` in place** — rejected by R-050 ("injecting `family:`
  into archived bug cards"), which also names `defect-families.json` as the correct home.
- **A 33rd gate named `defect-class`** — rejected: `GATE_LIST <= 32` is frozen and two prior
  researches judged more meta-gates negative ROI. The predicate lives inside the existing `openspec`
  gate and `backlog:move`.
- **Promote `probe:escape-rate` to a gate** — rejected by 12-02 ("把探针升成 gate" is an
  anti-pattern); the analyzer stays `show` and the *consumption point* changes.
- **Count cards instead of dates for the round** — rejected: it would make one wave of ten cards look
  like ten recurrences and tie the number to how a wave was sliced.
- **Let the card self-report the round (no ledger cross-check)** — rejected: that is exactly the
  soft-constraint decay 12-05 recorded.
- Promote to openspec/rejected/: no (this change adds a mechanism; it forbids no route)

## Risks / Trade-offs

- **A new ritual field is possible.** If `局部补丁理由` becomes boilerplate, the round-2 escape hatch
  is decorative. The mitigation is the round-3 refusal, which no wording can satisfy, plus the
  ledger-checked round number.
- **The backfill is a judgement.** 243 cards were classified from their own `## 根因`; 10 cards were
  flagged as genuinely ambiguous between two classes and one card (BUG-1008) is `unclassified`. The
  mapping lives in a reviewable JSON, not in card bodies, so a correction is a one-line edit.
- **A live card now needs a registry row before it can be ready.** That is the intended friction: an
  unclassified defect cannot be counted, and an uncountable defect cannot be recurrence-checked.
- **A class that is too broad hides a specific mechanism.** The backfill used mechanism-level slugs
  (`duplicated-rule-owner`, `host-grammar-parsegap`) rather than symptom-level ones for that reason.

## Migration Plan

- none: no run, profile, or spec identity moves. Archived cards keep their wave-scoped `family`
  forever; the registry maps them to classes.

## Open Questions

- none: the card's five open questions were decided in its `## 方案与取舍` (stable key = registered
  mechanism slug; mechanical round; no 降级自证; full backfill; 破壁验收 deferred).
