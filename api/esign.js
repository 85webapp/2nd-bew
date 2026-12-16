/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified Vercel Serverless Function: /api/esign
 * Consolidates e-Sign actions into a single Serverless Function to stay well within
 * the Vercel Hobby 12-function limit while preserving full functionality:
 *   - action=send       (replaces /api/send-to-esign)
 *   - action=status     (replaces /api/esign-status)
 *   - action=render-pdf (replaces /api/documents/render-pdf)
 *
 * Note: Incoming API Sathi webhooks remain on /api/esign-webhook with raw bodyParser=false
 * for exact HMAC-SHA256 signature verification.
 */

import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import {
  sanitizeBase64Pdf,
  countPdfPagesFromBase64,
  normalizeSignersInput,
  validateApiSathiSigners,
  createApiSathiEsignRequest,
  fetchApiSathiEsignStatus,
  isValidHttpUrl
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

function decodeDataUriImage(dataUri) {
  if (typeof dataUri !== 'string') return null;
  const match = dataUri.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) return null;
  try {
    return Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  } catch {
    return null;
  }
}

async function fetchImageBufferIfAllowed(src) {
  const inlineBuf = decodeDataUriImage(src);
  if (inlineBuf) return inlineBuf;
  if (typeof src !== 'string' || !/^https:\/\/res\.cloudinary\.com\//i.test(src.trim())) {
    return null;
  }
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(src.trim(), { signal: controller.signal });
    clearTimeout(t);
    if (!resp.ok) return null;
    const arr = await resp.arrayBuffer();
    return Buffer.from(arr);
  } catch {
    return null;
  }
}

async function buildOrderPdfBuffer(order, overlay) {
  const stampImgSrc = order?.stampData?.scanUrl || order?.stampData?.eStampPaperUrl || '';
  const stampImgBuf = overlay && stampImgSrc ? await fetchImageBufferIfAllowed(stampImgSrc) : null;

  const startPct = Math.max(15, Math.min(88, Number(order?.stampData?.blankStartPercent) || 54));
  const endPct = Math.max(startPct + 8, Math.min(98, Number(order?.stampData?.blankEndPercent) || 94));
  const leftPct = Math.max(0, Math.min(35, Number(order?.stampData?.leftPaddingPercent) || 7));
  const rightPct = Math.max(0, Math.min(35, Number(order?.stampData?.rightPaddingPercent) || 7));

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const leftMargin = Math.max(36, Math.round((leftPct / 100) * pageWidth));
  const rightMargin = Math.max(36, Math.round((rightPct / 100) * pageWidth));
  const bottomMargin = Math.max(36, Math.round(((100 - endPct) / 100) * pageHeight));
  const startYPage1 = stampImgBuf
    ? Math.max(220, Math.round((startPct / 100) * pageHeight))
    : 48;

  return await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 48, bottom: bottomMargin, left: leftMargin, right: rightMargin },
      bufferPages: true
    });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    if (stampImgBuf) {
      try {
        doc.image(stampImgBuf, 0, 0, { width: pageWidth, height: pageHeight });
      } catch {
        // Continue with document text if image decode fails
      }
      doc.y = startYPage1;
    }

    const title = String(
      order?.legalData?.documentTitle || order?.formName || 'LEGAL DOCUMENT'
    ).toUpperCase();
    const party1 = order?.legalData?.party1 || {};
    const party2 = order?.legalData?.party2 || {};
    const clientName = String(party1.fullName || order?.registrationData?.applicantName || order?.clientName || 'Client');
    const state = String(order?.legalData?.state || order?.state || 'Delhi');

    doc.font('Helvetica-Bold').fontSize(13).fillColor('#0f172a').text(title, { align: 'center' });
    doc.moveDown(0.5);

    doc.font('Helvetica').fontSize(10).fillColor('#1e293b');
    const preamble = order?.legalData?.preambleText || order?.legalData?.recital;
    if (typeof preamble === 'string' && preamble.trim()) {
      doc.text(preamble.trim(), { align: 'justify', lineGap: 3 });
      doc.moveDown(0.5);
    } else {
      doc.text(
        `This instrument is executed at ${state} by ${clientName}${
          party1.relativeName ? ` (S/o, D/o, W/o ${party1.relativeName})` : ''
        }${party1.address ? `, residing at ${party1.address}` : ''}.`,
        { align: 'justify', lineGap: 3 }
      );
      if (party2?.fullName) {
        doc.moveDown(0.3);
        doc.text(
          `Second Party: ${party2.fullName}${party2.address ? `, residing at ${party2.address}` : ''}.`,
          { align: 'justify', lineGap: 3 }
        );
      }
      doc.moveDown(0.5);
    }

    const clauses = Array.isArray(order?.legalData?.clauses) ? order.legalData.clauses : [];
    for (let i = 0; i < clauses.length; i++) {
      const c = clauses[i];
      const text = typeof c === 'string' ? c : (c?.content || c?.text || c?.description || '');
      if (!text || !String(text).trim()) continue;
      if (typeof c === 'object' && c?.title) {
        doc.font('Helvetica-Bold').fontSize(10).text(`${i + 1}. ${String(c.title).trim()}`, { lineGap: 2 });
      }
      doc.font('Helvetica').fontSize(10).text(
        typeof c === 'object' && c?.title ? String(text).trim() : `${i + 1}. ${String(text).trim()}`,
        { align: 'justify', lineGap: 3 }
      );
      doc.moveDown(0.35);
    }

    if (typeof order?.legalData?.verificationClause === 'string' && order.legalData.verificationClause.trim()) {
      doc.moveDown(0.3);
      doc.font('Helvetica-Bold').fontSize(10).text('VERIFICATION', { underline: true });
      doc.font('Helvetica').fontSize(10).text(order.legalData.verificationClause.trim(), { align: 'justify', lineGap: 3 });
    }

    doc.moveDown(1.2);
    doc.font('Helvetica-Bold').fontSize(10).text(`Executant / First Party: ${clientName}`, { align: 'left' });
    if (party2?.fullName) {
      doc.text(`Second Party: ${party2.fullName}`, { align: 'left' });
    }

    doc.end();
  });
}

