# VERSION_MANIFEST.md

**Generated**: deterministic (from the committed tree; provenance in git history)
**Manifest Version**: 1.0
**Location**: docs/VERSION_MANIFEST.md

---

## Summary

- **Agents**: 45
- **Skills**: 110
- **Scripts**: 262 *(top-level CLI scripts; library/helper modules under `scripts/lib/`, `scripts/helpers/`, `scripts/hooks/`, and `scripts/validators/` plus experiment files under `scripts/experiments/` are excluded here — `scripts/SCRIPTS.md` is the full registry)*
- **Commands**: 7

---

## Agents

| Name | File | Tier | Model | Last Modified |
|------|------|------|-------|---------------|
| antitrust-agent | agents/antitrust-agent.md | high | claude-opus-5-6 | 2026-12-17 |
| automation-engineer | agents/automation-engineer.md | medium | claude-sonnet-5-6 | 2026-11-18 |
| backend-engineer | agents/backend-engineer.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| brownfield-agent | agents/brownfield-agent.md | high | claude-opus-5-6 | 2026-12-17 |
| certification-agent | agents/certification-agent.md | high | claude-opus-5-6 | 2026-12-17 |
| commercial-dd-agent | agents/commercial-dd-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| compliance-officer | agents/compliance-officer.md | high | claude-opus-5-6 | 2026-12-17 |
| contract-gate-engineer | agents/contract-gate-engineer.md | medium | claude-sonnet-5-6 | 2026-11-18 |
| customer-retention-agent | agents/customer-retention-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| data-architect | agents/data-architect.md | high | claude-opus-5-6 | 2026-12-17 |
| dba | agents/dba.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| design-system-agent | agents/design-system-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| design-system-lead | agents/design-system-lead.md | medium | claude-sonnet-5-6 | 2026-11-18 |
| docs-writer | agents/docs-writer.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| financial-analyst | agents/financial-analyst.md | high | claude-opus-5-6 | 2026-12-17 |
| financing-agent | agents/financing-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| frontend-engineer | agents/frontend-engineer.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| glossary-curator | agents/glossary-curator.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| greenfield-agent | agents/greenfield-agent.md | high | claude-opus-5-6 | 2026-12-17 |
| group-review-agent | agents/group-review-agent.md | high | claude-opus-5-6 | 2026-12-17 |
| hr-integration-agent | agents/hr-integration-agent.md | high | claude-opus-5-6 | 2026-12-17 |
| i18n-specialist | agents/i18n-specialist.md | medium | claude-sonnet-5-6 | 2026-11-10 |
| incentive-agent | agents/incentive-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| industry-lead | agents/industry-lead.md | high | claude-opus-5-6 | 2026-12-17 |
| infra-automation-engineer | agents/infra-automation-engineer.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| ip-agent | agents/ip-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| ir-agent | agents/ir-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| legal-counsel | agents/legal-counsel.md | high | claude-opus-5-6 | 2026-12-17 |
| market-intelligence-agent | agents/market-intelligence-agent.md | high | claude-opus-5-6 | 2026-12-17 |
| partnership-agent | agents/partnership-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| platform-lead | agents/platform-lead.md | high | claude-opus-5-6 | 2026-12-17 |
| pm | agents/pm.md | medium | claude-sonnet-5-6 | 2026-12-22 |
| pmi-agent | agents/pmi-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| process-governance-manager | agents/process-governance-manager.md | high | claude-opus-5-6 | 2026-12-17 |
| public-data-analyst | agents/public-data-analyst.md | medium | claude-sonnet-5-6 | 2026-11-18 |
| quant-methodologist | agents/quant-methodologist.md | high | claude-opus-5-6 | 2026-12-17 |
| region-lead | agents/region-lead.md | high | claude-opus-5-6 | 2026-12-17 |
| release-engineer | agents/release-engineer.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| risk-officer | agents/risk-officer.md | high | claude-opus-5-6 | 2026-12-17 |
| security-engineer | agents/security-engineer.md | high | claude-opus-5-6 | 2026-12-17 |
| site-facility-agent | agents/site-facility-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| sre | agents/sre.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| technical-dd-agent | agents/technical-dd-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| ux-designer-agent | agents/ux-designer-agent.md | medium | claude-sonnet-5-6 | 2026-12-17 |
| valuation-agent | agents/valuation-agent.md | high | claude-opus-5-6 | 2026-12-17 |

---

<!-- validate-md-language:allowlist-begin reason="Triggers column embeds verbatim Korean search keywords copied from k-* SKILL.md frontmatter (proper-noun data values, not prose). Generated region — a whole-file lang: ko exception would be dishonest and would un-validate the rest of the manifest, so scripts/validate-md-language.ts exempts only this marked section (T-20260912-015)." -->
## Skills

