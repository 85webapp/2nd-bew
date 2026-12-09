/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dedicated Full-Page Data Management & Permanent Supabase Deletion Screen
 * Accessible from Settings -> Delete.
 * Supports:
 * 1. All Data Erase (2-step confirmation)
 * 2. Selected Data Delete (Customer Name + Form Name list, "All" toggle, 2-step confirmation)
 * Deletes rows strictly at row-level so all Supabase tables and schemas stay intact.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Order } from '../types';
import { formatDateStandard } from '../utils/dateTime';
import { deleteOrdersFromSupabase } from '../utils/supabase';
import {
  ArrowLeft,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Search,
  RefreshCw,
  Database,
  CheckSquare,
  Square,
  Loader2,
  ShieldAlert
} from 'lucide-react';

interface DeleteDataViewProps {
  orders: Order[];
  onBack: () => void;
  onDeletionComplete: (mode: 'all' | 'selected', deletedIds: string[]) => void;
}

type DeleteMode = 'all' | 'selected';
type ConfirmStep = 'idle' | 'step1' | 'step2';

interface DeleteResultBanner {
  type: 'success' | 'warning' | 'error';
  title: string;
  detail: string;
}

function collectOrderMatchIds(order: Order): string[] {
  const raw = (order.rawPayload || {}) as Record<string, any>;
  const orig = (raw.originalReceivedPayload || {}) as Record<string, any>;
  const cp = (raw.consentProof || orig.consentProof || {}) as Record<string, any>;
  const rawCandidates = [
    order.id,
    order.referenceCode,
    raw.id,
    raw.orderId,
    raw.referenceCode,
    raw.draftReferenceId,
    raw.documentId,
    raw.consentId,
    orig.id,
    orig.orderId,
    orig.draftReferenceId,
    orig.documentId,
    orig.consentId,
    cp.id,
    cp.consentId,
    cp.draftReferenceId,
    cp.documentId,
    cp.orderId
  ];
  return Array.from(
    new Set(
      rawCandidates
        .map((v) => String(v || '').trim())
        .filter((s) => s.length > 0 && s.length <= 200)
    )
  );
}

