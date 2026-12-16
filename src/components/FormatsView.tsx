/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * e-Sign Tab Component (replaces legacy Formats watcher)
 * - Top switcher: "Send e-Sign" (left) | "Status" (right)
 * - "Send e-Sign":
 *   * Lists ONLY orders that already have an attached/verified e-Stamp
 *   * Right-side circular toggle turns green on click
 *   * Bottom bar triggers real /api/send-to-esign with overlaid PDF base64 + signer details
 *   * Duplicate-send guard prevents accidental double API calls
 *   * Shows generated signing_url with one-click Copy & Open
 * - "Status": Nested 2-sub-tab switcher:
 *   * "Link" (default): Sent signing links with Copy Link + Open Link
 *   * "Status": Live e-Sign status tracking, Refresh Status (/api/esign-status), and Signed PDF download
 */

import React, { useState } from 'react';
import { Order } from '../types';
import { formatDateStandard } from '../utils/dateTime';
import {
  Search,
  User,
  Phone,
  CheckCircle2,
  Check,
  Stamp,
  Send,
  Clock,
  FileSignature,
  Loader2,
  AlertCircle,
  ExternalLink,
  Copy,
  Link2,
  RefreshCw,
  Download,
  XCircle,
  ShieldAlert
} from 'lucide-react';

interface FormatsViewProps {
  orders: Order[];
  onSelectOrderForView?: (order: Order) => void;
  onUpdateOrder?: (order: Order) => void;
}

const toSafeString = (val: any, fallback = ''): string => {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (typeof val === 'object') {
    if ('value' in val && val.value !== undefined) return toSafeString(val.value, fallback);
    if ('fullName' in val && val.fullName !== undefined) return toSafeString(val.fullName, fallback);
    if ('name' in val && val.name !== undefined) return toSafeString(val.name, fallback);
    if ('label' in val && val.label !== undefined) return toSafeString(val.label, fallback);
    try {
      return JSON.stringify(val);
    } catch {
      return fallback;
    }
  }
  return fallback;
};

function isSafeHttpUrl(val?: string | null): boolean {
  if (!val || typeof val !== 'string') return false;
  try {
    const parsed = new URL(val.trim(), typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

async function isPdfBlob(blob: Blob): Promise<boolean> {
  if (!blob || blob.size < 16) return false;
  try {
    const head = await blob.slice(0, 8).text();
    return head.startsWith('%PDF');
  } catch {
    return false;
  }
}

async function getFinalOverlaidPdfBase64(order: Order): Promise<string> {
  const existingUrl = String(order.stampData?.pdfUrl || '').trim();
  if (existingUrl && isSafeHttpUrl(existingUrl)) {
    try {
      const res = await fetch(existingUrl);
      if (res.ok) {
        const blob = await res.blob();
        if (await isPdfBlob(blob)) {
          return await blobToBase64(blob);
        }
      }
    } catch {
      // Cross-origin or stale local URL — fall back cleanly to /api/documents/render-pdf
    }
  }

  const renderRes = await fetch('/api/esign?action=render-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'render-pdf',
      orderId: order.id,
      overlay: true,
      order
    })
  });

  if (!renderRes.ok) {
    const errJson = await renderRes.json().catch(() => null);
    throw new Error(errJson?.error || `Failed to generate overlaid PDF (HTTP ${renderRes.status})`);
  }

  const pdfBlob = await renderRes.blob();
  if (!(await isPdfBlob(pdfBlob))) {
    throw new Error('Server returned an invalid PDF stream for e-Sign.');
  }
  return await blobToBase64(pdfBlob);
}

function formatClientPhoneWithCountryCode(rawPhone: string): string {
  const raw = rawPhone.trim();
  if (!raw) return '';
  if (raw.startsWith('+')) {
    const digits = raw.slice(1).replace(/\D/g, '');
    return digits.length >= 10 && digits.length <= 15 && !digits.startsWith('0') ? `+${digits}` : '';
  }
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length >= 11 && digits.length <= 15 && !digits.startsWith('0')) return `+${digits}`;
  return raw;
}

