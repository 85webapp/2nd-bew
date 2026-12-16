/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vercel Serverless Function: GET / POST /api/documents/render-pdf
 * Generates a clean A4 legal PDF (with overlaid e-Stamp paper scan when present)
 * so Vercel deployments can render and pass overlaid PDF bytes into /api/send-to-esign.
 */

import PDFDocument from 'pdfkit';
import { findOrderInStorage } from '../_orderDbHelper.js';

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
        // Ignore image decode quirk and continue with text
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

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  try {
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
  } catch (err) {
    console.error('[render-pdf] Error:', err?.message || 'PDF generation error');
    return res.status(500).json({ success: false, error: 'Failed to generate PDF document' });
  }
}
