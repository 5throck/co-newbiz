# Python dependency refresh to current releases (venv + requirements)

- **Status**: implemented (2026-12-23)
- **Spec id**: `2026-12-23-python-dependency-refresh-design`
- **Related**: `python/requirements.txt`, `scripts/co-newbiz/setup-python-env.ts`, `python/report/render_hwpx.py`, `docs/adr/0007-document-rendering-stack-is-pure-python.md`

## Problem

The repo-root `.venv` and `python/requirements.txt` were pinned to older major lines: pandas 2.x, reportlab 4.x, python-hwpx 6.x, PyYAML 6.0.4, torch 2.15, and several transitive packages. The venv had also been created under Python 3.15.2 while the host now provides 3.15.3.

## Decision

1. Recreate `.venv` with the current Python 3.15.3 (`python3 -m venv --clear .venv`) and run `bun run setup:python` (MPS extra auto-detected).
2. Upgrade the low-risk set first: PyYAML 6.0.5, torch 2.16.0, pip 26.3.1 and transitive packages (charset-normalizer 3.5.3, lxml 6.2.1, filelock 4.7.0, etc.).
3. Upgrade major dependencies one at a time with verification:
   - pandas 3.1.2 (requirements `>=3.1,<4.0`)
   - reportlab 5.2.0 (requirements `>=5.2,<6.0`)
   - python-hwpx 7.4.0 (requirements `>=7.4,<8`), updating `python/report/render_hwpx.py` from the removed `doc.save_to_path(...)` to `doc.save(...)`.
4. Keep `mpmath` at 1.3.0 because `sympy` requires `mpmath<1.4`; it is not independently upgradable.

## Verification

- `bun run setup:python --check` — OK (`mps runtime usable by torch`)
- `.venv/bin/python -m pip check` — no broken requirements
- `bun test tests/unit/report.test.ts tests/unit/fin-pipeline.test.ts tests/unit/irr-parity.test.ts tests/unit/calibrate-convert.test.ts tests/unit/sim-engine.test.ts tests/unit/simulate.test.ts tests/unit/sim-note.test.ts tests/unit/business-case-sim-engine.test.ts tests/unit/investment-simulation.test.ts tests/unit/investment-simulation-s8.test.ts tests/unit/setup-python-env.test.ts tests/unit/db-path-resolver.test.ts` — 138 pass / 0 fail
- Direct `python/validate.py` and `python/normalize.py` fixture runs — exit 0
- `python -m pip list --outdated` — only `mpmath` remains (blocked by sympy `<1.4`)

## Residual

The project remains `venv` + `pip` based (not `uv`); `.venv` is not committed. Future upgrades should continue staged major upgrades with the report/simulation tests.
