#!/usr/bin/env bash
# Read-only hotspot list for the 02-deep-modules-and-layout research thread.
# Run from anywhere: bash _backlog/research/2026-12-26-deep-modules-and-layout-borrowing/candidates/hotspot-churn.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
git log --since='2026-12-01' --format= --name-only -- 'packages/bizsim-pack/src/**' \
  | sort | uniq -c | sort -rn \
  | awk '$2 ~ /\.(ts|tsx)$/ {print}' \
  | while read -r count file; do
      if [ -f "$file" ]; then printf '%3s %s\n' "$count" "$file"; fi
    done \
  | head -20
