---
status: 已结
opened: 2026-11-03
type: Task
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: 0-change：tests/README 的目录表与类型表改成真话（installation 测的是安装逻辑，fake host），并点名叫出真安装 gate tests/checks/install-gate.test.mjs；指针由 doc-structure 的 inline-path 守卫校验
---

# Issue: `installation/` 目录里没有真安装正例

## 问题与期望结果

`tests/installation/` 名字承诺"安装"，但它唯一的宿主是 `makeFakeDsh`；真正跑 pack → install →
boot 的正例在 `tests/checks/install-gate.test.mjs`（`checkPackInstall`）。读目录的人会以为安装
已经在这里被验证过。

期望：目录名不再承诺它没做的事，且"真安装在哪里"一眼可见。

## 当前情况

- 原本这条记成"19 个 lib suite spawn CLI → 应搬去 `cli/`"。**重新判定后否掉了**：目录命名的是
  **被测对象**，不是执行机制（见 `tests/lib/README.md` 的 "Suites that drive the CLI"）。
- `tests/installation/` 的四个 suite 都只测安装**逻辑**：home 解析、profile patch 文本、
  setup/doctor 边界、case 边界；没有一个装包。
- 真安装已经是 `pnpm verify` 的 `pack-install` gate，并在 `pnpm test` 里由
  `tests/checks/install-gate.test.mjs` 再跑一次。

## 方案与取舍

- **在 `installation/` 里补一个真安装 suite**（否）：会把 45–88s 的安装再跑一遍，而 `pnpm test`
  里已经有一份；同一证据跑两次是成本，不是覆盖。
- **把 `install-gate.test.mjs` 搬到 `installation/`**（否）：它测的是**一个 dev gate**，属于
  `checks/` 的职责；搬走会让 `checks/` 少一个 gate 的负例面。
- **把目录与类型表改成真话，并让"真安装在哪"成为一个可点击、且由守卫校验的指针**（选定）：
  改动最小，说的是事实，且 `doc-structure` 的 inline-path 守卫会保证这个指针不会失效。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 只改测试目录的说明与类型表，没有可观察行为改变
- not_split_because: 一句话的事，不需要第二次落地
- landing_order: none

## 验收标准

- `tests/README.md` 的目录表与类型表都不再声称 `installation/` 做真安装；
- 真安装的指针（`tests/checks/install-gate.test.mjs`）可解析，并由既有守卫校验；
- `pnpm verify` 15 gates PASS、`pnpm test` 全绿。

## 落地关联

- change: none (documentation-only: the directory tests install logic, and the real install gate is now named where a reader looks)
