# Spec Delta

## ADDED Requirements

### Requirement: Subagent collaboration enforces one-way messaging and role write boundaries

Shipped worker presets (`analyst`, `critic`, `panelist`, `validator`) SHALL mount no shell, web, human-question, present, goal, or subagent-control tools. Lead orchestration carriers SHALL state that `send_message` is Lead-only one-way and forbid `bash sleep` polling. The `validator` preset and skill SHALL own `VALIDATE.md` output and SHALL NOT read `EXECUTE.md` reasoning or modify validated artifacts.

#### Scenario: Worker presets isolate shell, web, HITL, and delegation tools
- **WHEN** all four worker presets (`analyst`, `critic`, `panelist`, `validator`) are inspected
- **THEN** each mounts filesystem and skill tools only, and mounts zero shell, web, ask-user, present, goal, or subagent-control tools

#### Scenario: Lead skills enforce one-way messaging and Validator reads no EXECUTE.md
- **WHEN** Lead orchestration skills, `OPERATIONS.md`, and the `validator` preset and skill are checked
- **THEN** Lead carriers declare one-way `send_message` and forbid `bash sleep` polling, while `validator` owns `VALIDATE.md` and forbids reading `EXECUTE.md` or altering validated artifacts

### Requirement: Case manual and shipped skills stay self-contained and machine-aligned with CLI and gates

Shipped case manuals (`scaffold/AGENTS.md`, `scaffold/templates/run/**`) and all shipped role skills (`presets/*/skills/*/SKILL.md`) SHALL reference only registered `bsim` CLI subcommands and registered gate names, SHALL keep worker skills free of shell CLI invocations, and SHALL remain self-contained with zero repository-checkout path leaks.

#### Scenario: Shipped skills and scaffold manual reference only registered CLI commands and gates
- **WHEN** every `bsim <command>` and `--gate <name>` reference across all 11 shipped skills and shipped scaffold manuals is checked against the live CLI command registry and gate list
- **THEN** every referenced command and gate resolves to a real registered entry and all four worker skills contain zero `bsim` CLI invocations

#### Scenario: Shipped case manual and skills remain self-contained with zero repository leaks
- **WHEN** shipped `scaffold/` manuals and `presets/*/skills/*/SKILL.md` are scanned for repository-checkout paths
- **THEN** none reference repository-only paths outside the installed pack or case directory