async function handleRenderPdfAction(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }
  const orderId = String(req.query?.orderId || req.body?.orderId || req.body?.order?.id || '').trim();
  const overlay = req.query?.overlay === 'true' || Boolean(req.body?.overlay);

  let order = req.body?.order && typeof req.body.order === 'object' ? req.body.order : null;
  if (!order && orderId) {
    order = await findOrderInStorage({ orderId });
  }
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found for PDF rendering' });
  }

  const useOverlay = overlay || Boolean(order.stampData?.verified && (order.stampData?.scanUrl || order.stampData?.eStampPaperUrl));
  const pdfBuf = await buildOrderPdfBuffer(order, useOverlay);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="Legal_Document_${orderId || 'CTC'}.pdf"`);
  return res.status(200).send(pdfBuf);
}

async function handleSendAction(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }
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

  let existingOrder = orderId ? await findOrderInStorage({ orderId }) : null;
  if (!existingOrder && body.order && typeof body.order === 'object') {
    existingOrder = body.order;
  }

  const fallbackSigner = body.signer || {
    name: body.name || body.signerName || existingOrder?.legalData?.party1?.fullName || existingOrder?.clientName,
    email: body.email || body.signerEmail || existingOrder?.legalData?.party1?.email || existingOrder?.clientEmail,
    phone: body.phone || body.signerPhone || existingOrder?.legalData?.party1?.phone || existingOrder?.clientPhone
  };
  const defaultPageNum = countPdfPagesFromBase64(cleanPdf);
  const normalizedSigners = normalizeSignersInput(body.signers, fallbackSigner, {
    defaultPageNum,
    defaultCity: existingOrder?.state || body.order?.state || '',
    defaultPurpose: existingOrder?.formName || body.documentName || ''
  });
  const signerCheck = validateApiSathiSigners(normalizedSigners);
  if (!signerCheck.ok) {
    return res.status(400).json({
      success: false,
      errorCode: signerCheck.errorCode,
      error: signerCheck.error,
      details: signerCheck.validationDetails
    });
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
      error: gatewayRes.error || 'Failed to initiate e-Sign request',
      ...(gatewayRes.errorCode ? { errorCode: gatewayRes.errorCode } : {}),
      ...(Array.isArray(gatewayRes.validationDetails) && gatewayRes.validationDetails.length > 0
        ? { details: gatewayRes.validationDetails }
        : {})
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
    signerPhone: normalizedSigners[0]?.signer_phone_number || normalizedSigners[0]?.signer_mobile,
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
}

async function handleStatusAction(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }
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
      error: statusRes.error || 'Failed to check e-Sign status',
      ...(statusRes.errorCode ? { errorCode: statusRes.errorCode } : {}),
      ...(Array.isArray(statusRes.validationDetails) && statusRes.validationDetails.length > 0
        ? { details: statusRes.validationDetails }
        : {})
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
}

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const rawAction = String(
      req.query?.action || req.body?.action || ''
    ).trim().toLowerCase();

    const urlPath = String(req.url || '').split('?')[0].toLowerCase();
    const resolvedAction =
      rawAction ||
      (urlPath.endsWith('/send-to-esign')
        ? 'send'
        : urlPath.endsWith('/esign-status')
          ? 'status'
          : urlPath.endsWith('/render-pdf')
            ? 'render-pdf'
            : '');

    if (resolvedAction === 'send') {
      return await handleSendAction(req, res);
    }
    if (resolvedAction === 'status') {
      return await handleStatusAction(req, res);
    }
    if (resolvedAction === 'render-pdf') {
      return await handleRenderPdfAction(req, res);
    }

    return res.status(400).json({
      success: false,
      error: 'Valid e-Sign action ("send", "status", or "render-pdf") is required.'
    });
  } catch (err) {
    console.error('[api/esign] Unexpected failure:', err?.message || 'Error');
    return res.status(500).json({
      success: false,
      error: 'Unable to process e-Sign request.'
    });
  }
}
