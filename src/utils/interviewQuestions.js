const QuestionSet = require('../models/QuestionSet');

const TYPE_MAP = {
  situational: 'scenario',
  coding: 'problem_solving',
  technical: 'technical',
  behavioral: 'behavioral',
  scenario: 'scenario',
  problem_solving: 'problem_solving',
};

const shuffle = (items) => {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const mapCustomQuestion = (q) => ({
  text: q.text.trim(),
  type: TYPE_MAP[q.type] || 'technical',
  difficulty: q.difficulty || 'medium',
  timeLimit: q.timeLimit || 120,
  category: q.category || 'Custom',
  hints: [],
  source: 'custom',
});

const resolveQuestionMode = (job, customPool) => {
  const mode = job?.questionMode || 'gemini_only';
  if (!customPool.length) return 'gemini_only';
  if (mode === 'custom_only' || mode === 'mixed' || mode === 'gemini_only') return mode;
  return 'gemini_only';
};

/**
 * Build interview questions. Use geminiLimit for fast start (remaining = pendingCount).
 * fillMode 'gemini_only' skips custom pool (for background top-up).
 */
const buildInterviewQuestions = async ({
  job,
  questionCount,
  generateGeminiQuestions,
  geminiLimit = Infinity,
  fillMode,
  excludeTexts = [],
}) => {
  const total = Math.min(Math.max(questionCount, 1), 20);
  let geminiBudget = Number.isFinite(geminiLimit) ? geminiLimit : total;

  let customPool = [];
  if (job?._id && fillMode !== 'gemini_only') {
    const questionSet = await QuestionSet.findOne({ job: job._id, isActive: true });
    customPool = (questionSet?.questions || []).filter((q) => q.text?.trim());
    if (excludeTexts.length) {
      const excluded = new Set(excludeTexts.map((t) => t.trim().toLowerCase()));
      customPool = customPool.filter((q) => !excluded.has(q.text.trim().toLowerCase()));
    }
  }

  const mode = fillMode === 'gemini_only' ? 'gemini_only' : resolveQuestionMode(job, customPool);
  const ratio = Math.min(80, Math.max(10, job?.customQuestionRatio ?? 40));

  const toGemini = async (count, moreExclude = []) => {
    if (count <= 0) return [];
    const ask = Math.min(count, geminiBudget);
    geminiBudget -= ask;
    if (ask <= 0) return [];
    const rows = await generateGeminiQuestions(ask, [...excludeTexts, ...moreExclude]);
    return rows.map((q) => ({ ...q, source: 'gemini' }));
  };

  if (mode === 'gemini_only') {
    const geminiPicked = await toGemini(total, []);
    return {
      questions: geminiPicked,
      pendingCount: Math.max(0, total - geminiPicked.length),
    };
  }

  if (mode === 'custom_only') {
    const picked = shuffle(customPool).slice(0, total).map(mapCustomQuestion);
    if (picked.length >= total) {
      return { questions: picked, pendingCount: 0 };
    }
    const extra = await toGemini(total - picked.length, picked.map((q) => q.text));
    const questions = [...picked, ...extra];
    return {
      questions,
      pendingCount: Math.max(0, total - questions.length),
    };
  }

  // mixed
  const customCount = Math.min(
    customPool.length,
    Math.max(1, Math.floor((total * ratio) / 100))
  );
  const geminiCount = total - customCount;
  const customPicked = shuffle(customPool).slice(0, customCount).map(mapCustomQuestion);
  const geminiPicked = await toGemini(geminiCount, customPicked.map((q) => q.text));
  const questions = shuffle([...customPicked, ...geminiPicked]);
  return {
    questions,
    pendingCount: Math.max(0, total - questions.length),
  };
};

module.exports = { buildInterviewQuestions, mapCustomQuestion };
