export const MIN_HOBBIES = 2;
export const MAX_HOBBIES = 10;

/**
 * Hobbies are optional, but the backend rejects exactly one selection:
 * allowed counts are 0 or 2–10.
 */
export function getHobbiesValidationError(hobbies: readonly string[] | null | undefined): string | null {
  const count = Array.isArray(hobbies) ? hobbies.length : 0;
  if (count === 0) return null;
  if (count < MIN_HOBBIES) {
    return "Select at least 2 hobbies, or skip this step.";
  }
  if (count > MAX_HOBBIES) {
    return "Select up to 10 hobbies.";
  }
  return null;
}
