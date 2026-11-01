# Design

## Context

`bsim setup` has three jobs at once: create/find a web profile, install the pack,
and write the deployment record. Between them it also writes profile-scoped
defaults, and it decides who owns the profile from the profile's own shape
(`detectProfileMode`, `setup.mjs:118-136`). `docs/decisions.md` D65 already fixed
the ownership rule — the bundle is a polite guest and only a dedicated profile gets
Lead/Chinese/confinement — so the defect is not the rule but the evidence used to
apply it: an empty patch is not ownership.

The reverse direction has no owner at all. `dsh plugin remove` drops the package and
the bundle layer; the three rows survive because they are the product's, not the
host's. Nothing in the product removes them, and nothing warns.

## Goals / Non-Goals

Goals: setup writes product rows only into a profile it can prove it owns; the
product can undo its own writes; the documented next command after a Plugins-page
install is runnable; the manual says web-only.

Non-goals: changing what a dedicated profile contains; moving defaults into the
bundle (D65); publishing metadata (change 2); Desktop support; touching run data.

## Decisions

### D-A Mode evidence order: explicit flag, recorded mode, product name

`detectProfileMode` becomes: `requested !== 'auto'` wins; then an existing
`profileMode` in that profile's record; then `profile === DEFAULT_PROFILE`
(`bizsim`); otherwise shared. The two legacy branches stay only as long as they
cite the product's own record and row — a 0.1.2 record that lacks `profileMode`
but owns the `workspace-controller` row is still dedicated, because both facts are
ours.

Why the name counts as evidence: `bizsim` is the product's documented profile name
(`DEFAULT_PROFILE`), so a profile carrying it is the one the manual told the user
to create. Any other name (including a dev `bizsim-dev`) needs the explicit flag,
which costs one word and removes the guess.

### D-B Uninstall compares the text it wrote, not the row id

A row is removed only when its block is character-for-character what setup writes
for that home: `workspace-controller` with `documentsDirectory ==
<home>/workspace-documents`, `agent-preset-registry` with exactly `default: lead`,
`locale` with exactly `preference: zh`. Anything else is reported as kept. This is
the only safe rule available: the pack cannot tell "the user kept our default" from
"the user typed the same value", and deleting a user edit is worse than leaving a
stale default that the report names.

### D-C `uninstall` is a new command, not a wider `clean`

`bsim clean` is specified as "removes only deployment metadata"
(`openspec/specs/deployment/spec.md`), and `docs/design/80-case-data.md` sells that
narrowness as the reason it is safe. Widening it to delete profile rows would
change an existing promise for every current user. A new verb states the wider
intent in its name and keeps `clean` as the small one.

### D-D Reachability is printed, not installed

`setup` already computes `binDir`; it now also prints the absolute
`<binDir>/bsim`. Documented commands use that path (or the resolved
`node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs`) so a Plugins-page install can
continue without editing `PATH`. No wrapper script is added to `~/bin`, no second
launcher exists.

## Alternatives

- **Keep the emptiness heuristic and add a confirmation prompt.** A prompt cannot
  be answered in automation and still guesses ownership; it also changes the shape
  of every scripted setup. Rejected.
- **Infer dedicated from "the pack is the only extra bundle".** Same defect one
  level down: a user who installs only BizSim into `web` is still a `web` user.
  Rejected for the same reason as the empty-patch rule.
- **Write defaults into the bundle patch so setup writes nothing.** Reintroduces
  the 0.1.x defect D65 fixed: every install into a shared profile repoints its
  default preset. Rejected on D65.
- **Make `clean --rows` do the removal.** Rejected in D-C.
- **Match rows by id only.** Deletes user edits. Rejected in D-B.

## Risks / Trade-offs

- A `bizsim-dev` profile created by the old auto rule becomes shared on the next
  run; its existing rows stay (nothing removes them automatically) and doctor now
  reports it as shared. The migration is one explicit flag; documented in
  `docs/guides/66-standalone.md`.
- Text matching can miss rows written by an older setup whose block text differed
  (for example an unquoted path). Uninstall reports the kept row and its reason;
  it never silently deletes.
- `bsim uninstall` does not remove the package, by design: `dsh plugin remove` owns
  that, and it is the host's write to the profile manifest.

## Migration Plan

1. Ship the mode change; a profile already recorded as dedicated keeps behaving as
   dedicated.
2. Document `--profile-mode dedicated` for custom names in `66-standalone.md` and in
   the generated manual's troubleshooting block.
3. `bsim uninstall` is additive; no existing command changes meaning.
4. Add one `docs/decisions.md` line for the ownership-evidence rule.
