# Tasks

## 1. Honor `credentials.enabled` in Host Credential Inheritance

- [x] 1.1 Add red regression test on the real Cordis `Loader` + `LocalCredentialProvider` seam (`tests/contracts/dsh-loader-composition.spec.mjs :: real Loader honors credentials.enabled=false and skips credential inheritance`).
- [x] 1.2 Fix `packages/bizsim-pack/src/host/credentials.mjs::installCredentialInheritance` to read `config?.enabled` before falling back to `config?.inherit`.
- [x] 1.3 Refresh `checks/test/suite-census.json` and run `dsh-loader-composition.spec.mjs`, `host-credentials.spec.mjs`, and `verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: real Cordis `Loader` booting `dsh-bizsim-pack` with `LocalCredentialProvider` skips copying `DEEPSEEK_API_KEY` when `credentials.enabled: false` and inherits it when `credentials.enabled: true`.
- [x] 2.2 Falsifier: reverse patch reverting `installCredentialInheritance` to read only `config?.inherit` fails the named test with `credentials.enabled=false must prevent credential inheritance` (`pnpm backlog:prove-red BUG-398-credentials-enabled-config-ignored-by-host-inheritance`).

## Delivery Record

- 外部行为: 在真实 Cordis `Loader` 下配置 `credentials: { enabled: false }` 不再复制源凭据也不写入目标 `.credentials.yaml`；`credentials: { enabled: true }` 正常继承。
- 影响面: `packages/bizsim-pack/src/host/credentials.mjs`, `tests/contracts/dsh-loader-composition.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: config / loader consumer key mismatch
- 选层理由: 直接调 `installCredentialInheritance(ctx, { inherit: true })` 的单测绕过了 `index.js::Config` schema 校验；在 `tests/contracts/dsh-loader-composition.spec.mjs` 走真实 Cordis `Loader` + 真实 `LocalCredentialProvider` 是能同时验证 schema 校验与运行时消费一致的最低确定性层。
- 台阶: 2
- 实际跑了什么: `node --test tests/contracts/dsh-loader-composition.spec.mjs` (7/7 pass); `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY node --test tests/lib/host/host-credentials.spec.mjs` (20/20 pass); `pnpm test:census`; `pnpm backlog:prove-red BUG-398-credentials-enabled-config-ignored-by-host-inheritance` (RED then GREEN); `pnpm verify:fast` (PASS)
- 证据坐标: `tests/contracts/dsh-loader-composition.spec.mjs :: real Loader honors credentials.enabled=false and skips credential inheritance`
- 先红检查: `node --test --test-name-pattern="real Loader honors credentials.enabled=false and skips credential inheritance" tests/contracts/dsh-loader-composition.spec.mjs` -> FAIL (`AssertionError: credentials.enabled=false must prevent credential inheritance (true !== false)`)
- 未执行的检查: `pnpm test` (full suite deferred to cluster C0 completion), `pnpm verify` (pack-artifact/pack-install skipped in `verify:fast`, deferred to cluster C0 completion)

## Deviation Register

- none: landed as scoped without schema changes or vendor edits.
