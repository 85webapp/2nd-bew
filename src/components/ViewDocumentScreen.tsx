/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Dedicated Full-Page View Screen
 * Exact Specifications:
 * - Top: Form Name + Green Tick (e-Stamp Attached / Pending)
 * - Subheader: Reference ID (CTC-2026-200X) • Stamp Duty (₹ ...) • State
 * - Action buttons: Print A4 Document & Download PDF
 * - NO EDIT OPTION
 * - Full printable agreement rendered cleanly below
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Order } from '../types';
import { DocumentRenderer, DocumentErrorBoundary } from './DocumentRenderer';
import { RegistrationChecklistView } from './RegistrationChecklistView';
import { SubmittedFormDetailsView, buildViewQaDocument } from './SubmittedFormDetailsView';
import { extractNestedOrderContext } from '../utils/formFieldExtractor';
import { downloadPdfSafely } from '../utils/pdfDownload';
import { classifyOrder } from '../utils/orderClassification';
import { isOrderCompletedEsign } from './CompletedDocumentsView';
import {
  FormattedLegalA4Document,
  buildFormatDocumentRequestFromOrder,
  clearCachedFormattedDocument,
  computeFormatPayloadHash,
  fromFormattedDocSnapshot,
  getCachedFormattedDocument,
  setCachedFormattedDocument,
  toFormattedDocSnapshot
} from '../utils/formatDocumentTypes';
import { 
  ArrowLeft, 
  Printer, 
  Download, 
  CheckCircle2, 
  Clock, 
  ShieldCheck,
  ChevronDown,
  Check,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Sparkles
} from 'lucide-react';

interface ViewDocumentScreenProps {
  order: Order;
  onBack: () => void;
  onUpdateOrder?: (order: Order) => void;
  onSendNotification?: (msg: string) => void;
}

