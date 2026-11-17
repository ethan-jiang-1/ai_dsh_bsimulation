# Tasks

## 1. Release gate + README row（先红）

- [x] 1.1 red: `tests/checks/release/install-literals.test.mjs`（checks 车道）——实现前整文件红（缺 export，fail 1）；实现后 pass 7 / fail 0
- [x] 1.2 implement: `installLiteralProblems` 进 `checks/gates/release.mjs` 并接入 `checkRelease`
- [x] 1.3 red→green: doc-contract 新断言对现 README 行红（not ok 14）→ 修 README 行（start / BSIM_WORKSPACE / setup；status run-local）→ 绿（pass 20 / fail 0）
- [x] 1.4 delta spec（specs/distribution/spec.md）+ `pnpm test:census` 登记 + `tests/checks/README.md` 套件索引行（layout 守卫红过一次：`is not in tests/checks/README.md`，已补）

## 2. Sighting

- [x] 2.1 Real entry: 发布作者视角——pack version 翻到 `0.5.7` 后 `pnpm verify:fast` 逐文件点名三条（README/CHANGELOG/65-release）；还原后 `PASS release`。输出见 Delivery Record.证据坐标
- [x] 2.2 Falsifier: README 排障行整行还原成裸旗标旧文案 → doc-contract `not ok 14` 红；还原后 pass 20 / fail 0

## Delivery Record

- 外部行为: 升版忘改 prose 时 `pnpm verify` 逐文件点名（README.md 安装 tarball 名、CHANGELOG.md 小节、65-release 当前版本陈述）；README `no workspace resolved` 行只点名 CLI 真收的入口并注明 `bsim status` run-local 零旗标
- 影响面:
  - `checks/gates/release.mjs`
  - `tests/checks/release/install-literals.test.mjs`
  - `tests/contracts/doc-contract.spec.mjs`
  - `README.md`
  - `checks/test/suite-census.json`
  - `tests/checks/README.md`
  - `docs/evaluation.md`
  - `openspec/changes/release-fact-gates/`
  - `_backlog/issues/2026-11-17-release-facts-gate.md`
  - `packages/bizsim-pack/src/index.js` (landed by concurrent change BUG-095, so it sits inside this change's window)
  - `packages/bizsim-pack/src/host/credentials.mjs` (same concurrent-change window)
  - `probes/analyze/archive.mjs` (archive-time: the audit could not read a field continued as a nested list, the shape the template ships)
  - `tests/checks/analyze/archive-audit.test.mjs` (archive-time: the two red cases that pin the nested-list read)
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么:
  - `node --test tests/checks/release/install-literals.test.mjs`：实现前 fail 1（红），实现后 pass 7 / fail 0；sighting 后复跑仍 7/7
  - `node --test tests/contracts/doc-contract.spec.mjs`：断言对旧行 not ok 14（红），README 修后 pass 20 / fail 0；falsifier 还原后仍 20/20
  - `pnpm test:census`：新套件入册
  - `DSH_BIN="$(type -P dsh)" pnpm verify`：全部 gate PASS（pack-artifact、pack-install 真装链在内），报告 `runtime/reports/verify/latest.json`
  - `pnpm test`：全车道绿、零 skip（173 文件，checks=50 spec=75 e2e=47 entry=1，42.4s）
  - `pnpm run release:upgrade-smoke -- --ref 0.5.5`：PASS（0.5.5 → 0.5.6，accept-pack continued，migrate-case forked，new case ok）
  - sighting 2.1/2.2 各自的红→还原绿往返
  - archive 时：`node --test tests/checks/analyze/archive-audit.test.mjs` 先红（新两例 fail 2：nested-list 被读成空、且会吞掉后一个字段），修 `deliveryValue` 后 6/6 绿；`node checks/verify/verify.mjs`（21 门，含 pack-artifact/pack-install）PASS
- 证据坐标: `runtime/reports/verify/latest.json`；升版彩排三条错误原文（README install path names dsh-bizsim-pack-0.5.6.tgz but the publish unit is 0.5.7；CHANGELOG.md has no "## 0.5.7" section；docs/guides/65-release.md never mentions 0.5.7）；upgrade-smoke PASS 行
- 先红检查: ①install-literals 实现前整文件红（`# fail 1`，缺 export）②doc-contract `not ok 14`（旧行含裸 `--workspace`）③checks-layout `install-literals.test.mjs is not in tests/checks/README.md`（索引缺行）④archive-audit 两例（nested-list 空读 / 吞下一字段）在改 `deliveryValue` 前 fail 2
- 未执行的检查: 真模型 turn（受控观察，需已签入的本地 home 与模型凭据；属 L3/发布面证据，keyless 门不依赖它）

## Deviation Register

- none: 无偏离；无 protected 面，评审走 `reviewer: subagent:<id>`（触 checks/gates/）；docs/spec-trace.md 两行按双向校验时点在 archive 合并后提交
