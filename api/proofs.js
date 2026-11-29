/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vercel Serverless API Function: /api/proofs
 * Queries & appends immutable consent proof logs stored in Neon PostgreSQL (PROOF_DATABASE_URL).
 */

import {
  extractAndSeparateConsentProof,
  saveConsentProofToSecondSupabase,
  fetchConsentProofsFromSecondSupabase,
  filterConsentProofs,
  isNeonProofConfigured
} from './_consentProof.js';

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

  if (req.method === 'GET') {
    const q = String(req.query?.q || req.query?.search || '').trim();
    const neonProofReady = isNeonProofConfigured();
    const { records, configured, error } = await fetchConsentProofsFromSecondSupabase();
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

      const saveRes = await saveConsentProofToSecondSupabase(consentProof);
      return res.status(200).json({
        success: true,
        storage: 'Neon PostgreSQL (PROOF_DATABASE_URL)',
        proof: consentProof,
        savedToProofDb: saveRes.saved,
        savedToSecondSupabase: saveRes.saved,
        recordHash: saveRes.recordHash || consentProof.recordHash,
        error: saveRes.error || null
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to save consent proof' });
    }
  }

  return res.status(405).json({ success: false, error: 'Method Not Allowed' });
}
