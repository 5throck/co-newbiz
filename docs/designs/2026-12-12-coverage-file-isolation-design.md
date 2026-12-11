# Isolate coverage test files

## Problem

The coverage command executes unit test files in one module registry. Failed login attempts in one file can fill the shared untrusted-direct throttle bucket. Later files then receive 429 responses and lose authenticated sessions, causing unrelated failures. The production throttle correctly refuses spoofed client addresses and must remain unchanged.

## Decision

Run the unit coverage command with Bun's `--isolate` option so each test file receives a fresh global object and module registry. Retain the same coverage reporters, output directory, timeout, and coverage baseline check. This does not change application runtime behavior or bypass the throttle.

## Verification

A two-file reproduction records ten failed attempts in the first file and runs the password-reset login flow in the second. The unisolated command produces five failures; the isolated command passes all nine tests. Run the complete coverage command and the baseline check. Confirm the security throttle regression tests continue to pass. Bun is pinned to a version that supports `--isolate`.

## Limitations

Isolation is per file, not per test case. Tests in one file remain responsible for their own state. LCOV output must be checked for coverage regressions after changing the runner mode.
