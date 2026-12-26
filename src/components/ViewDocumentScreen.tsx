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
  isAiFormattedSource,
  setCachedFormattedDocument,
  toFormattedDocSnapshot
} from '../utils/formatDocumentTypes';
import { scanAndReconcileFormattedDoc } from '../utils/factScanner';
import { polishFormattedLegalDocument } from '../utils/documentQualityGuard';
import { runSecondPassDataVerification } from '../utils/dataVerificationChannel';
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
  Sparkles,
  RotateCcw,
  Send
} from 'lucide-react';

interface ViewDocumentScreenProps {
  order: Order;
  onBack: () => void;
  onUpdateOrder?: (order: Order) => void;
  onSendNotification?: (msg: string) => void;
  onOpenAiMistakes?: () => void;
}

export const ViewDocumentScreen: React.FC<ViewDocumentScreenProps> = ({
  order,
  onBack,
  onUpdateOrder,
  onSendNotification,
  onOpenAiMistakes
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
      const liveOrderForPdf: Order = formattedDoc
        ? {
            ...order,
            dataHash: formattedDoc.payloadHash || order.dataHash,
            formattedDoc: toFormattedDocSnapshot(formattedDoc, proofreadMeta)
          }
        : order;
      const getRenderUrl = `/api/esign?action=render-pdf&orderId=${encodeURIComponent(order.id)}&overlay=${useOverlay ? 'true' : 'false'}&disposition=attachment`;
      await downloadPdfSafely({
        url: '/api/esign?action=render-pdf',
        method: 'POST',
        body: {
          action: 'render-pdf',
          orderId: order.id,
          overlay: useOverlay,
          order: liveOrderForPdf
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
  const [proofreadMeta, setProofreadMeta] = useState<NonNullable<Order['formattedDoc']>['proofreadMeta'] | undefined>(() => {
    if (order.formattedDoc && order.dataHash && order.formattedDoc.forHash !== order.dataHash) return undefined;
    return order.formattedDoc?.proofreadMeta;
  });
  const [isSendingToAi, setIsSendingToAi] = useState(false);
  const [showVerificationPanel, setShowVerificationPanel] = useState(false);
  const [aiError, setAiError] = useState<{ status?: number; errorCode: string; error: string; configError?: boolean; envVar?: string; availableGroqModels?: string[] } | null>(null);
  const activeProofreadSeqRef = useRef(0);

  // Sync saved AI-approved snapshot when order changes (never auto-calls AI!)
  // Auto-heals any stale warnings from older snapshots directly in view state.
  useEffect(() => {
    if (order.formattedDoc && (!order.dataHash || order.formattedDoc.forHash === order.dataHash)) {
      const loaded = fromFormattedDocSnapshot(order.formattedDoc);
      if (loaded) {
        const needsHeal = (order.formattedDoc.proofreadMeta?.remainingMistakes?.length || 0) > 0;
        if (needsHeal) {
          const healed = scanAndReconcileFormattedDoc(order, loaded);
          setFormattedDoc(healed.doc);
          setProofreadMeta({
            ...(order.formattedDoc.proofreadMeta || {
              approvedAt: new Date().toISOString(),
              model: healed.doc.model || order.formattedDoc.model || order.formattedDoc.source
            }),
            status: healed.status,
            autoCorrectedCount: healed.autoCorrectedCount,
            autoCorrectedItems: healed.autoCorrectedItems,
            remainingMistakes: healed.remainingMistakes
          });
        } else {
          setFormattedDoc(polishFormattedLegalDocument(loaded));
          setProofreadMeta(order.formattedDoc.proofreadMeta);
        }
      } else {
        setFormattedDoc(null);
        setProofreadMeta(undefined);
      }
    } else {
      setFormattedDoc(null);
      setProofreadMeta(undefined);
    }
    setAiError(null);
  }, [order.id, order.formattedDoc, order.dataHash]);

  // Manual-only Send to AI / Re-check / Resend with previous mistakes
  const handleSendToAi = async (resendWithMistakes = false) => {
    if (!isLegalForm || isSendingToAi) return;
    const seq = ++activeProofreadSeqRef.current;
    setAiError(null);
    setIsSendingToAi(true);

    try {
      const reqPayload = buildFormatDocumentRequestFromOrder(order);
      const hash = await computeFormatPayloadHash(reqPayload);
      const previousMistakes =
        resendWithMistakes && proofreadMeta?.remainingMistakes?.length
          ? proofreadMeta.remainingMistakes
          : undefined;

      const res = await fetch('/api/proofread', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...reqPayload,
          ...(previousMistakes ? { previousMistakes } : {})
        })
      });

      let data: any = null;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await res.json().catch(() => null);
      } else {
        const rawText = await res.text().catch(() => '');
        data = rawText ? { error: rawText.slice(0, 300) } : null;
      }

      if (seq !== activeProofreadSeqRef.current) return;

      if (!res.ok || !data || data.success !== true || !isAiFormattedSource(data.source) || !data.header || !Array.isArray(data.clauses)) {
        const providerDetail =
          Array.isArray(data?.providerErrors) && data.providerErrors.length > 0
            ? ` [${data.providerErrors
                .map((pe: any) => `${String(pe?.provider || 'ai').toUpperCase()}: ${String(pe?.errorCode || pe?.httpStatus || 'ERR')}`)
                .join(' → ')}]`
            : '';
        const isConfigErr = Boolean(data?.configError || data?.errorCode === 'MODEL_NOT_FOUND' || data?.errorCode === 'MISSING_API_KEY');
        const errPayload = {
          status: res.status || (isConfigErr ? 500 : 502),
          errorCode: String(data?.errorCode || `HTTP_${res.status || 502}`),
          configError: isConfigErr,
          envVar: typeof data?.envVar === 'string' ? data.envVar : undefined,
          availableGroqModels: Array.isArray(data?.availableGroqModels)
            ? data.availableGroqModels.filter((m: any) => typeof m === 'string' && m.trim()).slice(0, 15)
            : undefined,
          error: `${String(data?.error || 'AI proofreading failed. Your raw draft is completely safe.')}${providerDetail}`
        };
        setAiError(errPayload);
        setIsSendingToAi(false);
        return;
      }

      // Run deterministic scanner + auto-restore Website 1 protected facts BEFORE showing!
      const rawAiDoc: FormattedLegalA4Document = {
        ...data,
        payloadHash: hash
      };
      const scan = scanAndReconcileFormattedDoc(order, rawAiDoc);
      const serverLeftovers = Array.isArray(data?.dataVerification?.leftoverTokens)
        ? data.dataVerification.leftoverTokens
        : [];
      const maskedTokenCount = Number(data?.maskedTokenCount || data?.dataVerification?.maskedTokenCount || 0);
      const dataVerification = runSecondPassDataVerification(order, scan.doc, maskedTokenCount, serverLeftovers);

      const nextMeta: NonNullable<Order['formattedDoc']>['proofreadMeta'] = {
        status: scan.status,
        approvedAt: new Date().toISOString(),
        autoCorrectedCount: scan.autoCorrectedCount,
        autoCorrectedItems: scan.autoCorrectedItems,
        remainingMistakes: scan.remainingMistakes,
        model: scan.doc.model || String(data.model || data.source),
        provider: data.provider || data.source,
        fallbackUsed: Boolean(data.fallbackUsed),
        maskedTokenCount,
        dataVerification
      };

      setCachedFormattedDocument(order.id, scan.doc);
      setFormattedDoc(scan.doc);
      setProofreadMeta(nextMeta);
      setAiError(null);
      setIsSendingToAi(false);

      if (onUpdateOrder) {
        onUpdateOrder({
          ...order,
          dataHash: hash,
          formattedDoc: toFormattedDocSnapshot(scan.doc, nextMeta),
          formatStatus: 'ready_final',
          formatError: undefined,
          formatNextRetryAt: undefined,
          updatedAt: new Date().toISOString()
        });
      }
    } catch (err: any) {
      if (seq !== activeProofreadSeqRef.current) return;
      setAiError({
        errorCode: 'NETWORK_ERROR',
        error: err?.message || 'Unable to reach /api/proofread. Your raw draft is completely safe.'
      });
      setIsSendingToAi(false);
    }
  };

  const handleRevertToRaw = () => {
    clearCachedFormattedDocument(order.id);
    setFormattedDoc(null);
    setProofreadMeta(undefined);
    setAiError(null);
    if (onUpdateOrder) {
      onUpdateOrder({
        ...order,
        formattedDoc: null,
        formatStatus: 'ready_raw',
        formatError: undefined,
        formatNextRetryAt: undefined,
        updatedAt: new Date().toISOString()
      });
    }
  };

  const renderAiActionBar = () => {
    if (!isLegalForm) return null;
    const isApprovedByAi = Boolean(formattedDoc && isAiFormattedSource(formattedDoc.source));
    const remainingMistakes = proofreadMeta?.remainingMistakes || [];
    const hasMistakes = isApprovedByAi && remainingMistakes.length > 0;

    return (
      <div className="no-print max-w-[794px] mx-auto mt-3 space-y-2.5">
        {aiError && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-amber-900">
                  {aiError.configError || aiError.errorCode === 'MODEL_NOT_FOUND'
                    ? 'AI model configuration error — Raw draft kept safe'
                    : 'AI check failed — Raw draft kept safe'}
                  {aiError.status ? ` (HTTP ${aiError.status})` : ''}
                </div>
                <p className="text-[11px] text-amber-800 break-words mt-0.5">
                  {aiError.error}
                </p>
                {aiError.envVar && (
                  <p className="text-[11px] font-semibold text-amber-900 mt-1">
                    Check server env var: <span className="font-mono bg-amber-100 px-1 py-0.5 rounded">{aiError.envVar}</span>
                  </p>
                )}
                {aiError.availableGroqModels && aiError.availableGroqModels.length > 0 && (
                  <p className="text-[11px] text-amber-900 mt-1 break-words">
                    <span className="font-semibold">Available Groq models:</span>{' '}
                    <span className="font-mono bg-amber-100/80 px-1 py-0.5 rounded">
                      {aiError.availableGroqModels.join(', ')}
                    </span>
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleSendToAi(false)}
              disabled={isSendingToAi}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer disabled:opacity-60"
            >
              Try Again
            </button>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            {isApprovedByAi ? (
              <>
                <div className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Approved by AI</span>
                </div>
                {proofreadMeta?.dataVerification && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowVerificationPanel((v) => !v)}
                      className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                        proofreadMeta.dataVerification.status === 'passed'
                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                          : proofreadMeta.dataVerification.status === 'warning'
                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-red-50 hover:bg-red-100 text-red-800 border-red-300'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {proofreadMeta.dataVerification.status === 'passed'
                          ? `2nd Pass Verified: ${proofreadMeta.dataVerification.matchedCount}/${proofreadMeta.dataVerification.checkedCount} exact`
                          : proofreadMeta.dataVerification.status === 'warning'
                          ? `2nd Pass Check: ${proofreadMeta.dataVerification.missingCount} missing`
                          : `2nd Pass Alert: ${proofreadMeta.dataVerification.mismatchCount} mismatch`}
                        {proofreadMeta.dataVerification.maskedTokenCount > 0
                          ? ` • ${proofreadMeta.dataVerification.maskedTokenCount} masked`
                          : ''}
                      </span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showVerificationPanel ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                )}
                {hasMistakes && (
                  <div>
                    <button
                      type="button"
                      onClick={() => onOpenAiMistakes?.()}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 border border-amber-300 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>
                        But caught a simple mistake ({remainingMistakes.length}) — Click to review
                      </span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-slate-900">
                  Base Legal Format Ready (Instant — No AI)
                </div>
                <p className="text-[11px] text-slate-500">
                  Check grammar, spelling &amp; polish wording with AI without changing names, dates, IDs, or stamp values.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isApprovedByAi ? (
              <>
                {hasMistakes && (
                  <button
                    type="button"
                    onClick={() => handleSendToAi(true)}
                    disabled={isSendingToAi}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isSendingToAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>{isSendingToAi ? 'Resending...' : 'Resend to AI'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSendToAi(false)}
                  disabled={isSendingToAi}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSendingToAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>{isSendingToAi ? 'Checking...' : 'Re-check with AI'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRevertToRaw}
                  disabled={isSendingToAi}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Revert to Raw</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleSendToAi(false)}
                disabled={isSendingToAi}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-60"
              >
                {isSendingToAi ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isSendingToAi ? 'Sending to AI...' : 'Send to AI'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Expandable Second-Pass Verification Report */}
        {isApprovedByAi && showVerificationPanel && proofreadMeta?.dataVerification && (
          <div className="bg-white border border-slate-300 rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-900" />
                <span className="text-xs font-black text-slate-900 uppercase tracking-wide">
                  Second Passing Data Verification Channel
                </span>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                {proofreadMeta.dataVerification.matchedCount}/{proofreadMeta.dataVerification.checkedCount} matched
                {proofreadMeta.dataVerification.maskedTokenCount > 0
                  ? ` • ${proofreadMeta.dataVerification.maskedTokenCount} fields masked via [[...]]`
                  : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {proofreadMeta.dataVerification.checks.map((item) => (
                <div
                  key={item.key}
                  className={`rounded-lg border px-3 py-2 text-xs flex items-start justify-between gap-2 ${
                    item.status === 'matched'
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                      : item.status === 'missing'
                      ? 'bg-amber-50 border-amber-200 text-amber-950'
                      : 'bg-red-50 border-red-200 text-red-950'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{item.label}</div>
                    <div className="text-[11px] text-slate-600 break-words">
                      Expected: <span className="font-mono">{item.expected}</span>
                    </div>
                    {item.status === 'mismatch' && item.found && (
                      <div className="text-[11px] text-red-700 break-words font-semibold">
                        Found: <span className="font-mono">{item.found}</span>
                      </div>
                    )}
                    {item.note && item.status !== 'matched' && (
                      <div className="text-[10px] text-slate-500 mt-0.5">{item.note}</div>
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
                      item.status === 'matched'
                        ? 'bg-emerald-200/80 text-emerald-900'
                        : item.status === 'missing'
                        ? 'bg-amber-200/80 text-amber-900'
                        : 'bg-red-200/80 text-red-900'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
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
              {isLegal ? 'Show Legal A4 Size Format' : 'Compliance Checklist Only'}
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
              <div className="space-y-2">
                <DocumentErrorBoundary onBack={onBack} backLabel="Back to Orders">
                  <DocumentRenderer
                    order={order}
                    formattedDoc={formattedDoc}
                    hideRibbon={true}
                    showEStampOverlay={activeOverlay}
                  />
                </DocumentErrorBoundary>
                {renderAiActionBar()}
              </div>
            ) : (
              <RegistrationChecklistView
                order={order}
                onUpdateOrder={onUpdateOrder || (() => {})}
                onSendNotification={onSendNotification || (() => {})}
              />
            )
          )}

          {viewSection === 'stamp_paper' && isLegalForm && (
            <div className="space-y-2">
              <DocumentErrorBoundary onBack={onBack} backLabel="Back to Orders">
                <DocumentRenderer
                  order={order}
                  formattedDoc={formattedDoc}
                  hideRibbon={true}
                  showEStampOverlay={true}
                  useSampleEStamp={true}
                />
              </DocumentErrorBoundary>
              {renderAiActionBar()}
            </div>
          )}
        </>
      )}

    </div>
  );
};
