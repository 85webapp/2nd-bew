/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vercel Serverless Function: POST /api/send-to-esign
 * Sends overlaid PDF + signer details securely to API Sathi e-Sign gateway.
 * - Reads APISATHI_API_KEY and APISATHI_ESIGN_CREATE_URL exclusively from process.env
 * - Never logs secrets, keys, raw base64 PDFs, or customer PII
 * - Guards against accidental duplicate sends for already sent/signed orders
 */

import crypto from 'crypto';
import {
  sanitizeBase64Pdf,
  normalizeSignersInput,
  createApiSathiEsignRequest
} from './_apisathiEsign.js';
import { findOrderInStorage, persistOrderInStorage } from './_orderDbHelper.js';

function isValidPdfBase64(cleanB64) {
  if (!cleanB64 || typeof cleanB64 !== 'string' || cleanB64.length < 32) return false;
  try {
    const header = Buffer.from(cleanB64.slice(0, 16), 'base64').toString('ascii');
    return header.startsWith('%PDF');
  } catch {
    return false;
  }
}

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
    const forceResend = Boolean(body.forceResend);
    const idempotencyKey = String(body.idempotencyKey || '').trim() || crypto.randomUUID();

    const cleanPdf = sanitizeBase64Pdf(body.pdfBase64 || body.documentData || '');
    if (!isValidPdfBase64(cleanPdf)) {
      return res.status(400).json({
        success: false,
        error: 'Valid base64-encoded PDF document content is required.'
      });
    }

    const fallbackSigner = body.signer || {
      name: body.name || body.signerName || body.order?.legalData?.party1?.fullName || body.order?.clientName,
      email: body.email || body.signerEmail || body.order?.legalData?.party1?.email || body.order?.clientEmail,
      phone: body.phone || body.signerPhone || body.order?.legalData?.party1?.phone || body.order?.clientPhone
    };
    const normalizedSigners = normalizeSignersInput(body.signers, fallbackSigner);
    if (normalizedSigners.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'At least one signer with a valid full name is required.'
      });
    }

    let existingOrder = orderId ? await findOrderInStorage({ orderId }) : null;
    if (!existingOrder && body.order && typeof body.order === 'object') {
      existingOrder = body.order;
    }

    const existingStatus = existingOrder?.esignStatus?.status;
    if (
      !forceResend &&
      (existingStatus === 'sent' || existingStatus === 'completed') &&
      existingOrder?.esignStatus?.signingUrl
    ) {
      return res.status(409).json({
        success: false,
        alreadySent: true,
        error:
          existingStatus === 'completed'
            ? 'Document has already been e-Signed.'
            : 'e-Sign link has already been generated for this form.',
        signing_url: existingOrder.esignStatus.signingUrl,
        group_id: existingOrder.esignStatus.groupId,
        request_id: existingOrder.esignStatus.requestId,
        status: existingStatus,
        order: existingOrder
      });
    }

    const documentName = String(
      body.documentName ||
        body.formName ||
        existingOrder?.formName ||
        `Legal_Document_${orderId || 'CTC'}.pdf`
    ).trim();

    const gatewayRes = await createApiSathiEsignRequest({
      documentName,
      pdfBase64: cleanPdf,
      signers: normalizedSigners,
      idempotencyKey
    });

    if (!gatewayRes.ok) {
      return res.status(gatewayRes.statusCode || 502).json({
        success: false,
        error: gatewayRes.error || 'Failed to initiate e-Sign request'
      });
    }

    const nowIso = new Date().toISOString();
    const mappedStatus = gatewayRes.normalizedStatus === 'completed' ? 'completed' : 'sent';
    const nextEsignStatus = {
      provider: 'API Sathi Aadhaar e-Sign',
      transactionId: gatewayRes.group_id || gatewayRes.request_id || gatewayRes.idempotencyKey,
      groupId: gatewayRes.group_id,
      requestId: gatewayRes.request_id,
      signingUrl: gatewayRes.signing_url,
      idempotencyKey: gatewayRes.idempotencyKey,
      status: mappedStatus,
      rawStatus: gatewayRes.rawStatus || 'SENT',
      signerName: normalizedSigners[0]?.signer_name,
      signerEmail: normalizedSigners[0]?.signer_email,
      signerPhone: normalizedSigners[0]?.signer_mobile,
      requests: gatewayRes.requests,
      sentAt: nowIso,
      initiatedAt: nowIso,
      lastCheckedAt: nowIso,
      party1Signed: mappedStatus === 'completed' ? true : Boolean(existingOrder?.esignStatus?.party1Signed),
      party2Signed: Boolean(existingOrder?.esignStatus?.party2Signed),
      processedEventIds: Array.isArray(existingOrder?.esignStatus?.processedEventIds)
        ? existingOrder.esignStatus.processedEventIds
        : []
    };

    let updatedOrder = existingOrder
      ? {
          ...existingOrder,
          id: existingOrder.id || orderId,
          status: mappedStatus === 'completed' ? 'completed' : 'esign_ready',
          esignStatus: nextEsignStatus,
          updatedAt: nowIso
        }
      : undefined;

    if (updatedOrder && updatedOrder.id) {
      await persistOrderInStorage(updatedOrder).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      signing_url: gatewayRes.signing_url,
      group_id: gatewayRes.group_id,
      request_id: gatewayRes.request_id,
      requests: gatewayRes.requests,
      status: mappedStatus,
      rawStatus: gatewayRes.rawStatus,
      order: updatedOrder
    });
  } catch (err) {
    console.error('[POST /api/send-to-esign] Unexpected failure:', err?.message || 'Error');
    return res.status(500).json({
      success: false,
      error: 'Unable to send document for e-Sign at this moment.'
    });
  }
}
