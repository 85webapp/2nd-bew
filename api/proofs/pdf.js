/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vercel Serverless API Function: /api/proofs/pdf
 * Generates a clean PDF containing full stored consent proof details for a selected record.
 */

import {
  fetchConsentProofsFromSecondSupabase,
  generateConsentProofPdf
} from '../_consentProof.js';

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    let proofRecord = null;
    const idQuery = String(req.query?.id || req.query?.consentId || req.query?.draftReferenceId || '').trim();

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      proofRecord = body.proof || (body.consentId || body.checkboxes ? body : null);
    }

    if (!proofRecord && idQuery) {
      const { records } = await fetchConsentProofsFromSecondSupabase();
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
