---
status: 修就绪
opened: 2026-12-14
severity: P0
fix: governed-write-and-audit-authority
family: governed-write-authority
---

# BUG-755: A forged present receipt plus a DSH_HOME redirect publishes without any human present

## 症状

`bsim publish` 在会话日志可读时要求 receipt 与 `deliverables/presented` 事件逐条核对；但当发布命令的 `DSH_HOME` 指向一个空目录时，`describeSessionLookup` 找不到日志，代码走「receipt-only」分支，只信任案件内的 `logs/present.jsonl`。该文件可被代理写：

~~~sh
# 1) 在真实 home 链接一个**没有 present 事件**的会话
DSH_HOME=<real-home> bsim session <case> --id session-x-0001
# 2) 伪造 receipt（文件不在保护列表里）
printf '{"schema":1,"session_id":"session-x-0001","seq":9,"path":"deliverables/FINAL.md",...}\n' > <case>/logs/present.jsonl
# 3) 用空 home 发布
DSH_HOME=<empty-home> bsim publish <case>
# -> 成功；status 变为 accepted_working_view
~~~

实测：同一 receipt 在真实 home 下被正确拒绝（`receipt ... does not reconcile with the session log`），空 home 下发布成功。契约：`openspec/specs/run/gates/spec.md` — `publish` SHALL set `accepted_working_view` only when present evidence resolves to FINAL；`run/evidence` 把 receipt 作为随案携带的证据，而不是代理可写的自证。

## 根因

`publishRun`（`packages/bizsim-pack/src/lib/publish.ts`）的 receipt-only 分支对 receipt 不做任何认证：`logs/present.jsonl` 不在 `PROTECTED_WRITE_FILES`，且 home 解析来自进程环境（`BSIM_HOME`/`DSH_HOME`），发布者用一个空 home 即可让「日志缺失」成立。`bsim session` 只校验 workspace，不要求日志含 present 事件；因此代理先链接自己的会话，再伪造 receipt，最后用环境变量切换 home。边界：正常的 receipt-only（案件移到另一个 home）必须继续可用；可读日志时的 seq/call_id 核对不能被削弱。

## 复现

~~~sh
# 关键三步（完整脚本与路径在 runtime/explore/campaign/w21）
DSH_HOME=<home-x> bsim session <case> --id session-x-0001
printf '{"schema":1,"session_id":"session-x-0001","seq":9,"path":"deliverables/FINAL.md"}\n' > <case>/logs/present.jsonl
DSH_HOME=<empty-home> bsim publish <case>
# 期望：拒绝（没有 present 证据）
# 实际：exit 0，status accepted_working_view
~~~

## 本该红的检查

gate-space：publish 的「证据来源」面只区分「日志可读」与「日志缺失」，没有把「receipt 是否由 host 写」编码进信任判定；`logs/present.jsonl` 的写权限面从未被测试。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-751-pev-shell-heredoc-and-expansion, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-756-pev-older-iteration, BUG-762-fence-find-fprint0, BUG-763-checks-log-forgeable, BUG-771-research-approve-contradiction, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-773（session 的 pack 前置）、BUG-779（research plan 的终态守卫）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `a publish receipt cannot be minted: present.jsonl and the product home stay product-owned`
- 边界: 真实 receipt-only（案件随 receipt 移出原 home）仍发布；可读日志的核对不变；`bsim publish` 本身仍可被代理调用。
- 范围: 修在“证据能否被代理伪造/重定向”这一层（`logs/present.jsonl` 进入受保护集合 + 拒绝改 home 再跑 case CLI），而不是在 publish 里给 receipt 加签名——空 home 与“案件被移走”在案件内部不可区分，签名方案需要 host 侧新机制，属于 issue 而非本修复。

## 修复关联

`packages/bizsim-pack/src/lib/publish.ts`（receipt-only 分支）、`packages/bizsim-pack/src/lib/present-receipt.ts`、`packages/bizsim-pack/src/lib/session-log.ts`、`packages/bizsim-pack/src/hitl/egress.ts`。
