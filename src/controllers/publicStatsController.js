const User = require('../models/User');
const Job = require('../models/Job');
const Interview = require('../models/Interview');
const Application = require('../models/Application');
const Feedback = require('../models/Feedback');
const { sendResponse } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { getCached } = require('../utils/shortCache');

const FALLBACK_TESTIMONIALS = [
  {
    quote: 'InterviewAI transformed my preparation. I went from failing phone screens to receiving multiple offers. The AI feedback on my communication was invaluable.',
    name: 'Emily Rodriguez',
    role: 'Candidate',
    title: 'Product Manager',
    initials: 'ER',
    gradient: 'from-blue-600 to-cyan-400',
    rating: 5,
    result: '3 offers in 6 weeks',
    fromDb: false,
  },
  {
    quote: 'The technical assessments are incredibly realistic. My scores improved significantly after practice sessions. I finally felt ready for senior-level interviews.',
    name: 'David Kim',
    role: 'Candidate',
    title: 'Software Engineer',
    initials: 'DK',
    gradient: 'from-indigo-600 to-blue-500',
    rating: 5,
    result: '65% → 94% score',
    fromDb: false,
  },
  {
    quote: 'We cut screening time dramatically and improved hire quality. The candidate comparison dashboard gives us data we never had before.',
    name: 'Rachel Thompson',
    role: 'Recruiter',
    title: 'Head of Talent',
    initials: 'RT',
    gradient: 'from-cyan-500 to-teal-500',
    rating: 5,
    result: '70% time saved',
    fromDb: false,
  },
];

const padTestimonials = (fromDb) => {
  const result = [...fromDb];
  for (const fb of FALLBACK_TESTIMONIALS) {
    if (result.length >= 3) break;
    if (!result.some((t) => t.quote === fb.quote)) result.push(fb);
  }
  return result.slice(0, 3);
};

const getPublicStats = asyncHandler(async (req, res) => {
  const payload = await getCached('public-stats', 90_000, async () => {
    const [
      completedInterviews,
      totalCandidates,
      hiringTeams,
      activeJobs,
      totalApplications,
      avgScoreAgg,
    ] = await Promise.all([
      Interview.countDocuments({ status: 'completed' }),
      User.countDocuments({ role: 'candidate', isActive: true }),
      Job.distinct('recruiter'),
      Job.countDocuments({ status: 'active' }),
      Application.countDocuments(),
      Interview.aggregate([
        { $match: { status: 'completed', overallScore: { $gt: 0 } } },
        { $group: { _id: null, avg: { $avg: '$overallScore' } } },
      ]),
    ]);

    const avgScore = Math.round(avgScoreAgg[0]?.avg || 0);
    const confidencePct = avgScore > 0 ? Math.min(98, Math.max(70, avgScore)) : 85;

    return {
      stats: [
        { end: completedInterviews || 0, suffix: '+', label: 'AI Interviews Completed' },
        { end: confidencePct, suffix: '%', label: 'Avg Interview Score' },
        { end: hiringTeams.length || 0, suffix: '+', label: 'Hiring Teams' },
        { end: activeJobs || 0, suffix: '+', label: 'Active Job Openings' },
      ],
      meta: {
        totalCandidates,
        totalApplications,
        fromDatabase: true,
      },
    };
  });

  sendResponse(res, 200, true, 'Public stats fetched', payload);
});

const getPublicTestimonials = asyncHandler(async (req, res) => {
  const testimonials = await getCached('public-testimonials', 120_000, async () => {
    const feedbacks = await Feedback.find({
      rating: { $gte: 4 },
      comment: { $regex: /.{20,}/ },
    })
      .sort({ createdAt: -1 })
      .limit(6)
      .populate('from', 'name role')
      .populate('interview', 'role overallScore');

    const fromDb = feedbacks.map((f) => {
      const name = f.from?.name || 'User';
      const parts = name.split(' ');
      const initials = parts.length >= 2
        ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
        : name.slice(0, 2).toUpperCase();
      const score = f.interview?.overallScore;
      return {
        quote: f.comment,
        name,
        role: f.from?.role === 'recruiter' ? 'Recruiter' : 'Candidate',
        title: f.interview?.role || (f.from?.role === 'recruiter' ? 'Hiring Team' : 'Job Seeker'),
        initials,
        gradient: f.from?.role === 'recruiter' ? 'from-cyan-500 to-teal-500' : 'from-indigo-600 to-blue-500',
        rating: f.rating,
        result: score ? `${Math.round(score)}% interview score` : `${f.rating}★ feedback`,
        fromDb: true,
      };
    });

    return padTestimonials(fromDb);
  });

  sendResponse(res, 200, true, 'Testimonials fetched', { testimonials });
});

module.exports = { getPublicStats, getPublicTestimonials };