| Name | Version | Status | Location | Platform | Triggers | Owner |
|------|---------|--------|----------|----------|----------|-------|
| accessibility-audit | 1.1.2 | active | skills/accessibility-audit/SKILL.md | workspace | accessibility-audit, /accessibility-audit, axe-core audit, wcag accessibility check, wcag 2.1 aa | pm |
| agent-lifecycle-manager | 1.4.0 | active | skills/agent-lifecycle-manager/SKILL.md | workspace | create agent, new agent, validate agents, agent lifecycle, manage agents, hire agent, fire agent, deprecate agent | pm |
| antitrust-screening | 1.1.0 | active | skills/antitrust-screening/SKILL.md | workspace | antitrust screening, HHI calculation, merger control filing, gun-jumping, relevant market definition | antitrust-agent |
| api-documentation | 1.0.2 | active | skills/api-documentation/SKILL.md | workspace | api documentation, document api, api reference, developer documentation, rest api docs, graphql docs, sdk documentation | pm |
| assumption-audit | 1.3.0 | experimental | skills/assumption-audit/SKILL.md | workspace | assumption audit, assumption review, assumption register check, optimism bias check, risk materiality verification, 위험 물질성 검증, 가정 점검 | risk-officer |
| brownfield-feasibility | 1.2.1 | active | skills/brownfield-feasibility/SKILL.md | workspace | brown field feasibility, M&A feasibility, acquisition screening, brownfield DD | brownfield-agent |
| certification-roadmap | 1.0.0 | active | skills/certification-roadmap/SKILL.md | workspace | certification requirements, certification gap analysis, certification roadmap | certification-agent |
| certification-transferability | 1.2.0 | active | skills/certification-transferability/SKILL.md | workspace | certification transferability, change of control certification, certification survives acquisition | legal-counsel |
| ci-triage | 0.2.2 | active | skills/ci-triage/SKILL.md | workspace | ci failure, triage failure, audit gate failed, scaffold failed, fix the pipeline | pm |
| commercial-due-diligence | 1.2.1 | active | skills/commercial-due-diligence/SKILL.md | workspace | commercial due diligence, customer concentration analysis, pricing power assessment, win loss analysis, revenue quality | commercial-dd-agent |
| community-partnership-planning | 1.1.0 | active | skills/community-partnership-planning/SKILL.md | workspace | community partnership, local workforce development, community relations, social license to operate | greenfield-agent |
| company-intelligence | 1.1.2 | active | skills/company-intelligence/SKILL.md | workspace | company research, company profile, corporate intelligence, target longlist | market-intelligence-agent |
| comparable-case-research | 1.0.0 | active | skills/comparable-case-research/SKILL.md | workspace | comparable case research, comparative cases, precedent research, base rate research, comparable transactions, 유사사례 조사, 선례 조사, 비교 사례 | market-intelligence-agent |
| compensation-harmonization-analysis | 1.1.0 | active | skills/compensation-harmonization-analysis/SKILL.md | workspace | compensation harmonization, comp benchmark, upward bias, post-merger pay equalization | hr-integration-agent |
| competitive-intelligence | 1.2.1 | active | skills/competitive-intelligence/SKILL.md | workspace | competitive analysis, market analysis, competitor profiling, market entry analysis, industry attractiveness, competitive intelligence, five forces | market-intelligence-agent |
| compliance-monitoring | 1.1.1 | active | skills/compliance-monitoring/SKILL.md | workspace | compliance check, is this gate blocked, governance KPI, gate cycle time, checklist completion rate, waiver concentration | compliance-officer |
| customer-attrition-risk | 1.2.0 | active | skills/customer-attrition-risk/SKILL.md | workspace | customer attrition risk, change of control clause, customer concentration risk, retained seller as supplier | customer-retention-agent |
| dd-to-valuation-bridge | 1.2.0 | active | skills/dd-to-valuation-bridge/SKILL.md | workspace | DD to valuation bridge, value_impact, does this finding move the valuation, narrative-only finding check | valuation-agent |
| deal-execution-playbook | 1.2.1 | active | skills/deal-execution-playbook/SKILL.md | workspace | deal execution, closing steps, execution playbook, deal shape evaluation | brownfield-agent |
| debt-and-contingent-liability-simulation | 1.1.0 | active | skills/debt-and-contingent-liability-simulation/SKILL.md | workspace | contingent liability, covenant breach test, rate shock, Monte Carlo liability integration, CoC debt acceleration | risk-officer |
| decision-record | 1.2.0 | active | skills/decision-record/SKILL.md | workspace | decision record, record a gate ruling, go/no-go decision, escalation decision, record a decision | pm |
| delegate-to-hub | 1.2.0 | active | skills/delegate-to-hub/SKILL.md | workspace | delegate to hub, delegation ticket, hub delegation, escalate to hub, file delegation, change request, change-request approval, approve scope change | pm |
| design-foundation | 1.2.0 | active | skills/design-foundation/SKILL.md | workspace | design foundation, design principles, design guide, design tokens setup, design decision record | design-system-lead |
| documentation-writing | 1.0.3 | active | skills/documentation-writing/SKILL.md | workspace | write documentation, create guide, draft communication, write manual, create tutorial, documentation, technical writing | pm |
| evidence-ledger | 1.2.0 | active | skills/evidence-ledger/SKILL.md | workspace | evidence ledger, citation ledger, ledger row, claim-to-source trace, supersede a ledger row | pm |
| executive-presentation | 1.0.1 | active | skills/executive-presentation/SKILL.md | workspace | executive presentation, executive deck, IC presentation, decision deck, strategy deck, board presentation | docs-writer |
| explain-me | 1.0.1 | experimental | skills/explain-me/SKILL.md | workspace | /explain-me, /reportme, make a report, create report, explain this topic | pm |
| financial-statement-analysis | 1.0.1 | active | skills/financial-statement-analysis/SKILL.md | workspace | financial statement analysis, ROIC analysis, value driver tree, financial KPI, profitability analysis, cash flow analysis, DART analysis, fundamental analysis, corporate financial analysis | financial-analyst |
| financing-plan-review | 1.3.0 | active | skills/financing-plan-review/SKILL.md | workspace | financing plan, certainty of funds, sources and uses | valuation-agent |
| finishing-a-development-branch | 1.1.1 | active | skills/finishing-a-development-branch/SKILL.md | workspace | finish branch, complete work, wrap up, finishing a development branch, merge branch, create PR, push and PR | pm |
| forward-industry-research | 1.2.0 | active | skills/forward-industry-research/SKILL.md | workspace | industry research, industry outlook, sector research, forward industry view | market-intelligence-agent |
| gateguard | 1.0.2 | active | skills/gateguard/SKILL.md | workspace | gateguard, /gateguard, investigate file, check before edit, pre-edit check | pm |
| greenfield-feasibility | 1.2.0 | active | skills/greenfield-feasibility/SKILL.md | workspace | green field feasibility, new plant feasibility, new establishment review, greenfield screening | greenfield-agent |
| group-level-review | 1.1.1 | active | skills/group-level-review/SKILL.md | workspace | group review, group IC, proposal ranking, capital allocation priority | group-review-agent |
| growth-projection-modeling | 1.2.0 | active | skills/growth-projection-modeling/SKILL.md | workspace | growth projection, revenue forecast, base rate warning, anchor_ref, hockey stick check | financial-analyst |
| handbook | 0.8.0 | active | skills/handbook/SKILL.md | workspace | make handbook, create handbook, build course site, companion handbook, update handbook, handbook sync, handbook maintenance | pm |
| handbook-sync-audit | 1.0.5 | active | skills/handbook-sync-audit/SKILL.md | workspace | audit handbook, handbook parity check, handbook sync audit, textbook drift check | pm |
| historical-financial-analysis | 1.0.1 | active | skills/historical-financial-analysis/SKILL.md | workspace | historical financial trend, historical volatility, base rate distribution, multi-year trajectory analysis | financial-analyst |
| humanize-polish | 1.1.0 | active | skills/humanize-polish/SKILL.md | workspace | polish Korean, humanize, humanize Korean, Korean polishing, Korean deliverable polish, before output of Korean deliverables | docs-writer |
| i18n-audit | 1.0.2 | active | skills/i18n-audit/SKILL.md | workspace | i18n audit, locale parity, translation parity, glossary audit, L10N parity | i18n-specialist |
| i18n-formatting | 1.0.1 | active | skills/i18n-formatting/SKILL.md | workspace | date format, number format, currency format, unit conversion, paper size, korean numerals | i18n-specialist |
| i18n-layout | 1.1.1 | active | skills/i18n-layout/SKILL.md | workspace | character encoding, RTL, bidi, font selection, CRLF, BOM | i18n-specialist |
| i18n-locale-config | 1.0.1 | active | skills/i18n-locale-config/SKILL.md | workspace | locale config, locale code, BCP 47, collation, collation order, timezone | i18n-specialist |
| incentive-clawback-assessment | 1.1.0 | active | skills/incentive-clawback-assessment/SKILL.md | workspace | incentive clawback, clawback exposure, relocation clawback risk, incentive obligation | incentive-agent |
| insight-synthesis | 1.0.1 | active | skills/insight-synthesis/SKILL.md | workspace | synthesize insights, insight synthesis, integrate analysis, strategic synthesis, combine findings, cross-analysis integration | process-governance-manager |
| intra-group-transaction-compliance | 1.1.1 | active | skills/intra-group-transaction-compliance/SKILL.md | workspace | related party transaction, Fair Trade Act Art. 47, intra-group transaction, affiliate transaction screen | group-review-agent |
| investment-feasibility-modeling | 1.6.0 | active | skills/investment-feasibility-modeling/SKILL.md | workspace | investment feasibility model, NPV IRR calculation, feasibility financial model, investment feasibility review, 투자 타당성, 투자 타당성 검토, 사업성 분석, 사업성 검토, 사업성 모델, NPV IRR 계산 | valuation-agent |
| investment-vehicle-structuring | 1.3.0 | active | skills/investment-vehicle-structuring/SKILL.md | workspace | investment vehicle structure, SPV structuring, direct investment vs SPV, holding company routing, deal structure hypothesis vehicle axis | brownfield-agent |
| ip-fto-review | 1.0.1 | experimental | skills/ip-fto-review/SKILL.md | workspace | freedom to operate, FTO, IP landscape, patent landscape, target IP valuation | ip-agent |
| jv-structuring | 1.2.0 | active | skills/jv-structuring/SKILL.md | workspace | JV structuring, joint venture governance, veto matters, drag-along tag-along, deadlock resolution, technology contribution valuation | partnership-agent |
| k-dart | 2.1.3 | active | skills/k-dart/SKILL.md | workspace | k-dart, /k-dart, DART, DART OpenAPI, `DART 공시`, `공시검색`, `기업개황`, `재무제표`, `재무정보`, `재무제표 조회`, financial statement, corporate disclosure | public-data-analyst |
| k-ecos | 1.0.1 | active | skills/k-ecos/SKILL.md | workspace | k-ecos, /k-ecos, ECOS, `한국은행`, `한국은행 Open API`, `경제통계시스템`, `기준금리`, `환율`, `본원통화`, `100대 통계지표`, Bank of Korea statistics, Korean monetary statistics | public-data-analyst |
| k-kosis | 1.0.3 | active | skills/k-kosis/SKILL.md | workspace | k-kosis, /k-kosis, KOSIS, `통계청`, `국가통계포털`, `인구통계`, `물가지수`, `경제통계`, `국가통계`, Korean national statistics | public-data-analyst |
| k-krx | 1.0.4 | active | skills/k-krx/SKILL.md | workspace | k-krx, /k-krx, KRX, `한국거래소`, `KRX Open API`, `정보데이터시스템`, `주식 시세`, `코스피`, `코스닥`, `코넥스`, `일별매매정보`, `종목기본정보`, Korean stock market data, KOSPI market data, KOSDAQ market data | public-data-analyst |
| k-law | 1.0.3 | active | skills/k-law/SKILL.md | workspace | k-law, /k-law, `법령`, `법률`, `법령정보`, `법령검색`, `판례`, law, statute, legal search, Korea law | legal-counsel |
| k-opendata | 1.2.3 | active | skills/k-opendata/SKILL.md | workspace | k-opendata, /k-opendata, 공공데이터포털, data.go.kr, `관세청`, `수출입무역통계`, `품목별 국가별 수출입실적`, Korea Customs Service trade statistics, HS code trade data | public-data-analyst |
| legal-due-diligence | 1.1.1 | active | skills/legal-due-diligence/SKILL.md | workspace | legal DD, change-of-control clause scan, IP title chain | legal-counsel |
| legal-risk-register | 1.1.1 | active | skills/legal-risk-register/SKILL.md | workspace | legal risk register, legal issues, risk register, IC legal risk summary | risk-officer |
| management-incentive-review | 1.1.0 | active | skills/management-incentive-review/SKILL.md | workspace | executive compensation review, golden parachute, change of control triggers, key-person retention, non-compete enforceability | hr-integration-agent |
| market-data-pipeline | 1.2.0 | active | skills/market-data-pipeline/SKILL.md | workspace | market data, data pipeline, data freshness, series provenance, evidence acquisition, publisher evidence, supporting source, market analysis evidence | market-intelligence-agent |
| meeting-facilitation | 1.6.0 | active | skills/meeting-facilitation/SKILL.md | workspace | meeting, agent discussion, collaborative decision, multi-agent coordination, facilitate meeting | pm |
| monte-carlo-simulation | 1.2.1 | active | skills/monte-carlo-simulation/SKILL.md | workspace | Monte Carlo simulation, seeded simulation, P50 P95 NPV, contingent liability integration, 몬테카를로, 시드 시뮬레이션, NPV 분포, 확률분포 | risk-officer |
| org-readiness-assessment | 1.1.1 | active | skills/org-readiness-assessment/SKILL.md | workspace | organizational readiness, change readiness, change capacity, readiness assessment, transformation readiness | hr-integration-agent |
| partner-due-diligence | 1.1.0 | active | skills/partner-due-diligence/SKILL.md | workspace | partner due diligence, partner compliance screening, sanctions screening for a partner, post-transfer competitor risk | partnership-agent |
| partner-sourcing-strategy | 1.1.0 | active | skills/partner-sourcing-strategy/SKILL.md | workspace | partner sourcing, capability gap for a partner, hard partner dependency, JV partner search | partnership-agent |
| partnership-health-scorecard | 1.0.0 | experimental | skills/partnership-health-scorecard/SKILL.md | workspace | partnership health scorecard, alliance post-launch review, JV health review, partnership monitoring | partnership-agent |
| peer-benchmarking | 1.0.0 | active | skills/peer-benchmarking/SKILL.md | workspace | peer benchmarking, comparable company analysis, peer multiple comparison, industry benchmark | financial-analyst |
| permit-pathway-mapping | 1.1.0 | active | skills/permit-pathway-mapping/SKILL.md | workspace | permit pathway, permit DAG, permit critical path, operating permit requirements | legal-counsel |
| platform-command-lifecycle-manager | 1.1.1 | active | skills/platform-command-lifecycle-manager/SKILL.md | workspace | create platform command, new .claude command, new .gemini command, platform command lifecycle, command parity, propagate command | pm |
| platform-skill-lifecycle-manager | 1.1.1 | active | skills/platform-skill-lifecycle-manager/SKILL.md | workspace | create platform skill, new .claude skill, new .gemini skill, platform skill version, platform skill lifecycle, update platform skill | pm |
| pmi-planning | 1.1.0 | active | skills/pmi-planning/SKILL.md | workspace | PMI planning, post-merger integration, integration timeline, day-one integration plan | pmi-agent |
| policy-and-procedure-governance | 1.1.1 | active | skills/policy-and-procedure-governance/SKILL.md | workspace | procedure governance, policy procedure, process governance, document hierarchy check | process-governance-manager |
| portfolio-fit-assessment | 1.3.0 | active | skills/portfolio-fit-assessment/SKILL.md | workspace | portfolio overlap, cannibalization, portfolio fit, group agenda ranking, rank against other group companies | group-review-agent |
| project-review | 1.3.5 | active | skills/project-review/SKILL.md | workspace | project review, review project, audit project, quality review | pm |
| proxy-industry-chain | 1.2.0 | active | skills/proxy-industry-chain/SKILL.md | workspace | proxy chain, no direct market data, chain reliability grade, demand estimation via proxy industry | quant-methodologist |
| quality-of-earnings | 1.2.1 | active | skills/quality-of-earnings/SKILL.md | workspace | quality of earnings, EBITDA adjustments, normalized earnings, QoE report | financial-analyst |
| rag-scoring-framework | 1.1.0 | active | skills/rag-scoring-framework/SKILL.md | workspace | RAG grade, RAG scoring, overall grade calculation, hysteresis, structural vs behavioral remedy grading | process-governance-manager |
| regional-incentive-sourcing | 1.1.0 | active | skills/regional-incentive-sourcing/SKILL.md | workspace | regional incentive, investment incentive package, site comparison, incentive NPV, compare candidate sites | greenfield-agent |
| regulatory-screening | 1.1.2 | active | skills/regulatory-screening/SKILL.md | workspace | regional labor law review, works council, employment transfer regime, regulatory screening | legal-counsel |
| research-analysis | 1.0.2 | active | skills/research-analysis/SKILL.md | workspace | research, analyze, investigate, synthesize, evidence gathering, data analysis, literature review | pm |
| sample-driven-report-writing | 1.2.1 | active | skills/sample-driven-report-writing/SKILL.md | workspace | report writing, sample report, report drafting, IC report structure, feasibility report, investment report, 사업성 보고서, 타당성 보고서 | process-governance-manager |
| scenario-planning | 1.2.1 | active | skills/scenario-planning/SKILL.md | workspace | scenario analysis, downside case, upside case, rate shock scenario, structural scenario planning, 시나리오 분석, 하방 시나리오, 상방 시나리오, 민감도 분석, 손익분기 | risk-officer |
| script-lifecycle-manager | 1.2.3 | active | skills/script-lifecycle-manager/SKILL.md | workspace | create script, update script, deprecate script, script lifecycle, manage scripts | pm |
| security-scan | 1.3.0 | active | skills/security-scan/SKILL.md | workspace | security scan, scan for vulnerabilities, security check, run security | pm |
| service-design | 1.1.0 | active | skills/service-design/SKILL.md | workspace | service design, customer journey, service blueprint, touchpoint design, customer experience, service innovation, operational alignment | pm |
| site-infrastructure-assessment | 1.1.0 | active | skills/site-infrastructure-assessment/SKILL.md | workspace | site infrastructure, wastewater capacity, power supply capacity, logistics access assessment, site selection | greenfield-agent |
| site-visit-protocol | 1.1.0 | active | skills/site-visit-protocol/SKILL.md | workspace | site visit protocol, pre-visit document request, on-site evidence capture, site visit checklist | technical-dd-agent |
| skill-lifecycle-manager | 1.5.2 | active | skills/skill-lifecycle-manager/SKILL.md | workspace | create skill, new skill, validate skills, skill lifecycle, manage skills, skill request, deprecate skill, remove skill | pm |
| source-command-commit-push-pr | 1.0.3 | active | skills/source-command-commit-push-pr/SKILL.md | workspace | commit-push-pr, commit and push, create PR | pm |
| stage-gate-governance | 1.5.1 | active | skills/stage-gate-governance/SKILL.md | workspace | stage gate, kill criteria, gate sequence, halt the project, does this trigger a kill criterion, 단계 게이트, 투자심사, 게이트 판정, 중단 기준 | process-governance-manager |
| standup-synthesizer | 1.1.0 | active | skills/standup-synthesizer/SKILL.md | workspace | standup digest, daily standup, synthesize standup, work summary | pm |
| strategic-fit-screening | 1.2.0 | active | skills/strategic-fit-screening/SKILL.md | workspace | strategic fit screen, knock-out criteria, hunt zone fit | process-governance-manager |
| sync | 1.13.2 | active | skills/sync/SKILL.md | workspace | sync, /sync, commit and push, create PR | automation-engineer |
| systematic-market-sizing | 1.9.1 | active | skills/systematic-market-sizing/SKILL.md | workspace | market sizing, TAM SAM SOM, market matrix, region segment demand estimate, market cross-validation, scenario bands | market-intelligence-agent |
| talent-pipeline-planning | 1.1.3 | active | skills/talent-pipeline-planning/SKILL.md | workspace | talent pipeline, labor market assessment, hiring ramp-up plan, workforce availability, 인력 계획, 인력 파이프라인, 노동시장, 급여 벤치마크, 채용 계획 | hr-integration-agent |
| target-costing-analysis | 1.1.1 | active | skills/target-costing-analysis/SKILL.md | workspace | target costing, allowable cost, cost gap, target cost | quant-methodologist |
| team-builder | 1.2.0 | active | skills/team-builder/SKILL.md | workspace | build new agent team, create agent team, agent team setup, team builder | pm |
| technical-due-diligence | 1.1.0 | active | skills/technical-due-diligence/SKILL.md | workspace | technical due diligence, capex plan verification, bottleneck process identification, remaining useful life assessment | technical-dd-agent |
| token-usage-lint | 1.1.0 | active | skills/token-usage-lint/SKILL.md | workspace | token lint, hardcoded color, design token compliance, raw hex values, hardcoded spacing | pm |
| translate | 1.0.3 | active | skills/translate/SKILL.md | workspace | translate, translation, Korean translation | pm |
| two-tier-approval-chain | 1.1.1 | active | skills/two-tier-approval-chain/SKILL.md | workspace | entity IC, group IC, approval chain, IC gate, group agenda ranking, submit to group IC | process-governance-manager |
| ui-ux-design-intelligence | 1.0.1 | active | skills/ui-ux-design-intelligence/SKILL.md | workspace | design system, ui design, ux design, component design, visual design, design tokens, interface design | pm |
| unit-conversion-calibration | 1.0.0 | active | skills/unit-conversion-calibration/SKILL.md | workspace | calibrate a proxy hop, lead-lag regression, unit conversion coefficient, beta calibration for a proxy chain | quant-methodologist |
| update-bun-packages | 1.3.1 | active | skills/update-bun-packages/SKILL.md | workspace | update bun packages, upgrade bun packages, bun update, update dependencies, upgrade dependencies | pm |
| value-chain-driver-identification | 1.1.1 | active | skills/value-chain-driver-identification/SKILL.md | workspace | value chain drivers, driver analysis, driver identification, stage sensitivity | quant-methodologist |
| value-chain-linkage-analysis | 1.2.0 | active | skills/value-chain-linkage-analysis/SKILL.md | workspace | value chain linkage, pass-through rate, upstream downstream risk exposure, margin risk from supplier or customer industry | market-intelligence-agent |
| value-chain-stage-financials | 1.1.1 | active | skills/value-chain-stage-financials/SKILL.md | workspace | stage financials, value chain economics, segment financials, chain stage rollup | financial-analyst |
| wacc-input-session | 1.3.6 | active | skills/wacc-input-session/SKILL.md | workspace | WACC input, hurdle IRR confirmation, CAPM components, discount rate session, beta estimation, WACC 입력, 요구수익률, 할인율 확정, CAPM | valuation-agent |
| waiver-management | 1.1.2 | experimental | skills/waiver-management/SKILL.md | workspace | waiver, waiver request, exemption approval, waiver expiry | compliance-officer |
| zod-contract-gate | 1.0.3 | active | skills/zod-contract-gate/SKILL.md | workspace | zod-contract-gate, /zod-contract-gate, zod contract validation, schema contract gate, runtime schema validation | contract-gate-engineer |

