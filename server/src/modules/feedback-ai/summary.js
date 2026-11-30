import { AppError } from '../../shared/errors.js';
import { getFeedbackConfig } from './config.js';
import { buildSummaryMessages } from './ai-summary.js';

export async function summarizeComments(comments) {
  if (!comments.length) return { summary: '', provider: 'none' };
  const { url, apiKey: key, model } = getFeedbackConfig();
  if (!url || !key || !model) throw new AppError(503, 'SUMMARY_UNAVAILABLE', 'Comment summary provider is not configured');
  const text = JSON.stringify(comments.map((comment) => comment.text));
  if (text.length > 100_000) throw new AppError(503, 'SUMMARY_UNAVAILABLE', 'Comments exceed the configured summary input limit');
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        model,
        messages: buildSummaryMessages(comments.map((comment) => comment.text)),
      }),
    });
    if (!response.ok) throw new Error('Provider rejected request');
    const data = await response.json();
    const summary = data.choices?.[0]?.message?.content;
    if (typeof summary !== 'string' || !summary.trim()) throw new Error('Invalid provider response');
    return { summary: summary.trim(), provider: model };
  } catch {
    throw new AppError(502, 'SUMMARY_PROVIDER_ERROR', 'Comment summary service is unavailable');
  }
}
