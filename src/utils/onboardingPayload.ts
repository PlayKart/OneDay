export interface OnboardingPayloadInput {
  name: string;
  dob: string;
  age: number | null;
  gender: string;
  hobbies: string[];
  sports: string[];
  improvementFocus: string[];
  improvementFocusOther: string;
  whyOneday: string;
}

/** Build the full backend onboarding contract, including both improvement fields. */
export function buildOnboardingPayload(input: OnboardingPayloadInput) {
  const focusOther = input.improvementFocusOther.trim();
  const whatToImprove = focusOther || input.improvementFocus.join(", ");
  return {
    name: input.name.trim(),
    full_name: input.name.trim(),
    dob: input.dob,
    date_of_birth: input.dob,
    age: input.age,
    gender: input.gender,
    hobbies: input.hobbies,
    favouriteSports: input.sports,
    sports: input.sports,
    improvement_focus: input.improvementFocus,
    improvement_focus_other: focusOther,
    what_to_improve: whatToImprove,
    whatToImprove,
    why_oneday: input.whyOneday,
    whyOneday: input.whyOneday,
    reasonForJoining: input.whyOneday,
    reason: input.whyOneday,
    onboarded: true,
    hasCompletedOnboarding: true,
    onboarding_completed: true,
    onboardingCompleted: true,
    needsOnboarding: false,
    needs_onboarding: false,
  };
}
