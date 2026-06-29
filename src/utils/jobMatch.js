const normalize = (s) => String(s || '').trim().toLowerCase();

const skillMatches = (candidateSkill, jobSkill) => {
  const a = normalize(candidateSkill);
  const b = normalize(jobSkill);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
};

const computeMatchParts = (job, candidateSkills = []) => {
  const jobSkills = (job.skills || []).map(normalize).filter(Boolean);
  const skills = [...new Set(candidateSkills.map(normalize).filter(Boolean))];

  const matchedSkillsRaw = jobSkills.filter((js) =>
    skills.some((cs) => skillMatches(cs, js))
  );
  const missingSkillsRaw = jobSkills.filter(
    (js) => !skills.some((cs) => skillMatches(cs, js))
  );

  const skillMax = 70;
  let skillScore = 35;
  if (jobSkills.length && skills.length) {
    skillScore = Math.round((matchedSkillsRaw.length / jobSkills.length) * skillMax);
  } else if (jobSkills.length && !skills.length) {
    skillScore = 15;
  }

  const roleMax = 30;
  let roleScore = 15;
  let roleAligned = false;
  const role = normalize(job.role);
  if (role && skills.length) {
    const roleTokens = role.split(/[\s/]+/).filter((t) => t.length > 2);
    roleAligned = roleTokens.some((token) => skills.some((s) => skillMatches(s, token)));
    roleScore = roleAligned ? 30 : 10;
  } else if (role) {
    roleScore = 20;
  }

  const matchScore = Math.min(100, Math.max(0, skillScore + roleScore));

  const matchedDisplay = matchedSkillsRaw.map(
    (s) => job.skills?.find((js) => normalize(js) === s) || s
  );
  const missingDisplay = missingSkillsRaw.map(
    (s) => job.skills?.find((js) => normalize(js) === s) || s
  );

  return {
    matchScore,
    skillScore,
    skillMax,
    roleScore,
    roleMax,
    roleAligned,
    matchedSkills: matchedDisplay,
    missingSkills: missingDisplay,
    candidateSkillCount: skills.length,
    jobSkillCount: jobSkills.length,
  };
};

const calculateJobMatch = (job, candidateSkills = []) =>
  computeMatchParts(job, candidateSkills).matchScore;

const buildSummary = (parts) => {
  const { matchedSkills, missingSkills, jobSkillCount } = parts;
  if (!jobSkillCount) return 'No specific skills listed for this role.';
  if (matchedSkills.length && missingSkills.length) {
    return `You have ${matchedSkills.slice(0, 3).join(', ')}${matchedSkills.length > 3 ? '…' : ''} — missing ${missingSkills.slice(0, 3).join(', ')}${missingSkills.length > 3 ? '…' : ''}`;
  }
  if (missingSkills.length) {
    return `Missing key skills: ${missingSkills.slice(0, 4).join(', ')}`;
  }
  return 'Strong skill overlap with this role.';
};

const buildMatchTips = (job, parts) => {
  const tips = [];
  if (parts.missingSkills.length) {
    tips.push(
      `Add ${parts.missingSkills.slice(0, 2).join(' and ')} to your resume or profile to improve your match.`
    );
  }
  if (!parts.roleAligned && parts.candidateSkillCount > 0 && job.role) {
    tips.push(`Highlight experience related to “${job.role}” on your profile.`);
  }
  if (!parts.candidateSkillCount) {
    tips.push('Upload a resume so we can calculate a more accurate match score.');
  }
  if (parts.matchScore >= 70) {
    tips.push('Strong fit — apply and take the job-specific AI interview when invited.');
  } else if (parts.matchScore >= 50) {
    tips.push('Moderate fit — practice a mock interview for this role before applying.');
  } else {
    tips.push('Consider building missing skills or targeting roles with closer overlap.');
  }
  return tips.slice(0, 3);
};

const analyzeSkillGap = (job, candidateSkills = []) => {
  const parts = computeMatchParts(job, candidateSkills);

  return {
    matchScore: parts.matchScore,
    matchedSkills: parts.matchedSkills,
    missingSkills: parts.missingSkills,
    summary: buildSummary(parts),
    candidateSkillCount: parts.candidateSkillCount,
    jobSkillCount: parts.jobSkillCount,
    breakdown: {
      skills: {
        label: 'Skills overlap',
        score: parts.skillScore,
        max: parts.skillMax,
        matched: parts.matchedSkills,
        missing: parts.missingSkills,
      },
      role: {
        label: 'Role fit',
        score: parts.roleScore,
        max: parts.roleMax,
        aligned: parts.roleAligned,
        role: job.role || '',
      },
    },
    tips: buildMatchTips(job, parts),
  };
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

module.exports = {
  calculateJobMatch,
  getCandidateSkills,
  analyzeSkillGap,
  skillMatches,
  normalize,
  computeMatchParts,
};
