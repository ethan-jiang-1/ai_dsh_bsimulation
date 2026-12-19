# Design

## Context

- Checked rejected: R-032/R-033/R-034/R-035/R-036; no new route or schema change. One grammar owner (`document.ts`) and existing gates own the checks.
- Cluster D is the Round 1 C6 candidate cluster (Markdown round-trip, gates, and projection self-consistency). The change keeps writer escaping and gate parsing in one grammar.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-837 | `cell()` note `see <!-- draft`, lone CR/fence, feedback cells each with a single backtick | ledger self-read fails G21/G4/G11/G12 | `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: ledger cell escapes markdown structure and normalizes CR without breaking self-reads |
| BUG-838 | change fields `margin \`a` / `calc \`b`; two gaps beginning `CAC:` | `writeBrief` returns ok but `checkBrief` G11/G15 | `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: writeBrief renders change and gap cells that checkBrief accepts |
| BUG-845 | directory `RUN_RECORD.md`, file where `pev/a` expected | `runGate` throws `RUN_RECORD.md ...`; raw ENOTDIR + host path | `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: runGate returns structured errors without host paths when state reads fail |
| BUG-846 | lone backtick before `<!--`, `` `` `-->` ``, header key after first section, same-name H2/H3 in either order | G21 bypass, G16 cross-boundary capture, G8 order asymmetry | `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: markdown comment, header and duplicate-heading grammar fail closed symmetrically |
| BUG-847 | forged brief region with the authored digest; reviewed CURRENT Gate line changed | brief/final gate accept forged prose; structure gate ignores Gate tamper | `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: brief gate re-renders the authored brief and structure checks the reviewed Gate line |
| BUG-848 | `role:{toString:null}`, `runGate('toString/structure')`, `computeWhatIfMetric('toString',{})`, duplicate cfo + missing `- Run:` | gate crash / Object.prototype function text / crash / false-green panel | `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: gates and calculators stay total for prototype-shaped lookups and panel seat claims |
| BUG-849 | `model.derived` duplicate and missing `metric_id` | scenario gate `ok:true`; Studio emits `999999999` duplicate | `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: scenario gate and studio reject duplicate or missing metric ids |

## Goals / Non-Goals

- Goal: make every writer output parseable by the same grammar, and every gate total, own-key safe, and based on re-derived authored truth.
- Non-Goal: no new schema field, no state transition change, no new gate name, no change to legal artifacts.

## Decisions

1. **Cells and parser roundtrip** — `ledger.cell` and `brief-render.cell` share the same escaping contract (backslash, pipe, backtick, `<!--`/`-->`, CR/LF). `renderGaps` backslash-escapes a leading `<key>:` so a gap is not a G15 key. `inlineCodeEnd` ignores escaped ticks; `commentClose`/`stripComments` skip an unclosed tick run and keep scanning for real markers instead of swallowing the rest of the line. `parseDocument` stops the document header at the first section start; `headerOf` names G16 for a requested key after the first section; every same-name section participates in `flatAmbiguous`.
2. **Total gates** — `runGate` wraps the preflight `runSchemaVersion` read and returns `{gate,ok:false,errors}`; `runSchemaVersion` failures are artifact errors. `caseFiles.list/dirents` normalize failed readdir to an artifact-relative `fsFailureClauseOf` error, preserving code/syscall. `evaluateGate` already catches Grammar/ArtifactRead errors.
3. **Self-declared digest is not proof** — both brief and final gates compare the actual region body with `readRegion(renderBriefText(status.brief,digest)).body`; `structure` derives the `- Gate:` line for reviewed from `review_route` + `candidate_disposition` instead of an unconditional null.
4. **Own-key and non-crashing reads** — `asText` accepts objects only when `toString` is callable and returns a string; all formula/domain/label lookups use `Object.hasOwn`; panel rejects duplicate lens and missing `- Run:`; scenario gate rejects blank/duplicate `metric_id`; Studio drops duplicate/blank metric ids.
5. **Symlink-leaf write regression** — the BUG-821 canonical read target must coexist with O_NOFOLLOW leaf refusal: `appendContained` opens the lexical target path (still after `assertContainedPath` validation), so in-case symlink leaves remain rejected.

## Alternatives

- Promote to openspec/rejected/: no (restores existing artifact grammar and decision-brief/scenario contracts)
- Alternative not chosen: repair each writer separately with ad-hoc escaping; one shared cell contract keeps ledger and brief from drifting.

## Risks / Trade-offs

- Additional rejections may surface on previously tolerated malformed input; the existing valid docs and gates remain covered by the adjacent run (`tests/lib/gates` plus the four method specs plus run-record/human-control/state = 25 files 353 tests).
- Existing brief regions produced by the old escaping writer (unpaired backtick in a change cell or a raw `CAC:` gap) fail the new re-render comparison until the operator runs `bsim brief --write` once; this is intentional because a self-declared digest alone cannot authenticate such a region.
- `asText` tolerance hides a broken object's string form, but callers treat the fallback as missing data and the gate remains failed via required-column checks.
- `appendContained` keeps opening the lexical leaf after validation; outside/symlink escapes remain blocked by the pre-walk and O_NOFOLLOW.

## Migration Plan

none
