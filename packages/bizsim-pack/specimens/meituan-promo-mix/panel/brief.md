# 专家评审简报（冻结）

- Run: specimen-meituan-promo-mix
- Decision question: 餐饮上美团 75 折团购（18% 抽佣）又被 45% 老客转团购洗客，销量要涨多少才保平？
- Basis summary (B-* refs): B-01(100 CNY/unit), B-02(2000 units/month), B-03(38 CNY/unit), B-04(0.45 ratio, conditional), B-05(missing), B-06(missing)
- Scenario table (S-* refs): base, meituan_75, combo_fenced
- Red-team summary: 75 折加 18% 抽佣把单份贡献压到 21.5 元，45% 老客洗客让总利润倒挂
- Questions for every panelist: 应上线 75 折通兑团购还是改为 85 折午市专属隔离套餐？
- Lens: cfo / ops / cmo
- Allowed files: basis/BASIS.md, scenarios/SCENARIOS.md
- Output path: `panel/verdicts/<lens>.json`
