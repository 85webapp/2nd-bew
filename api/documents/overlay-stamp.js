/**
 * Vercel Serverless Function: /api/documents/overlay-stamp
 * File: api/documents/overlay-stamp.js
 *
 * 1. Uploads the selected e-Stamp paper image/PDF to Cloudinary (requires HTTPS URL — no silent base64 fallback!)
 * 2. Stores blankStartPercent, blankEndPercent, topOffsetPt, verified stampData, and canonicalAttachments.estampUrl in Neon PostgreSQL
 * 3. Returns persistent HTTPS Cloudinary URL & updated stampData immediately to UploadView.tsx
 */

import crypto from 'crypto';
import { isNeonMainDocConfigured, updateMainDocumentStampInNeon } from '../_neonMainDoc.js';

function getCloudinaryCredentials() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }
  const cloudinaryUrl = process.env.CLOUDINARY_URL?.trim();
  if (cloudinaryUrl) {
    const m = cloudinaryUrl.match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/?#]+)/i);
    if (m) {
      return { apiKey: decodeURIComponent(m[1]), apiSecret: decodeURIComponent(m[2]), cloudName: m[3] };
    }
  }
  return null;
}

async function uploadToCloudinary(dataUriOrUrl, publicIdPrefix) {
  if (!dataUriOrUrl || typeof dataUriOrUrl !== 'string') {
    throw new Error('Missing e-Stamp file content for upload.');
  }
  const trimmed = dataUriOrUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return { url: trimmed, provider: 'Cloudinary Cloud Storage' };
  }

  const creds = getCloudinaryCredentials();
  if (!creds) {
    const err = new Error(
      'Cloudinary is not configured in server environment (CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET required). Refusing to store raw base64 data URI.'
    );
    err.code = 'CLOUDINARY_NOT_CONFIGURED';
    throw err;
  }

  const { cloudName, apiKey, apiSecret } = creds;
  const timestamp = Math.round(Date.now() / 1000);
  const safePrefix = publicIdPrefix.replace(/[^a-zA-Z0-9_-]/g, '_');
  const publicId = `${safePrefix}_${timestamp}`;
  const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

  const isPdf = trimmed.startsWith('data:application/pdf') || trimmed.toLowerCase().includes('.pdf');
  const resourceType = isPdf ? 'raw' : 'image';

  const formData = new FormData();
  formData.append('file', trimmed);
  formData.append('api_key', apiKey);
  formData.append('timestamp', String(timestamp));
  formData.append('public_id', publicId);
  formData.append('signature', signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
    method: 'POST',
    body: formData
  });
  const json = await res.json().catch(() => ({}));
  const uploadedUrl = String(json.secure_url || json.url || '').trim();
  if (!res.ok || !/^https?:\/\//i.test(uploadedUrl)) {
    const err = new Error(json?.error?.message || `Cloudinary upload failed (HTTP ${res.status})`);
    err.code = 'CLOUDINARY_UPLOAD_FAILED';
    throw err;
  }

  // Upgrade http:// to https:// when returned by Cloudinary
  const httpsUrl = uploadedUrl.replace(/^http:\/\//i, 'https://');
  return { url: httpsUrl, provider: 'Cloudinary Cloud Storage' };
}

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method Not Allowed' });

  try {
    const {
      orderId,
      stampPaperImageBase64,
      topOffset,
      blankStartPercent,
      blankEndPercent,
      leftPaddingPercent,
      rightPaddingPercent,
      leftOffset,
      rightOffset,
      order
    } = req.body || {};

    if (!orderId || !stampPaperImageBase64) {
      return res.status(400).json({ success: false, error: 'orderId and stampPaperImageBase64 are required' });
    }

    const startPct = Math.max(15, Math.min(88, Number(blankStartPercent) || 54));
    const endPct = Math.max(startPct + 8, Math.min(98, Number(blankEndPercent) || 94));
    const leftPctRaw = Number.isFinite(Number(leftPaddingPercent)) ? Number(leftPaddingPercent) : 7;
    const rightPctRaw = Number.isFinite(Number(rightPaddingPercent)) ? Number(rightPaddingPercent) : 7;
    const leftPct = Math.max(0, Math.min(35, leftPctRaw));
    const rightPct = Math.max(0, Math.min(70 - leftPct, Math.min(35, rightPctRaw)));
    const computedTopPt = Number(topOffset) || Math.round((startPct / 100) * 841.89);
    const computedLeftPt = Number.isFinite(Number(leftOffset)) ? Number(leftOffset) : Math.round((leftPct / 100) * 595.28);
    const computedRightPt = Number.isFinite(Number(rightOffset)) ? Number(rightOffset) : Math.round((rightPct / 100) * 595.28);

    let cloudRes;
    try {
      cloudRes = await uploadToCloudinary(stampPaperImageBase64, `ctc_stamp_${orderId}`);
    } catch (uploadErr) {
      console.error('overlay-stamp Cloudinary upload error:', uploadErr);
      return res.status(502).json({
        success: false,
        errorCode: uploadErr?.code || 'CLOUDINARY_UPLOAD_FAILED',
        error: uploadErr?.message || 'Cloudinary upload failed; e-Stamp was not saved.'
      });
    }

    if (!cloudRes?.url || !/^https?:\/\//i.test(cloudRes.url)) {
      return res.status(502).json({
        success: false,
        errorCode: 'CLOUDINARY_UPLOAD_FAILED',
        error: 'Cloudinary did not return a persistent HTTPS URL; e-Stamp was not saved.'
      });
    }

    const nowIso = new Date().toISOString();
    const stampData = {
      ...(order?.stampData || {}),
      verified: true,
      provider: cloudRes.provider,
      eStampAttachedAt: nowIso,
      verifiedAt: nowIso,
      scanUrl: cloudRes.url,
      eStampPaperUrl: cloudRes.url,
      blankStartPercent: startPct,
      blankEndPercent: endPct,
      leftPaddingPercent: leftPct,
      rightPaddingPercent: rightPct,
      topOffsetPt: computedTopPt,
      leftOffsetPt: computedLeftPt,
      rightOffsetPt: computedRightPt,
      aiAnalyzed: false
    };

    if (!isNeonMainDocConfigured()) {
      return res.status(503).json({
        success: false,
        errorCode: 'DB_NOT_CONFIGURED',
        error: 'DATABASE_URL (Neon PostgreSQL) is not configured; cannot persist e-Stamp URL.'
      });
    }

    const dbRes = await updateMainDocumentStampInNeon(orderId, order || { id: orderId }, stampData);
    if (!dbRes.saved) {
      console.error('overlay-stamp Neon save error:', dbRes.error);
      return res.status(500).json({
        success: false,
        errorCode: 'DB_SAVE_FAILED',
        error: dbRes.error?.message || 'e-Stamp uploaded to Cloudinary but failed to save to Neon PostgreSQL.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'e-Stamp uploaded to Cloudinary and saved to Neon PostgreSQL',
      orderId,
      eStampPaperUrl: cloudRes.url,
      pdfDownloadUrl: order?.stampData?.pdfUrl || null,
      stampData,
      canonicalAttachments: dbRes.canonicalAttachments || { estampUrl: cloudRes.url },
      dbSaved: true
    });
  } catch (err) {
    console.error('overlay-stamp error:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Failed to upload e-Stamp' });
  }
}
