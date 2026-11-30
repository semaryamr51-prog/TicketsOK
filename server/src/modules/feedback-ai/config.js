export function getFeedbackConfig(env = process.env) {
  const graceHours = Number(env.NO_SHOW_GRACE_HOURS);
  const timeoutMs = Number(env.AI_TIMEOUT_MS);
  return {
    apiKey: env.GROQ_API_KEY || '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',
    model: env.GROQ_MODEL || 'openai/gpt-oss-120b',
    baseUrl: env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 20000,
    noShowGraceHours: Number.isFinite(graceHours) && graceHours >= 0 ? graceHours : 6,
  };
}
