---
lang: en
date: 2026-12-13
status: approved
owner: automation-engineer
spec: 2026-12-13-auto-merge-explicit-opt-in-design
related: docs/decisions/DEC-20261213-01.md, .github/workflows/auto-merge.yml, scripts/setup-github-branch-protection.ts
---

# Design: arm auto-merge only on an explicit opt-in label

## Problem

`.github/workflows/auto-merge.yml` (landed by PR #1126) armed GitHub native auto-merge on **every** non-draft same-repository pull request. It was written on the assumption that branch protection would hold the merge back; branch protection on `main` does require the five CI checks, but it requires **zero approvals**, because GitHub forbids self-approval and the repository has a single collaborator. Native auto-merge therefore treats "CI is green" as the complete merge condition, and a pull request merges itself with no human decision.

**Incident, 2026-12-12.** PR #1133 (a documentation pull request) was merged by `app/github-actions` at 2026-12-12T17:27:40Z with no instruction from the user or the PM. Every other agent-authored pull request in that session had to be disarmed by hand (`gh pr merge <n> --disable-auto`) after each push, which is exactly the signal that the default is wrong: the safe state was being maintained manually against the workflow's behaviour.

The project rule the workflow violated: **a pull request is merged only on the user's explicit request.** Arming auto-merge is not a neutral convenience when the arming itself supplies the merge instruction.

## Requirements

1. Arming must require a deliberate per-pull-request signal, not the absence of a reason not to arm.
2. The signal must be visible on the pull request itself and removable: a label (`automerge`) is used, and removing it must disarm.
3. The existing guards stay exactly as they are: the draft guard, the same-repository guard, and the protected-path guard (ADR-0105).
4. Protected-path pull requests must never be armed, even when labelled; they are human-merged.
5. The workflow still never merges by itself once armed: branch protection's required checks gate the actual merge.
6. No other workflow changes, and every action stays pinned to the SHA it is pinned to today.

## Decision

The trigger gains `labeled` and `unlabeled`, so a label change is itself an event:

```yaml
on:
  pull_request:
    types: [opened, reopened, synchronize, ready_for_review, labeled, unlabeled]
```

Inside the existing `arm` job — whose `if:` (draft guard plus same-repository guard) and whose `Protected-path guard` step are unchanged — arming and disarming split into two steps, gated on the label:

| Step | Condition | Action |
|---|---|---|
| `Enable auto-merge (automerge label present)` | `steps.guard.outputs.skip != 'true'` **and** the pull request carries `automerge` | `gh pr merge <n> --auto --merge` |
| `Disable auto-merge (automerge label absent)` | `steps.guard.outputs.skip == 'true'` **or** the pull request does not carry `automerge` | `gh pr merge <n> --disable-auto` |

Both tolerate a non-zero exit (`|| true`): arming twice is not an error (branch protection still gates the merge), and `--disable-auto` fails on the normal path because auto-merge is not enabled.

The label check reads the event payload (`github.event.pull_request.labels.*.name`), which on `unlabeled` already excludes the removed label — so removing `automerge` evaluates the disable step and disarms the pull request on the same event that removed it.

`automerge` was chosen after `gh label list` on the repository: no existing label of that name exists, so the token has no competing meaning. The label itself must exist in the repository before it can be applied (`gh label create automerge`), which the workflow header now states as a prerequisite.

## Alternatives considered

- **Turn off the repository's `allow_auto_merge` setting.** Rejected: it removes a capability that is useful once an opt-in exists, and it would silently break any future deliberate use. The defect is the default, not the capability.
- **Require one approving review instead of the label.** Rejected: the repository has a single collaborator and GitHub forbids self-approval, so a required review can never be satisfied — it would block every pull request permanently rather than add a human gate.
- **Leave the workflow as it is and keep disarming by hand.** Rejected: the manual disarm is an operator duty that has already failed once (PR #1133), the rule it protects is a merge of the user's decision, and a discipline that is re-applied by hand after each push is not a control.
- **Arm on `automerge` only and never disarm.** Rejected: an unlabelled or relabelled pull request would keep a stale arming, so the label would stop being the gate the moment it was removed.

## Verification

- The workflow file parses as YAML, and the parsed structure confirms the six trigger types, the two label conditions and the unchanged job-level guard.
- The `Protected-path guard` script body is byte-identical to the pre-change version, and the pinned action SHA is unchanged (`actions/github-script@3a2844b7e9c422d3c10d287c895573f7108da1b3 # v7.0.1`).
- `bun scripts/audit.ts` and `bun scripts/audit.ts --spec-check` exit 0.
- This pull request touches `.github/workflows/`, so the guard must report it as a protected path and the `arm` job's arming step must not run — the pull request is human-merged, which is the first live check of the protected-path path.

Not verifiable from a pull request that touches the workflow itself: that an `automerge`-labelled, non-protected pull request is actually armed, and that removing the label disarms it. Those two behaviours are exercised by the first labelled pull request after this lands; until then the failure mode is safe because an unarmed pull request simply waits for a human.

## Limitations

- Labelling is a write on the pull request, so anyone who can label can arm. The gate is a human decision record, not an authentication control — it does not prevent a collaborator from arming, it prevents the workflow from arming on its own.
- A pull request that is converted to draft after being armed keeps its arming; GitHub does not merge a draft, and the next non-draft event re-evaluates the label.
- `scripts/setup-github-branch-protection.ts` still sets `allow_auto_merge=true` and does not configure this behaviour. Its header text was checked and does not describe the old every-pull-request default, so the script is unchanged — it configures a capability, not the arming policy.
