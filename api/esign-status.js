/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vercel Serverless Function: POST /api/esign-status
 * Queries live API Sathi e-Sign status using signer request_id (never group_id)
 * and persists updated status & signed PDF URL on the matching order.
 */

import { fetchApiSathiEsignStatus, isValidHttpUrl } from './_apisathiEsign.js';
import { findOrderInStorage, persistOrderInStorage } from './_orderDbHelper.js';

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const orderId = String(body.orderId || body.order?.id || '').trim();
    const explicitReqId = String(body.requestId || body.request_id || '').trim();

    let order = orderId || explicitReqId
      ? await findOrderInStorage({ orderId, requestId: explicitReqId })
      : null;
    if (!order && body.order && typeof body.order === 'object') {
      order = body.order;
    }

    const targetReqId = String(
      explicitReqId ||
        order?.esignStatus?.requestId ||
        order?.esignStatus?.requests?.[0]?.request_id ||
        ''
    ).trim();

    if (!targetReqId) {
      return res.status(400).json({
        success: false,
        error: 'Signer request_id is required to refresh e-Sign status.'
      });
    }

    const statusRes = await fetchApiSathiEsignStatus(targetReqId);
    if (!statusRes.ok) {
      return res.status(statusRes.statusCode || 502).json({
        success: false,
        error: statusRes.error || 'Failed to check e-Sign status'
      });
    }

    const nowIso = new Date().toISOString();
    let updatedOrder = order;
    if (order && order.id) {
      const nextStatus = statusRes.normalizedStatus;
      const isCompleted = nextStatus === 'completed';
      const isFailed = nextStatus === 'failed' || nextStatus === 'expired';
      const prevRequests = Array.isArray(order.esignStatus?.requests) ? order.esignStatus.requests : [];
      const updatedRequests = prevRequests.map((r) =>
        r.request_id === targetReqId
          ? {
              ...r,
              status: statusRes.rawStatus || r.status,
              ...(statusRes.signedPdfUrl ? { signed_document_url: statusRes.signedPdfUrl } : {})
            }
          : r
      );

      updatedOrder = {
        ...order,
        status: isCompleted ? 'completed' : order.status,
        esignStatus: {
          ...(order.esignStatus || {
            provider: 'API Sathi Aadhaar e-Sign',
            party1Signed: false,
            party2Signed: false
          }),
          requestId: targetReqId,
          status: nextStatus,
          rawStatus: statusRes.rawStatus,
          ...(isValidHttpUrl(statusRes.signedPdfUrl) ? { signedPdfUrl: statusRes.signedPdfUrl } : {}),
          ...(isValidHttpUrl(statusRes.signingUrl) && !order.esignStatus?.signingUrl
            ? { signingUrl: statusRes.signingUrl }
            : {}),
          ...(updatedRequests.length > 0 ? { requests: updatedRequests } : {}),
          ...(isCompleted ? { completedAt: order.esignStatus?.completedAt || nowIso, party1Signed: true } : {}),
          ...(isFailed ? { failedAt: order.esignStatus?.failedAt || nowIso } : {}),
          lastCheckedAt: nowIso
        },
        updatedAt: nowIso
      };

      await persistOrderInStorage(updatedOrder).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      request_id: statusRes.request_id,
      status: statusRes.normalizedStatus,
      rawStatus: statusRes.rawStatus,
      signedPdfUrl: statusRes.signedPdfUrl,
      signingUrl: statusRes.signingUrl,
      order: updatedOrder || undefined
    });
  } catch (err) {
    console.error('[POST /api/esign-status] Unexpected error:', err?.message || 'Error');
    return res.status(500).json({
      success: false,
      error: 'Unable to check e-Sign status right now.'
    });
  }
}