<!-- validate-md-language:allowlist-end -->

---

## Scripts

| Name | Version | Location | Dependencies |
|------|---------|----------|--------------|
| adapter-gates.test.ts | 2.0.0 | scripts/humanize/tests/adapter-gates.test.ts | bun:test, fs, os, path |
| adr-new.ts | 1.0.0 | scripts/co-newbiz/adr-new.ts | fs, path |
| agent-create.ts | 1.0.2 | scripts/agent-create.ts | fs, path |
| agent-delete.ts | 1.0.2 | scripts/agent-delete.ts | fs, path |
| agent-lifecycle-audit.ts | 1.11.0 | scripts/agent-lifecycle-audit.ts | child_process, fs, path, process |
| agent-list.ts | 1.1.0 | scripts/agent-list.ts | fs, path |
| agent-verify.ts | 1.0.3 | scripts/agent-verify.ts | fs, path |
| align-existing-projects.ts | 1.1.1 | scripts/co-newbiz/align-existing-projects.ts | bun:sqlite, fs, path, url |
| analyze-git-history.ts | 1.0.2 | scripts/analyze-git-history.ts | child_process |
| anchors.test.ts | 1.0.0 | scripts/humanize/tests/anchors.test.ts | bun:test |
| apply-handbook-theme.test.ts | 1.1.0 | scripts/tests/apply-handbook-theme.test.ts | bun:test, child_process, fs, os, path |
| apply-handbook-theme.ts | 1.3.0 | scripts/handbook/apply-handbook-theme.ts | fs, path |
| archive-memory.ts | 1.3.0 | scripts/archive-memory.ts | fs, path |
| assume.ts | 1.0.0 | scripts/co-newbiz/assume.ts | N/A |
| audit-variant.ts | 1.15.0 | scripts/co-newbiz/audit-variant.ts | fs, path, url |
| audit.ts | 2.83.0 | scripts/audit.ts | bun, child_process, crypto, fs, os, path, url |
| backfill-brownfield-financial-criteria.ts | 1.0.0 | scripts/co-newbiz/backfill-brownfield-financial-criteria.ts | N/A |
| backfill-capability-gap.ts | 1.1.1 | scripts/co-newbiz/backfill-capability-gap.ts | N/A |
| backfill-external-cagr-null.ts | 1.0.0 | scripts/co-newbiz/backfill-external-cagr-null.ts | bun:sqlite, fs, path |
| backfill-hyd-brk-report.ts | 1.1.0 | scripts/co-newbiz/backfill-hyd-brk-report.ts | N/A |
| backfill-industry-name-en.ts | 1.0.0 | scripts/co-newbiz/backfill-industry-name-en.ts | bun:sqlite, fs, path |
| backfill-localized-source.ts | 1.2.0 | scripts/co-newbiz/backfill-localized-source.ts | bun:sqlite, fs, path |
| backup.ts | 1.0.1 | scripts/co-newbiz/backup.ts | fs, path |
| battery.ts | 1.2.0 | scripts/battery.ts | crypto, fs, path |
| beta-series-core.ts | 1.0.0 | scripts/co-newbiz/beta-series-core.ts | fs, path, url |
| beta-series.ts | 1.4.0 | scripts/co-newbiz/beta-series.ts | N/A |
| body-timeout-probe.ts | 1.0.0 | scripts/co-newbiz/body-timeout-probe.ts | net, tls |
| bootstrap-stages.ts | 1.1.1 | scripts/bootstrap-stages.ts | fs, js-yaml, path |
| build-search-index.ts | 1.0.0 | scripts/handbook/build-search-index.ts | fs, path |
| calibrate.ts | 1.1.0 | scripts/co-newbiz/calibrate.ts | fs, os, path |
| calibration.ts | 1.0.0 | scripts/eval/calibration.ts | N/A |
| capture-training.ts | 1.2.0 | scripts/co-newbiz/capture-training.ts | fs, path |
| changelog-normalize.ts | 1.0.0 | scripts/changelog-normalize.ts | fs |
| check-a11y.ts | 1.0.1 | scripts/handbook/check-a11y.ts | path |
| check-authoring.ts | 1.4.0 | scripts/handbook/check-authoring.ts | fs, path |
| check-external-links.ts | 1.3.4 | scripts/handbook/check-external-links.ts | http, https, path, url |
| check-generated-content.ts | 1.0.1 | scripts/handbook/check-generated-content.ts | path |
| check-i18n-parity.ts | 1.0.1 | scripts/handbook/check-i18n-parity.ts | fs, path |
| check-labels.ts | 1.0.0 | scripts/handbook/check-labels.ts | path |
| check-links.ts | 1.0.0 | scripts/handbook/check-links.ts | path |
| check-lint.ts | 1.0.2 | scripts/handbook/check-lint.ts | path |
| check-search.ts | 2.0.0 | scripts/handbook/check-search.ts | fs, path |
| check-spell.ts | 1.0.1 | scripts/handbook/check-spell.ts | path |
| check-structure.test.ts | 1.1.1 | scripts/tests/check-structure.test.ts | bun:test, fs, os, path |
| check-structure.ts | 1.1.0 | scripts/handbook/check-structure.ts | fs, path |
| check-symmetry.ts | 1.0.0 | scripts/handbook/check-symmetry.ts | path |
| check-tables.ts | 1.0.0 | scripts/handbook/check-tables.ts | fs, path |
| check-wiki-nav.ts | 2.1.0 | scripts/co-newbiz/check-wiki-nav.ts | fs, path |
| cleanup-completed-md.ts | 1.1.0 | scripts/cleanup-completed-md.ts | fs, path |
| cleanup-demo-data.ts | 1.0.1 | scripts/co-newbiz/cleanup-demo-data.ts | bun:sqlite, fs, path |
| clear-pm-approval.ts | 1.0.0 | scripts/clear-pm-approval.ts | fs |
| committee-deliberation.ts | 1.4.1 | scripts/co-newbiz/committee-deliberation.ts | fs, path |
| common.ts | 1.0.0 | scripts/co-newbiz/jobs/collect/common.ts | N/A |
| compile-tokens.ts | 1.3.0 | scripts/compile-tokens.ts | fs, path |
| contrast-check.ts | 1.1.0 | scripts/co-newbiz/contrast-check.ts | fs, path |
| convert.ts | 1.1.0 | scripts/co-newbiz/convert.ts | N/A |
| copy-legacy-bf-capability-judgements.ts | 1.0.0 | scripts/co-newbiz/copy-legacy-bf-capability-judgements.ts | bun:sqlite |
| coverage-baseline.ts | 1.0.0 | scripts/coverage-baseline.ts | fs, path |
| dart-collect.ts | 1.0.0 | scripts/co-newbiz/dart-collect.ts | N/A |
| dart.ts | 1.0.0 | scripts/co-newbiz/jobs/collect/dart.ts | N/A |
| db-export.ts | 1.0.0 | scripts/co-newbiz/db-export.ts | fs |
| db-integrity.ts | 1.0.2 | scripts/co-newbiz/db-integrity.ts | N/A |
| delegate.ts | 1.2.0 | scripts/delegate.ts | child_process, fs, path |
| demo.ts | 1.0.0 | scripts/co-newbiz/demo.ts | fs, path |
| dependency-audit.ts | 1.4.1 | scripts/dependency-audit.ts | fs, path |
| deploy-handbook.ts | 1.1.2 | scripts/handbook/deploy-handbook.ts | child_process, fs, path |
| deploy-readme-patch.test.ts | 1.0.2 | scripts/tests/deploy-readme-patch.test.ts | bun:test, fs, os, path |
| deploy-web.ts | 1.4.0 | scripts/deploy-web.ts | child_process, path |
| design-lint.ts | 1.8.0 | scripts/co-newbiz/design-lint.ts | fs, path |
| design-lint.ts | 2.6.1 | scripts/design-lint.ts | fs, path |
| detect-backport.ts | 1.0.1 | scripts/detect-backport.ts | child_process, crypto, fs, path |
| deterministic.ts | 1.1.0 | scripts/eval/deterministic.ts | fs, path |
| dev-sync.ts | 1.67.6 | scripts/dev-sync.ts | bun, crypto, fs, path |
| dispatch-parallel.ts | 1.1.2 | scripts/dispatch-parallel.ts | N/A |
| dispatch-serial.ts | 1.2.0 | scripts/dispatch-serial.ts | fs, path, url |
| dispatch.ts | 1.2.0 | scripts/dispatch.ts | fs, path |
| driver-tree.ts | 1.0.0 | scripts/co-newbiz/driver-tree.ts | child_process, fs, path |
| ecos.ts | 1.0.0 | scripts/co-newbiz/jobs/collect/ecos.ts | N/A |
| eligibility.test.ts | 1.0.0 | scripts/humanize/tests/eligibility.test.ts | bun:test, fs, path |
| env-check.ts | 1.3.0 | scripts/co-newbiz/env-check.ts | fs, path |
| evidence-backport-scan.ts | 1.4.0 | scripts/evidence-backport-scan.ts | child_process, fs, path |
| execution-brief.ts | 1.0.0 | scripts/co-newbiz/execution-brief.ts | util |
| external-deps.ts | 1.2.0 | scripts/external-deps.ts | child_process, fs, path |
| extract-copycode.ts | 1.0.0 | scripts/handbook/extract-copycode.ts | fs, path |
| fetch-source.ts | 1.3.1 | scripts/co-newbiz/jobs/collect/fetch-source.ts | bun:sqlite |
| fin-analyze.ts | 1.0.0 | scripts/co-newbiz/fin-analyze.ts | child_process, fs, path |
| fin-pipeline.ts | 1.0.0 | scripts/co-newbiz/fin-pipeline.ts | child_process, fs, path |
| fin-project.ts | 1.0.1 | scripts/co-newbiz/fin-project.ts | N/A |
| fix-construction-machinery-link.ts | 1.0.0 | scripts/co-newbiz/fix-construction-machinery-link.ts | N/A |
| gate-integrity-shadow-report.ts | 1.1.0 | scripts/co-newbiz/gate-integrity-shadow-report.ts | bun:sqlite, fs, path |
| gate-integrity-shadow-report.ts | 1.0.0 | scripts/co-newbiz/jobs/gate-integrity-shadow-report.ts | fs, path |
| gate-precheck.ts | 1.0.0 | scripts/co-newbiz/gate-precheck.ts | util |
| gen-pk-notnull-rebuild.ts | 1.0.0 | scripts/co-newbiz/gen-pk-notnull-rebuild.ts | bun:sqlite |
| gen-pr-body.ts | 1.2.1 | scripts/gen-pr-body.ts | bun, fs |
| generate-agent-registry.ts | 1.2.0 | scripts/co-newbiz/generate-agent-registry.ts | fs, path |
| generate-committee-registry.ts | 1.0.0 | scripts/co-newbiz/generate-committee-registry.ts | fs, js-yaml |
| generate-glossary-data.ts | 1.1.0 | scripts/co-newbiz/generate-glossary-data.ts | fs, js-yaml, path |
| generate-ide-rules.ts | 1.0.1 | scripts/generate-ide-rules.ts | fs, path |
| generate-pm-catalog.ts | 1.6.0 | scripts/co-newbiz/generate-pm-catalog.ts | crypto, fs, js-yaml, path |
| generate-process-flow.ts | 1.5.1 | scripts/co-newbiz/generate-process-flow.ts | fs, js-yaml |
| generate-prompt-registry.ts | 3.5.0 | scripts/co-newbiz/generate-prompt-registry.ts | fs, path |
| generate-raci.ts | 1.2.1 | scripts/generate-raci.ts | fs, js-yaml, path |
| generate-review-matrix.ts | 1.0.0 | scripts/co-newbiz/generate-review-matrix.ts | fs, js-yaml |
| generate-skill-graph.ts | 2.3.2 | scripts/generate-skill-graph.ts | child_process, fs, path, url |
| generate-skill-lifecycle-records.ts | 1.5.2 | scripts/generate-skill-lifecycle-records.ts | fs, js-yaml, path, url |
| generate-spec-activities.ts | 1.3.0 | scripts/co-newbiz/generate-spec-activities.ts | fs, js-yaml |
| generate-version-manifest.ts | 1.16.0 | scripts/generate-version-manifest.ts | bun, child_process, fs, module, path |
| glossary-lint.ts | 1.1.1 | scripts/co-newbiz/glossary-lint.ts | fs, js-yaml, path |
| governance-sync.ts | 1.0.0 | scripts/co-newbiz/governance-sync.ts | fs, js-yaml, path |
| graph-delta-log.ts | 1.1.1 | scripts/graph-delta-log.ts | child_process, fs, path, url |
| graph-map.ts | 1.3.0 | scripts/co-newbiz/graph-map.ts | fs, js-yaml, path |
| graph.ts | 0.6.0 | scripts/co-newbiz/graph.ts | fs, js-yaml, path |
| handbook-doctor.ts | 1.1.0 | scripts/handbook/handbook-doctor.ts | fs, path |
| handbook-mobile-drawer.test.ts | 1.2.1 | scripts/tests/handbook-mobile-drawer.test.ts | bun:test, fs, os, path |
| handbook-sync-audit.ts | 1.0.1 | scripts/handbook/handbook-sync-audit.ts | fs, path |
| humanize-adapter.ts | 2.0.0 | scripts/humanize/humanize-adapter.ts | child_process, crypto, fs, os, path |
| humanize-contract.test.ts | 2.0.0 | scripts/humanize/tests/humanize-contract.test.ts | bun:test, fs, path, url |
| hwp-extract.ts | 1.0.0 | scripts/co-newbiz/hwp-extract.ts | child_process, fs, path |
| i18n-lint.ts | 1.3.1 | scripts/co-newbiz/i18n-lint.ts | fs, path |
| import-base-rates.ts | 1.1.0 | scripts/co-newbiz/import-base-rates.ts | fs, path |
| import-benchmark-cases.ts | 1.0.0 | scripts/co-newbiz/import-benchmark-cases.ts | fs |
| index.ts | 1.4.0 | scripts/co-newbiz/jobs/index.ts | N/A |
| inventory.ts | 1.0.0 | scripts/eval/inventory.ts | fs, js-yaml, path, zod |
| job-worker.ts | 1.2.0 | scripts/co-newbiz/job-worker.ts | N/A |
| kofia.ts | 1.0.0 | scripts/co-newbiz/jobs/collect/kofia.ts | N/A |
| korean.ts | 1.0.0 | scripts/humanize/tests/fixtures/korean.ts | N/A |
| kosis-units.ts | 1.0.2 | scripts/co-newbiz/kosis-units.ts | N/A |
| kosis.ts | 1.0.0 | scripts/co-newbiz/jobs/collect/kosis.ts | N/A |
| krx.ts | 1.0.0 | scripts/co-newbiz/jobs/collect/krx.ts | N/A |
| law.ts | 1.0.0 | scripts/co-newbiz/jobs/collect/law.ts | N/A |
| lifecycle-sync-audit.ts | 1.27.2 | scripts/lifecycle-sync-audit.ts | child_process, crypto, fs, path, process |
| lint-instructions.ts | 1.0.0 | scripts/lint-instructions.ts | fs, path |
| lint-server-boundary.ts | 1.1.0 | scripts/co-newbiz/lint-server-boundary.ts | fs, path |
| llm-suites.ts | 1.0.1 | scripts/eval/llm-suites.ts | crypto, zod |
| loader.ts | 1.0.0 | scripts/eval/loader.ts | fs, js-yaml, path, zod |
| locale-coverage.ts | 1.1.0 | scripts/co-newbiz/locale-coverage.ts | bun:sqlite |
| locale-debt-census.ts | 1.0.0 | scripts/co-newbiz/locale-debt-census.ts | fs, path |
| locale-format-lint.ts | 1.0.0 | scripts/co-newbiz/locale-format-lint.ts | fs, path |
| locale-jargon-lint.ts | 1.0.0 | scripts/co-newbiz/locale-jargon-lint.ts | fs, path |
| locale-pack-check.ts | 1.0.0 | scripts/co-newbiz/locale-pack-check.ts | fs, js-yaml, path |
| locale-union-lint.ts | 1.0.0 | scripts/co-newbiz/locale-union-lint.ts | fs, path |
| localization-drain.ts | 1.0.0 | scripts/co-newbiz/jobs/localization-drain.ts | N/A |
| localize-backfill.ts | 1.0.0 | scripts/co-newbiz/localize-backfill.ts | bun:sqlite, path |
| manual-capture.ts | 1.6.0 | scripts/co-newbiz/manual-capture.ts | fs, module, path |
| mcp-coverage.ts | 1.0.0 | scripts/co-newbiz/mcp-coverage.ts | fs, js-yaml, path, url |
| md-to-ooxml.ts | 1.2.0 | scripts/md-to-ooxml.ts | fs, path |
| merge-gate.ts | 1.8.1 | scripts/merge-gate.ts | child_process, fs, path |
| migrate-positional-placeholders.ts | 1.2.0 | scripts/co-newbiz/migrate-positional-placeholders.ts | fs, path |
| migrate-quality-gates.ts | 1.1.3 | scripts/migrate-quality-gates.ts | fs, js-yaml, path |
| migrate-sidebar-drawer.ts | 1.0.0 | scripts/handbook/migrate-sidebar-drawer.ts | fs, path |
| model.ts | 1.0.0 | scripts/co-newbiz/model.ts | N/A |
| nav-utils.ts | 1.0.1 | scripts/handbook/nav-utils.ts | fs, path |
| newbiz.ts | 1.27.0 | scripts/co-newbiz/newbiz.ts | path |
| normalize-registry-provenance.ts | 1.2.2 | scripts/normalize-registry-provenance.ts | fs, path |
| notify-deliver.ts | 1.2.0 | scripts/co-newbiz/jobs/notify-deliver.ts | N/A |
| notify-digest.ts | 1.1.0 | scripts/co-newbiz/jobs/notify-digest.ts | N/A |
| orca-dispatch.ts | 2.1.1 | scripts/orca-dispatch.ts | fs, os, path |
| orphan-memberships.ts | 1.0.0 | scripts/co-newbiz/orphan-memberships.ts | N/A |
| policy-sync.ts | 1.0.1 | scripts/co-newbiz/policy-sync.ts | fs, path |
| prerelease-db-check.ts | 1.2.0 | scripts/co-newbiz/prerelease-db-check.ts | bun:sqlite, crypto, fs, os, path |
| prisma-schema-sync.ts | 1.0.0 | scripts/co-newbiz/prisma-schema-sync.ts | fs, os, path |
| proc-resolve.ts | 1.2.1 | scripts/co-newbiz/proc-resolve.ts | fs, js-yaml, path |
| process-ssot-check.ts | 4.2.0 | scripts/co-newbiz/process-ssot-check.ts | fs, js-yaml, path, url |
| prod-port-probe.ts | 1.1.0 | scripts/co-newbiz/prod-port-probe.ts | fs, os, path |
| prompt-literal-lint.ts | 1.0.0 | scripts/co-newbiz/prompt-literal-lint.ts | fs, path |
| qa-gate.ts | 1.3.0 | scripts/qa-gate.ts | bun, crypto |
| rag.ts | 1.3.0 | scripts/co-newbiz/rag.ts | bun:sqlite, crypto, fs, path |
| readme-lifecycle-audit.ts | 1.1.1 | scripts/readme-lifecycle-audit.ts | fs, path, process |
| reconfirm-requirement.ts | 1.1.0 | scripts/co-newbiz/reconfirm-requirement.ts | N/A |
| regenerate-agents-md.ts | 1.6.0 | scripts/regenerate-agents-md.ts | fs, path |
| register-hydraulic-breaker-assumptions.ts | 1.0.0 | scripts/co-newbiz/register-hydraulic-breaker-assumptions.ts | N/A |
| render-commands.ts | 1.1.0 | scripts/render-commands.ts | fs, path |
| render-pdf-deck.ts | 1.0.2 | scripts/render-pdf-deck.ts | fs, path, url |
| report.ts | 1.1.0 | scripts/co-newbiz/report.ts | child_process, fs, path |
| reset-ungrounded-s1.ts | 1.0.0 | scripts/co-newbiz/reset-ungrounded-s1.ts | bun:sqlite |
| resolve-variants.ts | 1.0.3 | scripts/resolve-variants.ts | fs, js-yaml, path |
| restore-capability-levels.ts | 1.0.1 | scripts/co-newbiz/restore-capability-levels.ts | bun:sqlite, fs |
| restore.ts | 1.0.0 | scripts/co-newbiz/restore.ts | fs |
| retention-cleanup.ts | 1.2.1 | scripts/co-newbiz/jobs/retention-cleanup.ts | bun:sqlite, fs, path, zlib |
| retry-handler.ts | 1.1.0 | scripts/retry-handler.ts | path |
| route-audit-scan.ts | 1.0.0 | scripts/co-newbiz/route-audit-scan.ts | fs, path |
| route-audit-scan.ts | 1.0.1 | scripts/route-audit-scan.ts | fs, path |
| run-job.ts | 1.1.0 | scripts/co-newbiz/run-job.ts | path |
| run.ts | 1.1.0 | scripts/eval/run.ts | child_process, fs, path |
| runbook-validate.ts | 1.1.0 | scripts/co-newbiz/runbook-validate.ts | fs, js-yaml, path |
| s5-staffing-check.ts | 1.0.0 | scripts/co-newbiz/s5-staffing-check.ts | util |
| s8-compare.ts | 1.1.0 | scripts/co-newbiz/s8-compare.ts | util |
| scaffold-handbook.ts | 1.4.0 | scripts/handbook/scaffold-handbook.ts | fs, path |
| schedule-seed.ts | 1.1.0 | scripts/co-newbiz/schedule-seed.ts | bun:sqlite |
| schedule-tick.ts | 1.0.0 | scripts/co-newbiz/schedule-tick.ts | path |
| scheduler-core.ts | 1.0.0 | scripts/co-newbiz/scheduler-core.ts | N/A |
| scheduler-install.ts | 1.3.0 | scripts/co-newbiz/scheduler-install.ts | fs, os, path |
| scope-impact.ts | 1.0.0 | scripts/co-newbiz/scope-impact.ts | bun:sqlite |
| scorecard-rollup.ts | 1.0.0 | scripts/co-newbiz/scorecard-rollup.ts | N/A |
| seed-benchmark-cases.ts | 1.0.0 | scripts/co-newbiz/seed-benchmark-cases.ts | bun:sqlite, path |
| seed-committee-turn-demo.ts | 1.2.0 | scripts/co-newbiz/seed-committee-turn-demo.ts | N/A |
| seed-demo-gate-contract.ts | 1.0.0 | scripts/co-newbiz/seed-demo-gate-contract.ts | bun:sqlite |
| seed-hydraulic-breaker-matrix.ts | 1.1.0 | scripts/co-newbiz/seed-hydraulic-breaker-matrix.ts | N/A |
| seed-s1-s12-demo.ts | 1.20.0 | scripts/co-newbiz/seed-s1-s12-demo.ts | N/A |
| seed-training-exceptions.ts | 1.0.0 | scripts/co-newbiz/seed-training-exceptions.ts | bun:sqlite |
| segment.test.ts | 1.0.0 | scripts/humanize/tests/segment.test.ts | bun:test |
| setup-github-branch-protection.ts | 1.1.1 | scripts/setup-github-branch-protection.ts | bun, fs, os, path |
| setup-python-env.ts | 1.0.0 | scripts/co-newbiz/setup-python-env.ts | child_process, crypto, fs, path |
| shadow-compare.ts | 1.0.0 | scripts/co-newbiz/shadow-compare.ts | N/A |
| simulate.ts | 1.0.0 | scripts/co-newbiz/simulate.ts | child_process, fs, path |
| skill-lifecycle-audit.ts | 1.16.0 | scripts/skill-lifecycle-audit.ts | fs, path, process |
| skill-session-review.ts | 1.5.2 | scripts/skill-session-review.ts | bun, fs, path |
| source-adapters.ts | 1.6.0 | scripts/co-newbiz/source-adapters.ts | bun:sqlite |
| spec-register.ts | 1.7.0 | scripts/spec-register.ts | fs, path |
| staleness-report.ts | 1.0.0 | scripts/co-newbiz/staleness-report.ts | util |
| sync-agent-mirrors.ts | 1.4.1 | scripts/sync-agent-mirrors.ts | fs, path, url |
| sync-agent-personas.ts | 1.1.0 | scripts/co-newbiz/sync-agent-personas.ts | fs, path |
| sync-library-projection.ts | 1.3.1 | scripts/co-newbiz/sync-library-projection.ts | fs, js-yaml, path |
| sync-locales.ts | 1.0.0 | scripts/co-newbiz/sync-locales.ts | bun:sqlite, fs, path |
| sync-md.ts | 1.4.1 | scripts/sync-md.ts | N/A |
| sync-skill-status.ts | 1.1.0 | scripts/sync-skill-status.ts | child_process, fs, path, process |
| sync-skills.ts | 1.12.0 | scripts/sync-skills.ts | fs, path |
| sync-training-docs-projection.ts | 1.0.0 | scripts/co-newbiz/sync-training-docs-projection.ts | fs, js-yaml, path |
| sync-wiki-projection.ts | 2.3.0 | scripts/co-newbiz/sync-wiki-projection.ts | crypto, fs, js-yaml, path |
| team-builder.ts | 1.5.0 | scripts/team-builder.ts | fs, path |
| test-runner.ts | 1.26.2 | scripts/test-runner.ts | fs, os, path |
| toolchain-check.ts | 2.3.0 | scripts/toolchain-check.ts | fs, path |
| translate-glossary-aliases.ts | 1.0.0 | scripts/co-newbiz/translate-glossary-aliases.ts | fs, js-yaml, path |
| translate-library-ja.ts | 1.0.0 | scripts/co-newbiz/translate-library-ja.ts | fs, js-yaml, path |
| translate-readme.ts | 1.0.0 | scripts/translate-readme.ts | bun, crypto, fs, path, url |
| translate-wiki.ts | 1.0.0 | scripts/co-newbiz/translate-wiki.ts | crypto, fs, js-yaml, path |
| typecheck-baseline.ts | 1.0.0 | scripts/typecheck-baseline.ts | fs, path |
| typecheck.ts | 1.2.0 | scripts/typecheck.ts | fs, path |
| types.ts | 1.1.0 | scripts/co-newbiz/jobs/types.ts | N/A |
| types.ts | 1.1.0 | scripts/eval/types.ts | N/A |
| ui-spec-drift.ts | 1.0.0 | scripts/co-newbiz/ui-spec-drift.ts | fs, path |
| update-footers.ts | 1.1.1 | scripts/handbook/update-footers.ts | fs, path |
| ux-layout-check.ts | 1.0.1 | scripts/co-newbiz/ux-layout-check.ts | fs |
| validate-agents.ts | 1.4.2 | scripts/validate-agents.ts | fs, path, process |
| validate-decisions.ts | 1.5.0 | scripts/validate-decisions.ts | child_process, fs, js-yaml, path, process |
| validate-doc-folder.ts | 1.11.0 | scripts/validate-doc-folder.ts | fs, path |
| validate-docs-links.ts | 1.6.2 | scripts/validate-docs-links.ts | fs, path |
| validate-handbook.ts | 1.1.0 | scripts/handbook/validate-handbook.ts | child_process, path |
| validate-md-language.ts | 1.17.0 | scripts/validate-md-language.ts | child_process, fs, path |
| validate-model-registry.ts | 2.5.2 | scripts/validate-model-registry.ts | fs, path, url |
| validate-nav.ts | 1.0.0 | scripts/handbook/validate-nav.ts | N/A |
| validate-pm-extends.ts | 0.3.2 | scripts/validate-pm-extends.ts | child_process, fs, path |
| validate-procedures.ts | 1.1.0 | scripts/validate-procedures.ts | fs, js-yaml, path |
| validate-process.ts | 1.0.0 | scripts/validate-process.ts | fs, js-yaml, path |
| validate-raci.ts | 1.2.1 | scripts/validate-raci.ts | fs, js-yaml, path |
| validate-skills.ts | 1.5.2 | scripts/validate-skills.ts | fs, path, process |
| validate-surface-registry.ts | 1.1.2 | scripts/validate-surface-registry.ts | fs, path |
| validate-templates.ts | 1.97.0 | scripts/validate-templates.ts | child_process, crypto, fs, js-yaml, path, url |
| validate-variant-readiness.ts | 3.0.1 | scripts/validate-variant-readiness.ts | child_process, fs, path |
| verify-agent-deliverables.ts | 1.0.1 | scripts/verify-agent-deliverables.ts | fs |
| verify-audit-chain.ts | 1.0.0 | scripts/co-newbiz/verify-audit-chain.ts | bun:sqlite, fs, path |
| verify-memory.ts | 1.5.0 | scripts/verify-memory.ts | fs, path |
| verify-platform-lifecycle.ts | 1.6.2 | scripts/verify-platform-lifecycle.ts | fs, path |
| verify-readme-sync.ts | 1.5.0 | scripts/verify-readme-sync.ts | bun, crypto, fs, path |
| verify-scripts.ts | 1.16.0 | scripts/verify-scripts.ts | crypto, fs, path |
| verify-skill-graph.ts | 2.0.1 | scripts/verify-skill-graph.ts | fs, path, url |
| verify-skills.ts | 1.5.2 | scripts/verify-skills.ts | fs, path |
| wacc-tax-check.ts | 1.0.0 | scripts/co-newbiz/wacc-tax-check.ts | util |
| watch-evaluate.ts | 1.0.0 | scripts/co-newbiz/jobs/watch-evaluate.ts | N/A |
| watch-run.ts | 1.1.1 | scripts/co-newbiz/watch-run.ts | bun:sqlite, fs, path |
| wiki-baseline.ts | 1.0.0 | scripts/co-newbiz/wiki-baseline.ts | fs, path |
| wiki-drift-report.ts | 1.1.0 | scripts/co-newbiz/wiki-drift-report.ts | crypto, fs, path |

---

## Commands

| Name | File | Platform | Skill Integration |
|------|------|----------|-------------------|
| changelog | .claude/commands/changelog.md | all | N/A |
| commit-push-pr | .claude/commands/commit-push-pr.md | all | N/A |
| gateguard | .claude/commands/gateguard.md | all | N/A |
| memlog | .claude/commands/memlog.md | all | N/A |
| new-task | .claude/commands/new-task.md | all | N/A |
| project-review | .claude/commands/project-review.md | all | N/A |
| sync | .claude/commands/sync.md | all | N/A |

---

## Platform Parity Status

**Checked**: Claude (.claude/), Gemini (.gemini/), Antigravity (.agents/), Codex (.codex/ prompts mapping)

- **Commands with parity (gemini mirror)**: 7 / 7
- **Commands with codex prompts mapping**: 7 / 7
- **Skills in all four mirrors**: 110 / 110
- **Skills in claude+gemini only (both)**: 0 / 110 (common-template skills are parity-exempt)

---

## Drift Detection

✅ No drift detected. All components are properly versioned and integrated.
