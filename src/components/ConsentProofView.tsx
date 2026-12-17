/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Consent Proof Audit & Search View (Settings -> Proof)
 * Displays append-only consent proof logs stored in Neon PostgreSQL (PROOF_DATABASE_URL),
 * supports searching by unique ID (cot_har_<N>, consentId, documentId) or customer name,
 * full detail inspection, and single-click PDF download.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ConsentProofRecord } from '../types';
import { formatDateStandard, formatTime12Hour } from '../utils/dateTime';
import {
  fetchConsentProofs,
  downloadConsentProofPdfFile
} from '../utils/consentProofClient';
import {
  Search,
  RefreshCw,
  ArrowLeft,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  User,
  FileCheck2,
  ShieldCheck,
  Globe,
  Monitor,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Inbox,
  X,
  AlertCircle
} from 'lucide-react';

interface ConsentProofViewProps {
  selectedProof?: ConsentProofRecord | null;
  onSelectProof?: (proof: ConsentProofRecord | null) => void;
}

export const ConsentProofView: React.FC<ConsentProofViewProps> = ({
  selectedProof: controlledSelectedProof,
  onSelectProof
}) => {
  const [proofs, setProofs] = useState<ConsentProofRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [internalSelectedProof, setInternalSelectedProof] = useState<ConsentProofRecord | null>(null);
  const selectedProof =
    controlledSelectedProof !== undefined ? controlledSelectedProof : internalSelectedProof;
  const setSelectedProof = (proof: ConsentProofRecord | null) => {
    if (onSelectProof) {
      onSelectProof(proof);
    } else {
      setInternalSelectedProof(proof);
    }
  };
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState<boolean>(false);

  const loadProofs = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchConsentProofs();
      setProofs(res.proofs);
      setConfigured(res.configured);
      if (res.error) {
        setError(res.error);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load consent proof logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProofs();
  }, []);

  const filteredProofs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return proofs;
    return proofs.filter((p) => {
      return (
        (p.customerName || '').toLowerCase().includes(q) ||
        (p.draftReferenceId || '').toLowerCase().includes(q) ||
        (p.consentId || '').toLowerCase().includes(q) ||
        (p.documentId || '').toLowerCase().includes(q) ||
        (p.orderId || '').toLowerCase().includes(q) ||
        (p.documentType || '').toLowerCase().includes(q)
      );
    });
  }, [proofs, searchQuery]);

  const handleDownloadPdf = async (proof: ConsentProofRecord) => {
    setIsDownloadingPdf(true);
    setPdfError(null);
    try {
      await downloadConsentProofPdfFile(proof);
    } catch (err: any) {
      setPdfError(err?.message || 'Failed to generate consent proof PDF.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // ================= DETAIL VIEW FOR SELECTED PROOF =================
  if (selectedProof) {
    const primaryTs =
      selectedProof.serverTimestampUTC ||
      selectedProof.receivedTimestampUTC ||
      selectedProof.createdAt ||
      selectedProof.clientTimestamp;
    const displayDate = formatDateStandard(primaryTs) || '—';
    const displayTime = formatTime12Hour(primaryTs) || '—';

    const checkboxItems = [
      { key: 'checkbox1', label: 'Checkbox 1', checked: selectedProof.checkboxes?.checkbox1, desc: selectedProof.checkboxes?.labels?.checkbox1 },
      { key: 'checkbox2', label: 'Checkbox 2', checked: selectedProof.checkboxes?.checkbox2, desc: selectedProof.checkboxes?.labels?.checkbox2 },
      { key: 'checkbox3', label: 'Checkbox 3', checked: selectedProof.checkboxes?.checkbox3, desc: selectedProof.checkboxes?.labels?.checkbox3 },
      { key: 'checkbox4', label: 'Checkbox 4', checked: selectedProof.checkboxes?.checkbox4, desc: selectedProof.checkboxes?.labels?.checkbox4 },
      { key: 'checkbox5', label: 'Checkbox 5', checked: selectedProof.checkboxes?.checkbox5, desc: selectedProof.checkboxes?.labels?.checkbox5 },
      { key: 'allAccepted', label: 'All Accepted', checked: selectedProof.checkboxes?.allAccepted, desc: 'Combined acceptance across all 5 consent declarations' }
    ];

    return (
      <div className="space-y-4">
        {/* Top Action Bar */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => {
              setSelectedProof(null);
              setPdfError(null);
              setShowRawJson(false);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700 hover:text-blue-600 bg-white border border-gray-200 shadow-2xs transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Proof List</span>
          </button>

          <button
            onClick={() => handleDownloadPdf(selectedProof)}
            disabled={isDownloadingPdf}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{isDownloadingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>
        </div>

        {pdfError && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{pdfError}</span>
          </div>
        )}

        {/* Summary Banner */}
        <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-300">
                Immutable Consent Proof Record
              </span>
            </div>
            <h4 className="text-base font-black text-white">
              {selectedProof.customerName || 'Client'}
            </h4>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 font-mono">
              {selectedProof.draftReferenceId && (
                <span>Draft Ref: <strong className="text-white">{selectedProof.draftReferenceId}</strong></span>
              )}
              <span>Consent ID: <strong className="text-white">{selectedProof.consentId}</strong></span>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs text-slate-300 space-y-0.5 shrink-0">
            <div className="font-bold text-white">{displayDate}</div>
            <div className="font-mono text-emerald-300">{displayTime}</div>
            <div className="text-[10px] text-slate-400">
              Notice {selectedProof.noticeVersion || 'v1.0'} • {selectedProof.actionEvent || 'I Agree & Submit'}
            </div>
          </div>
        </div>

        {/* 1. Reference & Notice Metadata */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-gray-100 pb-2">
            1. Identifiers & Notice Details
          </h5>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Customer Name</span>
              <span className="font-bold text-slate-900">{selectedProof.customerName || '—'}</span>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Consent ID</span>
              <span className="font-mono font-bold text-blue-700 break-all">{selectedProof.consentId || '—'}</span>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Draft Reference ID</span>
              <span className="font-mono font-bold text-slate-900 break-all">{selectedProof.draftReferenceId || '—'}</span>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Document ID</span>
              <span className="font-mono font-semibold text-slate-900 break-all">{selectedProof.documentId || '—'}</span>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Document Type</span>
              <span className="font-semibold text-slate-900">{selectedProof.documentType || '—'}</span>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Notice Version & Action Event</span>
              <span className="font-semibold text-slate-900">
                {selectedProof.noticeVersion || 'v1.0'} — {selectedProof.actionEvent || 'I Agree & Submit'}
              </span>
            </div>
          </div>
        </div>

        {/* 2. Consent Checkboxes */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-gray-100 pb-2">
            2. Consent Checkboxes Recorded
          </h5>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {checkboxItems.map((item) => (
              <div
                key={item.key}
                className={`p-3 rounded-lg border flex items-start gap-2.5 text-xs ${
                  item.checked
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                    : 'bg-red-50/60 border-red-200 text-red-950'
                }`}
              >
                {item.checked ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{item.label}</span>
                    <span
                      className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                        item.checked ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {item.checked ? 'Accepted' : 'Not Accepted'}
                    </span>
                  </div>
                  {item.desc && (
                    <p className="text-[11px] text-slate-600 mt-1 leading-snug">{item.desc}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Chronological Timestamps */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-gray-100 pb-2">
            3. Timestamps (Client, UTC & IST)
          </h5>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Client Timestamp</span>
              <span className="font-mono text-slate-900 break-all">{selectedProof.clientTimestamp || '—'}</span>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Server Timestamp (UTC)</span>
              <span className="font-mono text-slate-900 break-all">{selectedProof.serverTimestampUTC || '—'}</span>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Server Timestamp (IST)</span>
              <span className="font-mono text-slate-900 break-all">{selectedProof.serverTimestampIST || '—'}</span>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Website B Receive Timestamp (IST)</span>
              <span className="font-mono text-slate-900 break-all">{selectedProof.receivedTimestampIST || selectedProof.receivedTimestampUTC || '—'}</span>
            </div>
          </div>
        </div>

        {/* 4. Network & Browser Environment */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-gray-100 pb-2">
            4. Client Network & Device Fingerprint
          </h5>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-start gap-2 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <Globe className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">IP Address</span>
                <span className="font-mono font-semibold text-slate-900 break-all">{selectedProof.ipAddress || '—'}</span>
              </div>
            </div>
            <div className="flex items-start gap-2 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <Monitor className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">User Agent</span>
                <span className="font-mono text-[11px] text-slate-700 break-all">{selectedProof.userAgent || '—'}</span>
              </div>
            </div>
            {selectedProof.recordHash && (
              <div className="flex items-start gap-2 bg-emerald-50/60 rounded-lg p-2.5 border border-emerald-200">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 block">Verification SHA-256 Record Hash</span>
                  <span className="font-mono text-[11px] text-emerald-950 break-all">{selectedProof.recordHash}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 5. Additional Proof & Checkbox Fields (if sent in Part 2) */}
        {(() => {
          const coreProofKeys = new Set([
            'id', 'consentId', 'consent_id', 'draftReferenceId', 'draft_reference_id',
            'documentId', 'document_id', 'documentType', 'document_type', 'orderId',
            'customerName', 'customer_name', 'clientName', 'checkboxes', 'checkboxLabels', 'labels',
            'checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5', 'allAccepted',
            'noticeVersion', 'notice_version', 'actionEvent', 'action_event',
            'clientTimestamp', 'client_timestamp', 'serverTimestampUTC', 'server_timestamp_utc',
            'serverTimestampIST', 'server_timestamp_ist', 'receivedTimestampUTC', 'receivedTimestampIST',
            'userAgent', 'user_agent', 'ipAddress', 'ip_address'
          ]);
          const extraEntries = Object.entries(selectedProof.rawProof || {}).filter(
            ([k, v]) => !coreProofKeys.has(k) && v !== undefined && v !== null && v !== ''
          );
          if (extraEntries.length === 0) return null;
          return (
            <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
              <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-gray-100 pb-2">
                5. Additional Consent & Checkbox Fields
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {extraEntries.map(([k, v]) => (
                  <div key={k} className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">{k}</span>
                    <span className="font-mono text-slate-900 break-all">
                      {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* 6. Collapsible Raw Proof JSON */}
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <button
            onClick={() => setShowRawJson((prev) => !prev)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span>Raw Stored Proof Payload (JSON)</span>
            {showRawJson ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRawJson && (
            <pre className="p-4 bg-slate-900 text-slate-200 text-[11px] font-mono overflow-x-auto max-h-64 border-t border-gray-200">
              {JSON.stringify(selectedProof.rawProof || selectedProof, null, 2)}
            </pre>
          )}
        </div>
      </div>
    );
  }

  // ================= LIST & SEARCH VIEW =================
  return (
    <div className="space-y-4">
      {/* Header Description */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
        <div>
          <h3 className="text-sm font-black text-slate-900 uppercase flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-blue-600" />
            <span>Consent Proof Audit Logs</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Append-only consent proof records stored separately from order & agreement records.
          </p>
        </div>

        <span className="text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
          {filteredProofs.length} {filteredProofs.length === 1 ? 'Record' : 'Records'}
        </span>
      </div>

      {/* Top Search Bar + Refresh */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Draft Ref (cot_har_...), Consent ID, Document ID, or Customer Name..."
            className="w-full pl-9 pr-8 py-2 rounded-xl border border-gray-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          onClick={loadProofs}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
          title="Refresh consent proofs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {!configured && !loading && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
          Consent proof storage is not active on the server yet.
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Proof Entries List */}
      {loading && proofs.length === 0 ? (
        <div className="bg-slate-50 border border-gray-200 rounded-xl p-8 text-center text-xs text-slate-500">
          Loading consent proof logs...
        </div>
      ) : filteredProofs.length === 0 ? (
        <div className="bg-slate-50 border border-dashed border-gray-300 rounded-xl p-8 text-center space-y-2">
          <Inbox className="w-8 h-8 text-slate-400 mx-auto" />
          <h4 className="text-xs font-bold text-slate-700">
            {searchQuery ? 'No Matching Consent Proofs Found' : 'No Consent Proofs Recorded Yet'}
          </h4>
          <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
            {searchQuery
              ? `No proof records matched "${searchQuery}". Try another Draft Reference ID (e.g. cot_har_1), Consent ID, or Customer Name.`
              : 'When Website A submits an encrypted order containing consent checkboxes and consentProof, the separated proof record will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredProofs.map((proof) => {
            const primaryTs =
              proof.serverTimestampUTC ||
              proof.receivedTimestampUTC ||
              proof.createdAt ||
              proof.clientTimestamp;
            const dateStr = formatDateStandard(primaryTs) || '—';
            const timeStr = formatTime12Hour(primaryTs) || '—';

            return (
              <div
                key={proof.id || `${proof.consentId}-${proof.serverTimestampUTC}`}
                onClick={() => setSelectedProof(proof)}
                className="group bg-white rounded-xl border border-gray-200 hover:border-blue-400 p-3.5 sm:p-4 shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="text-sm font-black text-slate-900 truncate">
                      {proof.customerName || 'Client'}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        proof.checkboxes?.allAccepted
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {proof.checkboxes?.allAccepted ? 'All 5 Accepted' : 'Partial Consent'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-600">
                    {proof.draftReferenceId && (
                      <span className="bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded font-bold">
                        {proof.draftReferenceId}
                      </span>
                    )}
                    <span className="text-blue-600 font-semibold">{proof.consentId}</span>
                    {proof.documentType && (
                      <span className="font-sans text-slate-500">• {proof.documentType}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-2 sm:pt-0 border-gray-100 shrink-0">
                  <div className="text-left sm:text-right space-y-0.5">
                    <div className="flex items-center sm:justify-end gap-1 text-xs font-bold text-slate-800">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      <span>{dateStr}</span>
                    </div>
                    <div className="flex items-center sm:justify-end gap-1 text-[11px] font-mono text-slate-500">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{timeStr}</span>
                    </div>
                  </div>

                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
