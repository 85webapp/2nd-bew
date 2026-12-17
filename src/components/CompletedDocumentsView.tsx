/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Completed Documents View
 * Houses all orders/documents that have completed real Aadhaar e-Sign verification
 * (via esign.completed webhook or esign-status-v1) with reliable Download Signed PDF support.
 */

import React, { useMemo, useState } from 'react';
import { Order } from '../types';
import { formatDateStandard } from '../utils/dateTime';
import { downloadPdfSafely } from '../utils/pdfDownload';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck2,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  User,
  Users,
  AlertCircle,
  Eye
} from 'lucide-react';

interface CompletedDocumentsViewProps {
  orders: Order[];
  title?: string;
  subtitle?: string;
  backLabel?: string;
  onBack: () => void;
  onUpdateOrder?: (order: Order) => void;
  onSelectOrderForView?: (order: Order) => void;
}

function isPlaceholderSandboxUrl(val?: string | null): boolean {
  if (!val || typeof val !== 'string') return false;
  try {
    const host = new URL(val.trim()).hostname.toLowerCase();
    return (
      host === 'example.com' ||
      host.endsWith('.example.com') ||
      host === 'example.org' ||
      host.endsWith('.example.org') ||
      host === 'example.net' ||
      host.endsWith('.example.net')
    );
  } catch {
    return false;
  }
}

export function isOrderCompletedEsign(order?: Order | null): boolean {
  if (!order?.esignStatus) return false;
  const es = order.esignStatus;
  if (
    es.isSandbox ||
    isPlaceholderSandboxUrl(es.signingUrl) ||
    isPlaceholderSandboxUrl(es.signedPdfUrl)
  ) {
    return false;
  }
  const st = String(es.status || '').toLowerCase();
  const isCompletedStatus = st === 'completed' || st === 'signed';
  if (!isCompletedStatus) return false;

  // For multi-signer requests, ensure all signers are completed if tracked
  if (Array.isArray(es.requests) && es.requests.length > 1) {
    const allReqDone = es.requests.every((r) => {
      const rs = String(r?.status || '').toLowerCase();
      return /completed|signed|verified|^success$/.test(rs) || Boolean(r?.signed_document_url && !isPlaceholderSandboxUrl(r.signed_document_url));
    });
    return allReqDone;
  }

  return true;
}

