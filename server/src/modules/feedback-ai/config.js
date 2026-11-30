export function getFeedbackConfig(env = process.env) {
  return {
    url: env.SUMMARY_API_URL,
    apiKey: env.SUMMARY_API_KEY,
    model: env.SUMMARY_MODEL,
  };
}
