/**
 * Vercel Serverless API Function: POST /api/format-document
 * Server-only endpoint calling Gemini Interactions API using process.env.GEMINI_API_KEY.
 * ZERO silent fallback: returns non-200 status and explicit error JSON on any failure.
 */

import {
  formatLegalDocumentWithGemini,
  proofreadLegalDocumentWithGemini
} from './_formatDocument.js';

export default async function handler(req, res) {
  const reqOrigin = req.headers?.origin || '';
  if (reqOrigin) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  // Merged routes: /api/ai/draft-legal (deprecated 410) and /api/proofread (single-key manual copy-editor)
  let action = '';
  let pathname = '';
  try {
    action = String(req.query?.action || new URL(req.url || '/', 'http://localhost').searchParams.get('action') || '').trim().toLowerCase();
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    pathname = String(req.url || '').split('?')[0];
  }
  if (action === 'draft-legal' || /\/ai\/draft-legal\/?$/i.test(pathname)) {
    console.warn('[DEPRECATED] Blocked request to legacy /api/ai/draft-legal. Use POST /api/proofread.');
    return res.status(410).json({
      success: false,
      errorCode: 'ENDPOINT_DEPRECATED',
      deprecated: true,
      replacement: '/api/proofread',
      error: 'Legacy /api/ai/draft-legal is deprecated and disabled. Use POST /api/proofread.'
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      errorCode: 'METHOD_NOT_ALLOWED',
      error: 'Only POST requests are supported.'
    });
  }

  const isProofread = action === 'proofread' || /\/proofread\/?$/i.test(pathname);

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const result = isProofread
      ? await proofreadLegalDocumentWithGemini(body)
      : await formatLegalDocumentWithGemini(body);

    if (!result.ok) {
      console.error(`[POST /api/${isProofread ? 'proofread' : 'format-document'}] Failed:`, {
        httpStatus: result.httpStatus,
        errorCode: result.errorCode,
        ...(result.configError ? { configError: true, envVar: result.envVar } : {}),
        provider: result.provider || (isProofread ? 'none' : 'gemini'),
        fallbackUsed: Boolean(result.fallbackUsed),
        model: result.model,
        ...(Array.isArray(result.availableGroqModels) ? { availableGroqModels: result.availableGroqModels } : {}),
        ...(result.modelsFetchStatus !== undefined ? { modelsFetchStatus: result.modelsFetchStatus } : {}),
        keyIndex: result.keyIndex ?? null,
        attempts: result.attempts,
        retryable: result.retryable,
        providerErrors: result.providerErrors || [],
        error: result.error
      });
      return res.status(result.httpStatus).json({
        success: false,
        errorCode: result.errorCode,
        ...(result.configError ? { configError: true, envVar: result.envVar } : {}),
        ...(Array.isArray(result.availableGroqModels) ? { availableGroqModels: result.availableGroqModels } : {}),
        ...(result.modelsFetchStatus !== undefined ? { modelsFetchStatus: result.modelsFetchStatus } : {}),
        provider: result.provider || (isProofread ? 'none' : 'gemini'),
        fallbackUsed: Boolean(result.fallbackUsed),
        model: result.model,
        keyIndex: result.keyIndex ?? null,
        keysConfigured: result.keysConfigured ?? (isProofread ? undefined : 0),
        attempts: result.attempts,
        retryable: Boolean(result.retryable),
        providerErrors: result.providerErrors || [],
        error: result.error
      });
    }

    return res.status(200).json(result.data);
  } catch (err) {
    const message = err?.message || 'Unexpected error while formatting legal document.';
    console.error('[POST /api/format-document] Unhandled error:', message);
    return res.status(err instanceof SyntaxError ? 400 : 500).json({
      success: false,
      errorCode: err instanceof SyntaxError ? 'INVALID_JSON_BODY' : 'INTERNAL_ERROR',
      error: message
    });
  }
}
