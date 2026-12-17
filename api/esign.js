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
  isValidHttpUrl,
  isPlaceholderExampleUrl,
  archiveSignedPdfFromUrl,
  resolveSignedPdfBufferForOrder,
  computeMultiSignerProgress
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
  const dispositionParam = String(req.query?.disposition || req.body?.disposition || '').trim().toLowerCase();
  const dispositionType = dispositionParam === 'attachment' ? 'attachment' : 'inline';
  const safeBaseName = String(order.formName || 'Legal_Document')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'Legal_Document';
  const safeId = String(orderId || 'CTC').replace(/[^a-zA-Z0-9_-]+/g, '_');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${dispositionType}; filename="${safeBaseName}_${safeId}.pdf"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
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
  const existingIsSandbox = Boolean(
    existingOrder?.esignStatus?.isSandbox || isPlaceholderExampleUrl(existingOrder?.esignStatus?.signingUrl)
  );
  if (
    !forceResend &&
    (existingStatus === 'sent' || existingStatus === 'completed') &&
    existingOrder?.esignStatus?.signingUrl
  ) {
    const effectiveExistingStatus = existingIsSandbox && existingStatus === 'completed' ? 'sent' : existingStatus;
    return res.status(409).json({
      success: false,
      alreadySent: true,
      isSandbox: existingIsSandbox,
      error:
        effectiveExistingStatus === 'completed'
          ? 'Document has already been e-Signed.'
          : 'e-Sign link has already been generated for this form.',
      signing_url: existingOrder.esignStatus.signingUrl,
      group_id: existingOrder.esignStatus.groupId,
      request_id: existingOrder.esignStatus.requestId,
      status: effectiveExistingStatus,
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
  const isSandbox = Boolean(gatewayRes.isSandbox || isPlaceholderExampleUrl(gatewayRes.signing_url));
  const mappedStatus = 'sent';
  const nextEsignStatus = {
    provider: 'API Sathi Aadhaar e-Sign',
    transactionId: gatewayRes.group_id || gatewayRes.request_id || gatewayRes.idempotencyKey,
    groupId: gatewayRes.group_id,
    requestId: gatewayRes.request_id,
    signingUrl: gatewayRes.signing_url,
    idempotencyKey: gatewayRes.idempotencyKey,
    status: mappedStatus,
    rawStatus: gatewayRes.rawStatus || 'SENT',
    isSandbox,
    signerName: normalizedSigners[0]?.signer_name,
    signerEmail: normalizedSigners[0]?.signer_email,
    signerPhone: normalizedSigners[0]?.signer_phone_number || normalizedSigners[0]?.signer_mobile,
    requests: gatewayRes.requests,
    sentAt: nowIso,
    initiatedAt: nowIso,
    lastCheckedAt: nowIso,
    party1Signed: false,
    party2Signed: false,
    processedEventIds: Array.isArray(existingOrder?.esignStatus?.processedEventIds)
      ? existingOrder.esignStatus.processedEventIds
      : []
  };

  let updatedOrder = existingOrder
    ? {
        ...existingOrder,
        id: existingOrder.id || orderId,
        status: 'esign_ready',
        esignStatus: nextEsignStatus,
        updatedAt: nowIso
      }
    : undefined;

  if (updatedOrder && updatedOrder.id) {
    await persistOrderInStorage(updatedOrder).catch(() => {});
  }

  return res.status(200).json({
    success: true,
    isSandbox,
    environment: isSandbox ? 'sandbox' : 'live',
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
  const isSandbox = Boolean(
    statusRes.isSandbox ||
      order?.esignStatus?.isSandbox ||
      isPlaceholderExampleUrl(order?.esignStatus?.signingUrl) ||
      isPlaceholderExampleUrl(statusRes.signingUrl) ||
      isPlaceholderExampleUrl(statusRes.signedPdfUrl)
  );
  const rawNextStatus =
    isSandbox && statusRes.normalizedStatus === 'completed'
      ? 'sent'
      : statusRes.normalizedStatus;
  let safeSignedPdfUrl =
    !isSandbox && statusRes.signedPdfUrl && !isPlaceholderExampleUrl(statusRes.signedPdfUrl)
      ? statusRes.signedPdfUrl
      : undefined;

  let archivedInfo = null;
  if (!isSandbox && safeSignedPdfUrl) {
    archivedInfo = await archiveSignedPdfFromUrl(safeSignedPdfUrl, order?.id || orderId).catch(() => null);
    if (archivedInfo?.ok && archivedInfo.archivedUrl) {
      safeSignedPdfUrl = archivedInfo.archivedUrl;
    }
  }

  let nextStatus = rawNextStatus;
  let updatedOrder = order;
  if (order && order.id) {
    const isFailed = rawNextStatus === 'failed' || rawNextStatus === 'expired';
    const prevRequests = Array.isArray(order.esignStatus?.requests) ? order.esignStatus.requests : [];
    const updatedRequests = prevRequests.map((r) =>
      r.request_id === targetReqId
        ? {
            ...r,
            status: statusRes.rawStatus || r.status,
            ...(safeSignedPdfUrl ? { signed_document_url: safeSignedPdfUrl } : {})
          }
        : r
    );

    const progress = computeMultiSignerProgress(updatedRequests);
    const allSignersCompleted =
      updatedRequests.length > 1 ? progress.allSigned : rawNextStatus === 'completed';
    const isCompleted = !isSandbox && allSignersCompleted;
    if (!isSandbox && rawNextStatus === 'completed' && updatedRequests.length > 1 && !allSignersCompleted) {
      nextStatus = 'pending';
    }

    const prevEsignStatus = order.esignStatus || {
      provider: 'API Sathi Aadhaar e-Sign',
      party1Signed: false,
      party2Signed: false
    };
    const nextEsignObj = {
      ...prevEsignStatus,
      requestId: targetReqId,
      status: nextStatus,
      rawStatus: statusRes.rawStatus,
      isSandbox,
      ...(safeSignedPdfUrl ? { signedPdfUrl: safeSignedPdfUrl } : {}),
      ...(archivedInfo?.archivedUrl ? { signedPdfArchivedUrl: archivedInfo.archivedUrl } : {}),
      ...(archivedInfo?.signedPdfBackupBase64 ? { signedPdfBackupBase64: archivedInfo.signedPdfBackupBase64 } : {}),
      ...(archivedInfo?.archivedAt ? { signedPdfArchivedAt: archivedInfo.archivedAt } : {}),
      ...(isValidHttpUrl(statusRes.signingUrl) && !order.esignStatus?.signingUrl
        ? { signingUrl: statusRes.signingUrl }
        : {}),
      ...(updatedRequests.length > 0 ? { requests: updatedRequests } : {}),
      party1Signed:
        !isSandbox &&
        (progress.totalSigners > 0
          ? progress.party1Signed
          : isCompleted || Boolean(order.esignStatus?.party1Signed)),
      party2Signed:
        !isSandbox &&
        (progress.totalSigners > 1
          ? progress.party2Signed
          : Boolean(order.esignStatus?.party2Signed)),
      ...(isCompleted ? { completedAt: order.esignStatus?.completedAt || nowIso } : {}),
      ...(isFailed ? { failedAt: order.esignStatus?.failedAt || nowIso } : {}),
      lastCheckedAt: nowIso
    };
    if (isSandbox) {
      delete nextEsignObj.completedAt;
      delete nextEsignObj.signedPdfUrl;
      delete nextEsignObj.signedPdfArchivedUrl;
      delete nextEsignObj.signedPdfBackupBase64;
    }

    updatedOrder = {
      ...order,
      status: isCompleted ? 'completed' : isSandbox && order.status === 'completed' ? 'esign_ready' : order.status,
      esignStatus: nextEsignObj,
      updatedAt: nowIso
    };

    await persistOrderInStorage(updatedOrder).catch(() => {});
  }

  return res.status(200).json({
    success: true,
    isSandbox,
    environment: isSandbox ? 'sandbox' : 'live',
    request_id: statusRes.request_id,
    status: nextStatus,
    rawStatus: statusRes.rawStatus,
    signedPdfUrl: safeSignedPdfUrl,
    signingUrl: statusRes.signingUrl,
    order: updatedOrder || undefined
  });
}

async function handleDownloadSignedAction(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }
  const orderId = String(req.query?.orderId || req.body?.orderId || req.body?.order?.id || '').trim();
  const requestId = String(req.query?.requestId || req.body?.requestId || '').trim();
  const dispositionParam = String(req.query?.disposition || req.body?.disposition || 'attachment').trim().toLowerCase();
  const dispositionType = dispositionParam === 'inline' ? 'inline' : 'attachment';

  let order = orderId || requestId ? await findOrderInStorage({ orderId, requestId }) : null;
  if (!order && req.body?.order && typeof req.body.order === 'object') {
    order = req.body.order;
  }
  if (!order) {
    return res.status(404).json({ success: false, error: 'Completed order not found for signed PDF download.' });
  }

  const resolved = await resolveSignedPdfBufferForOrder(order, async (updated) => {
    if (updated?.id) {
      await persistOrderInStorage(updated);
    }
  });
  if (!resolved.ok || !resolved.buffer) {
    return res.status(resolved.statusCode || 404).json({
      success: false,
      error: resolved.error || 'Signed PDF is not available yet.'
    });
  }

  const safeBaseName = String(order.formName || 'Signed_Document')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'Signed_Document';
  const safeId = String(order.id || orderId || 'CTC').replace(/[^a-zA-Z0-9_-]+/g, '_');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${dispositionType}; filename="Signed_${safeBaseName}_${safeId}.pdf"`);
  res.setHeader('Content-Length', String(resolved.buffer.length));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(resolved.buffer);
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
            : urlPath.endsWith('/download-signed')
              ? 'download-signed'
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
    if (resolvedAction === 'download-signed') {
      return await handleDownloadSignedAction(req, res);
    }

    return res.status(400).json({
      success: false,
      error: 'Valid e-Sign action ("send", "status", "render-pdf", or "download-signed") is required.'
    });
  } catch (err) {
    console.error('[api/esign] Unexpected failure:', err?.message || 'Error');
    return res.status(500).json({
      success: false,
      error: 'Unable to process e-Sign request.'
    });
  }
}
