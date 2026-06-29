const buildApplicationTimeline = (application, interview, offer) => {
  const rejected = application.status === 'rejected';

  const steps = [
    {
      key: 'applied',
      label: 'Applied',
      description: 'Your application was submitted',
      done: true,
      date: application.createdAt,
      current: false,
    },
    {
      key: 'shortlisted',
      label: 'Shortlisted',
      description: 'Recruiter reviewed your profile',
      done: false,
      date: null,
      current: false,
    },
    {
      key: 'interview',
      label: 'AI Interview',
      description: 'Complete your AI interview session',
      done: false,
      date: null,
      current: false,
    },
    {
      key: 'offer',
      label: 'Offer',
      description: 'Receive and respond to job offer',
      done: false,
      date: null,
      current: false,
    },
  ];

  if (rejected) {
    return {
      steps,
      rejected: true,
      rejectedAt: application.updatedAt,
      rejectedLabel: 'Application not moving forward',
      currentStep: 'rejected',
    };
  }

  const shortlisted = ['shortlisted', 'interviewed'].includes(application.status);
  if (shortlisted) {
    steps[1].done = true;
    steps[1].date = application.updatedAt;
  }

  if (interview?.status === 'completed') {
    steps[2].done = true;
    steps[2].date = interview.completedAt || interview.updatedAt;
    steps[2].meta = { score: interview.overallScore };
  } else if (interview?.status === 'in_progress') {
    steps[2].current = true;
  }

  if (offer) {
    steps[3].done = offer.status === 'accepted';
    steps[3].date = offer.createdAt;
    steps[3].current = offer.status === 'pending';
    steps[3].meta = { offerStatus: offer.status };
    if (offer.status === 'rejected' || offer.status === 'withdrawn') {
      steps[3].label = 'Offer closed';
      steps[3].description = `Offer ${offer.status}`;
    }
  }

  let currentStep = 'applied';
  if (offer?.status === 'pending') currentStep = 'offer';
  else if (interview?.status === 'in_progress') currentStep = 'interview';
  else if (shortlisted && interview?.status !== 'completed') currentStep = 'shortlisted';
  else if (interview?.status === 'completed' && !offer) currentStep = 'interview';
  else if (offer) currentStep = 'offer';
  else if (shortlisted) currentStep = 'shortlisted';

  const active = steps.find((s) => s.key === currentStep);
  if (active && !active.done) active.current = true;

  return { steps, rejected: false, currentStep };
};

module.exports = { buildApplicationTimeline };