export const CompletedDocumentsView: React.FC<CompletedDocumentsViewProps> = ({
  orders,
  title = 'Complete Document',
  subtitle = 'e-Signed & completed legal PDFs ready for permanent download',
  backLabel = 'Back',
  onBack,
  onUpdateOrder,
  onSelectOrderForView
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(null);
  const [refreshingOrderId, setRefreshingOrderId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const completedOrders = useMemo(
    () => (Array.isArray(orders) ? orders : []).filter(isOrderCompletedEsign),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return completedOrders;
    return completedOrders.filter((o) => {
      const p1 = String(o.esignStatus?.signerName || o.legalData?.party1?.fullName || o.clientName || '').toLowerCase();
      const fn = String(o.formName || '').toLowerCase();
      const id = String(o.id || '').toLowerCase();
      const uin = String(o.stampData?.uin || '').toLowerCase();
      const reqId = String(o.esignStatus?.requestId || '').toLowerCase();
      return p1.includes(q) || fn.includes(q) || id.includes(q) || uin.includes(q) || reqId.includes(q);
    });
  }, [completedOrders, searchQuery]);

  const handleDownloadSignedPdf = async (order: Order) => {
    setActionError(null);
    setDownloadingOrderId(order.id);
    const safeName = String(order.formName || 'Signed_Document')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 50);
    const filename = `Signed_${safeName}_${order.id}.pdf`;
    const getUrl = `/api/esign?action=download-signed&orderId=${encodeURIComponent(order.id)}&disposition=attachment`;

    await downloadPdfSafely({
      url: '/api/esign?action=download-signed',
      method: 'POST',
      body: {
        action: 'download-signed',
        orderId: order.id,
        requestId: order.esignStatus?.requestId,
        order
      },
      attachmentFallbackUrl: getUrl,
      filename,
      onError: (msg) => setActionError(msg)
    });

    setDownloadingOrderId(null);
  };

  const handleRefreshSignedStatus = async (order: Order) => {
    const reqId = order.esignStatus?.requestId || order.esignStatus?.requests?.[0]?.request_id || '';
    if (!reqId) {
      setActionError(`Order ${order.id} does not have a signer request_id.`);
      return;
    }
    setActionError(null);
    setRefreshingOrderId(order.id);
    try {
      const resp = await fetch('/api/esign?action=status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'status', orderId: order.id, requestId: reqId, order })
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.success) {
        throw new Error(json?.error || `Failed to refresh signed document (HTTP ${resp.status})`);
      }
      if (json.order && onUpdateOrder) {
        onUpdateOrder(json.order);
      }
    } catch (err: any) {
      setActionError(err?.message || 'Unable to refresh signed document status.');
    } finally {
      setRefreshingOrderId(null);
    }
  };

  return (
    <div className="space-y-5 pb-20 max-w-5xl mx-auto">
      {/* Top Header */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel}</span>
          </button>

          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              {title}
            </h1>
            <p className="text-xs text-slate-500 truncate">{subtitle}</p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>{completedOrders.length} Completed</span>
        </span>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search completed documents by ID, client name, form name, or UIN..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 shadow-2xs"
        />
      </div>

      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3.5 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0 break-words font-medium">{actionError}</div>
        </div>
      )}

      {completedOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center max-w-lg mx-auto space-y-3">
          <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <FileCheck2 className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No Completed Documents Yet</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Once a customer completes live Aadhaar e-Sign (via webhook or Status refresh), the signed PDF is archived and listed here for instant download.
          </p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-slate-500 text-xs font-medium">
          No completed documents match your search query.
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredOrders.map((order) => {
            const es = order.esignStatus;
            const party1Name =
              es?.signerName ||
              order.legalData?.party1?.fullName ||
              order.registrationData?.applicantName ||
              order.clientName ||
              'Signer';
            const phone = es?.signerPhone || order.legalData?.party1?.phone || order.clientPhone || '—';
            const completedDate = formatDateStandard(es?.completedAt || es?.lastCheckedAt || order.updatedAt);
            const signersList = Array.isArray(es?.requests) ? es!.requests! : [];
            const isDownloading = downloadingOrderId === order.id;
            const isRefreshing = refreshingOrderId === order.id;

            return (
              <div
                key={`completed-${order.id}`}
                className="bg-white rounded-xl border border-emerald-200 p-4 sm:p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-base font-black text-slate-900 uppercase">
                        {order.formName || 'Legal Document'}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Signed / Completed</span>
                      </span>
                      {es?.signedPdfArchivedAt && (
                        <span className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                          Archived Copy Ready
                        </span>
                      )}
                    </div>

                    <div className="font-mono text-xs font-bold text-blue-600">{order.id}</div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        <strong className="text-slate-900">{party1Name}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        {phone}
                      </span>
                      {order.stampData?.uin && (
                        <span className="font-mono text-[11px] text-emerald-700 font-semibold">
                          e-Stamp: {order.stampData.uin}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span>Completed: {completedDate}</span>
                      {es?.requestId && <span className="font-mono">Req: {es.requestId}</span>}
                      {es?.groupId && <span className="font-mono">Group: {es.groupId}</span>}
                    </div>

                    {signersList.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <span>Signers ({signersList.length}):</span>
                        </span>
                        {signersList.map((r, idx) => (
                          <span
                            key={r.request_id || idx}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200"
                          >
                            {r.signer_name || `Signer ${idx + 1}`} ✓
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onSelectOrderForView && (
                      <button
                        type="button"
                        onClick={() => onSelectOrderForView(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    )}

                    {(es?.requestId || signersList[0]?.request_id) && (
                      <button
                        type="button"
                        onClick={() => handleRefreshSignedStatus(order)}
                        disabled={isRefreshing}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-gray-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                        <span>{isRefreshing ? 'Syncing...' : 'Sync PDF'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDownloadSignedPdf(order)}
                      disabled={isDownloading}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-60"
                    >
                      {isDownloading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Downloading...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Signed PDF</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
