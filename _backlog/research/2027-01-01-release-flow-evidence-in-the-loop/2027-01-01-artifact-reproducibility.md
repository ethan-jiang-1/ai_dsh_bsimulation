---
topic: release-flow-evidence-in-the-loop
intent: 0.7.4 tag 的 CI 判红（export-dist -- --check）的根因实验：为什么本地 PASS、CI FAIL。
---

# 0.7.4 artifact 不可复现：`tsc -b` 增量声明生成改变 union 顺序

## 观察（CI，tag `0.7.4`，run 53009426413）

`keyless (macos-latest)` 在 `Verify reproducible release artifact on tagged cuts`
（`pnpm export-dist -- --check`）判红：

```
tag 0.7.4: artifact bytes is 1100108 at the tag but 1100112 rebuilt from the current tree
tag 0.7.4: artifact sha256 is "31db2235…6258" at the tag but "a8c3335d…d451" rebuilt
```

- 本地（同一 tag、同一 Node 24.23.0）`pnpm export-dist -- --check` **PASS**（`31db2235…`）。
- CI 用 Node 24.24.0（setup-node 的 `node-version: 24` 解析到 latest 24）。

## 实验

1. 用 Node 24.24.0 本地跑 `export-dist -- --check` → **PASS**（同一个 `31db…`）。
   排除 Node patch 版本。
2. 删除 `runtime/cache/tsconfig.host.tsbuildinfo` 再跑 → 复现 CI：
   **1100112 字节 / `a8c3335d…`**。
3. 再删一次 tsbuildinfo 重跑 → 仍是 `a8c3335d…`。**fresh build 是确定的**。
4. 对比两次 `packages/bizsim-pack/lib`：5 个 `.d.ts` 不同（basis / brief / calc /
   lifecycle / panel），全部是同一类差异：

```diff
-    run(...): 2 | 0;
+    run(...): 0 | 2;
```

## 根因

`tools/build/pack.ts` 的 `emitDeclarationsAsync`：

```ts
const canIncremental = fs.existsSync(mainDts) && fs.existsSync(buildInfo)
const args = canIncremental ? ['-b', tsconfigPath] : ['-b', tsconfigPath, '--force']
```

本地有 `lib/types/src/index.d.ts` + `runtime/cache/tsconfig.host.tsbuildinfo` 时
走 `tsc -b` 增量声明生成；增量 program 复用了上一次的类型对象，union 成员顺序
按 type id 打印 → `2 | 0`。fresh（`--force`）得到 `0 | 2`。同一 tag 因此有
两套字节：本地增量构建的 `31db…` 是 tag 里记录的；CI fresh 的 `a8c333…` 是
「从 tag 重建」的结果。`export-dist --check` 的语义正是后者。

## 结论 / 修法

- 声明生成总是 `tsc -b --force`（丢弃增量状态），让 fresh 输出成为唯一输出。
  实测两次 fresh 构建字节一致，且与 CI fresh 一致（`a8c333…`）。
- 回归守卫：一个能比较「有 tsbuildinfo 的构建」与「无 tsbuildinfo 的构建」的
  测试（或对 `--force` 的直接断言），防止增量路径回来。
- 0.7.4 的 tag 已推送，不可重切（R-012）→ 修完切 0.7.5。
- 这也是「本地永远不是判据」的实证：本地 `export-dist -- --check` 因为共享
  增量缓存而 PASS，只有 CI 的 fresh 环境抓到了它。

## 复现命令

```sh
# fresh（与 CI 一致）
rm -f runtime/cache/tsconfig.host.tsbuildinfo
pnpm export-dist -- --check        # 0.7.4 tag 下：FAIL，a8c3335d…

# incremental（tag 记录的字节）
pnpm export-dist                    # 重新生成 tsbuildinfo 与 31db… 的 tarball
```
