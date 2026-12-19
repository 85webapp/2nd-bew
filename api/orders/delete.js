/**
 * Vercel Serverless Function: /api/orders/delete
 * File: api/orders/delete.js
 *
 * Permanently deletes rows from Neon PostgreSQL `orders` table (and optionally
 * matching `consent_proof_logs` in Neon Proof DB) while strictly preserving
 * all tables, columns, and schemas intact so future incoming payloads store cleanly.
 */

import { isNeonMainDocConfigured, deleteMainDocumentOrdersFromNeon } from '../_neonMainDoc.js';
import { deleteProofsFromNeonDb } from '../_consentProof.js';

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, x-hmac-secret, x-submission-signature, x-hmac-signature, website_secret_key'
  );
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed. Use POST.` });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }
    const {
      mode,
      ids,
      matchIds,
      confirmStep1,
      confirmStep2,
      deleteProofsAlso = true
    } = body && typeof body === 'object' ? body : {};

    if (mode !== 'all' && mode !== 'selected') {
      return res.status(400).json({
        success: false,
        error: 'Invalid deletion mode. Expected "all" or "selected".'
      });
    }

    if (confirmStep1 !== true || confirmStep2 !== true) {
      return res.status(400).json({
        success: false,
        error: 'Two-step confirmation is required before permanently deleting stored rows.'
      });
    }

    const cleanIdList = (arr) =>
      Array.isArray(arr)
        ? Array.from(new Set(arr.map((id) => String(id || '').trim()).filter((s) => s.length > 0 && s.length <= 200))).slice(0, 400)
        : [];

    const sanitizedIds = cleanIdList(ids);
    const sanitizedMatchIds = Array.from(new Set([...sanitizedIds, ...cleanIdList(matchIds)])).slice(0, 400);

    if (mode === 'selected' && sanitizedMatchIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'At least one record ID is required for selected deletion.'
      });
    }

    const useNeonMainDb = isNeonMainDocConfigured();

    const [mainSettled, proofSettled] = await Promise.all([
      useNeonMainDb
        ? deleteMainDocumentOrdersFromNeon({ mode, ids: sanitizedMatchIds })
            .then((v) => ({ status: 'fulfilled', value: v }))
            .catch((reason) => ({ status: 'rejected', reason }))
        : Promise.resolve({
            status: 'fulfilled',
            value: { ok: false, configured: false, deletedCount: 0, error: { message: 'DATABASE_URL (Neon PostgreSQL) is not configured.' } }
          }),
      deleteProofsAlso !== false
        ? deleteProofsFromNeonDb({ mode, ids: sanitizedMatchIds })
            .then((v) => ({ status: 'fulfilled', value: v }))
            .catch((reason) => ({ status: 'rejected', reason }))
        : Promise.resolve({ status: 'fulfilled', value: { ok: true, configured: false, deletedCount: 0, skipped: true } })
    ]);

    const mainRes =
      mainSettled.status === 'fulfilled'
        ? mainSettled.value
        : { ok: false, configured: true, deletedCount: 0, error: { message: mainSettled.reason?.message || 'Neon delete failed' } };

    const proofRes =
      proofSettled.status === 'fulfilled'
        ? proofSettled.value
        : { ok: false, configured: true, deletedCount: 0, error: { message: proofSettled.reason?.message || 'Proof delete failed' } };

    const primaryConfigured = Boolean(mainRes.configured);
    const primaryDeleted = primaryConfigured ? Boolean(mainRes.ok) : true;
    const deletedOrdersCount = Number(mainRes.deletedCount || 0);

    const dbLabel = useNeonMainDb ? 'Neon PostgreSQL (DATABASE_URL)' : 'Local Memory Store';
    const proofDbLabel = 'Neon PostgreSQL (PROOF_DATABASE_URL)';
    const warnings = [];

    let primaryError = null;
    if (primaryConfigured && !primaryDeleted) {
      const msg = mainRes.error?.message || 'Delete failed';
      warnings.push(`${dbLabel}: ${msg}`);
      primaryError = mainRes.error || { message: msg };
    }
    if (proofRes.configured && !proofRes.ok && proofRes.error?.message) {
      warnings.push(`${proofDbLabel}: ${proofRes.error.message}`);
    }

    return res.status(200).json({
      success: (!primaryConfigured || primaryDeleted) && (!proofRes.configured || deleteProofsAlso === false || Boolean(proofRes.ok)),
      mode,
      mainDbBackend: dbLabel,
      proofDbBackend: proofDbLabel,
      deletedOrdersCount,
      deletedProofsCount: proofRes.deletedCount || 0,
      primaryDeleted,
      primaryConfigured,
      proofDeleted: Boolean(proofRes.ok),
      proofConfigured: Boolean(proofRes.configured),
      warnings,
      primaryError,
      proofError: proofRes.ok ? null : (proofRes.error || null)
    });
  } catch (err) {
    console.error('API Error in /api/orders/delete:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to delete records from database'
    });
  }
}
