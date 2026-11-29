# T-20261129-017 Adjudication Application — Manual-Merge Rulings and Manifest Opt-Out

- Spec ID: 2026-11-29-t017-adjudication-application
- Date: 2026-11-29
- Status: implemented
- Owner authority: owner-approved adjudication application ("process all tickets" after the
  49-row disposition table at T-20261129-017 presentation); the two MANUAL-MERGE rulings and
  the manifest supplement were delegated to the automation engineer as conservative rulings,
  recorded here per ADR-0061.

## Context

The 2026-11-29 nightly upgrade dry-run (co-newbiz 0.30.0 → 0.32.2) surfaced 49 conflicts,
adjudicated in the owner-presented disposition table: 19 ADOPT-TEMPLATE, 28 PRESERVE-KEEP,
2 MANUAL-MERGE (`.gitignore`, `.github/workflows/ci.yml`). This design records how the two
manual merges were applied and the one discovery that changed the Job 2 shape.

## Ruling 1 — .gitignore (row 1)

Owner-delegated ruling: drop the LOCAL-PATCH marker text (upstream fix landed validator-side,
PR #2112), keep the project's memory-archive tracking line, adopt the template's new ignores.

Applied shape:

- The WORKSPACE-MANAGED block is byte-identical to `templates/common/.gitignore` v-now
  (includes the new `.pipeline-state/` block and the `.venv` → `.venv/` form). Rationale:
  the merge pass is authoritative inside the managed zone, so any in-block project divergence
  is overwritten at the next wave regardless; matching the template now makes the wave's
  delivery a no-op.
- The memory-archive tracking policy moves OUTSIDE the block (the only durable zone), with
  the marker text retired and an operational note: the template's in-block
  `memory/archive/` ignore is authoritative in-block; already-tracked archive files (54) are
  unaffected by ignore rules, and NEW archive files need an explicit `git add -f`.
- All out-of-block project content preserved byte-exact from HEAD.

## Ruling 2 — .github/workflows/ci.yml (row 2)

Owner-delegated ruling: keep the project's ubuntu-24.04 runner pin (project-specific), adopt
the template's declared-only OS matrix structure (the 6/12 marker-restored stubs become the
declared-only leg per template v-now); document the pin-preservation choice in the commit
body.

Engine mechanics that shaped the application (`scripts/lib/ci-workflow-merge.ts` v1.1.0,
ADR-0094/ADR-0106): template-owned jobs (audit, dependency-audit, secret-scan, unit-tests,
unit-tests-os) and the top-level keys are template-authoritative on every delivery — the
PROJECT-JOBS region is the only project-owned surface. A pin applied to a template-owned job
survives only until the next wave (delivered as a TEMPLATE_JOB_CHANGED warning, then
normalized). Therefore:

- Template-owned area: adopted verbatim per template v-now (declared-only unit-tests +
  unit-tests-os machinery, template concurrency block, `runs-on: ubuntu-latest` on the
  template legs) — "adopt the template's DECLARED-ONLY OS matrix structure per template
  v-now" applied literally, so the wave's ci.yml delivery is a no-op (verified:
  `mergeCiWorkflow(project, template)` → ok, zero errors, zero warnings; comment-only delta
  silently normalized).
- The ubuntu-24.04 pin is PRESERVED on the surfaces the project owns: the region's Script
  Tests job keeps `runs-on: ubuntu-24.04` (commented as deliberate), and `quality.yml`
  (never template-delivered) keeps its all-jobs ubuntu-24.04 pins — that pair is the durable
  project pin posture.
- All 12 `LOCAL-PATCH(upstream-request: U-20261127-007)` markers retired: 6 (checkout SHA
  pins) retired fleet-side per PR #1929; 6 (runs-on lines) resolved by this ruling — the pin
  survives project-side without marker text.
- The commented test-python/test-node stub jobs are removed (superseded by the declared-only
  OS matrix leg per template v-now). The F-15 truthfulness comment is retained INSIDE the
  region (updated with the 2026-11-29 adoption note) so it survives waves.

## Discovery — the unit leg needs Python provisioning (manifest optOut)

Preparing to adopt the unit-tests job surfaced a blocking fact: the built-in unit suite
requires the pinned `python/` dependency set (pandas/numpy/docx/reportlab) —
`quality.yml`'s coverage job provisions it and its comment records the failure mode
("every render/simulate test failed with ModuleNotFoundError"). The template unit-tests job
has no python step, and the PROJECT-JOBS region may not declare a same-named job
(RESERVED_JOB). The fleet baseline design anticipated this: AC10's exceptions list names
"co-newbiz pending human merge" as the one member unresolved at design time.

Sanctioned resolution (ADR-0106 §4.3): a recorded `optOut` block in `test-suites.json`
(reason/ticket/review all required). Effect: the `all` entry prints `result=opt-out` and
exits 0; named entries (`bun run test:unit`, `test:visual`, `test:scripts`) are unaffected;
the operative unit-suite CI gate remains `quality.yml` coverage (python-provisioned,
budgeted). Lift-followup recorded in the optOut reason: the co-deck-style browser-available
probe (U-20261126-002 pattern) must land on the visual suite before `all` runs it without a
provisioned browser.

## Job 2 finding — no integration suite exists

The triage precondition (row 37) asked for the visual + integration suites to be re-declared.
The visual suite was already declared (PR #1005). The integration suite does NOT exist: the
project's own test-runner v1.12.0 removed it (review F-36, DEC-20261122-02) because
`tests/*.test.ts` held zero files for its entire existence — a configured gate that always
passes — with a recorded door note to reintroduce only when the first integration test file
lands. Today: zero top-level test files, no `tests/integration/` directory. Per the
"declare only what exists" instruction, nothing is declared; the manifest stays truthful.

## Verification

- `.github/workflows/ci.yml`: engine merge check ok/0 errors/0 warnings; merged output is
  functionally identical to the landed copy (comment-only delta).
- `test-suites.json`: validated with the upstream runner v1.24.0 (`--dry-run all` →
  result=opt-out, exit 0; named `--dry-run visual` → 2 targets; `--plan-os` → `[]`).
- `.gitignore`: in-block byte-identical to template; out-of-block byte-identical to HEAD
  plus the relocated tracking comment; `memory/archive/` tracked-file count unchanged (54).

## Consequences

- The 0.32.2 wave's deliveries of `.gitignore` and `ci.yml` become no-ops (both files are
  already at template v-now in the engine-managed areas), removing rows 1-2 from the wave's
  conflict surface.
- The unit-tests job lands green-by-opt-out; lifting the opt-out requires template-side
  python provisioning (upstream candidate) plus the visual-suite browser probe.
