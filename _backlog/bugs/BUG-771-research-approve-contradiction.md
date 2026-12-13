---
status: 修就绪
opened: 2026-12-14
severity: P2
fix: governed-write-and-audit-authority
family: governed-write-authority
---

# BUG-771: The intake skill tells the Lead to run a research-approve command the fence denies

## 症状

`presets/lead/skills/intake/SKILL.md` 要求 Lead 在人工批准后执行 `./bin/bsim research approve <run> --plan <id>`；真实 pre-execute 对该命令返回 `BIZSIM_HITL_SHELL_WRITE_DENIED`（裸 `bsim`、`./bin/bsim`、`node bin/bsim.mjs` 三种写法都拒绝）。同一权限却能通过另一条 CLI 拼写记录：

~~~text
bsim decide <case> --type research_approve --option approve --owner human --note plan=RP-1
# basis 阶段 exit 0，账本新增：
| DEC-002 | research_approve | basis | approve | none | user | confirmed | plan=RP-1 |
~~~

于是：文档让代理做一件被围栏拒绝的事；而同样的「人工批准」权威又可以通过 `decide` 记录。`plan.approved_by` 仍需指向该行才能解锁 web，因此这不是网页外泄的完整利用，而是策略面自相矛盾、且代理可能在研究流程里卡死。

## 根因

`caseCliVerdict`（`packages/bizsim-pack/src/hitl/egress.ts`）只把 `research approve` 判为写入并拒绝；`bsim decide` 的 `research_approve` 类型经 `DECISION_PHASES` 在 basis 可用，围栏的 `caseCliVerdict` 对 `decide` 返回 read。skill 文本与围栏各说一套。边界：`bsim research plan`（draft）必须继续允许；真正的人工批准必须仍有一条可达路径。

## 复现

~~~sh
# 在一个 basis 阶段案件：
node packages/bizsim-pack/scripts/bsim/cli.mjs research approve <case> --plan RP-1
# bsim: HITL write denied: research approval is a human decision ...
node packages/bizsim-pack/scripts/bsim/cli.mjs decide <case> --type research_approve --option approve --owner human --note plan=RP-1
# DEC-002（exit 0）
~~~

## 本该红的检查

contract-space：skill 的「代理可执行步骤」与围栏的 deny 列表没有一致性检查；`decide` 的 research_approve 类型没有与 `research approve` 共享一个权限谓词。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-751-pev-shell-heredoc-and-expansion, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-755-publish-receipt-forgery, BUG-756-pev-older-iteration, BUG-762-fence-find-fprint0, BUG-763-checks-log-forgeable, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-774（publish 拒绝的审计行）、BUG-779（research plan 的守卫）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `the research approval authority has one owner across bsim research approve and bsim decide`
- 边界: `bsim research plan` 的 draft 写入仍允许；真正的人工批准路径仍有文档。

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`、`packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`、`packages/bizsim-pack/scripts/bsim/commands/research.ts`、`packages/bizsim-pack/src/lib/ledger.ts`、`tests/hitl/egress.spec.ts`。
