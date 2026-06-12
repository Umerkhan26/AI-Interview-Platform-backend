const computeHireScore = ({ matchScore = 0, interviewScore = null, appliedAt }) => {
  const matchPart = (matchScore || 0) * 0.4;
  const interviewPart = interviewScore != null ? interviewScore * 0.5 : 0;

  let recencyPart = 10;
  if (appliedAt) {
    const days = (Date.now() - new Date(appliedAt).getTime()) / (1000 * 60 * 60 * 24);
    recencyPart = Math.max(0, 10 - days * 0.33);
  }

  return Math.round(Math.min(100, matchPart + interviewPart + recencyPart));
};

module.exports = { computeHireScore };
