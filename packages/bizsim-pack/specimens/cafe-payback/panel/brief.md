# 专家评审简报（冻结）

- Run: specimen-cafe-payback
- Decision question: 这家社区咖啡店能否在 14 个月内回本？应同步开 10 家还是先试 3 家？
- Basis summary (B-* refs): B-01(850000 CNY), B-02(240 cups/day, conditional), B-03(26 CNY/unit), B-04(0.64), B-05(missing), B-06(missing), B-08(75000 CNY/month), B-09(14 months)
- Scenario table (S-* refs): base, pilot_3_stores, expand_10_stores
- Red-team summary: 促销结束后跌至 150 杯以下即无法覆盖月固定成本
- Questions for every panelist: 哪些条件决定应先试 3 家而非一次开 10 家？
- Lens: cfo / ops / cmo
- Allowed files: basis/BASIS.md, scenarios/SCENARIOS.md
- Output path: `panel/verdicts/<lens>.json`
