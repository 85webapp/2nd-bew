/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dedicated Full-Page Settings Screen
 * Houses 3 completely separate dedicated pages:
 * 1. Final Documents & System (e-Stamp Ready Orders + Match Overlaid A4 Viewer + Local Cache Reset)
 * 2. Proof (Consent Proof Search, Details & PDF Download)
 * 3. Delete (Selected & Full Record Deletion with 2-step Confirmation)
 */

import React, { useState, useEffect } from 'react';
import { Order, ConsentProofRecord } from '../types';
import { formatDateStandard } from '../utils/dateTime';
import { DocumentRenderer } from './DocumentRenderer';
import { ConsentProofView } from './ConsentProofView';
import { DeleteDataView } from './DeleteDataView';
import { DataFolderView } from './DataFolderView';
import { CompletedDocumentsView, isOrderCompletedEsign } from './CompletedDocumentsView';
import { downloadPdfSafely } from '../utils/pdfDownload';
import {
  ArrowLeft,
  Layers,
  FileCheck2,
  Trash2,
  ChevronRight,
  User,
  Phone,
  CheckCircle2,
  Sparkles,
  Printer,
  Download,
  Inbox,
  FileText,
  FolderOpen
} from 'lucide-react';

export type SettingsSectionPage =
  | 'hub'
  | 'final_documents'
  | 'final_pdf_document'
  | 'data_folder'
  | 'proof'
  | 'delete';

