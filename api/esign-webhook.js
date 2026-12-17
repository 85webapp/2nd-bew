/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vercel Serverless Function: POST /api/esign-webhook
 * Receives and verifies API Sathi e-Sign lifecycle webhooks.
 * - Uses raw unparsed request body for timing-safe HMAC-SHA256 verification
 * - Deduplicates repeated event_id deliveries both in memory and inside the order record
 * - Updates order e-Sign status & fetches signed PDF URL if missing on completion
 */

import {
  getApiSathiConfig,
  verifyApiSathiWebhookSignature,
  markAndCheckWebhookEventMemory,
  applyEsignWebhookToOrder,
  fetchApiSathiEsignStatus,
  archiveSignedPdfFromUrl
} from './_apisathiEsign.js';
import { findOrderInStorage, persistOrderInStorage } from './_orderDbHelper.js';

export const config = {
  api: {
    bodyParser: false
  }
};

async function readRawWebhookBody(req) {
  if (typeof req.rawBody === 'string') return req.rawBody;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (typeof req.body === 'string') return req.body;
  if (req.body && typeof req.body === 'object' && req.readableEnded) {
    return JSON.stringify(req.body);
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (text) return text;
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);
  return '';
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  try {
    const rawBody = await readRawWebhookBody(req);
    const cfg = getApiSathiConfig();

    const sigCheck = verifyApiSathiWebhookSignature({
      rawBody,
      signatureHeader: req.headers['x-apisathi-signature'],
      timestampHeader: req.headers['x-apisathi-timestamp'],
      secret: cfg.webhookSecret
    });

    if (!sigCheck.ok) {
      return res.status(401).json({
        success: false,
        error: sigCheck.error || 'Webhook signature verification failed'
      });
    }

    let payload = null;
    try {
      payload = rawBody ? JSON.parse(rawBody) : req.body;
    } catch {
      return res.status(400).json({ success: false, error: 'Invalid JSON webhook payload' });
    }

    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, error: 'Empty webhook payload' });
    }

    const dataObj = payload.data && typeof payload.data === 'object' ? payload.data : payload;
    const eventId = String(payload.event_id || payload.eventId || payload.id || dataObj.event_id || '').trim();
    const groupId = String(dataObj.group_id || payload.group_id || '').trim();
    const requestId = String(dataObj.request_id || payload.request_id || '').trim();
    const orderId = String(dataObj.order_id || dataObj.orderId || payload.order_id || payload.orderId || '').trim();

    if (eventId) {
      const memCheck = markAndCheckWebhookEventMemory(eventId);
      if (memCheck.duplicate) {
        return res.status(200).json({ success: true, duplicate: true });
      }
    }

    const matchedOrder = await findOrderInStorage({ orderId, groupId, requestId });
    if (!matchedOrder) {
      return res.status(200).json({ success: true, matched: false });
    }

    const applied = applyEsignWebhookToOrder({ order: matchedOrder, eventPayload: payload });
    if (applied.duplicate) {
      return res.status(200).json({ success: true, duplicate: true, orderId: matchedOrder.id });
    }

    let updatedOrder = applied.order;
    if (!applied.isSandbox && cfg.apiKey) {
      let targetSignedUrl = applied.signedPdfUrl;
      const lookupReqId =
        requestId ||
        updatedOrder.esignStatus?.requestId ||
        updatedOrder.esignStatus?.requests?.[0]?.request_id;
      if (applied.nextStatus === 'completed' && !targetSignedUrl && lookupReqId) {
        const statusRes = await fetchApiSathiEsignStatus(lookupReqId).catch(() => null);
        if (statusRes?.ok && !statusRes.isSandbox && statusRes.signedPdfUrl) {
          targetSignedUrl = statusRes.signedPdfUrl;
        }
      }
      if (targetSignedUrl) {
        const archived = await archiveSignedPdfFromUrl(targetSignedUrl, updatedOrder.id).catch(() => null);
        const permanentUrl = archived?.archivedUrl || targetSignedUrl;
        updatedOrder = {
          ...updatedOrder,
          esignStatus: {
            ...updatedOrder.esignStatus,
            signedPdfUrl: permanentUrl,
            ...(archived?.archivedUrl ? { signedPdfArchivedUrl: archived.archivedUrl } : {}),
            ...(archived?.signedPdfBackupBase64 ? { signedPdfBackupBase64: archived.signedPdfBackupBase64 } : {}),
            ...(archived?.archivedAt ? { signedPdfArchivedAt: archived.archivedAt } : {}),
            requests: Array.isArray(updatedOrder.esignStatus?.requests)
              ? updatedOrder.esignStatus.requests.map((r) =>
                  r.request_id === lookupReqId
                    ? { ...r, signed_document_url: permanentUrl, status: 'COMPLETED' }
                    : r
                )
              : updatedOrder.esignStatus?.requests
          }
        };
      }
    }

    await persistOrderInStorage(updatedOrder);

    return res.status(200).json({
      success: true,
      matched: true,
      orderId: updatedOrder.id,
      status: updatedOrder.esignStatus?.status
    });
  } catch (err) {
    console.error('[POST /api/esign-webhook] Processing error:', err?.message || 'Error');
    return res.status(500).json({ success: false, error: 'Failed to process e-Sign webhook' });
  }
}
