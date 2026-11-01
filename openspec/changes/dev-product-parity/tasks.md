# Tasks

## 1. One precedence in both resolvers

- [x] 1.1 Red: `tests/cli/resolver.test.mjs` runs the shell wrapper and `bin/bsim.mjs` under `PATH`, `BSIM_PACK`, and fallback conditions and requires the same branch and file
- [x] 1.2 `scaffold/templates/run/bin/bsim.mjs`: move the repository fallback after the `PATH` loop, matching the generated shell wrapper
- [x] 1.3 `src/lib/init.mjs`: the generated wrapper prints `bsim: branch=… cli=…` for `--which` before it execs

## 2. The branch is visible

- [x] 2.1 `scripts/bsim/cli.mjs` answers `--which` with `branch=DIRECT`
- [x] 2.2 `tests/cli/resolver.test.mjs` covers `DIRECT` and asserts `--which` reads no run and writes no file

## 3. Parity table and gate

- [x] 3.1 `dev/README.md`: "Dev/product parity" table with P1–P6 and two operating rules
- [x] 3.2 `checks/gates/dev-parity.mjs` + registration: table present, every P-row present, every row names evidence, guide 62 leads with the product spec and states a linked install is not release evidence
- [x] 3.3 `tests/checks/repo-gates.test.mjs`: gate unit cases (missing row, evidence-free row, missing section)

## 4. Documents, trace, closeout

- [x] 4.1 `docs/guides/62-plugin-authoring.md`: install shapes lead with the host commands; `link:` is labelled development-only with its limit; `bsim --which` named
- [x] 4.2 `docs/guides/64-repo-hygiene.md`: an overlay run is not a product result (P6)
- [x] 4.3 `docs/spec-trace.md` rows for the two new `deployment` requirements
- [x] 4.4 `pnpm openspec:check`, `pnpm verify`, `pnpm test`; Delivery Record filled with what ran

## Delivery Record

- 外部行为: run 内两个解析器（POSIX `bin/bsim` 与跨平台 `bin/bsim.mjs`）现在用同一顺序 `BSIM_PACK → PATH → 仓库 fallback`；`bsim --which`（包装器或 CLI 本体）输出一行 `bsim: branch=<BSIM_PACK|PATH|REPO_FALLBACK|DIRECT> cli=<绝对路径>` 并 exit 0，不读 run、不建文件。`dev/README.md` 新增 parity 表（P1–P6 + 两条使用规则），新门禁 `dev-parity` 保证表在场、每行有证据、且 `62-plugin-authoring` 的安装节以产品 spec 开头并写明 linked 安装不是发版证据。
- 影响面: `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`、`packages/bizsim-pack/src/lib/init.mjs`（生成的 shell 包装器）、`packages/bizsim-pack/scripts/bsim/cli.mjs`、`dev/README.md`、新 `checks/gates/dev-parity.mjs`、`checks/gates/index.mjs`、`docs/guides/62-plugin-authoring.md`、`docs/guides/64-repo-hygiene.md`、`docs/spec-trace.md`、新 `tests/cli/resolver.test.mjs`、`tests/checks/repo-gates.test.mjs`。
- 实际跑了什么: 真机（本仓 `runs/case-parity3`）：shell 与 mjs 在 `PATH`、`REPO_FALLBACK`、`BSIM_PACK` 三种条件下分别输出同一 branch 与同一文件（T）；修复前同一 run 下 shell 走 `PATH`、mjs 走仓库，已记录在 design。`node --test tests/cli/resolver.test.mjs` = 4 pass；`tests/checks/repo-gates.test.mjs` = 19 pass（含新门禁单元案例）；把 guide 62 改回 `link:` 开头时 `dev-parity` 点名红（T）。`pnpm verify` 14 gates PASS；`pnpm test` 826 pass。
- 未执行的检查: Windows 实机（`bsim.cmd` 路径只做代码对齐，未在 Windows 跑）；既有 run 的旧解析器不迁移（设计 D-D 的决定）；带 overlay 的产品结论未重采（P6 要求执行人重采）。
- Active triggers: T-023（L4 真人走查）与本 change 无关；其余活跃触发均为产品范围，无一触发。

## Deviation Register

- 既有 run 不迁移解析器：`bsim init` 只写一次包装器，且 run 的 behavior digest 钉住它。依据 design D-D；`dev/README.md` 写明 `--which` 只对 2026-11-02 之后创建的 run 有答案。
- `bsim --which` 的 `PATH` 分支在 Windows 上未实机验证：本机无 Windows。依据：CI 的 windows canary 不覆盖该路径；记录在 Delivery Record「未执行」。
