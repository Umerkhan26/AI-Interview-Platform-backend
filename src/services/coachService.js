const Interview = require('../models/Interview');
const Question = require('../models/Question');
const Answer = require('../models/Answer');
const Report = require('../models/Report');
const { generateCoachReply } = require('./geminiService');

const buildInterviewContext = async (interviewId, candidateId) => {
  const interview = await Interview.findOne({ _id: interviewId, candidate: candidateId });
  if (!interview) return null;

  const [report, questions, answers] = await Promise.all([
    Report.findOne({ interview: interviewId }),
    Question.find({ interview: interviewId }).sort({ order: 1 }),
    Answer.find({ interview: interviewId }),
  ]);

  const answerByQuestion = Object.fromEntries(
    answers.map((a) => [a.question.toString(), a])
  );

  const qaBlocks = questions.map((q, i) => {
    const a = answerByQuestion[q._id.toString()];
    const evalData = a?.evaluation || {};
    return `Q${i + 1} [${q.type}, ${q.difficulty}${q.source === 'custom' ? ', recruiter' : ''}]: ${q.text}
Answer: ${a?.textAnswer || a?.transcription || '(no answer)'}
Score: ${evalData.score ?? 'N/A'}/10 | Feedback: ${evalData.feedback || 'N/A'}
Weaknesses: ${(evalData.weaknesses || []).join('; ') || 'N/A'}`;
  }).join('\n\n');

  return {
    interview,
    report,
    questions,
    contextText: `Role: ${interview.role}
Overall score: ${report?.overallScore ?? interview.overallScore ?? 'N/A'}%
Technical: ${report?.technicalScore ?? 'N/A'}% | Communication: ${report?.communicationScore ?? 'N/A'}% | Problem solving: ${report?.problemSolvingScore ?? 'N/A'}%
Strengths: ${(report?.strengths || []).join('; ') || 'N/A'}
Weaknesses: ${(report?.weaknesses || []).join('; ') || 'N/A'}
Recommendations: ${(report?.recommendations || []).join('; ') || 'N/A'}

--- Questions & answers ---
${qaBlocks}`,
  };
};

const getWelcomeMessage = (role, overallScore) =>
  `Hi! I'm your interview coach for this ${role} session${overallScore ? ` (overall ${Math.round(overallScore)}%)` : ''}. `
  + 'Ask me to improve any answer, explain what went wrong, or practice a follow-up question. '
  + 'Try: "Help me improve my answer to question 2" or click a question below.';

const sendCoachMessage = async ({ session, userMessage, questionId, candidateId }) => {
  const ctx = await buildInterviewContext(session.interview, candidateId);
  if (!ctx) throw new Error('Interview not found');

  let focusBlock = '';
  if (questionId) {
    const q = ctx.questions.find((item) => item._id.toString() === questionId.toString());
    if (q) {
      focusBlock = `\nThe candidate is asking specifically about this question:\n"${q.text}"\n`;
    }
  }

  const history = session.messages
    .filter((m) => m.role !== 'system')
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content }));

  const reply = await generateCoachReply({
    context: ctx.contextText + focusBlock,
    history,
    userMessage,
  });

  return reply.trim();
};

module.exports = {
  buildInterviewContext,
  getWelcomeMessage,
  sendCoachMessage,
};
