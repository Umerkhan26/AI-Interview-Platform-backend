const { GoogleGenerativeAI } = require('@google/generative-ai');

class GeminiQuotaError extends Error {
  constructor(message = 'Gemini API quota exceeded. Please wait a minute and try again.') {
    super(message);
    this.name = 'GeminiQuotaError';
    this.statusCode = 429;
    this.isQuotaError = true;
  }
}

class GeminiBusyError extends Error {
  constructor(message = 'AI service is busy right now. Please wait 30 seconds and click Re-analyze again.') {
    super(message);
    this.name = 'GeminiBusyError';
    this.statusCode = 503;
    this.isBusyError = true;
  }
}

// flash-lite first — less congestion on free tier
const DEFAULT_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-2.5-flash',
];

const DEPRECATED_MODELS = ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash-8b'];

const getModelCandidates = () => {
  const preferred = process.env.GEMINI_MODEL?.trim();
  const models = preferred ? [preferred, ...DEFAULT_MODELS] : DEFAULT_MODELS;
  return models.filter(
    (m, i, arr) => m && !DEPRECATED_MODELS.includes(m) && arr.indexOf(m) === i
  );
};

const MAX_TEXT_LENGTH = 12000;

const truncate = (text, max = MAX_TEXT_LENGTH) => {
  if (!text || text.length <= max) return text;
  return `${text.slice(0, max)}\n\n[truncated for API limits]`;
};

const isQuotaError = (err) =>
  err?.message?.includes('429') ||
  err?.message?.toLowerCase().includes('quota') ||
  err?.message?.toLowerCase().includes('too many requests');

const isBusyError = (err) =>
  err?.message?.includes('503') ||
  err?.message?.toLowerCase().includes('high demand') ||
  err?.message?.toLowerCase().includes('service unavailable') ||
  err?.message?.toLowerCase().includes('overloaded');

const isModelNotFound = (err) =>
  err?.message?.includes('404') ||
  err?.message?.toLowerCase().includes('not found') ||
  err?.message?.toLowerCase().includes('is not supported');

const isRetryableError = (err) => isQuotaError(err) || isBusyError(err);

const parseRetryDelayMs = (message, attempt = 0) => {
  const secMatch = message?.match(/retry in (\d+(?:\.\d+)?)s/i);
  if (secMatch) return Math.ceil(parseFloat(secMatch[1]) * 1000) + 500;
  return Math.min(3000 * (attempt + 1), 12000);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getGenAI = () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  return new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
};

const generateText = async (content) => {
  const genAI = getGenAI();
  const models = getModelCandidates();
  let lastError;
  let lastWasBusy = false;

  for (const modelName of models) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent(content);
        return result.response.text();
      } catch (err) {
        lastError = err;
        if (isModelNotFound(err)) break;

        if (isRetryableError(err)) {
          lastWasBusy = isBusyError(err);
          if (attempt < 2) {
            await sleep(parseRetryDelayMs(err.message, attempt));
            continue;
          }
          break;
        }
        throw err;
      }
    }
  }

  if (isQuotaError(lastError)) throw new GeminiQuotaError();
  if (lastWasBusy || isBusyError(lastError)) throw new GeminiBusyError();

  throw new Error(
    lastError?.message || 'All Gemini models failed. Please try again in a moment.'
  );
};

const parseJSON = (text) => {
  const jsonMatch = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!jsonMatch) throw new Error('Failed to parse AI response');
  return JSON.parse(jsonMatch[0]);
};

const analyzeResume = async (resumeText) => {
  const prompt = `Analyze this resume and extract structured information. Return ONLY valid JSON with this structure:
{
  "skills": ["skill1", "skill2"],
  "experience": [{"company": "", "role": "", "duration": "", "description": ""}],
  "education": [{"institution": "", "degree": "", "year": ""}],
  "projects": [{"name": "", "description": "", "technologies": []}],
  "strengths": ["strength1"],
  "summary": "brief professional summary"
}

Resume content:
${truncate(resumeText)}`;

  const text = await generateText(prompt);
  return parseJSON(text);
};

