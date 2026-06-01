export const TAGLINES = [
  "By continuing you agree to not be a dribelist maniac ⚽",
  "By continuing you agree lo lahfor for fauls ⚽",
  "By continuing you agree to do some defence — no just lehakot lemala le pass ⚽",
  "By continuing you agree to play fair ⚽",
  "By continuing you agree to pass the ball, achi ⚽",
  "By continuing you agree no kibbutzim, just goals ⚽",
];

export function randomTagline() {
  return TAGLINES[Math.floor(Math.random() * TAGLINES.length)];
}
