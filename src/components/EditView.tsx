/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Edit Tab Component — Complete Website 1 Form-UI Editor
 * Allows searching/filtering orders and editing every submitted and optional field
 * inside the exact Website 1 Form UI, saving directly to Website 2's database.
 */

import React, { useState } from 'react';
import { Order } from '../types';
import { formatDateStandard } from '../utils/dateTime';
import { REQUEST_GROUP_IDS } from '../utils/templates';
import {
  hydrateOrderToW1State,
  serializeW1StateToOrder,
} from './w1/orderFormAdapter';
import { W1FormState } from './w1/orderFormTypes';
import { W1OrderFormRenderer } from './w1/W1OrderFormRenderer';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  FileText,
  Loader2,
  Pencil,
  Phone,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  User,
} from 'lucide-react';

interface EditViewProps {
  orders: Order[];
  currentOrder: Order | null;
  onSelectOrder: (order: Order) => void;
  onSaveOrder: (updatedOrder: Order) => void;
  onSendNotification?: (message: string) => void;
}

export const EditView: React.FC<EditViewProps> = ({
  orders,
  onSelectOrder,
  onSaveOrder,
}) => {
  const editableOrders = orders;

  const [categoryFilter, setCategoryFilter] = useState<
    | 'all'
    | 'requests'
    | 'normal_doc'
    | 'all_states'
    | 'filing_notices'
    | 'insurance_registration'
    | 'bank_loans'
    | 'website'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeEditingOrder, setActiveEditingOrder] = useState<Order | null>(null);
  const [w1Draft, setW1Draft] = useState<W1FormState | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isAiDrafting, setIsAiDrafting] = useState(false);
  const [aiDraftFeedback, setAiDraftFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const filteredOrders = editableOrders
    .filter((order) => {
      if (categoryFilter === 'requests') {
        const isReq =
          order.legalGroup === 'requests' ||
          REQUEST_GROUP_IDS.includes(order.formType);
        if (!isReq) return false;
      } else if (categoryFilter === 'normal_doc') {
        const isReq =
          order.legalGroup === 'requests' ||
          REQUEST_GROUP_IDS.includes(order.formType);
        if (order.category !== 'legal' || isReq) return false;
      } else if (categoryFilter === 'all_states') {
        if (order.subCategory !== 'all_states') return false;
      } else if (categoryFilter === 'filing_notices') {
        if (order.subCategory !== 'filing_notices') return false;
      } else if (categoryFilter === 'insurance_registration') {
        if (order.subCategory !== 'insurance_registration') return false;
      } else if (categoryFilter === 'bank_loans') {
        if (order.subCategory !== 'bank_loans') return false;
      } else if (categoryFilter === 'website') {
        if (order.subCategory !== 'website') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const p1 =
          order.legalData?.party1?.fullName?.toLowerCase() ||
          order.clientName.toLowerCase();
        const fn = order.formName.toLowerCase();
        const id = order.id.toLowerCase();
        if (!p1.includes(q) && !fn.includes(q) && !id.includes(q)) return false;
      }

      return true;
    })
    .sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  const handleOpenEdit = (order: Order) => {
    setActiveEditingOrder(order);
    onSelectOrder(order);
    setW1Draft(hydrateOrderToW1State(order));
    setIsSaved(false);
    setAiDraftFeedback(null);
  };

  const handleCloseEdit = () => {
    setActiveEditingOrder(null);
    setW1Draft(null);
    setAiDraftFeedback(null);
  };

  const handleSaveFullOrder = () => {
    if (!activeEditingOrder || !w1Draft) return;
    const updatedOrder = serializeW1StateToOrder(activeEditingOrder, w1Draft);
    onSaveOrder(updatedOrder);
    setActiveEditingOrder(updatedOrder);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  if (activeEditingOrder && w1Draft) {
    const syncedPreviewOrder = serializeW1StateToOrder(activeEditingOrder, w1Draft);

    return (
      <div className="space-y-5 pb-24 max-w-5xl mx-auto">
        {/* Top Sticky Save Header */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 sticky top-14 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCloseEdit}
              className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-blue-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Orders</span>
            </button>
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 uppercase">
                {syncedPreviewOrder.formName || activeEditingOrder.formName}
              </h2>
              <p className="text-[11px] text-slate-500 font-mono">
                Order ID: {activeEditingOrder.id} • Interactive Form Editor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={isAiDrafting}
              onClick={async () => {
                setIsAiDrafting(true);
                setAiDraftFeedback(null);
                try {
                  const res = await fetch('/api/ai/draft-legal', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      forceRegenerate: true,
                      order: syncedPreviewOrder,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok || !data.success) {
                    throw new Error(data.error || 'AI legal format generation failed');
                  }
                  const aiLegal = data.legalData || {};
                  const aiClauses = Array.isArray(aiLegal.clauses)
                    ? aiLegal.clauses
                    : [];

                  const updatedWithAi: Order = {
                    ...syncedPreviewOrder,
                    legalData: {
                      ...(syncedPreviewOrder.legalData || ({} as any)),
                      ...aiLegal,
                    },
                    updatedAt: new Date().toISOString(),
                  };
                  setActiveEditingOrder(updatedWithAi);
                  setW1Draft(hydrateOrderToW1State(updatedWithAi));
                  onSaveOrder(updatedWithAi);
                  setAiDraftFeedback({
                    type: 'success',
                    text: `AI structured "${
                      aiLegal.documentTitle || syncedPreviewOrder.formName
                    }" (${aiClauses.length} legal clauses • ${
                      aiLegal.statutoryArticle || 'Indian Legal Format'
                    }).`,
                  });
                } catch (err: any) {
                  setAiDraftFeedback({
                    type: 'error',
                    text: err?.message || 'Unable to run AI legal format check.',
                  });
                } finally {
                  setIsAiDrafting(false);
                }
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-sm disabled:opacity-60 cursor-pointer"
              title="Use AI legal engine to verify format & draft structured clauses"
            >
              {isAiDrafting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {isAiDrafting ? 'Drafting Legal Format...' : 'AI Legal Format Check'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setW1Draft(hydrateOrderToW1State(activeEditingOrder))}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-gray-200 transition-colors cursor-pointer"
              title="Reset to Last Saved Values"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleSaveFullOrder}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer ${
                isSaved
                  ? 'bg-emerald-600 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {isSaved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              <span>{isSaved ? 'Saved Successfully!' : 'Save All Changes'}</span>
            </button>
          </div>
        </div>

        {aiDraftFeedback && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs font-medium border ${
              aiDraftFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {aiDraftFeedback.text}
          </div>
        )}

        {/* Website 1 Exact Multi-Section Form UI */}
        <W1OrderFormRenderer
          state={w1Draft}
          mode="edit"
          onChange={setW1Draft}
          orderId={activeEditingOrder.id}
        />

        {/* Bottom Save Button */}
        <div className="max-w-4xl mx-auto flex justify-end pt-2">
          <button
            type="button"
            onClick={handleSaveFullOrder}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-bold shadow-sm transition-all active:scale-95 cursor-pointer ${
              isSaved
                ? 'bg-emerald-600 text-white'
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
          >
            {isSaved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>
              {isSaved
                ? 'All Changes Saved & Synced!'
                : 'Save & Confirm All Form Changes'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // ===================== DEFAULT VIEW: ORDERS LIST WITH DROPDOWN FILTER & EDIT BUTTON ===================== //
  return (
    <div className="space-y-5 pb-20">
      {/* 1. Top Dropdown Menu Filter & Search Bar */}
      <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[220px] relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by 1st Party Name or Form Name..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white placeholder-slate-400"
          />
        </div>

        <div className="relative">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as any)}
            className="appearance-none text-xs font-bold px-4 py-2 pr-8 rounded-lg border border-gray-300 bg-white text-slate-800 shadow-2xs hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer min-w-[170px]"
          >
            <option value="all">All (All Forms)</option>
            <option value="requests">Requests (5 Formats)</option>
            <option value="normal_doc">Normal DOC (23 Formats)</option>
            <option value="all_states">All States</option>
            <option value="filing_notices">Filing Notices</option>
            <option value="insurance_registration">Insurance Registration</option>
            <option value="bank_loans">Bank and Loans</option>
            <option value="website">Website</option>
          </select>
          <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* Orders List */}
      <div className="space-y-3.5">
        {filteredOrders.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">
              No Editable Forms Found
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Submitted forms from Website A will appear here for interactive editing.
            </p>
          </div>
        ) : (
          filteredOrders.map((order) => {
            const dateStd = formatDateStandard(order.createdAt);
            const party1Name =
              order.legalData?.party1?.fullName ||
              order.registrationData?.applicantName ||
              order.clientName;
            const contactPhone =
              order.legalData?.party1?.phone || order.clientPhone;

            return (
              <div
                key={order.id}
                className="bg-white rounded-xl border border-gray-200 hover:border-blue-400 p-4 sm:p-5 shadow-xs transition-all hover:shadow-md"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1 flex-1">
                    <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight uppercase leading-snug">
                      {order.formName}
                    </h2>

                    <div className="font-mono text-xs font-bold text-blue-600 tracking-wide">
                      {order.id}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-800 pt-0.5">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-slate-500">First Party:</span>
                      <strong className="text-slate-900">{party1Name}</strong>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-800">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-slate-500">Contact:</span>
                      <span className="font-mono font-medium text-slate-900">
                        {contactPhone}
                      </span>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      {order.stampData?.verified ? (
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>e-Stamp Attached</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                          <span>e-Stamp Pending</span>
                        </div>
                      )}
                      {order.photoUrl && (
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                          <span>Photo Attached</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-end justify-between sm:justify-start gap-3 border-t sm:border-t-0 pt-3 sm:pt-0 border-gray-100">
                    <div className="text-right">
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">
                        Stamp Paper Price
                      </span>
                      <div className="text-lg sm:text-xl font-black text-slate-950 font-mono text-blue-600 leading-tight">
                        ₹ {order.stampDutyValue}
                      </div>
                      <span className="text-[11px] text-slate-500 font-medium block mt-0.5">
                        Date: {dateStd}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenEdit(order)}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-all active:scale-95 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
