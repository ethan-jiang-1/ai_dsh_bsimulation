# Tasks

## 1. <group>

- [ ] 1.1 <red test first at the lowest real seam (DSH real runtime / in-process over slow E2E), named with its lane suffix (.spec / .e2e / .entry; tests/checks/**/*.test)>
- [ ] 1.2 <implementation>
- [ ] 1.3 <docs + openspec/rejected/ entry if promoted>

## 2. Sighting

- [ ] 2.1 Real entry: <who> does <what> at <entry>; record where you saw it
- [ ] 2.2 Falsifier: break <line>; <check> must go red; restore it

## Delivery Record

- 外部行为:
- 影响面:
- 验收面: L0
- 证据等级: deterministic test
- 失败类: <what this change can break (schema / prompt / loader / persistence / browser / CLI exit / rule drift)>
- 选层理由: <why the chosen lane is the lowest one that sees that class — name the cheaper rung and why it is blind>
- 台阶: <1-5 per docs/engineering/testing.md "Evidence ladder for the pack", or n/a>
- 实际跑了什么: <!-- when 影响面 touches packages/bizsim-pack/src or scripts, name test:spec and test:e2e, or pnpm verify:closeout (includes test:checks) / pnpm test -->
- 证据坐标:
- 先红检查:
- 未执行的检查: <!-- `none` ONLY when all required suites actually ran; otherwise list every unrun required suite explicitly. `pnpm verify` is not a test lane -->
- 删除项: <!-- the subtraction obligation: which rule, doc sentence, gate, or lane this change made redundant and deleted; or why nothing could be deleted yet. A change that only adds is a ratchet step, and saying so out loud is the point -->
- 归属文件: <!-- optional: when several changes share a commit, list only this change's own files (backticked); 影响面 then reconciles against this manifest instead of the union git diff -->

## Deviation Register

- none: <reason> | <deviation + basis + landing place>
