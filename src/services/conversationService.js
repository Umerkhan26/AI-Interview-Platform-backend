const { generateText } = require('./geminiService');

const parseJSON = (text) => {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('Failed to parse conversation response');
  return JSON.parse(jsonMatch[0]);
};

const processConversationTurn = async ({ question, questionType, role, turns }) => {
  const userTurns = turns.filter((t) => t.role === 'user');
  const lastUser = userTurns[userTurns.length - 1]?.content || '';

  if (!lastUser || lastUser.length < 8) {
    return {
      reply: 'Could you add a bit more detail to your answer?',
      action: 'follow_up',
    };
  }

  if (userTurns.length >= 3) {
    return {
      reply: "Thanks — that's a solid answer. Let's move on to the next question.",
      action: 'wrap_up',
    };
  }

  const history = turns
    .slice(-8)
    .map((t) => `${t.role === 'user' ? 'Candidate' : 'Interviewer'}: ${t.content}`)
    .join('\n');

  const prompt = `You are a professional interviewer for a ${role} role.
Question type: ${questionType}
Main question: ${question}

Conversation:
${history}

Rules:
- If the candidate answer is thin or vague, ask ONE short follow-up (max 2 sentences).
- If the answer is good enough (2+ substantive user replies OR detailed first reply), acknowledge briefly and say let's move on.
Return ONLY JSON: {"reply":"...","action":"follow_up"|"wrap_up"}`;

  try {
    const text = await generateText(prompt);
    const parsed = parseJSON(text);
    const action = parsed.action === 'wrap_up' ? 'wrap_up' : 'follow_up';
    return {
      reply: parsed.reply?.trim() || "Thank you. Let's continue.",
      action,
    };
  } catch {
    return userTurns.length >= 2
      ? { reply: "Great — let's move to the next question.", action: 'wrap_up' }
      : { reply: 'Can you share a specific example from your experience?', action: 'follow_up' };
  }
};

module.exports = { processConversationTurn };
