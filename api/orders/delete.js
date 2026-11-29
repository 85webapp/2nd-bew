/**
 * Vercel Serverless Function: /api/orders/delete
 * File: api/orders/delete.js
 *
 * Permanently deletes rows from Primary Supabase `orders` table (and optionally
 * matching `consent_proof_logs` in Second Supabase) while strictly preserving
 * all tables, columns, and schemas intact so future incoming payloads store cleanly.
 */

import { deleteOrdersFromPrimarySupabase } from '../_primarySupabase.js';
import { isNeonMainDocConfigured, deleteMainDocumentOrdersFromNeon } from '../_neonMainDoc.js';
import { deleteProofsFromSecondSupabase } from '../_consentProof.js';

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

    const sanitizedIds = Array.isArray(ids)
      ? Array.from(new Set(ids.map((id) => String(id || '').trim()).filter((s) => s.length > 0 && s.length <= 160)))
      : [];

    if (mode === 'selected' && sanitizedIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'At least one record ID is required for selected deletion.'
      });
    }

    const useNeonMainDb = isNeonMainDocConfigured();
    const [primarySettled, proofSettled] = await Promise.allSettled([
      useNeonMainDb
        ? deleteMainDocumentOrdersFromNeon({ mode, ids: sanitizedIds })
        : deleteOrdersFromPrimarySupabase({ mode, ids: sanitizedIds }),
      deleteProofsAlso !== false
        ? deleteProofsFromSecondSupabase({ mode, ids: sanitizedIds })
        : Promise.resolve({ ok: true, configured: false, deletedCount: 0, skipped: true })
    ]);

    const primaryRes = primarySettled.status === 'fulfilled'
      ? primarySettled.value
      : { ok: false, configured: true, deletedCount: 0, error: { message: primarySettled.reason?.message || 'Main DB delete failed' } };

    const proofRes = proofSettled.status === 'fulfilled'
      ? proofSettled.value
      : { ok: false, configured: true, deletedCount: 0, error: { message: proofSettled.reason?.message || 'Proof delete failed' } };

    const dbLabel = useNeonMainDb ? 'Neon PostgreSQL (DATABASE_URL)' : 'Primary Supabase';
    const proofDbLabel = 'Neon PostgreSQL (PROOF_DATABASE_URL)';
    const warnings = [];
    if (primaryRes.configured && !primaryRes.ok && primaryRes.error?.message) {
      warnings.push(`${dbLabel}: ${primaryRes.error.message}`);
    }
    if (proofRes.configured && !proofRes.ok && proofRes.error?.message) {
      warnings.push(`${proofDbLabel}: ${proofRes.error.message}`);
    }

    return res.status(200).json({
      success: !primaryRes.configured || Boolean(primaryRes.ok),
      mode,
      mainDbBackend: dbLabel,
      proofDbBackend: proofDbLabel,
      deletedOrdersCount: primaryRes.deletedCount || 0,
      deletedProofsCount: proofRes.deletedCount || 0,
      primaryDeleted: Boolean(primaryRes.ok),
      primaryConfigured: Boolean(primaryRes.configured),
      proofDeleted: Boolean(proofRes.ok),
      proofConfigured: Boolean(proofRes.configured),
      warnings,
      primaryError: primaryRes.ok ? null : (primaryRes.error || null),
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
