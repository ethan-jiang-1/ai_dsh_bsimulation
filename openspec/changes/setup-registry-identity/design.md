# Design

## Context

`writeSetup` starts from `{}` and assigns `profiles[record.profile] = ...`. For
`__proto__`, assignment invokes the inherited setter; `JSON.stringify` then sees
no own key and writes an empty registry. `readSetupRegistry` also builds a plain
`{}`, and `removeSetup` tests `registry.profiles[profile]`, which is truthy for
`__proto__` through `Object.prototype`. Doctor only checks whether `readSetup`
returned a record, so the empty file produced by the failed write reads as
healthy.

## Goals / Non-Goals

Goals: every profile record written by `bsim setup` is an own registry entry and
is readable/removable by its profile name; doctor fails an empty registry.
Non-goals: rejecting prototype-key profile names, changing the registry schema,
changing setup preflight, or changing default-home containment.

## Decisions

1. **Build the registry on `Object.create(null)`.** `writeSetup`,
   `readSetupRegistry`, and `removeSetup` use a null-prototype profile map.
   Assignment and lookup are ordinary own-property operations for every key; no
   inherited setter or inherited value can intercept `__proto__`, `constructor`,
   or `toString`.
2. **Keep the file format unchanged.** `JSON.stringify` serializes the
   null-prototype map in insertion order. Schema 2 stays
   `{ schema: 2, profiles: { ... } }`; schema 1 still upgrades on the next
   write.
3. **Remove by own key.** `removeSetup` uses `Object.hasOwn` before `delete`, so
   a prototype-key record is removed rather than mistaken for an existing
   inherited value.
4. **Doctor checks the registry shape, not just the selected record.** When
   `setup.json` exists and contains zero profile records, doctor adds
   `setup-record` as an error naming the empty registry. A registry with another
   profile keeps the existing warning for the unselected profile.

## Alternatives

- **Reject `__proto__`, `constructor`, and `toString` as profile names** (lost):
  it hides the write-path bug instead of fixing it, and the profile-name grammar
  is a separate contract.
- **Use `Object.defineProperty` on a plain object** (lost): it fixes assignment
  but leaves every lookup and delete needing the same care; a null-prototype map
  makes the safe behavior the default.
- **Make doctor fail every missing record** (lost): the deployment spec's data
  inventory lets `doctor --data` report an absent record without making the
  inventory itself an error; this change only fixes the empty registry that a
  successful setup claimed to write.

## Risks / Trade-offs

- Returning a null-prototype map changes the object a direct reader sees; all
  consumers use `Object.entries`, `Object.keys`, or indexed lookup, and the
  file format is unchanged.
- An older registry written by the buggy code is already empty; doctor now
  reports it instead of passing, which is the intended repair.

## Migration Plan

No data migration. A schema-1 registry upgrades on the next `bsim setup` as
before. An empty schema-2 registry must be recreated by rerunning setup.
