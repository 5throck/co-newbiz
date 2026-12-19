// Dedicated training deployment profile guard (ADR-0238 §2, design §9.1).
// Apply/remove/reset are allowed ONLY when CO_NEWBIZ_DEPLOYMENT_PROFILE=training.
// Standard/dev/prod instances refuse regardless of system_mode or DB path.
//
// NOTE (vertical slice): the profile guard is used by the training engine and
// admin APIs. Full scheduled-job / external-integration suppression across the
// rest of the application is NOT wired in this slice and remains a follow-up
// (documented in the implementation report).

export type DeploymentProfile = "standard" | "training";

export function deploymentProfile(env: Record<string, string | undefined> = process.env): DeploymentProfile {
  return env.CO_NEWBIZ_DEPLOYMENT_PROFILE === "training" ? "training" : "standard";
}

export function isTrainingProfile(env: Record<string, string | undefined> = process.env): boolean {
  return deploymentProfile(env) === "training";
}

export class TrainingProfileRequiredError extends Error {
  readonly code = "training_profile_required";
  readonly status = 403 as const;
  constructor(
    message = "Training scenario operations require CO_NEWBIZ_DEPLOYMENT_PROFILE=training (dedicated training profile).",
  ) {
    super(message);
    this.name = "TrainingProfileRequiredError";
  }
}

/** Throws TrainingProfileRequiredError unless the process runs the training profile. */
export function assertTrainingProfile(env: Record<string, string | undefined> = process.env): void {
  if (!isTrainingProfile(env)) throw new TrainingProfileRequiredError();
}
