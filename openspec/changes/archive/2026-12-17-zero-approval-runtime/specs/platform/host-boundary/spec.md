## ADDED Requirements

### Requirement: Designed paths put no host approval card in front of the user

Under the host default file policy (`workspace-write`, approval=ask), BizSim launch, activation, and runtime steps SHALL confine reads, writes, and commands to the bound workspace and isolated home so no step submits a host approval card. Shipped carriers SHALL NOT recommend approval-reliant permission modes. An unforeseen host situation MAY ask in conversation, bilingual, named, recorded, and metabolized, never as a designed step.

#### Scenario: The static gate keeps approval-reliant guidance out of shipped carriers

- **WHEN** a carrier under `packages/bizsim-pack` (or `_dist/安装手册.md`) names `plugin_manager`, `danger-full-access`, `auto-approval`, or `--permission-mode`
- **THEN** the `host-boundary` gate in `pnpm verify` (zero-approval scan) goes red naming the file and the token, and stays green on token-free carriers

#### Scenario: A real launch plus one turn reports zero approval card asks

- **WHEN** the e2e turn probe drives a real `bizsim` profile launch and one turn, then summarizes the session log
- **THEN** the summary reports `approvalAsks: 0` (host `approval/asked` events only; `permission/preset` and `approval/policy` knob events are not cards), and any ask fails the probe with the count in the error

#### Scenario: Governed product questions stay outside the ban

- **WHEN** a Lead session records a `basis_authorize` or `research_approve` decision, or an H0/H1/H2 or `ask_user_question` flow asks the human
- **THEN** these product-initiated, bilingual, ledger-recorded questions remain permitted, and only unexpected host approval cards are violations