const generateQuestions = async ({
  role,
  skills,
  experience,
  resumeSummary,
  jobDescription = '',
  count = 10,
  excludeTexts = [],
}) => {
  const excludeBlock = excludeTexts.length
    ? `\nAvoid repeating:\n${excludeTexts.slice(0, 8).map((t, i) => `${i + 1}. ${t.slice(0, 120)}`).join('\n')}\n`
    : '';

  const prompt = `Generate exactly ${count} concise interview questions for ${role}.
Skills: ${skills?.slice(0, 12).join(', ') || 'general'}
Summary: ${truncate(resumeSummary || 'N/A', 400)}
${jobDescription ? `Job: ${truncate(jobDescription, 500)}` : ''}
${excludeBlock}
Return ONLY a JSON array (no markdown):
[{"text":"...","type":"technical|behavioral|scenario|problem_solving","difficulty":"easy|medium|hard","category":"...","timeLimit":120}]`;

  const text = await generateText(prompt);
  return parseJSON(text);
};

const evaluateAnswer = async ({ question, answer, questionType }) => {
  const prompt = `Score this ${questionType} interview answer. Return ONLY JSON:
{"score":0-10,"technicalAccuracy":0-10,"communicationSkills":0-10,"problemSolving":0-10,"confidenceLevel":0-10,"completeness":0-10,"strengths":["..."],"weaknesses":["..."],"suggestions":["..."],"feedback":"one short paragraph"}

Q: ${truncate(question, 500)}
A: ${truncate(answer, 3000)}`;

  const text = await generateText(prompt);
  return parseJSON(text);
};

const generateReport = async ({ role, answers, overallScores }) => {
  const prompt = `Generate a comprehensive interview report for a ${role} candidate.
Answer evaluations: ${truncate(JSON.stringify(answers), 8000)}
Scores: ${JSON.stringify(overallScores)}

Return ONLY valid JSON:
{
  "technicalScore": 0-100,
  "communicationScore": 0-100,
  "problemSolvingScore": 0-100,
  "overallScore": 0-100,
  "skillGapAnalysis": [{"skill": "", "currentLevel": 0-10, "requiredLevel": 0-10, "gap": 0-10}],
  "recommendations": ["rec1"],
  "strengths": ["str1"],
  "weaknesses": ["weak1"],
  "learningRoadmap": {
    "plan": ["step1"],
    "technologies": ["tech1"],
    "timeline": "3 months",
    "resources": [{"title": "", "url": "", "type": "course|article|video|book"}]
  },
  "skillBreakdown": [{"skill": "", "score": 0-100}]
}`;

  const text = await generateText(prompt);
  return parseJSON(text);
};

const transcribeMedia = async (buffer, mimeType) => {
  const text = await generateText([
    {
      inlineData: {
        mimeType,
        data: buffer.toString('base64'),
      },
    },
    {
      text: 'Transcribe this interview answer recording verbatim. Return ONLY the spoken words as plain text. No JSON, labels, or commentary.',
    },
  ]);

  const cleaned = text.trim();
  if (!cleaned || cleaned.length < 3) {
    throw new Error('Could not transcribe recording. Please try again or use text answer.');
  }
  return cleaned;
};

const getRecommendedSkills = async ({ role, currentSkills, performanceData }) => {
  const prompt = `Based on role ${role}, current skills ${currentSkills?.join(', ')}, and performance ${JSON.stringify(performanceData)}, recommend skills to learn.
Return ONLY valid JSON: {"recommendedSkills": ["skill1"], "reason": "brief explanation"}`;

  const text = await generateText(prompt);
  return parseJSON(text);
};

const generateCoachReply = async ({ context, history = [], userMessage }) => {
  const historyBlock = history.length
    ? history.map((m) => `${m.role === 'user' ? 'Candidate' : 'Coach'}: ${m.content}`).join('\n')
    : '(no prior messages)';

  const prompt = `You are an expert interview coach on the InterviewAI platform. Help the candidate improve after a completed AI interview.

Rules:
- Be specific, encouraging, and actionable.
- When improving an answer, show a stronger sample using THEIR themes (do not invent fake employers or credentials).
- Use STAR for behavioral questions when relevant.
- Keep responses concise (under 250 words unless they ask for a full rewritten answer).
- Reference question numbers when helpful.

Interview context:
${truncate(context, 8000)}

Conversation so far:
${truncate(historyBlock, 4000)}

Candidate message:
${truncate(userMessage, 2000)}

Coach reply (plain text, no JSON):`;

  return generateText(prompt);
};

module.exports = {
  analyzeResume,
  generateQuestions,
  evaluateAnswer,
  generateReport,
  getRecommendedSkills,
  transcribeMedia,
  generateCoachReply,
  GeminiQuotaError,
  GeminiBusyError,
};
