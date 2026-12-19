/**
 * Deprecated Legacy Endpoint: /api/ai/draft-legal
 * Replaced by POST /api/format-document (single source of truth in /api/_formatDocument.js)
 * with strict input/output leak sanitization, hash-versioned snapshots, and zero silent fallback.
 */

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  console.warn('[DEPRECATED] Blocked request to legacy /api/ai/draft-legal. Use POST /api/format-document.');
  return res.status(410).json({
    success: false,
    errorCode: 'ENDPOINT_DEPRECATED',
    deprecated: true,
    replacement: '/api/format-document',
    error: 'Legacy /api/ai/draft-legal is deprecated and disabled to prevent bypassing sanitizer and hash rules. Use POST /api/format-document.'
  });
}