interface SettingsViewProps {
  orders: Order[];
  onBack: () => void;
  onClearAllOrders?: () => void;
  onDeletionComplete: (mode: 'all' | 'selected', deletedIds: string[]) => void;
  onUpdateOrder?: (order: Order) => void;
  onSelectOrderForView?: (order: Order) => void;
  initialSection?: SettingsSectionPage;
  activeSection?: SettingsSectionPage;
  onSectionChange?: (section: SettingsSectionPage) => void;
  matchedOrder?: Order | null;
  onMatchedOrderChange?: (order: Order | null) => void;
  selectedProof?: ConsentProofRecord | null;
  onSelectProof?: (proof: ConsentProofRecord | null) => void;
  navTick?: number;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  orders,
  onBack,
  onClearAllOrders,
  onDeletionComplete,
  onUpdateOrder,
  onSelectOrderForView,
  initialSection = 'hub',
  activeSection: controlledSection,
  onSectionChange,
  matchedOrder: controlledMatchedOrder,
  onMatchedOrderChange,
  selectedProof,
  onSelectProof,
  navTick = 0
}) => {
  const [internalSection, setInternalSection] = useState<SettingsSectionPage>(initialSection);
  const [internalMatchedOrder, setInternalMatchedOrder] = useState<Order | null>(null);
  const [confirmClearCache, setConfirmClearCache] = useState(false);

  const activeSection = controlledSection ?? internalSection;
  const setActiveSection = (section: SettingsSectionPage) => {
    if (onSectionChange) {
      onSectionChange(section);
    } else {
      setInternalSection(section);
    }
  };

  const matchedOrder =
    controlledMatchedOrder !== undefined ? controlledMatchedOrder : internalMatchedOrder;
  const setMatchedOrder = (order: Order | null) => {
    if (onMatchedOrderChange) {
      onMatchedOrderChange(order);
    } else {
      setInternalMatchedOrder(order);
    }
  };

  useEffect(() => {
    if (controlledSection === undefined) {
      setInternalSection(initialSection);
    }
    if (controlledMatchedOrder === undefined) {
      setInternalMatchedOrder(null);
    }
    setConfirmClearCache(false);
  }, [navTick, initialSection, controlledSection, controlledMatchedOrder]);

  const finalDocumentOrders = orders.filter((o) => Boolean(o.stampData?.verified));
  const completedPdfOrders = orders.filter(isOrderCompletedEsign);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (matchedOrder) {
      const getUrl = `/api/esign?action=render-pdf&orderId=${encodeURIComponent(matchedOrder.id)}&overlay=true&disposition=attachment`;
      await downloadPdfSafely({
        url: '/api/esign?action=render-pdf',
        method: 'POST',
        body: {
          action: 'render-pdf',
          orderId: matchedOrder.id,
          overlay: true,
          order: matchedOrder
        },
        attachmentFallbackUrl: getUrl,
        filename: `Final_Overlaid_${matchedOrder.id}.pdf`
      });
    } else {
      window.print();
    }
  };

  // ================= 5. DEDICATED DATA FOLDER PAGE =================
  if (activeSection === 'data_folder') {
    return (
      <DataFolderView
        orders={orders}
        onBack={() => setActiveSection('hub')}
        onSelectOrderForView={onSelectOrderForView}
      />
    );
  }

  // ================= 4. DEDICATED FINAL PDF DOCUMENT PAGE =================
  if (activeSection === 'final_pdf_document') {
    return (
      <CompletedDocumentsView
        orders={orders}
        title="Final PDF Document"
        subtitle="e-Signed & completed legal PDFs ready for permanent download"
        backLabel="Back to Settings"
        onBack={() => setActiveSection('hub')}
        onUpdateOrder={onUpdateOrder}
        onSelectOrderForView={onSelectOrderForView}
      />
    );
  }

  // ================= 3. DEDICATED DELETE PAGE =================
  if (activeSection === 'delete') {
    return (
      <DeleteDataView
        orders={orders}
        onBack={() => setActiveSection('hub')}
        onDeletionComplete={onDeletionComplete}
      />
    );
  }

  // ================= 2. DEDICATED PROOF PAGE =================
  if (activeSection === 'proof') {
    return (
      <div className="space-y-5 pb-16 max-w-5xl mx-auto">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                onSelectProof?.(null);
                setActiveSection('hub');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Settings</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                Consent Proof Records
              </h1>
              <p className="text-xs text-slate-500">
                Search submitted consent proofs, inspect verification metadata, and download proof PDFs.
              </p>
            </div>
          </div>
        </div>

        <ConsentProofView selectedProof={selectedProof} onSelectProof={onSelectProof} />
      </div>
    );
  }

  // ================= 1. DEDICATED FINAL DOCUMENTS PAGE =================
  if (activeSection === 'final_documents') {
    if (matchedOrder) {
      return (
        <div className="space-y-5 pb-16 max-w-5xl mx-auto">
          <div className="no-print bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMatchedOrder(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Final Documents</span>
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                  Final Overlaid Document
                </h1>
                <p className="text-xs text-slate-500 truncate">
                  {matchedOrder.formName} • {matchedOrder.id}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-gray-200 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download PDF</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-all active:scale-95 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Final Overlaid A4</span>
              </button>
            </div>
          </div>

          <div className="border border-gray-200 rounded-2xl p-4 bg-slate-100">
            <DocumentRenderer order={matchedOrder} hideRibbon={true} showEStampOverlay={true} />
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-5 pb-16 max-w-5xl mx-auto">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setConfirmClearCache(false);
                setActiveSection('hub');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Settings</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                Final Documents &amp; System
              </h1>
              <p className="text-xs text-slate-500">
                Orders with an official e-Stamp paper attached ready for overlaid viewing and printing.
              </p>
            </div>
          </div>

          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
            {finalDocumentOrders.length} Stamped {finalDocumentOrders.length === 1 ? 'Order' : 'Orders'}
          </span>
        </div>

        {finalDocumentOrders.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-300 rounded-2xl p-10 text-center space-y-2">
            <Inbox className="w-9 h-9 text-slate-400 mx-auto" />
            <h4 className="text-sm font-bold text-slate-700">No Final Documents Available Yet</h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Upload an e-Stamp paper for any order in the <strong>Upload</strong> tab. Once attached, it will appear here ready for <strong>Match</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {finalDocumentOrders.map((order) => {
              const dateStd = formatDateStandard(order.createdAt);
              const party1Name = order.legalData?.party1?.fullName || order.registrationData?.applicantName || order.clientName;
              const contactPhone = order.legalData?.party1?.phone || order.clientPhone;

              return (
                <div
                  key={order.id}
                  className="bg-white rounded-xl border border-gray-200 hover:border-blue-400 p-4 shadow-xs transition-all hover:shadow-md"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 flex-1">
                      <h4 className="text-sm sm:text-base font-black text-slate-900 uppercase">
                        {order.formName}
                      </h4>
                      <div className="font-mono text-xs font-bold text-blue-600">{order.id}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-700 pt-0.5">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="text-slate-500">First Party:</span>
                        <strong className="text-slate-900">{party1Name}</strong>
                      </div>
                      {contactPhone && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-700">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-slate-500">Contact:</span>
                          <span className="font-mono font-medium text-slate-900">{contactPhone}</span>
                        </div>
                      )}
                      <div className="pt-1 flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>e-Stamp Attached: {order.stampData?.uin}</span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-end justify-between sm:justify-start gap-2.5 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-gray-100">
                      <div className="text-right">
                        <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block">
                          Stamp Duty
                        </span>
                        <div className="text-base sm:text-lg font-black text-blue-600 font-mono">
                          ₹ {order.stampDutyValue}
                        </div>
                        <span className="text-[10px] text-slate-500 font-medium block">
                          Date: {dateStd}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setMatchedOrder(order)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-xs transition-all active:scale-95 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Match</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {onClearAllOrders && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-slate-800">Local Browser Cache</h4>
              <p className="text-[11px] text-slate-500">
                Refresh local browser storage without affecting saved server records.
              </p>
            </div>
            {!confirmClearCache ? (
              <button
                type="button"
                onClick={() => setConfirmClearCache(true)}
                className="px-3.5 py-2 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 border border-red-200 transition-colors cursor-pointer"
              >
                Clear Local Client Cache
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearCache(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllOrders();
                    setConfirmClearCache(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-red-600 hover:bg-red-700 cursor-pointer"
                >
                  Confirm Clear
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ================= MAIN SETTINGS PAGE HUB =================
  return (
    <div className="space-y-6 pb-16 max-w-4xl mx-auto">
      {/* Top Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Orders</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              Settings
            </h1>
            <p className="text-xs text-slate-500">
              Open dedicated tools for Final Documents, Consent Proofs, or Data Deletion.
            </p>
          </div>
        </div>
      </div>

      {/* 3 Dedicated Section Cards */}
      <div className="grid grid-cols-1 gap-4">
        {/* 1. Final Documents & System */}
        <button
          type="button"
          onClick={() => {
            setMatchedOrder(null);
            setActiveSection('final_documents');
          }}
          className="w-full text-left bg-white hover:bg-blue-50/30 border border-slate-200 hover:border-blue-400 rounded-2xl p-5 shadow-xs transition-all flex items-center justify-between gap-4 cursor-pointer group"
        >
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Final Documents &amp; System
                </h2>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                View orders with uploaded e-Stamp paper, match Page 1 overlays, download final PDFs, and print A4 sheets.
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        {/* 2. Proof */}
        <button
          type="button"
          onClick={() => setActiveSection('proof')}
          className="w-full text-left bg-white hover:bg-blue-50/30 border border-slate-200 hover:border-blue-400 rounded-2xl p-5 shadow-xs transition-all flex items-center justify-between gap-4 cursor-pointer group"
        >
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Proof
                </h2>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Search customer consent proof records, inspect declaration hashes and timestamps, and download proof certificates.
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        {/* 3. Delete */}
        <button
          type="button"
          onClick={() => setActiveSection('delete')}
          className="w-full text-left bg-white hover:bg-blue-50/30 border border-slate-200 hover:border-blue-400 rounded-2xl p-5 shadow-xs transition-all flex items-center justify-between gap-4 cursor-pointer group"
        >
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Delete Data
                </h2>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Permanently remove selected order records or clear all stored entries safely while keeping database structure intact.
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        {/* 4. Final PDF Document (Completed e-Signed Documents) */}
        <button
          type="button"
          onClick={() => setActiveSection('final_pdf_document')}
          className="w-full text-left bg-white hover:bg-emerald-50/40 border border-slate-200 hover:border-emerald-400 rounded-2xl p-5 shadow-xs transition-all flex items-center justify-between gap-4 cursor-pointer group"
        >
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Final PDF Document
                </h2>
                <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {completedPdfOrders.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Access completed Aadhaar e-Signed PDFs and download permanently archived signed copies on any device.
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        {/* 5. Data Folder (Metadata, Hashes, AI Audit & Edit Reports) */}
        <button
          type="button"
          onClick={() => setActiveSection('data_folder')}
          className="w-full text-left bg-white hover:bg-indigo-50/40 border border-slate-200 hover:border-indigo-400 rounded-2xl p-5 shadow-xs transition-all flex items-center justify-between gap-4 cursor-pointer group"
        >
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Data Folder
                </h2>
                <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                  {orders.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                View technical metadata, dataHash, AI model/status/attempts, proofread auto-fixes, and Edit+Save change reports.
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>
      </div>
    </div>
  );
};
