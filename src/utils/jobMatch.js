const normalize = (s) => String(s || '').trim().toLowerCase();

const skillMatches = (candidateSkill, jobSkill) => {
  const a = normalize(candidateSkill);
  const b = normalize(jobSkill);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
};

const calculateJobMatch = (job, candidateSkills = []) => {
  const jobSkills = (job.skills || []).map(normalize).filter(Boolean);
  const skills = [...new Set(candidateSkills.map(normalize).filter(Boolean))];

  let skillScore = 35;
  if (jobSkills.length && skills.length) {
    const matched = jobSkills.filter((js) => skills.some((cs) => skillMatches(cs, js)));
    skillScore = Math.round((matched.length / jobSkills.length) * 70);
  } else if (jobSkills.length && !skills.length) {
    skillScore = 15;
  }

  let roleScore = 15;
  const role = normalize(job.role);
  if (role && skills.length) {
    const roleTokens = role.split(/[\s/]+/).filter((t) => t.length > 2);
    const roleHit = roleTokens.some((token) => skills.some((s) => skillMatches(s, token)));
    roleScore = roleHit ? 30 : 10;
  } else if (role) {
    roleScore = 20;
  }

  return Math.min(100, Math.max(0, skillScore + roleScore));
};

const getCandidateSkills = async (userId, Resume, Profile) => {
  const [resume, profile] = await Promise.all([
    Resume.findOne({ user: userId, isActive: true }),
    Profile.findOne({ user: userId }),
  ]);

  const resumeSkills = resume?.analysis?.skills || [];
  const profileSkills = profile?.skills || [];
  return [...new Set([...resumeSkills, ...profileSkills])];
};

const analyzeSkillGap = (job, candidateSkills = []) => {
  const jobSkills = (job.skills || []).map(normalize).filter(Boolean);
  const skills = [...new Set(candidateSkills.map(normalize).filter(Boolean))];

  const matchedSkills = jobSkills.filter((js) =>
    skills.some((cs) => skillMatches(cs, js))
  );
  const missingSkills = jobSkills.filter(
    (js) => !skills.some((cs) => skillMatches(cs, js))
  );

  const matchScore = calculateJobMatch(job, candidateSkills);

  const matchedDisplay = matchedSkills.map(
    (s) => job.skills?.find((js) => normalize(js) === s) || s
  );
  const missingDisplay = missingSkills.map(
    (s) => job.skills?.find((js) => normalize(js) === s) || s
  );

  let summary = '';
  if (!jobSkills.length) {
    summary = 'No specific skills listed for this role.';
  } else if (matchedDisplay.length && missingDisplay.length) {
    summary = `You have ${matchedDisplay.slice(0, 3).join(', ')}${matchedDisplay.length > 3 ? '…' : ''} — missing ${missingDisplay.slice(0, 3).join(', ')}${missingDisplay.length > 3 ? '…' : ''}`;
  } else if (missingDisplay.length) {
    summary = `Missing key skills: ${missingDisplay.slice(0, 4).join(', ')}`;
  } else {
    summary = 'Strong skill overlap with this role.';
  }

  return {
    matchScore,
    matchedSkills: matchedDisplay,
    missingSkills: missingDisplay,
    summary,
    candidateSkillCount: skills.length,
    jobSkillCount: jobSkills.length,
  };
};

module.exports = { calculateJobMatch, getCandidateSkills, analyzeSkillGap, skillMatches, normalize };
