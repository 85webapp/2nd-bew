/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dedicated Full-Page Screen: Complete Aadhaar Card Number
 * - Allows entering ONLY the first 8 digits of each masked Aadhaar received from Website 1
 * - Last 4 digits are strictly locked (read-only) — editable only via the Edit tab
 * - On submit, merges the first 8 + locked last 4 into the full 12-digit Aadhaar across the order
 */

import React, { useState, useMemo } from 'react';
import { Order } from '../types';
import {
  AadhaarPendingEntry,
  applyCompletedAadhaarToOrder,
  formatFullAadhaar12,
  inspectOrderAadhaarStatus
} from '../utils/aadhaarHelpers';
import { ArrowLeft, ShieldCheck, Lock, CheckCircle2, AlertCircle } from 'lucide-react';

interface CompleteAadhaarViewProps {
  order: Order;
  onBack: () => void;
  onCompleteSubmit: (updatedOrder: Order) => void;
}

export const CompleteAadhaarView: React.FC<CompleteAadhaarViewProps> = ({
  order,
  onBack,
  onCompleteSubmit
}) => {
  const inspection = useMemo(() => inspectOrderAadhaarStatus(order), [order]);
  const entries: AadhaarPendingEntry[] = inspection.pendingEntries;

  const [first8Map, setFirst8Map] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const e of entries) {
      init[e.id] = '';
    }
    return init;
  });

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleFirst8Change = (id: string, rawVal: string) => {
    const digitsOnly = rawVal.replace(/\D/g, '').slice(0, 8);
    setFirst8Map((prev) => ({ ...prev, [id]: digitsOnly }));
    if (errorMsg) setErrorMsg(null);
  };

  const allValid = entries.length > 0 && entries.every((e) => (first8Map[e.id] || '').length === 8);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (entries.length === 0) {
      onBack();
      return;
    }

    const missing = entries.find((entry) => (first8Map[entry.id] || '').length !== 8);
    if (missing) {
      setErrorMsg(`Please enter all 8 starting digits for ${missing.label}.`);
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const updated = applyCompletedAadhaarToOrder(
        order,
        entries.map((entry) => ({
          id: entry.id,
          label: entry.label,
          sectionLabel: entry.sectionLabel,
          scopeKey: entry.scopeKey,
          last4: entry.last4,
          first8: first8Map[entry.id]
        }))
      );
      onCompleteSubmit(updated);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save Aadhaar card number. Please try again.');
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-20">
      {/* Top Header Bar */}
      <div className="bg-white rounded-2xl border-2 border-slate-950 p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Orders</span>
        </button>

        <div className="text-right min-w-0">
          <div className="font-mono text-xs font-bold text-blue-600">{order.id}</div>
          <div className="text-xs font-bold text-slate-700 truncate max-w-[260px]">
            {order.formName}
          </div>
        </div>
      </div>

      {/* Main Form Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border-2 border-slate-950 p-5 sm:p-6 shadow-md space-y-6"
      >
        <div className="flex items-start gap-3 border-b border-slate-200 pb-4">
          <div className="w-10 h-10 rounded-xl bg-slate-950 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-black text-slate-950 tracking-tight">
              Complete Aadhaar Card Number
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Enter only the <strong className="text-slate-950">first 8 digits</strong> of the Aadhaar card number. The last 4 digits came from Website 1 and are locked here — they can only be modified inside the Edit tab.
            </p>
          </div>
        </div>

        {entries.length === 0 ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <div className="text-sm font-bold text-emerald-900">
              All Aadhaar Card Numbers Are Already Complete
            </div>
            <p className="text-xs text-emerald-700">
              No pending masked Aadhaar entries remain for this order.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              Return to Orders
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {entries.map((entry, idx) => {
              const typed8 = first8Map[entry.id] || '';
              const formattedInputDisplay =
                typed8.length > 4 ? `${typed8.slice(0, 4)} ${typed8.slice(4)}` : typed8;
              const isEntryReady = typed8.length === 8;
              const previewFull = isEntryReady
                ? formatFullAadhaar12(`${typed8}${entry.last4}`)
                : `${(typed8.slice(0, 4)).padEnd(4, '•')} ${(typed8.slice(4, 8)).padEnd(4, '•')} ${entry.last4}`;

              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-300 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="text-sm font-black text-slate-900">
                        {entry.label}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        Source: {entry.sectionLabel}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md ${
                        isEntryReady
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {typed8.length}/8 digits
                    </span>
                  </div>

                  {/* 8 Editable Starting Digits + 4 Locked Ending Digits */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-8 space-y-1.5">
                      <label
                        htmlFor={`aadhaar-first8-${idx}`}
                        className="block text-[11px] font-bold uppercase tracking-wider text-slate-700"
                      >
                        First 8 Digits (Enter Here)
                      </label>
                      <input
                        id={`aadhaar-first8-${idx}`}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        autoFocus={idx === 0}
                        value={formattedInputDisplay}
                        onChange={(ev) => handleFirst8Change(entry.id, ev.target.value)}
                        placeholder="XXXX XXXX"
                        maxLength={9}
                        className="w-full px-4 py-3 rounded-xl border-2 border-slate-900 bg-white text-slate-950 font-mono text-lg sm:text-xl font-black tracking-[0.22em] placeholder:text-slate-300 placeholder:tracking-[0.22em] focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>

                    <div className="sm:col-span-4 space-y-1.5">
                      <label className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <Lock className="w-3 h-3" />
                        <span>Last 4 (Locked)</span>
                      </label>
                      <div
                        aria-readonly="true"
                        title="Locked from Website 1 — change in Edit tab if needed"
                        className="w-full px-4 py-3 rounded-xl border-2 border-slate-300 bg-slate-200/80 text-slate-700 font-mono text-lg sm:text-xl font-black tracking-[0.22em] text-center select-all cursor-not-allowed"
                      >
                        {entry.last4}
                      </div>
                    </div>
                  </div>

                  {/* Live 12-digit preview */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 flex-wrap">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Final 12-Digit Aadhaar Preview:
                    </span>
                    <span
                      className={`font-mono text-sm font-black tracking-[0.14em] ${
                        isEntryReady ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {previewFull}
                    </span>
                  </div>
                </div>
              );
            })}

            {errorMsg && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Last 4 digits can only be changed inside the Edit tab.</span>
              </p>

              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={onBack}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!allValid || isSaving}
                  className="px-6 py-2.5 rounded-xl text-xs font-black bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 text-white shadow-sm transition-all active:scale-95 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isSaving ? 'Saving...' : 'Submit'}
                </button>
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
