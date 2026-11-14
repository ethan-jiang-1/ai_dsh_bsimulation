---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-brief-write-integrity
---

# BUG-071: bsim brief --write 跟随 case 内 symlink 写到 bundle 外

## 症状

case 内 `assessment/ASSESSMENT.md` 是指向 bundle 外的 symlink 时，
`bsim brief --write` 跟随它写到 bundle 外：

```text
outside changed true
symlink still true
writeBrief => ok:true
```

`case-export`/adopt/migrate 都拒绝 symlink，唯独 brief 写路径跟随。

## 根因

`packages/bizsim-pack/src/lib/brief-render.mjs` 的 `writeBrief`：

```js
const text = fs.readFileSync(file,'utf8');
...
fs.writeFileSync(file, text, 'utf8');
```

`readFileSync`/`writeFileSync` 跟随 symlink；没有 `lstat`/realpath 检查，也没有
复用 case 复制路径的 symlink 拒绝。

## 复现

```sh
# 复制一个 v9/v11 run；把 assessment/ASSESSMENT.md 换成 symlink 到 bundle 外；
# 改 DECISION.json 使 render 变化；bsim brief <run> --write
# => ok:true；bundle 外文件被改写
```


## 本该红的检查

brief 测试只用普通文件；`case-export` 的 symlink 拒绝没有复用到 brief；
`writeBrief` 没有 lstat 负例。

## 修好判据

- 永久回归: `tests/cli/commands.spec.mjs` ::
  `brief --write refuses a symlinked target`。
- 写入前 lstat ASSESSMENT/FINAL/DECISION.json；symlink（以及父目录 symlink）拒绝，
  不写任何文件；错误信息点明路径。
- 真实文件路径的正常写入不变。

## 修复关联

- 期望 `fix: direct`（brief 写路径的 symlink guard）。
- oracle：run bundle 自包含；`case-export` 的 “refusing to export a symlink” 先例。
