/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dedicated Full-Page Profile & Order Management Screen
 * Sections:
 * 1. Confirmed — Confirmed orders with e-Stamp attached
 * 2. Cancelled — Cancelled orders
 * 3. Pending — Orders where e-Stamp is not yet attached
 * 4. Submit Request — Review queue with Cancel & Confirm (Confirm unlocks after e-Stamp upload)
 * 5. Direct Data — Verbatim untouched data received from Website 1 (paragraphs / line-by-line / raw)
 */

import React, { useState, useMemo } from 'react';
import { Order } from '../types';
import { formatDateStandard } from '../utils/dateTime';
import {
  getDirectDataSource,
  buildDirectDataLines,
  directDataLinesToPlainText
} from '../utils/qaPayloadUtils';
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Send,
  User,
  ChevronRight,
  AlertCircle,
  Database,
  Copy,
  Check,
  Search,
  FileText
} from 'lucide-react';

export type ProfileSection =
  | 'confirmed'
  | 'cancelled'
  | 'pending'
  | 'submit_request'
  | 'direct_data';

interface ProfileDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: Order[];
  onConfirmOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string, reason?: string) => void;
  onSelectOrderForView: (order: Order) => void;
}

function sanitizeJsonForRawView(obj: any): any {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    if (obj.startsWith('data:') && obj.includes(';base64,')) {
      return '[Base64 Attachment Data Omitted]';
    }
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(sanitizeJsonForRawView);
  }
  if (typeof obj === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = sanitizeJsonForRawView(v);
    }
    return out;
  }
  return obj;
}

