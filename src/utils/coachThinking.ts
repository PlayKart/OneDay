// src/utils/coachThinking.ts

export const THINKING_WORDS = [
  "Thinking",
  "Triangulating",
  "Connecting dots",
  "Mulling",
  "Untangling",
  "Piecing together",
  "Brewing",
  "Sharpening",
] as const;

export const THINKING_WORD_INTERVAL_MS = 2000;
export const THINKING_STILL_WORKING_MS = 10000;

/**
 * Picks the next thinking word. A null previous word starts a new run.
 * The next word is never the same as the previous word.
 */
export function pickNextThinkingWord(
  previous: string | null,
  random: () => number = Math.random
): string {
  const choices = previous
    ? THINKING_WORDS.filter((word) => word !== previous)
    : [...THINKING_WORDS];
  const index = Math.min(
    choices.length - 1,
    Math.max(0, Math.floor(random() * choices.length))
  );
  return choices[index];
}
