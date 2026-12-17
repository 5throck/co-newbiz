---
title: S8 working capital cash flow schedule
status: implemented
date: 2026-12-17
owner: platform-lead
lang: en
---

# S8 working capital cash flow schedule

## Requirements

- Keep net working capital movements separate from labor, operating expenses and capital expenditures.
- Support a project-level schedule of up to 50 signed amounts in KRW millions. Assign the first amount to Y1. Subtract positive amounts from free cash flow. Treat negative amounts as explicitly scheduled releases. Apply zero when a year has no amount. Apply no implicit terminal release.
- Preserve the existing S5 plan source and investment-basis permissions. Use the S5 P&L basis when the chosen valuation must apply ramp-up to revenue and charge the full S5 costs in their scheduled years.
- Use the same cash flow convention in deterministic valuation and scenario percentiles. Show deterministic NPV with its own label and retain stochastic p05, p50 and p95. Compute IRR and discounted payback from the deterministic cash flows.

## Implementation

Store the schedule as user assumptions under `bc.working_capital_outflow_krw_m.yN` with a separate length assumption. A new schedule replaces the previous schedule. A shorter schedule ignores any older trailing entries. Keep the given rationale with all entries. Record the schedule in the model input snapshot and include the movement as a separate row in the annual financial table.

Use the seeded in-process simulation for schedules with a nonzero movement. Treat the schedule as fixed across draws. Preserve the existing simulation path when the schedule contains no movement. Keep previously generated model records under their original assumptions.

## Optional profit taxes

Projects can opt into the 2026 ordinary Korean domestic corporation tax schedule. Apply national corporate income tax and local corporate income tax independently to the same positive annual operating-profit proxy. Use thresholds of 200, 20,000 and 300,000 KRW million and marginal rates of 10/20/22/25 percent and 1/2/2.2/2.5 percent, respectively. Hold those parameters fixed for the forecast.

Use operating profit before capital spending, working capital, financing and exit proceeds. The proxy omits depreciation, tax loss carryforwards, tax credits, relief and group tax allocation. Do not infer the legal taxpayer or use the WACC tax assumption as a cash-tax rate. Display both taxes separately in the annual table and record the rate schedule and source in new snapshots. Leave previously generated cases intact.

Official sources are [Corporate Income Tax Act Article 55](https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1029620175) and [Local Tax Act Article 103-20](https://www.law.go.kr/LSW/lsInfoP.do?chrClsCd=010202&efYd=20260101&lsiSeq=282559&urlMode=lsEfInfoR&viewCls=lsRvsDocInfoR).

## Read-only deterministic comparison

Run `bun scripts/co-newbiz/s8-compare.ts --project ID --growth 0.094,0.128,0.179` to compare three explicit growth ratios using the Green Field project's current BEP inputs. The CLI reports deterministic NPV, IRR, discounted payback, tax, working capital, the active plan and pin staleness. It opens the database read-only and applies the growth inputs in memory.

## Utilization default and partial edits

Default to 40, 70, 75, 80 and 85 percent in Y1 through Y5. Cap the carried-forward utilization for unspecified later years at 85 percent. Retain each explicitly saved yearly value. For partial input, keep the original year positions and skip blank entries when recording the assumptions. Previously generated model snapshots retain their stored utilization curve.

### Custom rates for non-Korean projects

A custom tax mode accepts two separate flat percentages from 0 to 100. A zero rate is explicit. Save both rates with the project rationale in one assumption run. Validate the complete pair before writing the run, then publish the mode after both rate assumptions exist. Resolve custom rates from that same run. Apply each rate independently to the positive annual operating-profit proxy. Display both tax amounts and preserve the rates and rationale in newly generated snapshots. Do not infer a jurisdiction or a statutory rate.

## Contract acceptance analysis

The Green Field project can record an optional contract schedule in S8 Parameters. Each row records its scenario, contract count, KRW million unit price and acceptance year from Y1 through Y5. The parameter run records each value and the rationale as user assumptions. Saving an empty schedule restores the market basis on the Financial Analysis tab.

Financial Analysis multiplies count by unit price and sums accepted contract rows for each year and scenario. The explicit revenue bypasses market growth, market capture, FX conversion and utilization. It uses the existing project discount rate, applicable tax configuration and investment cost basis. Working capital cash flow equals the change in recognized revenue times the supplied working-capital ratio. No terminal value or automatic working capital recovery is applied. The comparison displays unavailable IRR and payback as dashes. The annual breakdown and scenario comparison use the same cash flows.

This analysis leaves the market-based case generation path and historical run snapshots available for comparison.

Each contract row also accepts an optional delivery cost ratio from zero to one. The parameter UI accepts a percentage in the fifth column. Legacy rows without a ratio use zero cost. Recognize delivery cost in the acceptance year as the row's recognized revenue times its ratio. Charge it once against operating profit, the positive tax base and free cash flow. The annual analysis shows this cost separately from S5 operating expense. Working capital remains linked to revenue.

## Contract lifecycle and prepayments

Contract rows can specify a cash year and exclude their recognized revenue from the working-capital base. The cash year defaults to the acceptance year. The schedule also accepts up to one annual adjustment per scenario and forecast year. An annual adjustment can set explicit recognized revenue, cash receipts and working-capital eligible revenue in KRW million. When it sets recognized revenue, that amount is the default for the other two fields. This lets the forecast show the full prepayment received for a multiyear license whose recognition extends beyond the forecast horizon.

Annual adjustments can also add signed operating cost, cash operating cost and capital spending amounts to the resolved cost basis. Cash operating cost defaults to accrued operating cost. Estimate profit taxes from recognized revenue and accrued operating expenses. Estimate cash flow from receipts, cash operating cost, explicit delivery costs, capital spending, cash taxes and the change in working capital. No automatic terminal proceeds or working-capital recovery are included.
