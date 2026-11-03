---
status: 推敲中
opened: 2026-11-03
type: Task
---

# Issue: `installation/` 目录里没有真安装正例

## 问题与期望结果

`tests/installation/` 名字承诺"安装"，但它唯一的宿主是 `makeFakeDsh`；真正跑 pack → install →
boot 的正例在 `tests/checks/install-gate.test.mjs`（`checkPackInstall`）。读目录的人会以为安装
已经在这里被验证过。

期望：`installation/` 里至少有一个用真 `dsh`、真 tarball、真 profile 的正例；或者目录改名，
让名字不再承诺它没做的事。

## 当前情况

- 第三轮大扫除原本把这条记成"19 个 lib suite spawn CLI → 应搬去 `cli/`"。**重新判定后否掉了**：
  目录命名的是**被测对象**，不是执行机制。`lib/` 下的规则即使只能从命令行触达，它仍是库规则。
  所以没有搬文件，而是把这张表改成真话，并让映射写明哪些 suite 会 spawn。
- 已完成的一半：`tests/README.md` 的类型表不再声称 `lib/` 是 "unit / needs none"；
  `tests/lib/README.md` 新增 "Suites that drive the CLI" 段，由
  `tests/contracts/doc-structure.test.mjs` 对着源码校验（多一个少一个都红）。
- 仍未做：`installation/` 的真安装正例。

## 期望的验收

- `tests/installation/` 里有一个不依赖 fake host 的安装正例，或目录被改名；
- `tests/README.md` 的目录表与目录内容一致，并由一条守卫检查。
