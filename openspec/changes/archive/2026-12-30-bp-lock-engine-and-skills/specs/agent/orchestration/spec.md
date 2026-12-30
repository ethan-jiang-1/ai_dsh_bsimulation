## MODIFIED Requirements

### Requirement: Shipped carriers stay aligned with phase and gate contracts

Every non-terminal phase in `TRANSITIONS` SHALL be reachable from Lead skills, templates SHALL match gate headings, and commands/options/tools/gates/rosters/methods SHALL resolve to live registries. Lead examples avoid shell chaining; worker skills stay shell-free; `what-if/ENGINE.md` carries causal v2 SOP while roomy skills stay additive (`R-015`, `R-062`).

#### Scenario: Every phase is reachable from a shipped Lead skill and templates match gate headings

- **WHEN** shipped Lead skills and scaffold templates are compared against `TRANSITIONS` and gate required-section constants
- **THEN** every transition target (including `basis`) appears in a shipped skill and every required template heading matches its gate constant verbatim

#### Scenario: A printed option, tool, roster entry, or method name is real

- **WHEN** the Lead persona offers an H1 option, a skill names a method or a research-plan field, a lane README names a tool, a roster row names its children, or a phase table names a decision phase
- **THEN** the option is in `DECISION_OPTIONS`, the method resolves to a shipped skill, the tool is mounted on the preset, the roster includes every child the gates require, and the phase is legal for that decision type

#### Scenario: Shipped skills and scaffold manual reference only registered CLI commands and gates

- **WHEN** every `bsim <command>` and `--gate <name>` reference across all 12 shipped skills and shipped scaffold manuals is checked against the live CLI command registry and gate list
- **THEN** every referenced command and gate resolves to a real registered entry, Lead skill `bsim` examples avoid shell chaining/substitution (`$()`, `;`, `&&`, `|`, `$VAR`), and all four worker skills contain zero `bsim` CLI invocations

#### Scenario: Shipped case manual and skills remain self-contained with zero repository leaks

- **WHEN** shipped `scaffold/` manuals and `presets/*/skills/*/SKILL.md` are scanned for repository-checkout paths
- **THEN** none reference repository-only paths outside the installed pack or case directory

#### Scenario: Causal ENGINE.md and adversarial/blind skills stay aligned within byte budgets

- **WHEN** `src/methods-specs/what-if/ENGINE.md` and roomy skills (`sim-engines`, `simulate`, `red-team`, `pev-validate`) are validated against surface budgets
- **THEN** `totalPatchBytes <= 16500` and `skillCatalogBytes <= 2200` with `preset.patch.yml` and `basis/SKILL.md` untouched, `what-if/ENGINE.md` carries `bizsim-causal-what-if/2` with 13 matching `key_formulas`, `red-team` runs single-pass isolated pre-mortem on projected Chinese formulas, and `pev-validate` runs decoupled blind checks on formula parity, `conditional_refs`/`missing` hygiene, and `CRITICAL` risk preservation