export const ProfileDrawerModal: React.FC<ProfileDrawerModalProps> = ({
  isOpen,
  onClose,
  orders,
  onConfirmOrder,
  onCancelOrder,
  onSelectOrderForView
}) => {
  const [activeSection, setActiveSection] = useState<ProfileSection>('confirmed');
  const [directSearch, setDirectSearch] = useState('');
  const [selectedDirectOrderId, setSelectedDirectOrderId] = useState<string | null>(null);
  const [directViewFormat, setDirectViewFormat] = useState<'readable' | 'raw'>('readable');
  const [copiedDirect, setCopiedDirect] = useState(false);

  const sortedOrders = useMemo(
    () =>
      [...orders].sort(
        (a, b) =>
          (Date.parse(b.createdAt || '0') || 0) - (Date.parse(a.createdAt || '0') || 0)
      ),
    [orders]
  );

  const filteredDirectOrders = useMemo(() => {
    const q = directSearch.trim().toLowerCase();
    if (!q) return sortedOrders;
    return sortedOrders.filter((o) => {
      const p1 = (o.legalData?.party1?.fullName || o.clientName || '').toLowerCase();
      return (
        o.id.toLowerCase().includes(q) ||
        o.formName.toLowerCase().includes(q) ||
        p1.includes(q)
      );
    });
  }, [sortedOrders, directSearch]);

  const activeDirectOrder = useMemo(() => {
    if (filteredDirectOrders.length === 0) return null;
    if (selectedDirectOrderId) {
      const match = filteredDirectOrders.find((o) => o.id === selectedDirectOrderId);
      if (match) return match;
    }
    return filteredDirectOrders[0];
  }, [filteredDirectOrders, selectedDirectOrderId]);

  const directSource = useMemo(
    () => (activeDirectOrder ? getDirectDataSource(activeDirectOrder) : null),
    [activeDirectOrder]
  );

  const directLines = useMemo(
    () => (directSource ? buildDirectDataLines(directSource) : []),
    [directSource]
  );

  const directRawText = useMemo(() => {
    if (!directSource) return '';
    try {
      return JSON.stringify(sanitizeJsonForRawView(directSource), null, 2);
    } catch {
      return String(directSource);
    }
  }, [directSource]);

  if (!isOpen) return null;

  const confirmedOrders = orders.filter(
    (o) => o.status === 'confirmed' || o.status === 'confirmed_stamp_attached'
  );
  const cancelledOrders = orders.filter((o) => o.status === 'cancelled');
  const pendingOrders = orders.filter(
    (o) => !o.stampData?.verified && o.status !== 'confirmed' && o.status !== 'cancelled'
  );
  const submitRequests = orders.filter((o) => o.status !== 'cancelled');

  const handleCopyDirectData = async () => {
    if (!activeDirectOrder) return;
    const textToCopy =
      directViewFormat === 'readable'
        ? directDataLinesToPlainText(directLines)
        : directRawText;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedDirect(true);
      setTimeout(() => setCopiedDirect(false), 2000);
    } catch {
      // Clipboard API restricted
    }
  };

  return (
    <div className="space-y-5 pb-20 max-w-6xl mx-auto">
      {/* Top Full-Page Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Orders</span>
          </button>

          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight truncate">
                Profile &amp; Order Management
              </h2>
              <p className="text-[11px] text-slate-500 font-medium truncate">
                Order Lifecycle Status &amp; Direct Website 1 Data Archive
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Navigation Sections */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-2xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {/* 1. Confirmed */}
          <button
            type="button"
            onClick={() => setActiveSection('confirmed')}
            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
              activeSection === 'confirmed'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 truncate">
              <CheckCircle2
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeSection === 'confirmed' ? 'text-white' : 'text-emerald-600'
                }`}
              />
              <span className="truncate">Confirmed</span>
            </div>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                activeSection === 'confirmed'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {confirmedOrders.length}
            </span>
          </button>

          {/* 2. Cancelled */}
          <button
            type="button"
            onClick={() => setActiveSection('cancelled')}
            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
              activeSection === 'cancelled'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 truncate">
              <XCircle
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeSection === 'cancelled' ? 'text-white' : 'text-red-500'
                }`}
              />
              <span className="truncate">Cancelled</span>
            </div>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                activeSection === 'cancelled'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {cancelledOrders.length}
            </span>
          </button>

          {/* 3. Pending */}
          <button
            type="button"
            onClick={() => setActiveSection('pending')}
            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
              activeSection === 'pending'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 truncate">
              <Clock
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeSection === 'pending' ? 'text-white' : 'text-amber-500'
                }`}
              />
              <span className="truncate">Pending</span>
            </div>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                activeSection === 'pending'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {pendingOrders.length}
            </span>
          </button>

          {/* 4. Submit Request */}
          <button
            type="button"
            onClick={() => setActiveSection('submit_request')}
            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
              activeSection === 'submit_request'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 truncate">
              <Send
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeSection === 'submit_request' ? 'text-white' : 'text-blue-500'
                }`}
              />
              <span className="truncate">Submit Request</span>
            </div>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                activeSection === 'submit_request'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {submitRequests.length}
            </span>
          </button>

          {/* 5. Direct Data */}
          <button
            type="button"
            onClick={() => setActiveSection('direct_data')}
            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer col-span-2 sm:col-span-1 ${
              activeSection === 'direct_data'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200'
            }`}
          >
            <div className="flex items-center gap-1.5 truncate">
              <Database
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeSection === 'direct_data' ? 'text-white' : 'text-indigo-600'
                }`}
              />
              <span className="truncate">Direct Data</span>
            </div>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                activeSection === 'direct_data'
                  ? 'bg-slate-700 text-white'
                  : 'bg-indigo-200/80 text-indigo-900'
              }`}
            >
              {orders.length}
            </span>
          </button>
        </div>
      </div>

      {/* ================= SECTION 1: CONFIRMED ================= */}
      {activeSection === 'confirmed' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-600 font-semibold px-1">
            <span>Confirmed Orders (e-Stamp attached &amp; approved in Submit Request):</span>
            <span>{confirmedOrders.length} Records</span>
          </div>

          {confirmedOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
              <CheckCircle2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">No Confirmed Orders Yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Attach an e-Stamp in Upload tab and click Confirm inside Submit Request.
              </p>
            </div>
          ) : (
            confirmedOrders.map((order) => {
              const dateStd = formatDateStandard(order.createdAt);
              const p1 = order.legalData?.party1?.fullName || order.clientName;
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-emerald-200 p-4 sm:p-5 shadow-2xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <h4 className="text-sm sm:text-base font-black text-slate-900 uppercase">
                        {order.formName}
                      </h4>
                      <div className="font-mono text-xs font-bold text-blue-600">
                        {order.id}
                      </div>
                      <div className="text-xs text-slate-700">
                        First Party: <strong>{p1}</strong>
                      </div>
                      <div className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirmed • e-Stamp: {order.stampData?.uin || 'Attached'}</span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-end justify-between sm:justify-center gap-2">
                      <div className="text-right">
                        <div className="text-base font-black text-blue-600 font-mono">
                          ₹ {order.stampDutyValue}
                        </div>
                        <span className="text-[11px] text-slate-500">{dateStd}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectOrderForView(order)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 flex items-center gap-1 cursor-pointer"
                      >
                        <span>View</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= SECTION 2: CANCELLED ================= */}
      {activeSection === 'cancelled' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-600 font-semibold px-1">
            <span>Cancelled Orders:</span>
            <span>{cancelledOrders.length} Records</span>
          </div>

          {cancelledOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
              <XCircle className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">No Cancelled Orders</p>
            </div>
          ) : (
            cancelledOrders.map((order) => {
              const dateStd = formatDateStandard(order.createdAt);
              const p1 = order.legalData?.party1?.fullName || order.clientName;
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-red-200 p-4 sm:p-5 shadow-2xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <h4 className="text-sm sm:text-base font-black text-slate-900 uppercase">
                        {order.formName}
                      </h4>
                      <div className="font-mono text-xs font-bold text-red-600">
                        {order.id}
                      </div>
                      <div className="text-xs text-slate-700">
                        First Party: <strong>{p1}</strong>
                      </div>
                      <div className="text-xs text-red-700 font-bold flex items-center gap-1">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Status: Cancelled</span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-end justify-between sm:justify-center gap-2">
                      <div className="text-right">
                        <div className="text-base font-black text-slate-500 font-mono">
                          ₹ {order.stampDutyValue}
                        </div>
                        <span className="text-[11px] text-slate-500">{dateStd}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectOrderForView(order)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <span>View</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= SECTION 3: PENDING ================= */}
      {activeSection === 'pending' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-600 font-semibold px-1">
            <span>Pending Orders (e-Stamp paper not attached yet):</span>
            <span>{pendingOrders.length} Records</span>
          </div>

          {pendingOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
              <Clock className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">No Pending Orders</p>
              <p className="text-xs text-slate-500 mt-1">
                All active orders have an e-Stamp attached.
              </p>
            </div>
          ) : (
            pendingOrders.map((order) => {
              const dateStd = formatDateStandard(order.createdAt);
              const p1 = order.legalData?.party1?.fullName || order.clientName;
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-amber-200 p-4 sm:p-5 shadow-2xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <h4 className="text-sm sm:text-base font-black text-slate-900 uppercase">
                        {order.formName}
                      </h4>
                      <div className="font-mono text-xs font-bold text-blue-600">
                        {order.id}
                      </div>
                      <div className="text-xs text-slate-700">
                        First Party: <strong>{p1}</strong>
                      </div>
                      <div className="text-xs text-amber-700 font-semibold flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>e-Stamp Paper Not Attached</span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-end justify-between sm:justify-center gap-2">
                      <div className="text-right">
                        <div className="text-base font-black text-blue-600 font-mono">
                          ₹ {order.stampDutyValue}
                        </div>
                        <span className="text-[11px] text-slate-500">{dateStd}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectOrderForView(order)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 flex items-center gap-1 cursor-pointer"
                      >
                        <span>View</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= SECTION 4: SUBMIT REQUEST ================= */}
      {activeSection === 'submit_request' && (
        <div className="space-y-3">
          <div className="bg-blue-50 border border-blue-200 p-3.5 rounded-xl text-xs text-blue-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              <strong>Approval Rule:</strong> You can only <strong>Confirm</strong> orders on
              which an e-Stamp has been attached in the Upload tab. Unstamped orders can be
              reviewed or cancelled.
            </span>
          </div>

          {submitRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
              <p className="text-sm font-bold text-slate-700">No Review Requests Available</p>
            </div>
          ) : (
            submitRequests.map((order) => {
              const p1 = order.legalData?.party1?.fullName || order.clientName;
              const hasStamp = Boolean(order.stampData?.verified);
              const isAlreadyConfirmed = order.status === 'confirmed';

              return (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-2xs hover:border-blue-300 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h4 className="text-sm sm:text-base font-black text-slate-900 uppercase">
                        {order.formName}
                      </h4>
                      <div className="font-mono text-xs font-bold text-blue-600">
                        {order.id}
                      </div>
                      <div className="text-xs text-slate-700">
                        First Party: <strong>{p1}</strong>
                      </div>
                      <div className="text-xs text-slate-600">
                        Contact: <span className="font-mono">{order.clientPhone}</span>
                      </div>

                      <div className="pt-1">
                        {hasStamp ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>e-Stamp Attached: {order.stampData?.uin}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                            <Clock className="w-3.5 h-3.5" />
                            <span>e-Stamp Pending</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center sm:flex-col sm:items-end justify-between sm:justify-center gap-2.5 border-t sm:border-t-0 pt-2 sm:pt-0 border-gray-100">
                      <div className="text-right">
                        <span className="text-[10px] uppercase text-slate-400 font-bold block">
                          Stamp Duty
                        </span>
                        <span className="font-mono font-black text-slate-900 text-sm">
                          ₹ {order.stampDutyValue}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onCancelOrder(order.id, 'Cancelled from Submit Request Desk')
                          }
                          className="px-3 py-1.5 rounded-lg text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors active:scale-95 cursor-pointer"
                        >
                          Cancel
                        </button>

                        {hasStamp ? (
                          <button
                            type="button"
                            onClick={() => onConfirmOrder(order.id)}
                            disabled={isAlreadyConfirmed}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold text-white transition-all shadow-xs ${
                              isAlreadyConfirmed
                                ? 'bg-emerald-600 cursor-default'
                                : 'bg-blue-600 hover:bg-blue-700 active:scale-95 cursor-pointer'
                            }`}
                          >
                            {isAlreadyConfirmed ? 'Confirmed ✓' : 'Confirm'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            title="e-Stamp must be attached in Upload tab before confirming"
                            className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-gray-400 bg-gray-100 border border-gray-200 cursor-not-allowed opacity-75"
                          >
                            Confirm (Locked)
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onSelectOrderForView(order)}
                          className="p-1.5 rounded-lg text-slate-600 hover:text-blue-600 hover:bg-slate-100 cursor-pointer"
                          title="View Full Document"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= SECTION 5: DIRECT DATA (VERBATIM WEBSITE 1 PAYLOAD) ================= */}
      {activeSection === 'direct_data' && (
        <div className="space-y-4">
          <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-black tracking-tight flex items-center gap-2">
                <Database className="w-4 h-4 text-indigo-400" />
                <span>Direct Data — Verbatim Website 1 Submission Archive</span>
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Displays the complete decrypted data exactly as received from Website 1
                (paragraphs, line-by-line entries, and full original fields).
              </p>
            </div>
            <span className="text-xs font-mono bg-slate-800 border border-slate-700 px-3 py-1 rounded-lg text-slate-200">
              {sortedOrders.length} Total Orders
            </span>
          </div>

          {sortedOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">No Inbound Data Found</p>
              <p className="text-xs text-slate-500 mt-1">
                Orders received from Website 1 will appear here verbatim.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left Column: Order Picker */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={directSearch}
                    onChange={(e) => setDirectSearch(e.target.value)}
                    placeholder="Search Order ID, Name, Form..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 pr-1">
                  {filteredDirectOrders.map((ord) => {
                    const isSelected = activeDirectOrder?.id === ord.id;
                    const party1 = ord.legalData?.party1?.fullName || ord.clientName;
                    return (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => setSelectedDirectOrderId(ord.id)}
                        className={`w-full text-left p-3 rounded-xl transition-colors cursor-pointer my-1 ${
                          isSelected
                            ? 'bg-indigo-50 border border-indigo-300'
                            : 'hover:bg-slate-50 border border-transparent'
                        }`}
                      >
                        <div className="text-xs font-black text-slate-900 uppercase line-clamp-1">
                          {ord.formName}
                        </div>
                        <div className="font-mono text-[11px] font-bold text-indigo-600 mt-0.5">
                          {ord.id}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                          {party1} • {formatDateStandard(ord.createdAt)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Verbatim Direct Data Display */}
              {activeDirectOrder && (
                <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                  {/* Order Top Meta & View Mode Switch */}
                  <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm sm:text-base font-black text-slate-900 uppercase truncate">
                        {activeDirectOrder.formName}
                      </h4>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">
                        {activeDirectOrder.id} • Source: {activeDirectOrder.source || 'Website A'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => setDirectViewFormat('readable')}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                            directViewFormat === 'readable'
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Paragraph / Line-by-Line
                        </button>
                        <button
                          type="button"
                          onClick={() => setDirectViewFormat('raw')}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                            directViewFormat === 'raw'
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Exact Raw Data
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyDirectData}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 transition-colors cursor-pointer"
                      >
                        {copiedDirect ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedDirect ? 'Copied!' : 'Copy Data'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Direct Data Content Body */}
                  <div className="p-4 sm:p-6 max-h-[680px] overflow-y-auto">
                    {directViewFormat === 'readable' ? (
                      directLines.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No readable entries found in payload. Switch to &ldquo;Exact Raw Data&rdquo;.
                        </p>
                      ) : (
                        <div className="space-y-1.5 text-sm text-slate-800">
                          {directLines.map((line, idx) => {
                            const padClass =
                              (line.depth || 0) >= 2
                                ? 'pl-4 border-l-2 border-slate-200'
                                : '';
                            if (line.type === 'heading') {
                              return (
                                <div
                                  key={idx}
                                  className={`pt-3 pb-1 text-xs font-black uppercase tracking-wider text-indigo-700 border-b border-slate-100 ${padClass}`}
                                >
                                  {line.text}
                                </div>
                              );
                            }
                            if (line.type === 'paragraph') {
                              return (
                                <p
                                  key={idx}
                                  className={`py-1.5 text-sm text-slate-900 leading-relaxed whitespace-pre-wrap break-words ${padClass}`}
                                >
                                  {line.text}
                                </p>
                              );
                            }
                            return (
                              <div
                                key={idx}
                                className={`py-1 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2 leading-relaxed ${padClass}`}
                              >
                                <span className="text-xs font-bold text-slate-500 shrink-0">
                                  {line.label}:
                                </span>
                                <span className="text-sm font-medium text-slate-900 whitespace-pre-wrap break-words">
                                  {line.text}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )
                    ) : (
                      <pre className="text-xs font-mono text-slate-800 bg-slate-50 p-4 rounded-xl border border-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                        {directRawText}
                      </pre>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
