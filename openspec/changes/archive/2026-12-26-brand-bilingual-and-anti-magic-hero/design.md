# Design

## Context

Deterministic software plane only. Registration owns native slots, brand owns the headline and intake owns card actions. Today the example edits and submits the native draft. No model-visible change.

- Checked rejected: R-037, R-038, R-039, R-040, R-041, R-042, R-043, R-044, R-045, R-046

## Goals / Non-Goals

Preserve the accepted desk and let owners verify a claim before sharing data. No product import of the prototype, new storage for business inputs, projection, case registration or calculation engine.

## Decisions

1. Keep the hero badge, workspace and pace row, intake order, attachment guidance and composer. Use token-based styles and bilingual dictionaries. Replace the redundant roadmap row with one route subtitle. Change the sample action only, not the eligibility checks for other intake actions.
2. Register one keyed main panel with guide and worked-result destinations. The footer and hero link open the calculation step; card three opens the result. Render the same explanatory numbers in both, not a fictional run. Test arithmetic independently: ceil(75000/499.2) = 151 and ceil((850000/14+75000)/499.2) = 272.
3. Keep navigation state local to the plugin; return to the originating panel or conversation without opening a session or replaying a draft. Restore focus, ignore duplicate opens and never restore stale content over another session. Host draft retention must pass the assembled-client round trip before shipping. Unavailable navigation reports a local error, not a submit fallback.
4. Observe existing case counts without scanning. Only confirmed zero plus unread shows emphasis. Remember successful viewing with a namespaced browser preference (boolean only), falling back to memory if unavailable. Dispose subscriptions. Use the existing hero mark for the compact startup text link only where neither sidebar nor options are exposed.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake | no fake case | unchanged | separate worked result | unchanged | preserve draft and attachments |
| ready / not_ready+HITL | unchanged | unchanged | unchanged | unchanged | retain pending asks and locks |
| legacy / error | unchanged | unchanged | unchanged | unchanged | no unlock or action fallback |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| sidebar.footer.action | SidebarRoot | Above Settings, wide flag available |
| main | ui-layout selectPanel | Key must be registered; null returns to conversation, not proof of draft retention |
| conversation.hero.options | ConversationContent | Requires a session; cannot be sole cold-start link |

- [ ] Verify missing workspace, failed case read and unavailable navigation.
- [ ] Verify rapid activation and session switches.
- [ ] Verify 390×820 and 1280×800 without overlaps or horizontal overflow.
- [ ] Verify keyboard activation, Escape and focus return.

## Alternatives

Retaining live submission behind a preview label could overwrite business input. Copying prototype sliders would create an unverified second calculator.

- Promote to openspec/rejected/: no (existing read-only and native input rules already cover the risks)

## Risks / Trade-offs

- Missing host slots → exercise real cold start; stop on a host gap rather than editing the vendor.
- Stale illustrative figures → pin both languages to the same arithmetic test. No sliders until the native specimen change.

## Migration Plan

No run or profile migration. Replace the live-demo and separate roadmap expectations together with their tests and copy documentation.