function buildSignersPayload(order: Order) {
  const p1 = order.legalData?.party1;
  const reg = order.registrationData;
  const name1 = toSafeString(p1?.fullName || reg?.applicantName || order.clientName).trim();
  const email1 = toSafeString(p1?.email || reg?.email || order.clientEmail).trim();
  const phone1 = formatClientPhoneWithCountryCode(
    toSafeString(p1?.phone || reg?.contactNumber || order.clientPhone)
  );
  const city = toSafeString(order.state || order.legalData?.state).trim().slice(0, 80);
  const purpose = toSafeString(order.formName || order.legalData?.documentTitle).trim().slice(0, 100);

  const signers: Array<{
    signer_name: string;
    signer_email?: string;
    signer_phone_number?: string;
    signer_auth_type: 'AADHAAR' | 'WHATSAPP' | 'AUTO_DSC';
    signer_city?: string;
    signer_purpose?: string;
  }> = [];

  if (name1) {
    signers.push({
      signer_name: name1,
      ...(email1 ? { signer_email: email1 } : {}),
      ...(phone1 ? { signer_phone_number: phone1 } : {}),
      signer_auth_type: 'AADHAAR',
      ...(city ? { signer_city: city } : {}),
      ...(purpose ? { signer_purpose: purpose } : {})
    });
  }

  const p2 = order.legalData?.party2;
  const name2 = toSafeString(p2?.fullName).trim();
  const email2 = toSafeString(p2?.email).trim();
  const phone2 = formatClientPhoneWithCountryCode(toSafeString(p2?.phone));
  if (
    name2 &&
    !/^(second party|none|n\/a|na|unknown|not provided)$/i.test(name2) &&
    (email2 || phone2)
  ) {
    signers.push({
      signer_name: name2,
      ...(email2 ? { signer_email: email2 } : {}),
      ...(phone2 ? { signer_phone_number: phone2 } : {}),
      signer_auth_type: 'AADHAAR',
      ...(city ? { signer_city: city } : {}),
      ...(purpose ? { signer_purpose: purpose } : {})
    });
  }

  return signers;
}

