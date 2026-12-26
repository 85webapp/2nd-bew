/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Edit Tab Component — Part-by-Part Question & Answer Editor
 * - Displays exact document/form title at the top (editable).
 * - Renders each part/step cleanly with Question -> Answer rows.
 * - Allows editing BOTH Question titles and Answers directly and saving to Neon PostgreSQL.
 */

import React, { useState } from 'react';
import { Order } from '../types';
import { formatDateStandard } from '../utils/dateTime';
import { REQUEST_GROUP_IDS } from '../utils/templates';
import {
  QaDocument,
  extractOrderQaDocument,
  applyQaEditsToOrder
} from '../utils/qaPayloadUtils';
import {
  buildFormatDocumentRequestFromOrder,
  isAiFormattedSource,
  setCachedFormattedDocument,
  toFormattedDocSnapshot,
  FormattedLegalA4Document
} from '../utils/formatDocumentTypes';
import { scanAndReconcileFormattedDoc } from '../utils/factScanner';
import { runSecondPassDataVerification } from '../utils/dataVerificationChannel';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  FileText,
  Loader2,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  User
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
  const [qaDraft, setQaDraft] = useState<QaDocument | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isAiDrafting, setIsAiDrafting] = useState(false);
  const [aiDraftFeedback, setAiDraftFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const filteredOrders = orders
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
    setQaDraft(extractOrderQaDocument(order));
    setIsSaved(false);
    setAiDraftFeedback(null);
  };

  const handleCloseEdit = () => {
    setActiveEditingOrder(null);
    setQaDraft(null);
    setAiDraftFeedback(null);
  };

  const handleSaveFullOrder = () => {
    if (!activeEditingOrder || !qaDraft) return;
    const updatedOrder = applyQaEditsToOrder(activeEditingOrder, qaDraft);
    if (updatedOrder.legalData) {
      updatedOrder.legalData = {
        ...updatedOrder.legalData,
        aiDraftVersion: 0,
      };
    }
    onSaveOrder(updatedOrder);
    setActiveEditingOrder(updatedOrder);
    setQaDraft(extractOrderQaDocument(updatedOrder));
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  const handleUpdateDocTitle = (title: string) => {
    if (!qaDraft) return;
    setQaDraft({ ...qaDraft, title });
  };

  const handleUpdateSectionTitle = (secIdx: number, title: string) => {
    if (!qaDraft) return;
    const nextSections = qaDraft.sections.map((sec, idx) =>
      idx === secIdx ? { ...sec, title } : sec
    );
    setQaDraft({ ...qaDraft, sections: nextSections });
  };

  const handleUpdateItem = (
    secIdx: number,
    itemIdx: number,
    field: 'question' | 'answer',
    value: string
  ) => {
    if (!qaDraft) return;
    const nextSections = qaDraft.sections.map((sec, sIdx) => {
      if (sIdx !== secIdx) return sec;
      return {
        ...sec,
        items: sec.items.map((it, iIdx) =>
          iIdx === itemIdx ? { ...it, [field]: value } : it
        ),
      };
    });
    setQaDraft({ ...qaDraft, sections: nextSections });
  };

  const handleAddItem = (secIdx: number) => {
    if (!qaDraft) return;
    const nextSections = qaDraft.sections.map((sec, sIdx) => {
      if (sIdx !== secIdx) return sec;
      return {
        ...sec,
        items: [
          ...sec.items,
          {
            id: `${sec.id}_custom_${Date.now()}`,
            question: '',
            answer: '',
          },
        ],
      };
    });
    setQaDraft({ ...qaDraft, sections: nextSections });
  };

  const handleRemoveItem = (secIdx: number, itemIdx: number) => {
    if (!qaDraft) return;
    const nextSections = qaDraft.sections.map((sec, sIdx) => {
      if (sIdx !== secIdx) return sec;
      return {
        ...sec,
        items: sec.items.filter((_, iIdx) => iIdx !== itemIdx),
      };
    });
    setQaDraft({ ...qaDraft, sections: nextSections });
  };

  const handleAddPart = () => {
    if (!qaDraft) return;
    const nextNum = qaDraft.sections.length + 1;
    setQaDraft({
      ...qaDraft,
      sections: [
        ...qaDraft.sections,
        {
          id: `part_${nextNum}_${Date.now()}`,
          title: `Additional Part ${nextNum}`,
          items: [
            {
              id: `part_${nextNum}_item_${Date.now()}`,
              question: '',
              answer: '',
            },
          ],
        },
      ],
    });
  };

  if (activeEditingOrder && qaDraft) {
    const syncedPreviewOrder = applyQaEditsToOrder(activeEditingOrder, qaDraft);

    return (
      <div className="space-y-5 pb-24 max-w-4xl mx-auto">
        {/* Top Sticky Save Header */}
        <div className="no-print bg-white rounded-xl border border-gray-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 sticky top-16 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleCloseEdit}
              className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-blue-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Orders</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-slate-900 uppercase break-words">
                {qaDraft.title || activeEditingOrder.formName}
              </h2>
              <p className="text-[11px] text-slate-500 font-mono">
                Order ID: {activeEditingOrder.id} • Question &amp; Answer Editor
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
                  const reqPayload = buildFormatDocumentRequestFromOrder(syncedPreviewOrder);
                  const res = await fetch('/api/proofread', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(reqPayload)
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok || !data?.success || !isAiFormattedSource(data?.source)) {
                    const isConfigErr = Boolean(data?.configError || data?.errorCode === 'MODEL_NOT_FOUND');
                    const prefix = isConfigErr ? 'Model Configuration Error: ' : '';
                    const availHint =
                      Array.isArray(data?.availableGroqModels) && data.availableGroqModels.length > 0
                        ? ` (Available Groq models: ${data.availableGroqModels.slice(0, 6).join(', ')})`
                        : '';
                    throw new Error(`${prefix}${data?.error || `AI proofread failed (HTTP ${res.status})`}${availHint}`);
                  }
                  const rawFormatted = data as FormattedLegalA4Document;
                  const scan = scanAndReconcileFormattedDoc(syncedPreviewOrder, rawFormatted);
                  const serverLeftovers = Array.isArray(data?.dataVerification?.leftoverTokens)
                    ? data.dataVerification.leftoverTokens
                    : [];
                  const maskedTokenCount = Number(data?.maskedTokenCount || data?.dataVerification?.maskedTokenCount || 0);
                  const dataVerification = runSecondPassDataVerification(
                    syncedPreviewOrder,
                    scan.doc,
                    maskedTokenCount,
                    serverLeftovers
                  );
                  const meta: NonNullable<Order['formattedDoc']>['proofreadMeta'] = {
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
                  setCachedFormattedDocument(syncedPreviewOrder.id, scan.doc);
                  const snapshot = toFormattedDocSnapshot(scan.doc, meta);

                  const updatedWithAi: Order = {
                    ...syncedPreviewOrder,
                    dataHash: scan.doc.payloadHash,
                    formattedDoc: snapshot,
                    formatStatus: 'ready_final',
                    formatError: undefined,
                    formatAttempts: (syncedPreviewOrder.formatAttempts || 0) + 1,
                    formatNextRetryAt: undefined,
                    updatedAt: new Date().toISOString()
                  };
                  setActiveEditingOrder(updatedWithAi);
                  onSaveOrder(updatedWithAi);
                  setAiDraftFeedback({
                    type: scan.remainingMistakes.length === 0 ? 'success' : 'error',
                    text:
                      scan.remainingMistakes.length === 0
                        ? `Approved by AI (${scan.doc.clauses?.length || 0} clause(s) ready to use).`
                        : `Approved by AI with ${scan.remainingMistakes.length} extra item(s) to review.`
                  });
                } catch (err: any) {
                  setAiDraftFeedback({
                    type: 'error',
                    text: err?.message || 'Unable to run Gemini A4 format check.'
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
              onClick={() => setQaDraft(extractOrderQaDocument(activeEditingOrder))}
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

        {/* Editable Document / Form Title Header */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-2">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Document / Form Title
          </label>
          <input
            type="text"
            value={qaDraft.title}
            onChange={(e) => handleUpdateDocTitle(e.target.value)}
            placeholder="Enter Document / Agreement / Affidavit Title..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm sm:text-base font-bold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Part-by-Part Question & Answer Editor Cards */}
        <div className="space-y-5">
          {qaDraft.sections.map((section, secIdx) => (
            <section
              key={section.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
            >
              {/* Editable Section Header */}
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
                  <input
                    type="text"
                    value={section.title}
                    onChange={(e) => handleUpdateSectionTitle(secIdx, e.target.value)}
                    placeholder="Section Title"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleAddItem(secIdx)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Question</span>
                </button>
              </div>

              {/* Editable Question -> Answer Rows */}
              <div className="divide-y divide-slate-100">
                {section.items.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No items in this part yet. Click &ldquo;Add Q&amp;A&rdquo; above to add a question and answer.
                  </div>
                ) : (
                  section.items.map((item, itemIdx) => {
                    const useMultiline =
                      item.answer.includes('\n') || item.answer.length > 60;
                    return (
                      <div
                        key={item.id}
                        className="p-4 sm:px-5 sm:py-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-start bg-white"
                      >
                        <div className="md:col-span-5">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                            Question
                          </label>
                          <input
                            type="text"
                            value={item.question}
                            onChange={(e) =>
                              handleUpdateItem(secIdx, itemIdx, 'question', e.target.value)
                            }
                            placeholder="Enter question label..."
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-[13px] font-semibold text-slate-800 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>

                        <div className="md:col-span-6">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                            Answer
                          </label>
                          {useMultiline ? (
                            <textarea
                              rows={Math.min(Math.max(item.answer.split('\n').length + 1, Math.ceil(item.answer.length / 60), 2), 14)}
                              value={item.answer}
                              onChange={(e) =>
                                handleUpdateItem(secIdx, itemIdx, 'answer', e.target.value)
                              }
                              placeholder="Enter answer..."
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                            />
                          ) : (
                            <input
                              type="text"
                              value={item.answer}
                              onChange={(e) =>
                                handleUpdateItem(secIdx, itemIdx, 'answer', e.target.value)
                              }
                              placeholder="Enter answer..."
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          )}
                        </div>

                        <div className="md:col-span-1 flex md:justify-end md:pt-5">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(secIdx, itemIdx)}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Remove this Question & Answer row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          ))}
        </div>

        {/* Bottom Controls: Add Part + Save */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleAddPart}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Section</span>
          </button>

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
              Submitted forms from Website A will appear here for editing.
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
