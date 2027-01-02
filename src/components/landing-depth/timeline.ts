// The story as a function of scroll. Chapter i holds still from i to i + 0.5
// while its words are on screen, and the camera moves from i + 0.5 to i + 1
// when there is nothing to read.

export const DAYS = 365;
/** Days with no plate. They stay as open slots in the row. */
export const MISSED_DAYS = [12, 47, 130, 221];

export const CHAPTERS = ["start", "alone", "again", "side", "missed", "push", "end"] as const;
export type Chapter = (typeof CHAPTERS)[number];

/** Extra scroll, in small-viewport heights, while each chapter is pinned. */
export const HOLD: Record<Chapter, number> = {
  start: 8,
  alone: 55,
  again: 150,
  side: 50,
  missed: 50,
  push: 70,
  end: 15,
};

type Track = readonly (readonly [position: number, value: number])[];

/** The open slot sits just behind the day after it. */
const MISS = DAYS - MISSED_DAYS[0] + 0.42;
const SIDE_ON = Math.PI / 2;

const TRACKS = {
  yaw: [[0.5, 0], [1, 0.9], [1.6, 0.9], [2, 0], [2.5, 0], [3, 0.43], [3.5, 0.46], [3.8, SIDE_ON], [4.55, SIDE_ON], [5, 0.72], [5.5, 0.66], [6, 0]],
  eye: [[0.5, 2.9], [1, 5], [1.6, 5], [2, 2.9], [2.5, 2.9], [3, 6.5], [3.5, 6.4], [4, 3.2], [4.5, 3.2], [5, 5.6], [5.5, 5.2], [6, 2.9]],
  lens: [[2.5, 4], [3, 2.1], [3.5, 2.1], [4, 4], [4.5, 4], [5, 3], [5.5, 3], [6, 4]],
  age: [[3.5, 0], [4, MISS], [4.5, MISS], [5, 0]],
  size: [[0.5, 1], [1, 0.92], [1.6, 0.92], [2, 1], [2.5, 1], [3, 0.84], [3.5, 0.86], [4, 1.55], [4.5, 1.62], [5, 0.9], [5.5, 0.92], [6, 1]],
  /** Extra turn on wide screens, where the row has room to run. */
  spread: [[2.5, 0], [3, 0.47], [3.5, 0.48], [3.8, 0]],
  /** 0 is the text margin, 1 is the right edge of the screen. */
  across: [[3.5, 0], [4, 0.42], [4.5, 0.38], [5, 0]],
  lean: [[1.3, 0], [1.5, 1], [1.56, 1], [1.8, 0]],
  press: [[5.24, 0], [5.34, 1], [5.42, 1], [5.5, 0]],
  gold: [[4.5, 0], [4.7, 1], [5.55, 1], [5.95, 0]],
} satisfies Record<string, Track>;

export type TrackName = keyof typeof TRACKS;

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const ease = (t: number) => t * t * (3 - 2 * t);

export function sample(name: TrackName, position: number): number {
  const track: Track = TRACKS[name];
  if (position <= track[0][0]) return track[0][1];
  for (let i = 1; i < track.length; i++) {
    const [end, to] = track[i];
    if (position <= end) {
      const [start, from] = track[i - 1];
      return from + (to - from) * ease((position - start) / (end - start));
    }
  }
  return track[track.length - 1][1];
}

/** Six slow days you can feel one by one, then they start to run together. */
export function daysAt(position: number): number {
  if (position <= 2) return 1;
  if (position <= 2.26) return 1 + ((position - 2) / 0.26) * 5;
  if (position <= 2.5) return 6 + 54 * ((position - 2.26) / 0.24) ** 2;
  return 60 + (DAYS - 60) * ease(clamp01((position - 2.5) / 0.5));
}

export function textOpacity(index: number, position: number): number {
  const entering = index === 0 ? 1 : clamp01((position - (index - 0.2)) / 0.16);
  const leaving = index === CHAPTERS.length - 1 ? 0 : clamp01((position - (index + 0.5)) / 0.12);
  return entering * (1 - leaving);
}
