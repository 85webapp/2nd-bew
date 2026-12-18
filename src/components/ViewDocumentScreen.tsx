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
  ArrowLeft, 
  Printer, 
  Download, 
  CheckCircle2, 
  Clock, 
  ShieldCheck,
  ChevronDown,
  Check,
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
  const autoFormattedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const aiVersion = Number(order.legalData?.aiDraftVersion || 0);
    if (!isLegalForm || (order.legalData?.aiFormatted && aiVersion >= 10) || !onUpdateOrder) return;
    if (!order.id || autoFormattedIdsRef.current.has(order.id)) return;
    autoFormattedIdsRef.current.add(order.id);

    let cancelled = false;
    (async () => {
      try {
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
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [order.id, isLegalForm, order.legalData?.aiFormatted, order.legalData?.aiDraftVersion]);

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
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewSection === 'document'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {isLegal ? 'A4 Legal Draft Only' : 'Compliance Checklist Only'}
            </button>
          )}
          {isLegalForm && (
            <button
              type="button"
              onClick={() => {
                setViewSection('stamp_paper');
                setIsSelectedMenuOpen(false);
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

          {viewSection === 'stamp_paper' && isLegalForm && (
            <DocumentErrorBoundary onBack={onBack} backLabel="Back to Orders">
              <DocumentRenderer
                order={order}
                hideRibbon={true}
                showEStampOverlay={true}
                useSampleEStamp={true}
              />
            </DocumentErrorBoundary>
          )}
        </>
      )}

    </div>
  );
};
