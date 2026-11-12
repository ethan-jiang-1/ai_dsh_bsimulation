# Design

## Context

The closeout gate already reads `tasks.md`: it requires six Delivery Record
fields to be non-empty and non-placeholder, and it validates `验收面` and
`证据等级` against closed enums. What it cannot read is the *content* of
`未执行的检查` — the field that exists precisely to name what did not run. That
makes the honest field the cheapest one to satisfy and the easiest one to
ignore: `2026-11-12-run-settings-surface` named its own unrun step `2.4` and
archived.

The same gate runs on two doors: `pnpm openspec:check` over the active changes,
and `pnpm openspec:archive`, which calls the gate before the rename. One rule in
the gate therefore covers both doors, and no separate archive-side check is
needed.

## Goals / Non-Goals

**Goals.**

- An unrun acceptance item that the change itself numbered cannot coexist with a
  `[x]` on that number, in an active change.
- A `[x]` task cannot describe itself as not run.
- The error names the change and the id, so the fix is a single line edit or a
  real run.
- No retroactive failure: 159 archived changes and 2 in-flight changes are
  checked once, and stay green.

**Non-Goals.**

- Grading prose quality of the Delivery Record (`partial` stays legal).
- Requiring a live/model run for every change (that is change 3/3's seam).
- Re-grading archived history (the archive audit is deliberately grandfathering:
  "it is green today and goes red on the next incomplete archive").

## Decisions

**D1. Match by the change's own task ids, not by keywords.** A task id is a
`\d+\.\d+` token at the start of a checked box. The unrun text is scanned for the
same token shape with a boundary guard (`(?:^|[^0-9.])id(?![0-9])`), and a hit is
an error only when that id exists in this change's `tasks.md`. Keyword bans
("partial", "deferred") would red legitimate records — the in-flight
`session-binding-ownership` legitimately defers `pnpm verify:fast` and user
review. Task-id matching is precise, cheap, and re-scopable: if a check really
cannot run, the honest move is to remove or re-word the task, which is a visible
contract edit rather than a silent note.

**D2. Only `[x]` tasks count.** An open `[ ]` box already blocks the archive
(`assertNoOpenTasks`), and during apply an unrun task is normal. The contradiction
is the bug: a checked box whose own record says it never ran.

**D2b. A quoted phrase is a reference, not a claim.** The keyword branch ignores
text inside backticks and quotation marks. This was added *during apply*: the
first run of the rule red this change's own task 1.3 (`... assert that a \`[x]\`
task saying \`not exercised\` fails`), which is a description of a fixture, not a
claim that the task did not run. The guard keeps the fixture and the rule in the
same change instead of weakening the fixture.

**D3. The rule lives in `checkChangeShape`, not in `archive-change.mjs`.**
`closeout` already calls the gate before the rename (`gateFn(root)`), so putting
the rule in the shape check covers both `openspec:check` and `openspec:archive`
with one implementation and one error string. A second check in the wrapper would
duplicate the message and drift.

**D4. Do not gate on the presence of a Delivery Record.** The template always
contains the section; a change mid-apply has an empty field. Empty is already an
error ("Delivery Record.未执行的检查 is empty"), so the rule simply adds one more
error after it and never fires on an empty value.

## Alternatives

- **Ban `外部行为: partial` outright.** Rejected: a partial with a follow-up card
  is a legal, honest state (`run-settings-surface`'s legacy form tab is the
  example); banning it would push authors to write "complete" instead, which is
  the failure this change exists to prevent. Partialness is a judgement; the
  numbered-unrun reference is a fact.
- **Enforce only in `archive-change.mjs`.** Rejected: a change could sit
  "applied" and green in `openspec:check` while its record contradicts itself,
  and two implementations would drift.
- **Re-grade the archive.** Rejected: it would turn 68 historical records red
  overnight and rewrite history the repository deliberately freezes; the archive
  audit's own comment sets the no-retroactivity precedent.
- **A keyword list (`not run`, `未跑`, `partial`).** Rejected: it reds the honest
  RAR prose the repo already uses and teaches authors to paraphrase.

## Risks / Trade-offs

- **False positive: a version number shaped like a task id.** `未执行的检查: dsh
  2.4 not installed` in a change that has task `2.4` would fail. Mitigation: the
  error message names the id, so the author retitles the prose; the case is rare
  and the failure is loud, not silent.
- **False positive: a task that describes the rule.** Found on the first run:
  task text that *mentions* the phrase (a fixture description) tripped the
  keyword branch. Mitigated by the quoted-reference guard (D2b) and pinned by a
  fixture; a task that writes the phrase unquoted still fails, which is the
  intended reading.
- **A genuinely unrun acceptance item now blocks archive.** That is the point,
  but it also means the only legal ways out are "run it" or "re-scope it". The
  card records this as intended; a change that cannot prove its face should not
  claim it.
- **Task numbering must stay stable.** Renumbering a task after naming it in the
  record silently unblocks the rule. Mitigation: the rule is a floor, not a
  proof; the review still reads the record.

## Migration Plan

No data migration. The rule reads fields that already exist. Sequence: land the
rule and its fixtures; run `openspec:check` on the real tree (green); archive
this change with `--skip-specs`.
