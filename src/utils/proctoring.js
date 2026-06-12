const PENALTIES = {
  tab_switch: 5,
  window_blur: 3,
  fullscreen_exit: 8,
  copy_attempt: 10,
  multiple_faces: 15,
  no_face: 5,
};

const computeIntegrityScore = (flags = []) => {
  let score = 100;
  for (const flag of flags) {
    score -= PENALTIES[flag.type] || 2;
  }
  return Math.max(0, Math.min(100, score));
};

module.exports = { PENALTIES, computeIntegrityScore };