export const ViewDocumentScreen: React.FC<ViewDocumentScreenProps> = ({
  order,
  onBack,
  onUpdateOrder,
  onSendNotification
}) => {
  const [viewSection, setViewSection] = useState<'all' | 'document' | 'stamp_paper' | 'selected'>('all');
  const viewQaDoc = useMemo(() => buildViewQaDocument(order), [order]);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    () => buildViewQaDocument(order).sections[0]?.id ?? null
  );
  const [isSelectedMenuOpen, setIsSelectedMenuOpen] = useState(false);
  const selectedDropdownRef = useRef<HTMLDivElement | null>(null);
  const nestedCtx = useMemo(() => extractNestedOrderContext(order), [order]);
  const orderMeta = useMemo(() => classifyOrder(order), [order]);
  const isLegal = orderMeta.category === 'legal';
  const isRequest = orderMeta.submissionKind === 'request';
  const isLegalForm = isLegal && !isRequest;

  useEffect(() => {
    setSelectedSectionId(viewQaDoc.sections[0]?.id ?? null);
    setIsSelectedMenuOpen(false);
    setViewSection('all');
  }, [order.id]);

  useEffect(() => {
    if (!isSelectedMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (selectedDropdownRef.current && !selectedDropdownRef.current.contains(event.target as Node)) {
        setIsSelectedMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isSelectedMenuOpen]);

  const activeSelectedSectionId = useMemo(() => {
    if (selectedSectionId && viewQaDoc.sections.some((s) => s.id === selectedSectionId)) {
      return selectedSectionId;
    }
    return viewQaDoc.sections[0]?.id ?? null;
  }, [selectedSectionId, viewQaDoc.sections]);

  const activeSelectedSection = useMemo(
    () => viewQaDoc.sections.find((s) => s.id === activeSelectedSectionId) || null,
    [viewQaDoc.sections, activeSelectedSectionId]
  );
  const hasStamp = Boolean(order.stampData?.verified);
  const stateName = nestedCtx.state || order.state || order.legalData?.state || order.rawPayload?.state || '';
  const stampDuty = (() => {
    for (const cand of [
      nestedCtx.stampDutyValue,
      order.stampDutyValue,
      (order as any).stampDutyAmount,
      order.legalData?.stampDutyAmount,
      (order.legalData as any)?.stampDutyValue,
      order.stampData?.stampDutyAmount
    ]) {
      const n = Number(String(cand ?? '').replace(/[^0-9.]/g, ''));
      if (Number.isFinite(n) && n > 0) return n;
    }
    return 0;
  })();
  const displayName = nestedCtx.party1.fullName && !/^(client|customer|not provided)$/i.test(nestedCtx.party1.fullName.trim())
    ? nestedCtx.party1.fullName.trim()
    : (order.clientName && !/^(client|customer|not provided)$/i.test(order.clientName.trim()) ? order.clientName.trim() : '');
  const displayEmail = nestedCtx.clientEmail || (order.clientEmail && !/^(not provided|n\/a)$/i.test(order.clientEmail) ? order.clientEmail : '');
  const displayPhone = nestedCtx.clientPhone || (order.clientPhone && !/^(not provided|n\/a)$/i.test(order.clientPhone) ? order.clientPhone : '');
  const displayAddress = nestedCtx.party1.address
    ? (nestedCtx.party1.pincode && !nestedCtx.party1.address.includes(nestedCtx.party1.pincode)
        ? `${nestedCtx.party1.address} — PIN: ${nestedCtx.party1.pincode}`
        : nestedCtx.party1.address)
    : '';

  const isPdfOrDoc = (url: string, kind?: string) => {
    if (kind === 'pdf' || kind === 'file') return true;
    const lower = url.toLowerCase();
    return lower.includes('.pdf') || lower.includes('application/pdf') || lower.includes('.doc') || lower.includes('/uploads/documents/');
  };

  const uploadedFiles = order.uploadedFiles && order.uploadedFiles.length > 0
    ? order.uploadedFiles
    : [
        ...(order.photoUrl ? [{ name: 'Primary Photo', url: order.photoUrl, kind: isPdfOrDoc(order.photoUrl) ? 'pdf' as const : 'image' as const }] : []),
        ...(order.mediaUrls || [])
          .filter((u) => u !== order.photoUrl)
          .map((u, idx) => ({
            name: isPdfOrDoc(u) ? `Attached Document #${idx + 1}` : `Attachment #${idx + 1}`,
            url: u,
            kind: isPdfOrDoc(u) ? 'pdf' as const : 'image' as const
          }))
      ];

  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const hasUploadedStamp = Boolean(order.stampData?.verified && (order.stampData?.scanUrl || order.stampData?.eStampPaperUrl));
  const [preferOverlay, setPreferOverlay] = useState<boolean>(true);
  const activeOverlay = hasUploadedStamp && preferOverlay;

  const handleDownloadPdf = async () => {
    if (isDownloadingPdf) return;
    const safeName = String(order.formName || 'Legal_Document')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 48);

    if (isOrderCompletedEsign(order)) {
      setIsDownloadingPdf(true);
      const getSignedUrl = `/api/esign?action=download-signed&orderId=${encodeURIComponent(order.id)}&disposition=attachment`;
      await downloadPdfSafely({
        url: '/api/esign?action=download-signed',
        method: 'POST',
        body: {
          action: 'download-signed',
          orderId: order.id,
          requestId: order.esignStatus?.requestId,
          order
        },
        attachmentFallbackUrl: getSignedUrl,
        filename: `Signed_${safeName}_${order.id}.pdf`
      });
      setIsDownloadingPdf(false);
      return;
    }

    if (isLegalForm && order.id) {
      setIsDownloadingPdf(true);
      const useOverlay = Boolean(activeOverlay || viewSection === 'stamp_paper');
      const getRenderUrl = `/api/esign?action=render-pdf&orderId=${encodeURIComponent(order.id)}&overlay=${useOverlay ? 'true' : 'false'}&disposition=attachment`;
      await downloadPdfSafely({
        url: '/api/esign?action=render-pdf',
        method: 'POST',
        body: {
          action: 'render-pdf',
          orderId: order.id,
          overlay: useOverlay,
          order
        },
        attachmentFallbackUrl: getRenderUrl,
        filename: `${safeName}_${order.id}.pdf`
      });
      setIsDownloadingPdf(false);
    } else if (!isRequest && order.stampData?.pdfUrl) {
      setIsDownloadingPdf(true);
      await downloadPdfSafely({
        url: order.stampData.pdfUrl,
        method: 'GET',
        filename: `${safeName}_${order.id}.pdf`
      });
      setIsDownloadingPdf(false);
    } else {
      window.print();
    }
  };
  const [formattedDoc, setFormattedDoc] = useState<FormattedLegalA4Document | null>(() => {
    if (order.formattedDoc && order.dataHash && order.formattedDoc.forHash !== order.dataHash) return null;
    return fromFormattedDocSnapshot(order.formattedDoc);
  });
  const [isFormattingA4, setIsFormattingA4] = useState(false);
  const [formatError, setFormatError] = useState<{ status?: number; errorCode: string; model?: string; error: string } | null>(null);
  const activeFormatSeqRef = useRef(0);
  const lastRequestedKeyRef = useRef<string>('');

  const runGeminiFormat = async (forceFresh = false) => {
    if (!isLegalForm) return;
    const seq = ++activeFormatSeqRef.current;
    setFormatError(null);
    setIsFormattingA4(true);

    try {
      const reqPayload = buildFormatDocumentRequestFromOrder(order);
      const hash = await computeFormatPayloadHash(reqPayload);
      const cacheKey = `${order.id}::${hash}`;
      lastRequestedKeyRef.current = cacheKey;

      if (forceFresh) {
        clearCachedFormattedDocument(order.id);
      } else {
        // 1. Instant cached view from canonical order.formattedDoc when forHash matches current dataHash
        const embedded = fromFormattedDocSnapshot(order.formattedDoc);
        if (embedded && embedded.payloadHash === hash && embedded.source === 'gemini') {
          if (seq !== activeFormatSeqRef.current) return;
          setCachedFormattedDocument(order.id, embedded);
          setFormattedDoc(embedded);
          setIsFormattingA4(false);
          return;
        }
        // 2. Fallback to localStorage cache tied to exact same payloadHash
        const cached = getCachedFormattedDocument(order.id, hash);
        if (cached && cached.source === 'gemini') {
          if (seq !== activeFormatSeqRef.current) return;
          setFormattedDoc(cached);
          setIsFormattingA4(false);
          if (onUpdateOrder && order.formattedDoc?.forHash !== hash) {
            onUpdateOrder({
              ...order,
              dataHash: hash,
              formattedDoc: toFormattedDocSnapshot(cached),
              formatStatus: 'ready',
              formatError: undefined,
              formatNextRetryAt: undefined
            });
          }
          return;
        }
      }

      const res = await fetch('/api/format-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqPayload)
      });

      let data: any = null;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await res.json().catch(() => null);
      } else {
        const rawText = await res.text().catch(() => '');
        data = rawText ? { error: rawText.slice(0, 300) } : null;
      }

      if (seq !== activeFormatSeqRef.current) return;

      if (!res.ok) {
        const errPayload = {
          status: res.status,
          errorCode: String(data?.errorCode || `HTTP_${res.status}`),
          model: data?.model ? String(data.model) : undefined,
          error: String(data?.error || `Gemini formatting failed with HTTP ${res.status}.`)
        };
        console.error('[Show Legal A4 Size Format] /api/format-document failed:', errPayload);
        setFormattedDoc(null);
        setFormatError(errPayload);
        setIsFormattingA4(false);
        return;
      }

      if (!data || data.success !== true || data.source !== 'gemini' || !data.header || !Array.isArray(data.clauses)) {
        const errPayload = {
          status: 502,
          errorCode: 'INVALID_AI_RESPONSE',
          error: 'Server did not return a valid Gemini-formatted A4 document payload (missing source: "gemini").'
        };
        console.error('[Show Legal A4 Size Format] Invalid server response:', data);
        setFormattedDoc(null);
        setFormatError(errPayload);
        setIsFormattingA4(false);
        return;
      }

      const verifiedDoc: FormattedLegalA4Document = {
        ...data,
        payloadHash: hash
      };
      setCachedFormattedDocument(order.id, verifiedDoc);
      setFormattedDoc(verifiedDoc);
      setFormatError(null);
      setIsFormattingA4(false);
      if (onUpdateOrder) {
        onUpdateOrder({
          ...order,
          dataHash: hash,
          formattedDoc: toFormattedDocSnapshot(verifiedDoc),
          formatStatus: 'ready',
          formatError: undefined,
          formatNextRetryAt: undefined
        });
      }
    } catch (err: any) {
      if (seq !== activeFormatSeqRef.current) return;
      const errPayload = {
        errorCode: 'NETWORK_ERROR',
        error: err?.message || 'Failed to reach /api/format-document.'
      };
      console.error('[Show Legal A4 Size Format] Network error:', err);
      setFormattedDoc(null);
      setFormatError(errPayload);
      setIsFormattingA4(false);
    }
  };

  useEffect(() => {
    setFormattedDoc(fromFormattedDocSnapshot(order.formattedDoc));
    setFormatError(null);
    lastRequestedKeyRef.current = '';
  }, [order.id]);

  // Reflect background auto-format completion immediately when order.formattedDoc arrives
  useEffect(() => {
    if (!isLegalForm) return;
    const embedded = fromFormattedDocSnapshot(order.formattedDoc);
    if (embedded && (!order.dataHash || embedded.payloadHash === order.dataHash)) {
      setFormattedDoc(embedded);
      setFormatError(null);
    }
  }, [order.formattedDoc, order.dataHash, isLegalForm]);

  useEffect(() => {
    if (!isLegalForm) return;
    if (viewSection !== 'all' && viewSection !== 'document' && viewSection !== 'stamp_paper') return;
    let cancelled = false;
    (async () => {
      const reqPayload = buildFormatDocumentRequestFromOrder(order);
      const hash = await computeFormatPayloadHash(reqPayload);
      if (cancelled) return;
      // Instant render if embedded snapshot already matches current hash
      const embedded = fromFormattedDocSnapshot(order.formattedDoc);
      if (embedded && embedded.payloadHash === hash) {
        setFormattedDoc(embedded);
        setFormatError(null);
        return;
      }
      const cacheKey = `${order.id}::${hash}`;
      if (lastRequestedKeyRef.current === cacheKey && (formattedDoc?.payloadHash === hash || isFormattingA4 || formatError)) {
        return;
      }
      // If background queue already failed/pending_retry, show status & Retry Now instead of spamming API on mount
      if ((order.formatStatus === 'pending_retry' || order.formatStatus === 'failed') && order.dataHash === hash && order.formatError) {
        setFormatError({
          errorCode: order.formatStatus.toUpperCase(),
          error: order.formatError
        });
        return;
      }
      await runGeminiFormat(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [order.id, order.dataHash, order.formattedDoc?.forHash, order.formatStatus, isLegalForm, viewSection]);

  return (
    <div className="space-y-6 pb-24 max-w-5xl mx-auto">
      
      {/* ================= EXACT TOP VIEW BAR PER SPEC ================= */}
      <div className="no-print bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          
          {/* Back Button */}
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-slate-700 hover:text-blue-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Orders</span>
          </button>

          {/* Action Buttons: Print A4 Document & Download PDF Only (NO EDIT) */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {hasUploadedStamp && (
              <div className="inline-flex rounded-lg border border-gray-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setPreferOverlay(true)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    activeOverlay ? 'bg-emerald-600 text-white' : 'text-slate-600'
                  }`}
                >
                  e-Stamp Overlaid
                </button>
                <button
                  type="button"
                  onClick={() => setPreferOverlay(false)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    !activeOverlay ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Clean Draft
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-gray-200 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isDownloadingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {isDownloadingPdf
                  ? 'Downloading PDF...'
                  : isOrderCompletedEsign(order)
                    ? 'Download Signed PDF'
                    : 'Download PDF'}
              </span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all active:scale-95 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print A4 Document</span>
            </button>
          </div>

        </div>

        {/* Top: Form Name + Green Tick Attached / Pending */}
        <div className="border-t border-gray-100 pt-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">
              {order.formName}
            </h1>
            {hasStamp ? (
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>e-Stamp Attached</span>
              </span>
            ) : isRequest ? (
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Callback / Inquiry Request</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                <Clock className="w-3.5 h-3.5" />
                <span>e-Stamp Pending</span>
              </span>
            )}
            {order.signatureVerified && (
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                <span>HMAC Verified</span>
              </span>
            )}
          </div>

          {/* Subheader: Reference ID • Client • Contact • Stamp Duty • State */}
          <div className="flex items-center gap-3 text-xs text-slate-600 font-medium mt-1.5 flex-wrap">
            <div>
              <span className="text-slate-400">Reference ID:</span>{' '}
              <strong className="font-mono text-slate-900 bg-slate-100 px-2 py-0.5 rounded">{order.id}</strong>
            </div>
            {displayName && (
              <>
                <span className="text-slate-300">•</span>
                <div>
                  <span className="text-slate-400">Applicant:</span>{' '}
                  <strong className="text-slate-900">{displayName}</strong>
                </div>
              </>
            )}
            {(stampDuty > 0 || hasStamp) && (
              <>
                <span className="text-slate-300">•</span>
                <div>
                  <span className="text-slate-400">Stamp Duty:</span>{' '}
                  <strong className="text-slate-900 font-mono">₹ {stampDuty}</strong>
                </div>
              </>
            )}
            {stateName && (
              <>
                <span className="text-slate-300">•</span>
                <div>
                  <span className="text-slate-400">State:</span>{' '}
                  <strong className="text-slate-900">{stateName}</strong>
                </div>
              </>
            )}
            {displayPhone && (
              <>
                <span className="text-slate-300">•</span>
                <div>
                  <span className="text-slate-400">Phone:</span>{' '}
                  <strong className="text-slate-900">{displayPhone}</strong>
                </div>
              </>
            )}
            {displayEmail && (
              <>
                <span className="text-slate-300">•</span>
                <div>
                  <span className="text-slate-400">Email:</span>{' '}
                  <strong className="text-slate-900">{displayEmail}</strong>
                </div>
              </>
            )}
            {order.stampData?.uin && (
              <>
                <span className="text-slate-300">•</span>
                <div>
                  <span className="text-slate-400">UIN:</span>{' '}
                  <span className="font-mono text-emerald-700 font-bold">{order.stampData.uin}</span>
                </div>
              </>
            )}
          </div>
          {displayAddress && (
            <div className="text-xs text-slate-600 mt-1.5">
              <span className="text-slate-400">Address:</span>{' '}
              <span className="font-medium text-slate-800">{displayAddress}</span>
            </div>
          )}
        </div>

        {/* Attached Photos, PDFs & Files from Website 1 */}
        {uploadedFiles.length > 0 && (
          <div className="border-t border-gray-100 pt-3">
            <span className="text-xs font-bold text-slate-700 block mb-2">Attached Photos, PDFs & Files ({uploadedFiles.length}):</span>
            <div className="flex flex-wrap gap-2.5 items-center">
              {uploadedFiles.map((file, idx) =>
                isPdfOrDoc(file.url, file.kind) ? (
                  <a
                    key={idx}
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-800 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>{file.name || `Document #${idx + 1}`}</span>
                  </a>
                ) : (
                  <a
                    key={idx}
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group relative block w-14 h-14 rounded-lg overflow-hidden border border-gray-200 hover:border-blue-500 bg-slate-100 shadow-2xs"
                    title={file.name}
                  >
                    <img src={file.url} alt={file.name || `Attachment ${idx + 1}`} className="w-full h-full object-cover" />
                    <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[9px] text-white font-bold transition-opacity">
                      View
                    </span>
                  </a>
                )
              )}
            </div>
          </div>
        )}

        {/* Section Filter Bar */}
        <div className="border-t border-gray-100 pt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setViewSection('all');
              setIsSelectedMenuOpen(false);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              viewSection === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {isRequest ? 'All Request Details' : 'All Details & Document'}
          </button>
          {!isRequest && (
            <button
              type="button"
              onClick={() => {
                setViewSection('document');
                setIsSelectedMenuOpen(false);
                if (isLegalForm && !isFormattingA4) {
                  runGeminiFormat(false);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewSection === 'document'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {isLegal ? 'Show Legal A4 Size Format' : 'Compliance Checklist Only'}
            </button>
          )}
          {isLegalForm && (
            <button
              type="button"
              onClick={() => {
                setViewSection('stamp_paper');
                setIsSelectedMenuOpen(false);
                if (!isFormattingA4) {
                  runGeminiFormat(false);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewSection === 'stamp_paper'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Complete St. Paper
            </button>
          )}

          {/* Selected Part Dropdown */}
          <div ref={selectedDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => {
                if (viewSection !== 'selected') {
                  setViewSection('selected');
                  if (!activeSelectedSectionId && viewQaDoc.sections.length > 0) {
                    setSelectedSectionId(viewQaDoc.sections[0].id);
                  }
                  setIsSelectedMenuOpen(true);
                } else {
                  setIsSelectedMenuOpen((prev) => !prev);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewSection === 'selected'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>
                {viewSection === 'selected' && activeSelectedSection
                  ? `Selected: ${activeSelectedSection.title}`
                  : 'Selected'}
              </span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isSelectedMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {isSelectedMenuOpen && (
              <div className="absolute left-0 top-full mt-1.5 z-40 w-72 sm:w-80 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 max-h-80 overflow-y-auto">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  Select Page to View ({viewQaDoc.sections.length})
                </div>
                {viewQaDoc.sections.length === 0 ? (
                  <div className="px-3 py-3 text-xs text-slate-500">No form parts available</div>
                ) : (
                  viewQaDoc.sections.map((sec) => {
                    const isActiveItem = activeSelectedSectionId === sec.id && viewSection === 'selected';
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => {
                          setSelectedSectionId(sec.id);
                          setViewSection('selected');
                          setIsSelectedMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isActiveItem
                            ? 'bg-emerald-50 text-emerald-800 font-bold'
                            : 'text-slate-700 hover:bg-slate-50 font-semibold'
                        }`}
                      >
                        <span className="truncate">{sec.title}</span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] text-slate-400 font-medium">
                            {sec.items.length}
                          </span>
                          {isActiveItem && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= COMPLETE SUBMITTED FORM DETAILS & CHECKBOXES ================= */}
      {viewSection === 'all' && (
        <SubmittedFormDetailsView order={order} />
      )}

      {viewSection === 'selected' && (
        <SubmittedFormDetailsView order={order} selectedSectionId={activeSelectedSectionId} />
      )}

      {/* ================= DOCUMENT RENDERING CONTENT ================= */}
      {isRequest ? (
        <div className="no-print bg-slate-50 border border-slate-200 rounded-2xl p-5 text-xs text-slate-600 flex items-start gap-3">
          <Clock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-slate-900 mb-0.5">Request / Inquiry Submission</div>
            <p className="leading-relaxed">
              This entry is classified as a callback or inquiry request (minimal contact details without full form submission), so A4 legal document drafting is not generated. All submitted details are displayed above.
            </p>
          </div>
        </div>
      ) : (
        <>
          {(viewSection === 'all' || viewSection === 'document') && (
            isLegalForm ? (
              isFormattingA4 ? (
                <div className="no-print max-w-[794px] mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs space-y-3">
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-indigo-50 text-indigo-600">
                    <Loader2 className="w-6 h-6 animate-spin" />
                  </div>
                  <div className="text-sm font-bold text-slate-900 flex items-center justify-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    Formatting A4 Legal Document with Gemini...
                  </div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Calling server endpoint <span className="font-mono text-slate-700">POST /api/format-document</span> to generate a court-ready A4 layout directly from decrypted form data.
                  </p>
                </div>
              ) : formatError ? (
                <div className="no-print max-w-[794px] mx-auto bg-red-50 rounded-2xl border border-red-200 p-6 shadow-xs space-y-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="text-sm font-bold text-red-900">
                        Gemini Legal A4 Formatting Failed
                      </div>
                      <div className="text-xs font-mono text-red-700">
                        {formatError.status ? `HTTP ${formatError.status} • ` : ''}{formatError.errorCode}{formatError.model ? ` • ${formatError.model}` : ''}
                      </div>
                      <p className="text-xs text-red-800 break-words leading-relaxed">
                        {formatError.error}
                      </p>
                      <p className="text-[11px] text-red-700/80 pt-1">
                        No fallback template was rendered so errors remain visible in DevTools Network and server logs.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => runGeminiFormat(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry Now
                    </button>
                  </div>
                </div>
              ) : formattedDoc && formattedDoc.source === 'gemini' ? (
                <div className="space-y-2">
                  <div className="no-print max-w-[794px] mx-auto flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3" />
                      Format Status: {order.formatStatus === 'queued' ? 'Updating...' : 'Ready (Cached)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => runGeminiFormat(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-600 hover:text-indigo-700 bg-white hover:bg-indigo-50 border border-slate-200 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Re-format with Gemini
                    </button>
                  </div>
                  <DocumentErrorBoundary onBack={onBack} backLabel="Back to Orders">
                    <DocumentRenderer
                      order={order}
                      formattedDoc={formattedDoc}
                      hideRibbon={true}
                      showEStampOverlay={activeOverlay}
                    />
                  </DocumentErrorBoundary>
                </div>
              ) : null
            ) : (
              <RegistrationChecklistView
                order={order}
                onUpdateOrder={onUpdateOrder || (() => {})}
                onSendNotification={onSendNotification || (() => {})}
              />
            )
          )}

          {viewSection === 'stamp_paper' && isLegalForm && (
            isFormattingA4 ? (
              <div className="no-print max-w-[794px] mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs space-y-3">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-600 mx-auto" />
                <div className="text-sm font-bold text-slate-900">
                  Formatting Complete St. Paper A4 Document with Gemini...
                </div>
              </div>
            ) : formatError ? (
              <div className="no-print max-w-[794px] mx-auto bg-red-50 rounded-2xl border border-red-200 p-6 shadow-xs space-y-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="text-sm font-bold text-red-900">
                      Gemini Legal A4 Formatting Failed
                    </div>
                    <div className="text-xs font-mono text-red-700">
                      {formatError.status ? `HTTP ${formatError.status} • ` : ''}{formatError.errorCode}{formatError.model ? ` • ${formatError.model}` : ''}
                    </div>
                    <p className="text-xs text-red-800 break-words leading-relaxed">
                      {formatError.error}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => runGeminiFormat(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Now
                  </button>
                </div>
              </div>
            ) : formattedDoc && formattedDoc.source === 'gemini' ? (
              <DocumentErrorBoundary onBack={onBack} backLabel="Back to Orders">
                <DocumentRenderer
                  order={order}
                  formattedDoc={formattedDoc}
                  hideRibbon={true}
                  showEStampOverlay={true}
                  useSampleEStamp={true}
                />
              </DocumentErrorBoundary>
            ) : null
          )}
        </>
      )}

    </div>
  );
};
