# Design

## Context

A preset's procedures arrive through one path expression:

```yaml
bundledSkillDir: !!js "…new URL('node_modules/dsh-bizsim-pack/presets/<role>/skills/', baseUrl)"
```

`baseUrl` is the profile root, so the expression assumes the pack sits at
`<profile>/node_modules/dsh-bizsim-pack`. `skill-filesystem` treats a missing or
empty directory as a warning, not an error: the preset still mounts and the
session still starts, with no skills. `bsim doctor` checks the pack's CLI file
(`pack-cli`) but never the directory that expression resolves to.

## Goals / Non-Goals

- Goal: a read-only detector for "the installed pack has no skill files where the
  presets look", named per role.
- Non-goal: making the skill path configurable or adding a fallback directory.
  The expression is the DSH contract; the defect is the silent empty root.
- Non-goal: changing `skill-filesystem`'s warning behaviour (vendor, read-only).

## Decisions

- **Check the installed pack, not the repository.** The assertion is about what a
  session will load, so it reads
  `<profile>/node_modules/dsh-bizsim-pack/presets/<role>/skills/`, exactly where
  the preset points.
- **One line per profile, naming the roles.** A single `skill-root` check with the
  offending roles in the detail keeps doctor's output scannable; one line per role
  would add five rows that are always green together.
- **Skip when no preset directory exists.** A pack without `presets/` is already a
  broken install that `pack-cli`/`pack-dependency` will complain about; the
  skill check must not throw a raw `ENOENT` in that state.

## Alternatives

- *Make the `!!js` expression throw when the directory is empty.* Rejected: it
  runs in the host's config loader, where a throw aborts the whole profile boot
  with an unhelpful message.
- *Have `bsim start` preflight the skill root.* Rejected as the primary guard for
  the same reason as the web-surface check: doctor is what a user runs when
  something looks wrong, and it must not need a boot first.
- *Assert only that `presets/` exists.* Rejected: the failure mode is an existing
  role directory with no `SKILL.md` files, which an existence check cannot see.

## Risks / Trade-offs

- A user who deliberately ships a preset with no skills now sees doctor fail. That
  is the intended signal: a preset with no procedures is a broken product.
- The check runs `readdirSync` twice per role; the counts are small.

## Migration Plan

No data migration. Behaviour changes only in the failure case: a profile whose
installed pack lost its skill files now fails doctor instead of passing.
