/**
 * Vercel Serverless API Function: /api/ai/draft-legal
 * Uses @google/genai (gemini-4-hydrogen) via GEMINI_API_KEY on the server side
 * to inspect an order's submitted Website A payload and produce a properly structured
 * Indian legal draft format (title, statutory article, recitals, particulars, clauses).
 */

import { structureLegalDraftWithGemini } from '../_aiLegalDraft.js';
import { classifyOrderCategoryAndSubCategory, classifySubmissionKind } from '../_orderClassification.js';

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
    return res.status(503).json({
      success: false,
      errorCode: 'MISSING_API_KEY',
      error: 'GEMINI_API_KEY is not configured in server environment.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const order = body.order || body;
    if (!order || typeof order !== 'object') {
      return res.status(400).json({ success: false, errorCode: 'INVALID_INPUT', error: 'Order payload is required.' });
    }

    const { category } = classifyOrderCategoryAndSubCategory(order);
    const submissionKind = classifySubmissionKind({ ...order, category });
    if (submissionKind === 'request' || (category === 'registration' && body.forceRegenerate !== true)) {
      return res.status(200).json({
        success: false,
        skipped: true,
        errorCode: 'NOT_A_LEGAL_FORM',
        error: 'A4 AI legal drafting applies only to Legal Document Forms (skipped for Request submissions).'
      });
    }

    const result = await structureLegalDraftWithGemini(order, {
      forceRegenerate: body.forceRegenerate !== false
    });

    if (!result.aiFormatted) {
      const status =
        result.errorCode === 'RATE_LIMITED'
          ? 429
          : result.errorCode === 'MISSING_API_KEY'
          ? 503
          : result.errorCode === 'TIMEOUT'
          ? 504
          : 502;
      return res.status(status).json({
        success: false,
        errorCode: result.errorCode || 'UPSTREAM_ERROR',
        error: result.error || 'Gemini AI legal drafting failed.'
      });
    }

    return res.status(200).json({
      success: true,
      model: result.model,
      legalData: result.orderData.legalData,
      draftMeta: result.draftMeta
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to format legal draft with Gemini AI'
    });
  }
}
