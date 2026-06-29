const Answer = require('../models/Answer');
const Report = require('../models/Report');
const Interview = require('../models/Interview');
const { generateReport } = require('../services/geminiService');
const {
  notifyInterviewComplete,
  notifyRecruitersInterviewComplete,
} = require('../services/notificationService');

const avgScore = (answers, field) => {
  const scores = answers.filter((a) => a.evaluation?.[field]).map((a) => a.evaluation[field]);
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
};

const uniqueList = (items, limit = 5) => [...new Set(items.filter(Boolean))].slice(0, limit);

const buildLocalReportData = (interview, answers) => {
  const technical = avgScore(answers, 'technicalAccuracy');
  const communication = avgScore(answers, 'communicationSkills');
  const problemSolving = avgScore(answers, 'problemSolving');
  const overallFromAnswers = avgScore(answers, 'score') * 10;
  const overallScore = Math.round(interview.overallScore || overallFromAnswers || 0);

  const strengths = uniqueList(answers.flatMap((a) => a.evaluation?.strengths || []));
  const weaknesses = uniqueList(answers.flatMap((a) => a.evaluation?.weaknesses || []));
  const recommendations = uniqueList(answers.flatMap((a) => a.evaluation?.suggestions || []));

  return {
    technicalScore: Math.round(technical * 10),
    communicationScore: Math.round(communication * 10),
    problemSolvingScore: Math.round(problemSolving * 10),
    overallScore,
    skillGapAnalysis: [],
    recommendations: recommendations.length
      ? recommendations
      : ['Review question feedback and practice weak areas before your next interview.'],
    strengths: strengths.length ? strengths : ['Completed a full AI interview session'],
    weaknesses: weaknesses.length ? weaknesses : ['Continue deepening answers with concrete examples'],
    learningRoadmap: {
      plan: [
        'Review each question evaluation',
        'Practice 2–3 weak topics',
        'Retake a mock interview in one week',
      ],
      technologies: [],
      timeline: '4 weeks',
      resources: [],
    },
  };
};

const GEMINI_REPORT_TIMEOUT_MS = Number(process.env.GEMINI_REPORT_TIMEOUT_MS) || 18_000;

const generateInterviewReport = async (interview, candidate, io) => {
  const answers = await Answer.find({ interview: interview._id }).populate('question');
  const localReport = buildLocalReportData(interview, answers);

  let reportData = localReport;
  try {
    const enhanced = await Promise.race([
      generateReport({
        role: interview.role,
        answers: answers.map((a) => ({
          question: a.question?.text,
          type: a.question?.type,
          evaluation: a.evaluation,
        })),
        overallScores: {
          technical: avgScore(answers, 'technicalAccuracy'),
          communication: avgScore(answers, 'communicationSkills'),
          problemSolving: avgScore(answers, 'problemSolving'),
        },
      }),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Gemini report timeout')), GEMINI_REPORT_TIMEOUT_MS);
      }),
    ]);
    reportData = {
      ...localReport,
      ...enhanced,
      overallScore: enhanced.overallScore ?? localReport.overallScore,
      technicalScore: enhanced.technicalScore ?? localReport.technicalScore,
      communicationScore: enhanced.communicationScore ?? localReport.communicationScore,
      problemSolvingScore: enhanced.problemSolvingScore ?? localReport.problemSolvingScore,
    };
  } catch {
    reportData = localReport;
  }

  const historicalInterviews = await Interview.find({
    candidate: candidate._id,
    status: 'completed',
  }).sort({ completedAt: 1 });

  const report = await Report.findOneAndUpdate(
    { interview: interview._id },
    {
      interview: interview._id,
      candidate: candidate._id,
      ...reportData,
      generationStatus: 'ready',
      generationError: '',
      performanceTrend: historicalInterviews.map((i) => ({
        date: i.completedAt,
        score: i.overallScore,
      })),
    },
    { upsert: true, new: true }
  );

  const score = report.overallScore ?? interview.overallScore ?? 0;
  if (io) {
    await notifyInterviewComplete(candidate._id, interview._id, score, io);
    await notifyRecruitersInterviewComplete(
      candidate._id,
      candidate.name,
      interview._id,
      score,
      io
    );
    io.to(`user-${candidate._id}`).emit('report-ready', {
      interviewId: interview._id.toString(),
    });
  }

  return report;
};

const markReportPending = async (interview, candidateId, errorMessage) => {
  await Report.findOneAndUpdate(
    { interview: interview._id },
    {
      interview: interview._id,
      candidate: candidateId,
      generationStatus: 'pending',
      generationError: errorMessage || 'Report generation in progress',
    },
    { upsert: true, new: true }
  );
};

module.exports = { generateInterviewReport, markReportPending, avgScore, buildLocalReportData };