export const DeleteDataView: React.FC<DeleteDataViewProps> = ({
  orders,
  onBack,
  onDeletionComplete
}) => {
  const [activeMode, setActiveMode] = useState<DeleteMode>('selected');
  const [remoteOrders, setRemoteOrders] = useState<Order[]>(orders);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // 2-step confirmation state
  const [pendingMode, setPendingMode] = useState<DeleteMode | null>(null);
  const [confirmStep, setConfirmStep] = useState<ConfirmStep>('idle');
  const [deleteProofsAlso, setDeleteProofsAlso] = useState<boolean>(true);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [resultBanner, setResultBanner] = useState<DeleteResultBanner | null>(null);

  const loadRemoteOrders = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/orders', {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.success && Array.isArray(data.orders)) {
          if (data.configured) {
            setRemoteOrders(data.orders as Order[]);
          } else {
            const map = new Map<string, Order>();
            for (const o of data.orders as Order[]) {
              if (o?.id) map.set(o.id, o);
            }
            for (const o of orders) {
              if (o?.id && !map.has(o.id)) map.set(o.id, o);
            }
            setRemoteOrders(Array.from(map.values()));
          }
          setIsLoading(false);
          return;
        }
      }
    } catch {
      // Fall back cleanly to local prop snapshot
    }
    setRemoteOrders(orders);
    setIsLoading(false);
  };

  useEffect(() => {
    loadRemoteOrders();
  }, []);

  // Keep synced when prop orders change externally
  useEffect(() => {
    setRemoteOrders((prev) => {
      if (orders.length === 0) return [];
      const propMap = new Map<string, Order>(orders.map((o) => [o.id, o]));
      const merged = prev.filter((o) => propMap.has(o.id)).map((o) => propMap.get(o.id)!);
      for (const o of orders) {
        if (!merged.some((m) => m.id === o.id)) merged.push(o);
      }
      return merged;
    });
  }, [orders]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return remoteOrders;
    return remoteOrders.filter((o) => {
      const cust = (o.legalData?.party1?.fullName || o.registrationData?.applicantName || o.clientName || '').toLowerCase();
      const form = (o.formName || '').toLowerCase();
      const id = (o.id || '').toLowerCase();
      return cust.includes(q) || form.includes(q) || id.includes(q);
    });
  }, [remoteOrders, searchQuery]);

  const allFilteredSelected =
    filteredRecords.length > 0 && filteredRecords.every((o) => selectedIds.has(o.id));

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const o of filteredRecords) next.delete(o.id);
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const o of filteredRecords) next.add(o.id);
        return next;
      });
    }
  };

  const handleToggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startConfirmFlow = (mode: DeleteMode) => {
    if (mode === 'selected' && selectedIds.size === 0) return;
    setResultBanner(null);
    setPendingMode(mode);
    setConfirmStep('step1');
  };

  const cancelConfirmFlow = () => {
    if (isDeleting) return;
    setConfirmStep('idle');
    setPendingMode(null);
  };

  const executePermanentDelete = async () => {
    if (!pendingMode) return;
    const idsToDelete = pendingMode === 'selected' ? Array.from(selectedIds) : [];
    const matchIds =
      pendingMode === 'selected'
        ? Array.from(
            new Set(
              remoteOrders
                .filter((o) => selectedIds.has(o.id))
                .flatMap((o) => collectOrderMatchIds(o))
                .concat(idsToDelete)
            )
          )
        : [];

    setIsDeleting(true);
    setResultBanner(null);

    try {
      const [res, clientSupaRes] = await Promise.all([
        fetch('/api/orders/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: pendingMode,
            ids: idsToDelete,
            matchIds,
            confirmStep1: true,
            confirmStep2: true,
            deleteProofsAlso
          })
        }),
        deleteOrdersFromSupabase({
          mode: pendingMode,
          ids: matchIds.length > 0 ? matchIds : idsToDelete
        })
      ]);

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResultBanner({
          type: 'error',
          title: 'Deletion Failed',
          detail: data?.error || `Server responded with HTTP ${res.status}`
        });
        setIsDeleting(false);
        return;
      }

      const deletedOrdersCount =
        Number(data?.deletedOrdersCount || 0) + Number(clientSupaRes?.deletedCount || 0);
      const deletedProofsCount = Number(data?.deletedProofsCount || 0);
      const warnings: string[] = Array.isArray(data?.warnings) ? [...data.warnings] : [];
      if (clientSupaRes.configured && !clientSupaRes.ok && clientSupaRes.error) {
        warnings.push(clientSupaRes.error);
      }

      const primaryDbFailed = Boolean(data?.primaryConfigured && !data?.primaryDeleted);
      const clientSupaFailed = Boolean(clientSupaRes.configured && !clientSupaRes.ok);
      const proofDbFailed = Boolean(deleteProofsAlso && data?.proofConfigured && !data?.proofDeleted);

      if (primaryDbFailed || clientSupaFailed) {
        await loadRemoteOrders();
        setResultBanner({
          type: 'error',
          title: 'Database Deletion Incomplete',
          detail: warnings.join(' | ') || 'Database rejected permanent deletion. Records remain in database.'
        });
        setIsDeleting(false);
        return;
      }

      if (pendingMode === 'all') {
        setRemoteOrders([]);
        setSelectedIds(new Set());
        onDeletionComplete('all', []);
      } else {
        const deletedSet = new Set(idsToDelete);
        setRemoteOrders((prev) => prev.filter((o) => !deletedSet.has(o.id)));
        setSelectedIds(new Set());
        onDeletionComplete('selected', idsToDelete);
      }

      if (proofDbFailed || warnings.length > 0) {
        setResultBanner({
          type: 'warning',
          title: 'Orders Deleted — Proof DB Notice',
          detail: warnings.join(' | ')
        });
      } else {
        setResultBanner({
          type: 'success',
          title:
            pendingMode === 'all'
              ? 'All Stored Data Permanently Deleted'
              : `${idsToDelete.length} Selected Record(s) Permanently Deleted`,
          detail: `Permanently erased ${deletedOrdersCount} order record(s)${
            deleteProofsAlso ? ` and ${deletedProofsCount} consent proof record(s)` : ''
          } across database and app storage. Tables and columns remain intact for incoming orders.`
        });
      }

      setConfirmStep('idle');
      setPendingMode(null);
    } catch (err: any) {
      setResultBanner({
        type: 'error',
        title: 'Network Error During Deletion',
        detail: err?.message || 'Unable to reach /api/orders/delete'
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Top Page Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              Database Storage & Data Deletion
            </h1>
            <p className="text-xs text-slate-500">
              Permanently erase stored rows to free Neon PostgreSQL storage while preserving tables and columns.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadRemoteOrders}
          disabled={isLoading || isDeleting}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Records</span>
        </button>
      </div>

      {/* Mode Selector Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveMode('selected');
            cancelConfirmFlow();
          }}
          className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
            activeMode === 'selected'
              ? 'bg-white border-slate-900 ring-1 ring-slate-900'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-slate-900">Selected Data Delete</span>
            <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
              {remoteOrders.length} total
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Pick specific customer records or toggle All to remove selected rows from Neon PostgreSQL.
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveMode('all');
            cancelConfirmFlow();
          }}
          className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
            activeMode === 'all'
              ? 'bg-white border-red-600 ring-1 ring-red-600'
              : 'bg-white border-slate-200 hover:border-red-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-red-700">All Data Erase</span>
            <Trash2 className="w-4 h-4 text-red-600 shrink-0" />
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Erase all existing rows across stored orders while keeping every table ready for new data.
          </p>
        </button>
      </div>

      {/* Result Banner */}
      {resultBanner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 flex items-start gap-3 text-xs ${
            resultBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : resultBanner.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {resultBanner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            <div className="font-bold">{resultBanner.title}</div>
            <div className="leading-relaxed opacity-90">{resultBanner.detail}</div>
          </div>
        </div>
      )}

      {/* Two-Step Confirmation Panel (Active when user triggers Delete) */}
      {confirmStep !== 'idle' && pendingMode && (
        <div
          role="alertdialog"
          aria-modal="false"
          className="bg-white border border-red-300 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-red-600 tabular-nums">
                Confirmation {confirmStep === 'step1' ? 'Step 1 of 2' : 'Step 2 of 2'}
              </div>
              <h2 className="text-base font-bold text-slate-900">
                {confirmStep === 'step1'
                  ? pendingMode === 'all'
                    ? 'Are you sure you want to delete all data?'
                    : 'Are you permanently delete data?'
                  : 'Permanent database records will be deleted'}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {confirmStep === 'step1'
                  ? pendingMode === 'all'
                    ? 'This will remove all stored order records from Neon PostgreSQL. Database tables and columns will stay intact so future incoming payloads continue saving normally.'
                    : `You have selected ${selectedIds.size} record(s) to permanently delete from Neon PostgreSQL to free storage.`
                  : pendingMode === 'all'
                  ? 'Final confirmation: all stored rows in Neon PostgreSQL will be permanently erased and cannot be undone.'
                  : `Final confirmation: ${selectedIds.size} selected record(s) in Neon PostgreSQL will be permanently erased and cannot be undone.`}
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none pl-12">
            <input
              type="checkbox"
              checked={deleteProofsAlso}
              onChange={(e) => setDeleteProofsAlso(e.target.checked)}
              disabled={isDeleting}
              className="w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
            />
            <span>Also remove matching consent proof records</span>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={cancelConfirmFlow}
              disabled={isDeleting}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Cancel
            </button>

            {confirmStep === 'step1' ? (
              <button
                type="button"
                onClick={() => setConfirmStep('step2')}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                Yes, Confirm Data Delete
              </button>
            ) : (
              <button
                type="button"
                onClick={executePermanentDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold text-white bg-red-700 hover:bg-red-800 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting Permanently...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Permanent Delete</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* MODE 1: ALL DATA ERASE PANEL */}
      {activeMode === 'all' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">All Data Erase</h2>
              <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                Permanently deletes every existing record from Neon PostgreSQL (<code className="text-[11px] bg-slate-100 px-1 py-0.5 rounded">orders</code> and optionally matching <code className="text-[11px] bg-slate-100 px-1 py-0.5 rounded">consent_proof_logs</code>) to reclaim database storage. Tables, schemas, and columns are preserved so new incoming orders save automatically.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <div className="text-xs text-slate-600 tabular-nums">
              Current stored records: <strong className="text-slate-900">{remoteOrders.length}</strong>
            </div>

            <button
              type="button"
              onClick={() => startConfirmFlow('all')}
              disabled={isDeleting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>All Data Erase</span>
            </button>
          </div>
        </div>
      )}

      {/* MODE 2: SELECTED DATA DELETE LIST */}
      {activeMode === 'selected' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Toolbar: Search + All toggle + Delete button */}
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by customer name, form name, or order ID..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-400"
              />
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <button
                type="button"
                onClick={handleToggleSelectAll}
                disabled={filteredRecords.length === 0 || isDeleting}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {allFilteredSelected ? (
                  <CheckSquare className="w-4 h-4 text-slate-900" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                <span>All</span>
              </button>

              <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                {selectedIds.size} selected
              </span>

              <button
                type="button"
                onClick={() => startConfirmFlow('selected')}
                disabled={selectedIds.size === 0 || isDeleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected ({selectedIds.size})</span>
              </button>
            </div>
          </div>

          {/* Customer + Form List */}
          {isLoading ? (
            <div className="p-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
              <span>Loading stored customer records...</span>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-10 text-center space-y-1">
              <div className="text-sm font-semibold text-slate-700">No Records Found</div>
              <p className="text-xs text-slate-500">
                {remoteOrders.length === 0
                  ? 'Database storage is clean. Incoming orders will appear here automatically.'
                  : 'Try clearing your search query to view all records.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 max-h-[58vh] overflow-y-auto">
              {filteredRecords.map((order) => {
                const isSelected = selectedIds.has(order.id);
                const customerName =
                  order.legalData?.party1?.fullName ||
                  order.registrationData?.applicantName ||
                  order.clientName ||
                  'Client';
                const formName = order.formName || 'Legal Service Document';
                const createdLabel = order.createdAt ? formatDateStandard(order.createdAt) : '—';

                return (
                  <li key={order.id}>
                    <label
                      className={`flex items-center justify-between gap-4 px-4 py-3.5 cursor-pointer transition-colors ${
                        isSelected ? 'bg-red-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(order.id)}
                          disabled={isDeleting}
                          className="mt-1 w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate">
                            {customerName}
                          </div>
                          <div className="text-xs text-slate-600 truncate mt-0.5">
                            {formName}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 space-y-0.5">
                        <div className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                          {order.id}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {createdLabel}
                        </div>
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
