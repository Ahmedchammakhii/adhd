// The camera leaves room for the type on this side of each shot.
export const sides = ["left", "right", "left", "right", "left", "left", "left", "right", "center"];
export const chapterStarts = [0, 3, 6];
export const holdAt = 8;
export const chapterAt = (p) => chapterStarts.findLastIndex((at) => p >= at - 0.5);
export function smooth(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export const overload = (p) => smooth(4.7, 7.48, p) * (1 - smooth(8, 9, p));

// Two scroll stops per gesture, one for Mom and one for Amir. Cut between
// viewpoints so the camera never travels through a character on the way back.
const morningShots = [9, 11, 13, 15, 17, 18];
export const morningEnd = morningShots.length * 2 - 1;
export const morningStep = 0.5; // Viewport heights per stop.

export function morningAt(position) {
  const index = Math.floor((position + 0.5) / 2);
  const phase = position - index * 2;
  const pose = morningShots[index] + Math.max(0, Math.min(1, phase));
  return {
    index,
    pose,
    shot: Math.round(pose),
    response: phase >= 0.85,
    ended: position >= morningEnd,
  };
}