function copyTextFallback(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const FormatsView: React.FC<FormatsViewProps> = ({
  orders,
  onUpdateOrder
}) => {
  const [esignTab, setEsignTab] = useState<'send' | 'status'>('send');
  const [statusSubTab, setStatusSubTab] = useState<'link' | 'status'>('link');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendErrorDetails, setSendErrorDetails] = useState<Array<{ path?: string; message: string }>>([]);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusErrorDetails, setStatusErrorDetails] = useState<Array<{ path?: string; message: string }>>([]);
  const [refreshingOrderId, setRefreshingOrderId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<{
    orderId: string;
    formName: string;
    signingUrl: string;
    groupId?: string;
    requestId?: string;
    requests?: Array<{
      request_id: string;
      signer_name?: string;
      signing_url: string;
      status?: string;
    }>;
  } | null>(null);

  const safeOrders = Array.isArray(orders) ? orders : [];

  // Strictly show ONLY orders where an e-Stamp has already been uploaded & verified
  const stampAttachedOrders = safeOrders.filter((o) =>
    Boolean(o?.stampData?.verified)
  );

  // Tracked orders that have been sent for e-Sign or have e-Sign metadata
  const trackedEsignOrders = safeOrders.filter((o) =>
    Boolean(
      o?.esignStatus?.signingUrl ||
        o?.esignStatus?.groupId ||
        o?.esignStatus?.requestId ||
        o?.esignStatus?.status
    )
  );

  const ordersWithLinks = trackedEsignOrders.filter((o) =>
    Boolean(o?.esignStatus?.signingUrl && isSafeHttpUrl(o.esignStatus.signingUrl))
  );

  const matchesSearch = (order: Order) => {
    if (!order) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const p1 = toSafeString(
      order.legalData?.party1?.fullName || order.registrationData?.applicantName || order.clientName
    ).toLowerCase();
    const fn = toSafeString(order.formName).toLowerCase();
    const id = toSafeString(order.id).toLowerCase();
    const phone = toSafeString(order.legalData?.party1?.phone || order.clientPhone).toLowerCase();
    const signer = toSafeString(order.esignStatus?.signerName).toLowerCase();
    return p1.includes(q) || fn.includes(q) || id.includes(q) || phone.includes(q) || signer.includes(q);
  };

  const filteredSendOrders = stampAttachedOrders.filter(matchesSearch);
  const filteredLinkOrders = ordersWithLinks.filter(matchesSearch);
  const filteredStatusOrders = trackedEsignOrders.filter(matchesSearch);

  const selectedOrder = selectedOrderId
    ? stampAttachedOrders.find((o) => o.id === selectedOrderId) || null
    : null;

  const selectedEsignState = selectedOrder?.esignStatus?.status;
  const selectedAlreadySent = Boolean(
    selectedOrder &&
      (selectedEsignState === 'sent' || selectedEsignState === 'completed') &&
      selectedOrder.esignStatus?.signingUrl
  );

  const handleCopyLink = async (url: string, key: string) => {
    if (!url) return;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      copied = copyTextFallback(url);
    }
    if (copied) {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    }
  };

  const handleToggleSelect = (orderId: string) => {
    setSendError(null);
    setSendErrorDetails([]);
    setSelectedOrderId((prev) => (prev === orderId ? null : orderId));
  };

  const handleSendToEsign = async (forceResend = false) => {
    if (!selectedOrder || isSending) return;
    setIsSending(true);
    setSendError(null);
    setSendErrorDetails([]);

    try {
      const signers = buildSignersPayload(selectedOrder);
      if (signers.length === 0) {
        throw new Error('Valid First Party / Signer full name is required before sending to e-Sign.');
      }

      const pdfBase64 = await getFinalOverlaidPdfBase64(selectedOrder);
      const docName = `${toSafeString(selectedOrder.formName, 'Legal_Document')}_${selectedOrder.id}.pdf`;

      const resp = await fetch('/api/esign?action=send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          orderId: selectedOrder.id,
          documentName: docName,
          pdfBase64,
          signers,
          forceResend,
          order: selectedOrder
        })
      });
      const json = await resp.json().catch(() => null);

      if (resp.status === 409 && json?.alreadySent && json?.signing_url) {
        if (json.order && onUpdateOrder) {
          onUpdateOrder(json.order);
        }
        setSentNotice({
          orderId: selectedOrder.id,
          formName: toSafeString(selectedOrder.formName, 'Document'),
          signingUrl: String(json.signing_url),
          groupId: json.group_id,
          requestId: json.request_id,
          requests: json.order?.esignStatus?.requests
        });
        return;
      }

      if (!resp.ok || !json?.success) {
        const details = Array.isArray(json?.details) ? json.details : [];
        if (details.length > 0) {
          setSendErrorDetails(details);
        }
        const codePrefix = json?.errorCode ? `[${json.errorCode}] ` : '';
        throw new Error(`${codePrefix}${json?.error || `Failed to send document to e-Sign (HTTP ${resp.status})`}`);
      }

      if (json.order && onUpdateOrder) {
        onUpdateOrder(json.order);
      }

      setSentNotice({
        orderId: selectedOrder.id,
        formName: toSafeString(selectedOrder.formName, 'Document'),
        signingUrl: String(json.signing_url || ''),
        groupId: json.group_id,
        requestId: json.request_id,
        requests: Array.isArray(json.requests) ? json.requests : undefined
      });
    } catch (err: any) {
      setSendError(err?.message || 'Unable to send form to e-Sign. Please check server configuration.');
    } finally {
      setIsSending(false);
    }
  };

  const handleRefreshOrderStatus = async (order: Order) => {
    const reqId =
      order.esignStatus?.requestId ||
      order.esignStatus?.requests?.[0]?.request_id ||
      '';
    if (!reqId) {
      setStatusError(`Order ${order.id} does not have a signer request_id yet.`);
      return;
    }
    setRefreshingOrderId(order.id);
    setStatusError(null);
    setStatusErrorDetails([]);

    try {
      const resp = await fetch('/api/esign?action=status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'status',
          orderId: order.id,
          requestId: reqId,
          order
        })
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.success) {
        const details = Array.isArray(json?.details) ? json.details : [];
        if (details.length > 0) {
          setStatusErrorDetails(details);
        }
        const codePrefix = json?.errorCode ? `[${json.errorCode}] ` : '';
        throw new Error(`${codePrefix}${json?.error || `Failed to check status (HTTP ${resp.status})`}`);
      }
      if (json.order && onUpdateOrder) {
        onUpdateOrder(json.order);
      }
    } catch (err: any) {
      setStatusError(err?.message || 'Unable to refresh e-Sign status.');
    } finally {
      setRefreshingOrderId(null);
    }
  };

  const renderEsignStatusPill = (order: Order) => {
    const st = order.esignStatus?.status;
    if (st === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Signed / Completed</span>
        </span>
      );
    }
    if (st === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
          <XCircle className="w-3.5 h-3.5 text-red-600" />
          <span>Failed</span>
        </span>
      );
    }
    if (st === 'expired') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
          <span>Expired</span>
        </span>
      );
    }
    if (st === 'sent' || st === 'pending' || order.esignStatus?.signingUrl) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
          <Clock className="w-3.5 h-3.5 text-blue-600" />
          <span>Sent for e-Sign</span>
        </span>
      );
    }
    return null;
  };

  return (
    <div className={`space-y-4 ${selectedOrder && esignTab === 'send' ? 'pb-40' : 'pb-20'}`}>
      {/* Top 2 Switcher Tabs: Send e-Sign | Status */}
      <div className="bg-white rounded-xl border border-gray-200 p-2 shadow-xs">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setEsignTab('send')}
            className={`flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              esignTab === 'send'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-50 border border-gray-200'
            }`}
          >
            <FileSignature
              className={`w-4 h-4 shrink-0 ${esignTab === 'send' ? 'text-white' : 'text-blue-600'}`}
            />
            <span>Send e-Sign</span>
            <span
              className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded ${
                esignTab === 'send'
                  ? 'bg-blue-500/50 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {stampAttachedOrders.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setEsignTab('status')}
            className={`flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              esignTab === 'status'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-50 border border-gray-200'
            }`}
          >
            <Clock
              className={`w-4 h-4 shrink-0 ${esignTab === 'status' ? 'text-white' : 'text-blue-600'}`}
            />
            <span>Status</span>
            <span
              className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded ${
                esignTab === 'status'
                  ? 'bg-blue-500/50 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {trackedEsignOrders.length}
            </span>
          </button>
        </div>
      </div>

      {/* Nested 2-Sub-Tab Switcher directly below top tabs when inside Status */}
      {esignTab === 'status' && (
        <div className="bg-white rounded-xl border border-gray-200 p-2 shadow-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStatusSubTab('link')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusSubTab === 'link'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-gray-200'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span>Link</span>
              <span
                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                  statusSubTab === 'link'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-slate-700 border border-gray-200'
                }`}
              >
                {ordersWithLinks.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusSubTab('status')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusSubTab === 'status'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-gray-200'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>Status</span>
              <span
                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                  statusSubTab === 'status'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-slate-700 border border-gray-200'
                }`}
              >
                {trackedEsignOrders.length}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Search Bar shared cleanly */}
      <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[240px] relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search forms by Name, Form Name, Phone, or Order ID..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white placeholder-slate-400"
          />
        </div>

        <div className="text-xs font-bold text-slate-600 bg-slate-50 border border-slate-200 px-3 py-2 rounded-lg">
          {esignTab === 'send' ? (
            <>
              Ready for e-Sign: <span className="text-emerald-600">{stampAttachedOrders.length}</span>
            </>
          ) : statusSubTab === 'link' ? (
            <>
              Active Links: <span className="text-blue-600">{ordersWithLinks.length}</span>
            </>
          ) : (
            <>
              Tracked Requests: <span className="text-blue-600">{trackedEsignOrders.length}</span>
            </>
          )}
        </div>
      </div>

      {/* ================= TAB 1: SEND E-SIGN ================= */}
      {esignTab === 'send' && (
        <>
          {sendError && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-800 space-y-2">
              <div className="flex items-start gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span className="break-words">{sendError}</span>
              </div>
              {sendErrorDetails.length > 0 && (
                <ul className="pl-6 space-y-1 text-[11px] font-medium text-red-900 list-disc">
                  {sendErrorDetails.map((d, idx) => (
                    <li key={idx} className="break-words">
                      {d.path && (
                        <code className="font-mono bg-red-100/90 text-red-900 px-1.5 py-0.5 rounded mr-1.5">
                          {d.path}
                        </code>
                      )}
                      <span>{d.message}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {sentNotice && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3 text-xs text-emerald-950 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <span className="font-bold">{sentNotice.orderId}</span> — e-Sign link ready for{' '}
                    <span className="font-semibold">{sentNotice.formName}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEsignTab('status');
                    setStatusSubTab('link');
                  }}
                  className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer shrink-0"
                >
                  Open in Status → Link
                </button>
              </div>

              {sentNotice.signingUrl && (
                <div className="flex flex-wrap items-center gap-2 bg-white border border-emerald-200 rounded-lg p-2">
                  <input
                    type="text"
                    readOnly
                    value={sentNotice.signingUrl}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="flex-1 min-w-[200px] text-[11px] font-mono text-slate-800 bg-transparent focus:outline-none px-1"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyLink(sentNotice.signingUrl, `notice-${sentNotice.orderId}`)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] transition-colors cursor-pointer shrink-0"
                  >
                    {copiedKey === `notice-${sentNotice.orderId}` ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                  {isSafeHttpUrl(sentNotice.signingUrl) && (
                    <a
                      href={sentNotice.signingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] transition-colors shrink-0"
                    >
                      <span>Open Link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}

              {Array.isArray(sentNotice.requests) && sentNotice.requests.length > 1 && (
                <div className="space-y-1.5 pt-1 border-t border-emerald-200/70">
                  <div className="text-[11px] font-bold text-emerald-900">Additional Signer Links:</div>
                  {sentNotice.requests.slice(1).map((r, idx) =>
                    isSafeHttpUrl(r.signing_url) ? (
                      <div key={r.request_id || idx} className="flex flex-wrap items-center gap-2 bg-white border border-emerald-100 rounded-lg px-2.5 py-1.5">
                        <span className="text-[11px] font-semibold text-slate-800">
                          {r.signer_name || `Signer ${idx + 2}`}
                        </span>
                        <input
                          type="text"
                          readOnly
                          value={r.signing_url}
                          onClick={(e) => (e.target as HTMLInputElement).select()}
                          className="flex-1 min-w-[160px] text-[11px] font-mono text-slate-700 bg-transparent focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleCopyLink(r.signing_url, `notice-req-${r.request_id || idx}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {copiedKey === `notice-req-${r.request_id || idx}` ? 'Copied!' : 'Copy'}
                        </button>
                      </div>
                    ) : null
                  )}
                </div>
              )}
            </div>
          )}

          {/* List of ONLY e-Stamp Attached Orders */}
          <div className="space-y-3.5">
            {stampAttachedOrders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-amber-300 p-12 text-center max-w-lg mx-auto my-6 space-y-3">
                <div className="w-14 h-14 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center mx-auto">
                  <Stamp className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  No e-Stamp Attached Forms Yet
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Only orders with an attached e-Stamp paper appear here. Upload and attach an e-Stamp paper in the Upload tab first.
                </p>
              </div>
            ) : filteredSendOrders.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-slate-500 text-xs font-medium">
                No e-Stamp attached forms match your search criteria.
              </div>
            ) : (
              filteredSendOrders.map((order) => {
                const dateStd = formatDateStandard(order.createdAt);
                const party1Name = toSafeString(
                  order.legalData?.party1?.fullName || order.registrationData?.applicantName || order.clientName,
                  'First Party'
                );
                const contactPhone = toSafeString(order.legalData?.party1?.phone || order.clientPhone, '—');
                const cardFormName = toSafeString(order.formName, 'Legal Document');
                const cardOrderId = toSafeString(order.id);
                const cardStampDuty = Number(order.stampDutyValue ?? 0) || 0;
                const isSelected = selectedOrderId === cardOrderId;

                return (
                  <div
                    key={cardOrderId}
                    onClick={() => handleToggleSelect(cardOrderId)}
                    className={`bg-white rounded-xl border p-4 sm:p-5 shadow-xs transition-all cursor-pointer ${
                      isSelected
                        ? 'border-emerald-500 ring-2 ring-emerald-100 bg-emerald-50/15 shadow-md'
                        : 'border-gray-200 hover:border-blue-300 hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      {/* Left Details */}
                      <div className="space-y-1 flex-1 min-w-0">
                        <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight uppercase leading-snug">
                          {cardFormName}
                        </h2>

                        <div className="font-mono text-xs font-bold text-blue-600 tracking-wide">
                          {cardOrderId}
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-slate-800 pt-0.5">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-slate-500">First Party:</span>
                          <strong className="text-slate-900">{party1Name}</strong>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-slate-800">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-slate-500">Contact:</span>
                          <span className="font-mono font-medium text-slate-900">{contactPhone}</span>
                        </div>

                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>e-Stamp Attached: {order.stampData?.uin}</span>
                          </div>
                          {renderEsignStatusPill(order)}
                        </div>
                      </div>

                      {/* Right Column: Stamp Price, Date + Selection Circle */}
                      <div className="flex items-center gap-3 sm:gap-4 shrink-0">
                        <div className="text-right">
                          <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">
                            Stamp Paper Price
                          </span>
                          <div className="text-base sm:text-lg font-black font-mono text-blue-600 leading-tight">
                            ₹ {cardStampDuty}
                          </div>
                          <span className="text-[11px] text-slate-500 font-medium block mt-0.5">
                            Date: {dateStd}
                          </span>
                        </div>

                        {/* Interactive Selection Circle (turns Green when clicked) */}
                        <button
                          type="button"
                          aria-label={isSelected ? `Deselect ${cardOrderId}` : `Select ${cardOrderId}`}
                          aria-pressed={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleSelect(cardOrderId);
                          }}
                          className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm scale-105'
                              : 'bg-white border-slate-300 hover:border-emerald-500 text-transparent'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* ================= TAB 2: STATUS -> LINK / STATUS ================= */}
      {esignTab === 'status' && (
        <>
          {statusError && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-800 space-y-2">
              <div className="flex items-start gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span className="break-words">{statusError}</span>
              </div>
              {statusErrorDetails.length > 0 && (
                <ul className="pl-6 space-y-1 text-[11px] font-medium text-red-900 list-disc">
                  {statusErrorDetails.map((d, idx) => (
                    <li key={idx} className="break-words">
                      {d.path && (
                        <code className="font-mono bg-red-100/90 text-red-900 px-1.5 py-0.5 rounded mr-1.5">
                          {d.path}
                        </code>
                      )}
                      <span>{d.message}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {statusSubTab === 'link' ? (
            <div className="space-y-3.5">
              {ordersWithLinks.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center max-w-lg mx-auto my-6 space-y-3">
                  <div className="w-14 h-14 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                    <Link2 className="w-7 h-7" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">No e-Sign Links Yet</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Select an e-Stamp attached form in the Send e-Sign tab and click Send to e-Sign to generate a customer signing link.
                  </p>
                </div>
              ) : filteredLinkOrders.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-slate-500 text-xs font-medium">
                  No e-Sign links match your search criteria.
                </div>
              ) : (
                filteredLinkOrders.map((order) => {
                  const signingUrl = String(order.esignStatus?.signingUrl || '');
                  const partyName = toSafeString(
                    order.esignStatus?.signerName ||
                      order.legalData?.party1?.fullName ||
                      order.registrationData?.applicantName ||
                      order.clientName,
                    'Signer'
                  );
                  const phone = toSafeString(
                    order.esignStatus?.signerPhone || order.legalData?.party1?.phone || order.clientPhone,
                    '—'
                  );
                  const sentDate = formatDateStandard(order.esignStatus?.sentAt || order.updatedAt || order.createdAt);
                  const reqList = Array.isArray(order.esignStatus?.requests) ? order.esignStatus!.requests! : [];

                  return (
                    <div
                      key={`link-${order.id}`}
                      className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm sm:text-base font-black text-slate-900 uppercase">
                              {toSafeString(order.formName, 'Legal Document')}
                            </h3>
                            {renderEsignStatusPill(order)}
                          </div>
                          <div className="font-mono text-xs font-bold text-blue-600">{order.id}</div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 pt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <User className="w-3.5 h-3.5 text-slate-400" />
                              <strong className="text-slate-900">{partyName}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              {phone}
                            </span>
                            <span className="text-slate-500">Sent: {sentDate}</span>
                          </div>
                        </div>
                      </div>

                      {/* Primary Signing URL box with Copy + Open */}
                      <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <input
                          type="text"
                          readOnly
                          value={signingUrl}
                          onClick={(e) => (e.target as HTMLInputElement).select()}
                          className="flex-1 min-w-[200px] text-xs font-mono text-slate-800 bg-transparent focus:outline-none px-1"
                        />
                        <button
                          type="button"
                          onClick={() => handleCopyLink(signingUrl, `card-${order.id}`)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer shrink-0"
                        >
                          {copiedKey === `card-${order.id}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>
                        {isSafeHttpUrl(signingUrl) && (
                          <a
                            href={signingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors shrink-0"
                          >
                            <span>Open Link</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>

                      {/* Additional signer links if multi-signer */}
                      {reqList.length > 1 && (
                        <div className="space-y-1.5 pt-1">
                          {reqList.slice(1).map((r, idx) =>
                            isSafeHttpUrl(r.signing_url) ? (
                              <div
                                key={r.request_id || idx}
                                className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                              >
                                <span className="font-semibold text-slate-700">
                                  {r.signer_name || `Signer ${idx + 2}`}:
                                </span>
                                <input
                                  type="text"
                                  readOnly
                                  value={r.signing_url}
                                  onClick={(e) => (e.target as HTMLInputElement).select()}
                                  className="flex-1 min-w-[160px] text-[11px] font-mono text-slate-700 bg-transparent focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleCopyLink(String(r.signing_url || ''), `card-${order.id}-${r.request_id || idx}`)}
                                  className="px-2.5 py-1 rounded bg-slate-900 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  {copiedKey === `card-${order.id}-${r.request_id || idx}` ? 'Copied!' : 'Copy'}
                                </button>
                              </div>
                            ) : null
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {trackedEsignOrders.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center max-w-lg mx-auto my-6 space-y-3">
                  <div className="w-14 h-14 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                    <Clock className="w-7 h-7" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">No e-Sign Requests Yet</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Once you send an e-Stamp attached form for e-Sign, live signing status, webhook updates, and signed PDF downloads will appear here.
                  </p>
                </div>
              ) : filteredStatusOrders.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-slate-500 text-xs font-medium">
                  No e-Sign status entries match your search criteria.
                </div>
              ) : (
                filteredStatusOrders.map((order) => {
                  const es = order.esignStatus;
                  const isRefreshingThis = refreshingOrderId === order.id;
                  const partyName = toSafeString(
                    es?.signerName ||
                      order.legalData?.party1?.fullName ||
                      order.registrationData?.applicantName ||
                      order.clientName,
                    'Signer'
                  );
                  const phone = toSafeString(
                    es?.signerPhone || order.legalData?.party1?.phone || order.clientPhone,
                    '—'
                  );
                  const sentAtLabel = formatDateStandard(es?.sentAt || es?.initiatedAt || order.updatedAt);
                  const completedAtLabel = es?.completedAt ? formatDateStandard(es.completedAt) : null;
                  const hasRequestId = Boolean(es?.requestId || es?.requests?.[0]?.request_id);
                  const signedPdfUrl = isSafeHttpUrl(es?.signedPdfUrl) ? String(es?.signedPdfUrl) : '';

                  return (
                    <div
                      key={`status-${order.id}`}
                      className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm sm:text-base font-black text-slate-900 uppercase">
                              {toSafeString(order.formName, 'Legal Document')}
                            </h3>
                            {renderEsignStatusPill(order)}
                          </div>

                          <div className="font-mono text-xs font-bold text-blue-600">{order.id}</div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 pt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <User className="w-3.5 h-3.5 text-slate-400" />
                              <strong className="text-slate-900">{partyName}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              {phone}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-0.5">
                            <span>Sent: {sentAtLabel}</span>
                            {completedAtLabel && (
                              <span className="text-emerald-700 font-semibold">Signed: {completedAtLabel}</span>
                            )}
                            {es?.requestId && (
                              <span className="font-mono">Req: {es.requestId}</span>
                            )}
                          </div>

                          {es?.failureReason && (
                            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 mt-1">
                              {es.failureReason}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {hasRequestId && (
                            <button
                              type="button"
                              onClick={() => handleRefreshOrderStatus(order)}
                              disabled={isRefreshingThis}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-gray-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingThis ? 'animate-spin' : ''}`} />
                              <span>{isRefreshingThis ? 'Checking...' : 'Refresh Status'}</span>
                            </button>
                          )}

                          {signedPdfUrl && (
                            <a
                              href={signedPdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download Signed PDF</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}

      {/* Bottom Action Bar when a card's circle is selected (green) */}
      {esignTab === 'send' && selectedOrder && (
        <div className="fixed bottom-16 sm:bottom-18 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-gray-200 px-4 py-3 shadow-lg">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-900 truncate">
                {toSafeString(selectedOrder.formName, 'Selected Form')}
              </div>
              <div className="text-[11px] font-mono text-emerald-700 font-semibold truncate">
                {selectedOrder.id} • Signer:{' '}
                {toSafeString(
                  selectedOrder.legalData?.party1?.fullName ||
                    selectedOrder.registrationData?.applicantName ||
                    selectedOrder.clientName,
                  'First Party'
                )}
              </div>
            </div>

            {selectedAlreadySent ? (
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1.5 rounded-lg">
                  {selectedEsignState === 'completed'
                    ? 'Already Signed'
                    : 'e-Sign Link Already Sent'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEsignTab('status');
                    setStatusSubTab('link');
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  View Signing Link
                </button>
                {selectedEsignState !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => handleSendToEsign(true)}
                    disabled={isSending}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isSending ? 'Sending...' : 'Re-Send New Link'}
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleSendToEsign(false)}
                disabled={isSending}
                className="w-full sm:w-auto sm:min-w-[260px] flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-md transition-all active:scale-98 cursor-pointer disabled:opacity-70"
              >
                {isSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending PDF to e-Sign...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Send to e-Sign</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
