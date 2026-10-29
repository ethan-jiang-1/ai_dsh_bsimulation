# npm DSH 0.2.1-rc.3 page/model turns (2026-10-27)

Controlled observation, not a keyless gate and not a claim about answer quality.
The point is that the **installed npm DSH release**, not the vendored source
launcher, mounted the pack on the real Web page and completed model turns with
the Lead preset and the expected session cwd.

## Environment

- macOS, Node `v22.23.1`.
- DSH from the npm install: `dsh 0.2.1-rc.3`.
- Pack `dsh-bizsim-pack@0.1.3` for the first page turns; the final 0.1.5 artifact is covered below.
- Model shown by the page: `DeepSeek-V4.1-Flash` with high reasoning; a
  dedicated home with a symlink to the existing local credential file (the
  credential file itself stays outside the evidence).
- Chrome headless through `probes/e2e/session.mjs`.

The probe gained `--dsh-bin <installed dsh>`, `--no-overlays`, and
`--chrome-profile <dir>` so it can exercise the release build without the
vendor source launcher or the dev-only overlays.

## Dedicated profile

Command shape:

```sh
HOME2="$PWD/runtime/e2e-npm013/home"
CASE="$HOME2/workspace-documents/deepseek-harness/default-workspace"
node probes/e2e/session.mjs \
  --dsh-bin "$(command -v dsh)" --no-overlays \
  --profile bizsim --dsh-home "$HOME2" \
  --chrome-profile "$PWD/runtime/e2e-npm013/chrome2" \
  --workspace "$CASE" \
  --prompt "Reply with exactly BIZSIM-NPM013-OK and stop." \
  --expect BIZSIM-NPM013-OK \
  --out "$PWD/runtime/e2e-npm013/turn2.png" \
  --port 3145 --cdp-port 9227
```

Result: `ok: true`, session `session-a5efe695…`, preset `lead`, cwd exactly the
case, page answer `BIZSIM-NPM013-OK`, 22 events, 1 turn, 0 tool errors. The
screenshot is local at `runtime/e2e-npm013/turn2.png`.

## A real case read

Same profile and case, prompt: read `CURRENT.md`; if it names the entry skill
`intake`, reply exactly `BIZSIM-CASE-OK`. Result: `ok: true`, session
`session-57b5178a…`, 29 events, 1 turn, 0 tool errors. The session timeline
contains `tool/call read {"file_path":"CURRENT.md"}` followed by `tool/result
ok` and the answer. Screenshot: `runtime/e2e-npm013/case-turn.png`.

## Reinstall keeps the case and the turn

Removed the pack from the profile, confirmed the case `state.json` remained,
reinstalled `0.1.3`, and ran another page turn. Result: `ok: true`, session
`session-8b144308…`, answer `BIZSIM-REINSTALL-OK`, 23 events, 1 turn, 0 tool
errors. Screenshot: `runtime/e2e-npm013/reinstall-turn.png`.

## Shared profile

A profile with a user-authored `locale: en`, `default: lead`, and
`workspace-controller` row was installed with `bsim setup` in shared mode. It
recorded `profileMode: shared`, `workspaceConfined: true` (the user row was
already under the home), and the bundle did not overwrite the rows. The page turn
returned `BIZSIM-SHARED-OK`, session `session-93099389…`, preset `lead`, exact
case cwd, 23 events, 1 turn, 0 tool errors. Screenshot:
`runtime/e2e-shared/turn.png`.

## 0.1.2 → 0.1.3 upgrade

A real 0.1.2 tarball was built from commit `c7cde8e`; a dedicated home was
installed, a case created, then 0.1.3 installed with `dsh plugin add`.

- Before upgrade: effective `default: lead`, `locale: zh` came from the bundle.
- Immediately after upgrade: the new polite bundle no longer supplied them, so
  the effective default became `standard` and the locale row lost its
  preference. This is the expected consequence of moving defaults into setup,
  and it is now documented.
- `bsim doctor` reports `WARN profile-defaults` for the setup-owned dedicated
  profile.
- Rerunning `bsim setup --from-tarball _dist/dsh-bizsim-pack-0.1.3.tgz` made
  the legacy setup record auto-detect as dedicated and restored `lead`/`zh`.
- A page turn after the rerun returned `BIZSIM-UPGRADE-OK`, session
  `session-08c97efc…`, exact case cwd, 27 events, 1 turn, 0 tool errors.
  Screenshot: `runtime/e2e-upgrade/turn.png`.
- The old 0.1.2 case remains readable but warns `agent pack mismatch`; no
  migration is claimed.

## Final 0.1.5 artifact

The final release-candidate tarball (`dsh-bizsim-pack-0.1.5.tgz`) was installed
in a fresh dedicated home with `bsim setup` and exercised on the npm DSH page:

- plain turn: session `session-f0b35598…`, preset `lead`, exact case cwd,
  answer `BIZSIM-NPM015-OK`, 23 events, 1 turn, 0 tool errors,
  screenshot `runtime/e2e-npm015/turn.png`.
- case read: session `session-2dc28d0d…`, 29 events, 1 turn, 0 tool errors;
  timeline contains `read {"file_path":"CURRENT.md"}` → `ok` → answer
  `BIZSIM-NPM015-CASE-OK`; screenshot `runtime/e2e-npm015/case-turn.png`.
- This run also exposed that `summarizeSessionLog` took a reasoning block as
  `lastAssistant`; the reader now prefers the visible `type: text` channel. The
  final 0.1.5 report's `answer` is the visible answer, not the reasoning text.

## Honest limits

- These are simple prompt / case-read turns, not a full BP run, panel, Basis, or
  decision brief.
- The model answered and read `CURRENT.md`; this does not prove answer quality or
  domain correctness.
- The npm home used a local credential symlink; the credential file is not
  copied into the repository or the evidence.
- Windows, Desktop, npm registry publication, and multi-user remote Web remain
  outside this observation.
