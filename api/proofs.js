/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vercel Serverless API Function: /api/proofs
 * Queries & appends immutable consent proof logs stored in Neon PostgreSQL (PROOF_DATABASE_URL).
 */

import {
  extractAndSeparateConsentProof,
  saveConsentProofToNeonDb,
  fetchConsentProofsFromNeonDb,
  filterConsentProofs,
  isNeonProofConfigured,
  generateConsentProofPdf
} from './_consentProof.js';

function getActionFromReq(req) {
  if (req.query?.action) return String(req.query.action).trim().toLowerCase();
  try {
    return String(new URL(req.url || '/', 'http://localhost').searchParams.get('action') || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

function getPathnameFromReq(req) {
  try {
    return new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    return String(req.url || '').split('?')[0];
  }
}

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const action = getActionFromReq(req);
  const pathname = getPathnameFromReq(req);

  // Merged route: GET/POST /api/proofs/pdf (rewritten to /api/proofs?action=pdf)
  if (action === 'pdf' || /\/proofs\/pdf\/?$/i.test(pathname)) {
    try {
      let proofRecord = null;
      const idQuery = String(req.query?.id || req.query?.consentId || req.query?.draftReferenceId || '').trim();

      if (req.method === 'POST') {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
        proofRecord = body.proof || (body.consentId || body.checkboxes ? body : null);
      }

      if (!proofRecord && idQuery) {
        const { records } = await fetchConsentProofsFromNeonDb();
        proofRecord = records.find(
          (r) =>
            r.id === idQuery ||
            r.consentId === idQuery ||
            r.draftReferenceId === idQuery ||
            r.documentId === idQuery
        ) || null;
      }

      if (!proofRecord) {
        return res.status(404).json({ success: false, error: 'Consent proof record not found for PDF generation' });
      }

      const pdfBuffer = await generateConsentProofPdf(proofRecord);
      const safeRef = String(proofRecord.draftReferenceId || proofRecord.consentId || proofRecord.id || 'record')
        .replace(/[^a-zA-Z0-9_-]/g, '_');

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="Consent_Proof_${safeRef}.pdf"`);
      return res.status(200).send(pdfBuffer);
    } catch (err) {
      console.error('Consent proof PDF generation error:', err);
      return res.status(500).json({ success: false, error: err?.message || 'Failed to generate consent proof PDF' });
    }
  }

  if (req.method === 'GET') {
    const q = String(req.query?.q || req.query?.search || '').trim();
    const neonProofReady = isNeonProofConfigured();
    const { records, configured, error } = await fetchConsentProofsFromNeonDb();
    const filtered = filterConsentProofs(records, q);

    return res.status(200).json({
      success: true,
      configured: neonProofReady && configured,
      storage: 'Neon PostgreSQL (PROOF_DATABASE_URL)',
      tableName: 'consent_proof_logs',
      count: filtered.length,
      proofs: filtered,
      error: error || null
    });
  }

  if (req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const rawIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').trim();
      const clientIp = rawIp.includes(',') ? rawIp.split(',')[0].trim() : rawIp;
      const userAgent = String(req.headers['user-agent'] || '');

      const candidate = body.consentProof ? body : { consentProof: body };
      const { consentProof } = extractAndSeparateConsentProof(candidate, { clientIp, userAgent });
      if (!consentProof) {
        return res.status(400).json({ success: false, error: 'Valid consentProof data is required' });
      }

      const saveRes = await saveConsentProofToNeonDb(consentProof);
      return res.status(200).json({
        success: true,
        storage: 'Neon PostgreSQL (PROOF_DATABASE_URL)',
        proof: consentProof,
        savedToProofDb: saveRes.saved,
        recordHash: saveRes.recordHash || consentProof.recordHash,
        error: saveRes.error || null
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to save consent proof' });
    }
  }

  return res.status(405).json({ success: false, error: 'Method Not Allowed' });
}
