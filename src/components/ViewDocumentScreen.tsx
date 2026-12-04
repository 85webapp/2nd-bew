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
import { SubmittedFormDetailsView } from './SubmittedFormDetailsView';
import { extractNestedOrderContext } from '../utils/formFieldExtractor';
import { 
  ArrowLeft, 
  Printer, 
  Download, 
  CheckCircle2, 
  Clock, 
  ShieldCheck,
  Sparkles,
  Loader2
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
  const [viewSection, setViewSection] = useState<'all' | 'form' | 'document'>('all');
  const nestedCtx = useMemo(() => extractNestedOrderContext(order), [order]);
  const isLegal = order.category === 'legal';
  const hasStamp = Boolean(order.stampData?.verified);
  const stateName = nestedCtx.state || order.state || order.legalData?.state || order.rawPayload?.state || '';
  const stampDuty = nestedCtx.stampDutyValue || order.stampDutyValue || 0;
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

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    if (isLegal && order.id) {
      const overlayParam = activeOverlay ? '&overlay=true' : '';
      window.open(`/api/documents/render-pdf?orderId=${encodeURIComponent(order.id)}${overlayParam}`, '_blank');
    } else if (order.stampData?.pdfUrl) {
      window.open(order.stampData.pdfUrl, '_blank');
    } else {
      window.print();
    }
  };

  const hasUploadedStamp = Boolean(order.stampData?.verified && (order.stampData?.scanUrl || order.stampData?.eStampPaperUrl));
  const [preferOverlay, setPreferOverlay] = useState<boolean>(true);
  const activeOverlay = hasUploadedStamp && preferOverlay;
  const [isAiFormatting, setIsAiFormatting] = useState(false);
  const [aiFormatStatus, setAiFormatStatus] = useState<string | null>(null);
  const autoFormattedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isLegal || order.legalData?.aiFormatted || !onUpdateOrder) return;
    if (!order.id || autoFormattedIdsRef.current.has(order.id)) return;
    autoFormattedIdsRef.current.add(order.id);

    let cancelled = false;
    (async () => {
      try {
        setIsAiFormatting(true);
        const res = await fetch('/api/ai/draft-legal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order, forceRegenerate: false })
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (cancelled || !data?.success || !data?.legalData) return;
        onUpdateOrder({
          ...order,
          legalData: {
            ...(order.legalData || ({} as any)),
            ...data.legalData
          },
          updatedAt: new Date().toISOString()
        });
      } catch {
        // Silent fallback to structured template rendering
      } finally {
        if (!cancelled) setIsAiFormatting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [order.id, isLegal, order.legalData?.aiFormatted]);

  const handleRunAiLegalFormat = async () => {
    if (!onUpdateOrder) return;
    setIsAiFormatting(true);
    setAiFormatStatus(null);
    try {
      const res = await fetch('/api/ai/draft-legal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order, forceRegenerate: true })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'AI formatting unavailable');
      }
      onUpdateOrder({
        ...order,
        legalData: {
          ...(order.legalData || ({} as any)),
          ...data.legalData
        },
        updatedAt: new Date().toISOString()
      });
      setAiFormatStatus(`AI Legal Format applied (${data.draftMeta?.clausesCount || 0} clauses • ${data.draftMeta?.statutoryArticle || 'Indian Legal Standard'})`);
    } catch (err: any) {
      setAiFormatStatus(err?.message || 'Unable to apply AI legal format.');
    } finally {
      setIsAiFormatting(false);
    }
  };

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
              onClick={handleDownloadPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-gray-200 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{order.stampData?.pdfUrl ? 'Open / Download PDF' : 'Download PDF'}</span>
            </button>

            {isLegal && onUpdateOrder && (
              <button
                type="button"
                disabled={isAiFormatting}
                onClick={handleRunAiLegalFormat}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-all disabled:opacity-60 cursor-pointer"
                title="Inspect order data with Gemini AI & verify legal draft format"
              >
                {isAiFormatting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{isAiFormatting ? 'Formatting...' : 'AI Legal Format'}</span>
              </button>
            )}

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all active:scale-95 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print A4 Document</span>
            </button>
          </div>

        </div>

        {aiFormatStatus && (
          <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs text-indigo-900 font-medium">
            {aiFormatStatus}
          </div>
        )}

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
            onClick={() => setViewSection('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              viewSection === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All Details &amp; Document
          </button>
          <button
            type="button"
            onClick={() => setViewSection('form')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              viewSection === 'form'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Submitted Form Details Only
          </button>
          <button
            type="button"
            onClick={() => setViewSection('document')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              viewSection === 'document'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {isLegal ? 'A4 Legal Draft Only' : 'Compliance Checklist Only'}
          </button>
        </div>
      </div>

      {/* ================= COMPLETE SUBMITTED FORM DETAILS & CHECKBOXES ================= */}
      {(viewSection === 'all' || viewSection === 'form') && (
        <SubmittedFormDetailsView order={order} />
      )}

      {/* ================= DOCUMENT RENDERING CONTENT ================= */}
      {(viewSection === 'all' || viewSection === 'document') && (
        isLegal ? (
          <DocumentErrorBoundary onBack={onBack} backLabel="Back to Orders">
            <DocumentRenderer order={order} hideRibbon={true} showEStampOverlay={activeOverlay} />
          </DocumentErrorBoundary>
        ) : (
          <RegistrationChecklistView
            order={order}
            onUpdateOrder={onUpdateOrder || (() => {})}
            onSendNotification={onSendNotification || (() => {})}
          />
        )
      )}

    </div>
  );
};
