/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Mobile / Android WebView / Desktop Safe PDF Download Helper
 * - Validates real PDF bytes (%PDF-) and extracts crisp server error JSON on failures
 * - Ensures MIME type application/pdf via Blob + <a download>
 * - Handles Android WebView environments where blob: URLs are ignored by DownloadListener
 *   by falling back to a direct attachment GET download URL when available
 */

export interface PdfDownloadToastEvent {
  id: string;
  phase: 'downloading' | 'success' | 'error';
  message: string;
}

type ToastListener = (event: PdfDownloadToastEvent) => void;
const toastListeners = new Set<ToastListener>();

export function subscribePdfDownloadToast(listener: ToastListener): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}

function emitPdfToast(event: PdfDownloadToastEvent) {
  toastListeners.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // ignore listener error
    }
  });
}

export function isAndroidWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua) && (/; wv\)/i.test(ua) || /\bVersion\/\d+\.\d+/i.test(ua));
}

function sanitizePdfFilename(rawName: string): string {
  const cleaned = String(rawName || 'Document.pdf')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 90);
  const base = cleaned || 'Document';
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
}

async function isRealPdfBlob(blob: Blob): Promise<boolean> {
  if (!blob || blob.size < 32) return false;
  try {
    const head = await blob.slice(0, 8).text();
    return head.startsWith('%PDF-');
  } catch {
    return false;
  }
}

export async function downloadPdfSafely(options: {
  url: string;
  method?: 'GET' | 'POST';
  body?: any;
  filename: string;
  attachmentFallbackUrl?: string;
  onStart?: () => void;
  onSuccess?: () => void;
  onError?: (message: string) => void;
}): Promise<boolean> {
  const {
    url,
    method = 'GET',
    body,
    filename,
    attachmentFallbackUrl,
    onStart,
    onSuccess,
    onError
  } = options;

  const finalFilename = sanitizePdfFilename(filename);
  const toastId = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  onStart?.();
  emitPdfToast({
    id: toastId,
    phase: 'downloading',
    message: `Downloading PDF: ${finalFilename}...`
  });

  try {
    const init: RequestInit = {
      method,
      cache: 'no-store',
      headers: {
        Accept: 'application/pdf,application/json;q=0.9,*/*;q=0.8',
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {})
      },
      ...(method === 'POST' && body !== undefined ? { body: JSON.stringify(body) } : {})
    };

    const res = await fetch(url, init);
    if (!res.ok) {
      let errMsg = `PDF download failed (HTTP ${res.status})`;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('application/json')) {
        const errJson = await res.json().catch(() => null);
        if (errJson?.error) errMsg = String(errJson.error);
      } else {
        const text = await res.text().catch(() => '');
        if (text && text.length < 300) errMsg = text;
      }
      throw new Error(errMsg);
    }

    const rawBlob = await res.blob();
    if (!(await isRealPdfBlob(rawBlob))) {
      const textPreview = await rawBlob.text().catch(() => '');
      try {
        const parsed = JSON.parse(textPreview);
        if (parsed?.error) throw new Error(String(parsed.error));
      } catch (innerErr: any) {
        if (innerErr?.message && !/Unexpected token|JSON/i.test(innerErr.message)) {
          throw innerErr;
        }
      }
      throw new Error('Server did not return a valid PDF file.');
    }

    const pdfBlob = new Blob([rawBlob], { type: 'application/pdf' });

    // Android WebView DownloadManager often only intercepts direct HTTP(S) attachment URLs, not blob: URIs
    if (isAndroidWebView() && (attachmentFallbackUrl || method === 'GET')) {
      const targetUrl = attachmentFallbackUrl || url;
      const link = document.createElement('a');
      link.href = targetUrl;
      link.download = finalFilename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      onSuccess?.();
      emitPdfToast({
        id: toastId,
        phase: 'success',
        message: `PDF download started: ${finalFilename}`
      });
      return true;
    }

    const objectUrl = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = finalFilename;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);

    onSuccess?.();
    emitPdfToast({
      id: toastId,
      phase: 'success',
      message: `PDF downloaded: ${finalFilename}`
    });
    return true;
  } catch (err: any) {
    const message = err?.message || 'Unable to download PDF.';
    console.error('[PDF Download Error]', { url, filename: finalFilename, error: message });
    onError?.(message);
    emitPdfToast({
      id: toastId,
      phase: 'error',
      message: `Download failed: ${message}`
    });
    return false;
  }
}
