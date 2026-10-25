# Design

## Context

The pack is a DSH bundle package with a `dsh.bundle.patch` list, five presets,
run templates, a host half, and a prebuilt client bundle. It currently installs
through a development `link:`. The release gate checks only version/tag
consistency; the pack gate checks directory shape. The existing tarball predates
the cockpit, client, and HITL work.

DSH installs a bundle by adding it to a profile's `node_modules` and appending
it to the profile bundle list. Compatibility is enforced by `engines.dsh`, or by
`@deepseek-ai/dsh*` peer ranges when `engines.dsh` is absent. A tarball is a
supported install spec. DSH does not read `dsh.compatibility.dshReleases`.

## Goals / Non-Goals

- Goal: one artifact that can be produced from the current tree, installed into
  a clean profile, inspected, and removed.
- Goal: a deterministic gate for artifact shape and a keyless install smoke.
- Goal: a doctor that names a profile conflict before a user trusts the install.
- Non-goal: publishing to npm, building a `lib/` output, or shipping a plugin
  market index.
- Non-goal: intercepting `dsh plugin add`; the doctor is a preflight/aftercare
  check, not a hook.

## Decisions

- **Tarball is the release artifact.** `pnpm pack` is the producer; `dsh plugin
  add file:<tarball>` is the consumer. npm publication is a later decision that
  only removes `private` and adds a build if needed.
- **`engines.dsh` is the only host compatibility declaration.** Delete
  `dsh.compatibility.dshReleases`; if a presentation field is ever needed, it
  must be derived from `engines.dsh` and checked equal, not authored separately.
- **Source-mode remains.** `exports["."]` points at `src/index.js`; DSH loads it.
  A build is not introduced for a distribution that does not yet publish.
- **Artifact gate inspects, never trusts.** Use `npm pack --json --dry-run` or a
  temporary `pnpm pack`; compare the file list to the declared surface, reject
  `runs/`, `runtime/`, `.tgz`, `node_modules`, and a missing client/cockpit/HITL.
- **Clean-profile smoke uses a temporary home.** It creates a fresh `DSH_HOME`,
  initializes a `web` profile, adds the tarball, and runs `--dump-config`. It
  never writes `~/.dsh` and never binds a port.
- **Doctor reads the profile, not the running host.** It reads
  `$DSH_HOME/profiles/<p>/package.json` and the installed package manifest,
  reports one-of-two, missing rows, and version, and exits non-zero on an
  error-level finding.

## Alternatives

- **Publish to npm now.** Loses because it requires a build, public support, and
  a release commitment that the closeout does not need; the failure would be a
  half-published package with a source entry.
- **Keep the custom compatibility field.** Loses because DSH does not read it;
  the failure is a green local gate on an incompatible host.
- **Only document the tarball.** Loses because the existing tarball was stale
  and the claim was never checked; the failure is the same class of drift again.

## Risks / Trade-offs

- [Tarball installs but the profile lacks a web app] → The smoke requires the
  `web` template and asserts the host rows, not only the pack rows.
- [Doctor is advisory and can be skipped] → Docs put it before the first run;
  the check is cheap and the error names the exact conflict.
- [`engines.dsh` range drifts from the pinned host] → The pack gate asserts the
  range includes the pinned release; the vendor manifest remains the host pin.
- [Source-mode tarball is not npm-normal] → Documented as a deliberate limit;
  npm publication is a separate decision with a build.

## Migration Plan

No run migration. Delete the stale local tarball; existing linked profiles keep
working. A user who installed the stale tarball reinstalls from the current
artifact; `bsim doctor` names the version.
