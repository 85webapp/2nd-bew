/**
 * Vercel Serverless API Function: /api/ai/draft-legal
 * Uses @google/genai (gemini-4-hydrogen) via GEMINI_API_KEY on the server side
 * to inspect an order's submitted Website A payload and produce a properly structured
 * Indian legal draft format (title, statutory article, recitals, particulars, clauses).
 */

import { structureLegalDraftWithGemini } from '../_aiLegalDraft.js';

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
      error: 'GEMINI_API_KEY is not configured in server environment.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const order = body.order || body;
    if (!order || typeof order !== 'object') {
      return res.status(400).json({ success: false, error: 'Order payload is required.' });
    }

    const result = await structureLegalDraftWithGemini(order, {
      forceRegenerate: body.forceRegenerate !== false
    });

    if (!result.aiFormatted) {
      return res.status(502).json({
        success: false,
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
