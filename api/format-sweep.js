/**
 * Vercel Serverless Function: /api/format-sweep
 * File: api/format-sweep.js
 *
 * Lightweight background retry sweep for orders left in `format_status = 'pending_retry'`
 * in Neon PostgreSQL (e.g. if the browser tab closed during retry backoff).
 *
 * - Optional authorization via CRON_SECRET (`Authorization: Bearer <CRON_SECRET>` or `x-cron-secret`).
 * - Bounded batch (max 5 orders per run) to avoid Vercel timeouts.
 * - Uses the exact same `/api/_formatDocument.js` pipeline (zero silent fallback).
 */

import {
  isNeonMainDocConfigured,
  fetchPendingRetryOrdersFromNeon,
  updateOrderFormatStateInNeon
} from './_neonMainDoc.js';
import { formatLegalDocumentWithGemini, getConfiguredGeminiKeyCount } from './_formatDocument.js';

const RETRY_DELAYS_MS = [2000, 4000, 8000, 15000, 30000];
const MAX_SWEEP_BATCH = 5;

function buildMinimalFormatInputFromOrder(order) {
  const legal = order?.legalData || {};
  const parties = [];
  if (legal.party1 && typeof legal.party1 === 'object') {
    parties.push({ role: 'First Party', ...legal.party1 });
  }
  if (legal.party2 && typeof legal.party2 === 'object') {
    parties.push({ role: 'Second Party', ...legal.party2 });
  }
  const fields = [];
  if (order?.rawPayload?.fields && Array.isArray(order.rawPayload.fields)) {
    for (const f of order.rawPayload.fields) {
      if (f && f.label && f.value) fields.push(f);
    }
  }
  if (legal.extraFields && typeof legal.extraFields === 'object') {
    for (const [k, v] of Object.entries(legal.extraFields)) {
      if (v !== undefined && v !== null && String(v).trim()) {
        fields.push({ label: k, value: String(v).trim() });
      }
    }
  }
  const customNotes = Array.isArray(legal.clauses)
    ? legal.clauses.map((c) => (typeof c === 'string' ? c : (c?.content || c?.text || ''))).filter(Boolean)
    : [];
  const witnesses = Array.isArray(legal.witnesses) ? legal.witnesses : [];
  return {
    docType: order?.formName || legal.documentTitle || order?.formType || 'Legal Document',
    parties,
    fields,
    customNotes,
    witnesses,
    metadata: {
      state: legal.state || order?.state || '',
      executionPlace: legal.executionPlace || '',
      executionDate: legal.executionDate || '',
      stampDutyAmount: Number(legal.stampDutyAmount ?? order?.stampDutyValue ?? 0) || 0,
      stampDutyPaidBy: order?.stampDutyPaidBy || ''
    }
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  const cronSecret = (process.env.CRON_SECRET || '').trim();
  if (cronSecret) {
    const authHeader = String(req.headers['authorization'] || '').trim();
    const altSecret = String(req.headers['x-cron-secret'] || '').trim();
    const authorized = authHeader === `Bearer ${cronSecret}` || altSecret === cronSecret;
    if (!authorized) {
      return res.status(401).json({ success: false, error: 'Unauthorized cron sweep request' });
    }
  }

  if (!isNeonMainDocConfigured()) {
    return res.status(200).json({ success: true, skipped: true, reason: 'DATABASE_URL not configured', processed: 0 });
  }

  if (getConfiguredGeminiKeyCount() === 0) {
    return res.status(200).json({ success: true, skipped: true, reason: 'No Gemini API keys configured', processed: 0 });
  }

  const pendingRes = await fetchPendingRetryOrdersFromNeon(MAX_SWEEP_BATCH);
  if (!pendingRes.ok) {
    return res.status(500).json({ success: false, error: pendingRes.error?.message || 'Failed to query pending retries' });
  }

  const orders = pendingRes.orders || [];
  const results = [];

  for (const ord of orders) {
    const attemptsBefore = Number(ord.formatAttempts || 0);
    const input = buildMinimalFormatInputFromOrder(ord);
    const formatRes = await formatLegalDocumentWithGemini(input);

    if (formatRes.ok) {
      const doc = formatRes.data;
      const snapshot = {
        forHash: ord.dataHash || doc.payloadHash,
        source: 'gemini',
        model: doc.model,
        formattedAt: doc.formattedAt,
        header: doc.header,
        partyBlocks: doc.partyBlocks,
        clauses: doc.clauses,
        scheduleItems: doc.scheduleItems,
        executionBlocks: doc.executionBlocks
      };
      await updateOrderFormatStateInNeon(ord.id, {
        dataHash: ord.dataHash || doc.payloadHash,
        formatStatus: 'ready',
        formatError: null,
        formatAttempts: attemptsBefore + Number(formatRes.attempts || 1),
        formatNextRetryAt: null,
        formattedDoc: snapshot
      });
      results.push({ id: ord.id, status: 'ready', keyIndex: formatRes.data.keyIndex ?? null, attempts: formatRes.attempts });
    } else {
      const nextAttemptCount = attemptsBefore + 1;
      const retryable = Boolean(formatRes.retryable) && nextAttemptCount <= RETRY_DELAYS_MS.length;
      const delayMs = retryable ? RETRY_DELAYS_MS[Math.min(nextAttemptCount - 1, RETRY_DELAYS_MS.length - 1)] : 0;
      const nextRetryAt = retryable ? new Date(Date.now() + delayMs).toISOString() : null;
      await updateOrderFormatStateInNeon(ord.id, {
        formatStatus: retryable ? 'pending_retry' : 'failed',
        formatError: formatRes.error || 'Gemini formatting failed during sweep',
        formatAttempts: nextAttemptCount,
        formatNextRetryAt: nextRetryAt
      });
      results.push({
        id: ord.id,
        status: retryable ? 'pending_retry' : 'failed',
        keyIndex: formatRes.keyIndex ?? null,
        httpStatus: formatRes.httpStatus,
        errorCode: formatRes.errorCode,
        error: formatRes.error
      });
    }
  }

  return res.status(200).json({
    success: true,
    processed: results.length,
    results
  });
}
