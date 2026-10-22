# Tasks

## 1. Red and fix

- [x] 1.1 Add a contract test: `scenario-model/spec.md` must not contain
      `src/lib/calc`; run it and confirm red.
- [x] 1.2 Write the MODIFIED delta for “Derived metrics are computed, not
      narrated”.
- [x] 1.3 `openspec validate scenario-calc-wording --strict`.

## 2. Verify and close

- [x] 2.1 `openspec archive scenario-calc-wording --yes`; confirm the spec no
      longer names the phantom path.
- [x] 2.2 `pnpm verify`, `pnpm test`, `openspec validate --all --strict`.

## Delivery Record

- 外部行为: no runtime behavior; the scenario spec no longer names
  `src/lib/calc`, and a contract test fails if the phantom path returns.
- 影响面: openspec/specs/scenario-model/spec.md,
  tests/contracts/authority.test.mjs.
- 实际跑了什么: new contract test red; `openspec validate --strict` valid;
  archive merged ~1; test green; `pnpm test` 62/62 (see verify below);
  `pnpm verify` 9/9.
- 未执行的检查: no calculator implementation (explicitly out of scope).

## Deviation Register

- none: no deviation; text-only change
