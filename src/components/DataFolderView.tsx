/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dedicated Settings -> Data Folder View
 * Isolates ALL internal technical metadata, AI formatting/proofread diagnostics,
 * auto-correction logs, and Edit+Save before/after reports away from the
 * clean customer-facing Legal A4 documents.
 */

import React, { useMemo, useState } from 'react';
import { Order } from '../types';
import { formatDateStandard, formatTimestampIST } from '../utils/dateTime';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Database,
  ExternalLink,
  FolderOpen,
  History,
  Search,
  Sparkles,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

interface DataFolderViewProps {
  orders: Order[];
  onBack: () => void;
  onSelectOrderForView?: (order: Order) => void;
}

function fmtMetaValue(val: unknown): string {
  if (val === undefined || val === null || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  return String(val);
}

export const DataFolderView: React.FC<DataFolderViewProps> = ({
  orders,
  onBack,
  onSelectOrderForView
}) => {
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) => {
      const hay = [
        o.id,
        o.clientName,
        o.formName,
        o.dataHash || '',
        o.formattedDoc?.model || '',
        o.formattedDoc?.source || '',
        o.formatStatus || ''
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [orders, query]);

  const toggleOrder = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-5 pb-16 max-w-5xl mx-auto">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Settings</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-indigo-600 shrink-0" />
              <span>Data Folder</span>
            </h1>
            <p className="text-xs text-slate-500">
              System metadata, hashes, AI format logs, proofread auto-fixes, and Edit+Save reports — kept separate from your clean legal documents.
            </p>
          </div>
        </div>

        <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-3 py-1 rounded-lg">
          {orders.length} {orders.length === 1 ? 'Record' : 'Records'}
        </span>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by Order ID, name, form, dataHash, model, or format status..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
        />
      </div>

      {/* Records */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
          <Database className="w-9 h-9 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No Matching Data Records</p>
          <p className="text-xs text-slate-500">
            Try clearing the search filter or open an order after saving edits or running AI proofread.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const isExpanded = Boolean(expandedIds[order.id]);
            const fd = order.formattedDoc;
            const pm = fd?.proofreadMeta;
            const autoFixes = Array.isArray(pm?.autoCorrectedItems) ? pm!.autoCorrectedItems! : [];
            const remaining = Array.isArray(pm?.remainingMistakes) ? pm!.remainingMistakes! : [];
            const edits = Array.isArray(order.editHistory) ? order.editHistory : [];
            const p1 = order.legalData?.party1?.fullName || order.clientName;

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
              >
                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleOrder(order.id)}
                    className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
                      {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-black text-slate-900 uppercase truncate">
                        {order.formName}
                      </h3>
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span className="font-mono font-bold text-blue-600">{order.id}</span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-700">{p1}</span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-500">{formatDateStandard(order.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap text-[11px] pt-0.5">
                        {order.formatStatus && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold border border-slate-200">
                            {order.formatStatus}
                          </span>
                        )}
                        {fd?.model && (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono border border-indigo-200">
                            {fd.provider || fd.source}: {fd.model}
                          </span>
                        )}
                        {autoFixes.length > 0 && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                            {autoFixes.length} auto-fixed
                          </span>
                        )}
                        {edits.length > 0 && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold border border-blue-200">
                            {edits.length} {edits.length === 1 ? 'edit log' : 'edit logs'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {onSelectOrderForView && (
                    <button
                      type="button"
                      onClick={() => onSelectOrderForView(order)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 cursor-pointer shrink-0 self-start sm:self-center"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open View</span>
                    </button>
                  )}
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-4">
                    {/* 1. Technical Metadata */}
                    <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Database className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Technical &amp; Format Metadata</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Data Hash</span>
                          <span className="font-mono text-slate-800 break-all">{fmtMetaValue(order.dataHash || fd?.forHash)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Format Status</span>
                          <span className="text-slate-800 font-medium">{fmtMetaValue(order.formatStatus)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Format Attempts</span>
                          <span className="font-mono text-slate-800">{fmtMetaValue(order.formatAttempts)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Order Source</span>
                          <span className="text-slate-800">{fmtMetaValue(order.source)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">AI Provider / Source</span>
                          <span className="text-slate-800">{fmtMetaValue(fd?.provider || fd?.source)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">AI Model</span>
                          <span className="font-mono text-slate-800 break-all">{fmtMetaValue(fd?.model)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Fallback Used</span>
                          <span className="text-slate-800">{fd ? fmtMetaValue(Boolean(fd.fallbackUsed)) : '—'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Formatted At</span>
                          <span className="text-slate-800">{fd?.formattedAt ? formatTimestampIST(fd.formattedAt) : '—'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Signature Verified</span>
                          <span className="text-slate-800">{fmtMetaValue(order.signatureVerified)}</span>
                        </div>
                      </div>
                      {order.formatError && (
                        <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-[11px] text-red-800 break-words">
                          <span className="font-bold">Last Format Error:</span> {order.formatError}
                        </div>
                      )}
                    </div>

                    {/* 2. Proofread Auto-Fix Log */}
                    {(autoFixes.length > 0 || remaining.length > 0) && (
                      <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                        <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Proofread &amp; Auto-Fix Report</span>
                        </div>
                        {autoFixes.length > 0 && (
                          <div className="space-y-1.5">
                            {autoFixes.map((item, idx) => (
                              <div
                                key={`${item.fieldKey}_${idx}`}
                                className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5 text-xs flex flex-col gap-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>{item.label}</span>
                                  </span>
                                  {item.location && (
                                    <span className="text-[10px] font-mono text-slate-500">{item.location}</span>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                                  <div>
                                    <span className="text-slate-500">Before (AI):</span>{' '}
                                    <span className="font-mono text-amber-800 break-words">{item.aiValue || '—'}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-500">After (Saved Data):</span>{' '}
                                    <span className="font-mono text-emerald-800 break-words">{item.originalValue || '—'}</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        {remaining.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {remaining.map((item, idx) => (
                              <div
                                key={`rem_${item.fieldKey}_${idx}`}
                                className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 text-xs flex items-start gap-2"
                              >
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <div className="font-bold text-amber-900">{item.label}</div>
                                  <div className="text-[11px] text-amber-800 break-words">
                                    Expected: <span className="font-mono">{item.originalValue}</span> • AI: <span className="font-mono">{item.aiValue}</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 3. Edit History / Edit Report */}
                    <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-blue-600" />
                        <span>Edit Report &amp; Change History</span>
                      </div>
                      {edits.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No edit changes recorded yet for this order. Every future Edit+Save, AI check, stamp upload, or status update will appear here with before/after details.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {edits.map((entry) => (
                            <div
                              key={entry.id}
                              className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="font-bold text-slate-900">{entry.summary}</span>
                                <span className="text-[10px] font-mono text-slate-500">
                                  {formatTimestampIST(entry.timestamp)}
                                </span>
                              </div>
                              {entry.changes.length > 0 && (
                                <div className="space-y-1 pt-0.5">
                                  {entry.changes.map((chg, cIdx) => (
                                    <div key={cIdx} className="text-[11px] text-slate-700 break-words">
                                      <span className="font-semibold text-slate-900">{chg.field}:</span>{' '}
                                      <span className="font-mono text-red-700 bg-red-50 px-1 rounded">{chg.before || '—'}</span>{' '}
                                      <span className="text-slate-400">→</span>{' '}
                                      <span className="font-mono text-emerald-800 bg-emerald-50 px-1 rounded">{chg.after || '—'}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
