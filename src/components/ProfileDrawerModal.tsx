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
 */

import React, { useState, useEffect } from 'react';
import { Order } from '../types';
import { formatDateStandard } from '../utils/dateTime';
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Send,
  User,
  ChevronRight,
  AlertCircle
} from 'lucide-react';

export type ProfileSection =
  | 'hub'
  | 'confirmed'
  | 'cancelled'
  | 'pending'
  | 'submit_request';

interface ProfileDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: Order[];
  onConfirmOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string, reason?: string) => void;
  onSelectOrderForView: (order: Order) => void;
  navTick?: number;
}

export const ProfileDrawerModal: React.FC<ProfileDrawerModalProps> = ({
  isOpen,
  onClose,
  orders,
  onConfirmOrder,
  onCancelOrder,
  onSelectOrderForView,
  navTick = 0
}) => {
  const [activeSection, setActiveSection] = useState<ProfileSection>('hub');

  useEffect(() => {
    if (isOpen) {
      setActiveSection('hub');
    }
  }, [isOpen, navTick]);

  if (!isOpen) return null;

  const confirmedOrders = orders.filter(
    (o) => o.status === 'confirmed' || o.status === 'confirmed_stamp_attached'
  );
  const cancelledOrders = orders.filter((o) => o.status === 'cancelled');
  const pendingOrders = orders.filter(
    (o) => !o.stampData?.verified && o.status !== 'confirmed' && o.status !== 'cancelled'
  );
  const submitRequests = orders.filter((o) => o.status !== 'cancelled');

  // ================= MAIN PROFILE HUB (4 FULL-WIDTH STACKED VERTICAL OPTIONS) =================
  if (activeSection === 'hub') {
    return (
      <div className="space-y-6 pb-16 max-w-4xl mx-auto">
        {/* Top Bar */}
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Orders</span>
            </button>

            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                  Profile &amp; Order Management
                </h1>
                <p className="text-xs text-slate-500 truncate">
                  Select an option below to open its dedicated view.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Vertical Stacked Full-Width Option Cards */}
        <div className="grid grid-cols-1 gap-4">
          {/* 1. Confirmed */}
          <button
            type="button"
            onClick={() => setActiveSection('confirmed')}
            className="w-full text-left bg-white hover:bg-emerald-50/40 border border-slate-200 hover:border-emerald-400 rounded-2xl p-5 shadow-xs transition-all flex items-center justify-between gap-4 cursor-pointer group"
          >
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Confirmed
                  </h2>
                  <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    {confirmedOrders.length}
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  View approved orders with verified e-Stamp paper attached and confirmation complete.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>

          {/* 2. Cancelled */}
          <button
            type="button"
            onClick={() => setActiveSection('cancelled')}
            className="w-full text-left bg-white hover:bg-red-50/40 border border-slate-200 hover:border-red-400 rounded-2xl p-5 shadow-xs transition-all flex items-center justify-between gap-4 cursor-pointer group"
          >
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Cancelled
                  </h2>
                  <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-200">
                    {cancelledOrders.length}
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Review all cancelled orders and inspect their archived form details.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-red-600 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>

          {/* 3. Pending */}
          <button
            type="button"
            onClick={() => setActiveSection('pending')}
            className="w-full text-left bg-white hover:bg-amber-50/40 border border-slate-200 hover:border-amber-400 rounded-2xl p-5 shadow-xs transition-all flex items-center justify-between gap-4 cursor-pointer group"
          >
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Pending
                  </h2>
                  <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                    {pendingOrders.length}
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Track orders waiting for e-Stamp paper upload before final confirmation.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>

          {/* 4. Submit Request */}
          <button
            type="button"
            onClick={() => setActiveSection('submit_request')}
            className="w-full text-left bg-white hover:bg-blue-50/40 border border-slate-200 hover:border-blue-400 rounded-2xl p-5 shadow-xs transition-all flex items-center justify-between gap-4 cursor-pointer group"
          >
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Submit Request
                  </h2>
                  <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                    {submitRequests.length}
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Review incoming submissions, approve orders with attached e-Stamp, or cancel requests.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>
        </div>
      </div>
    );
  }

  const sectionMetaMap: Record<
    Exclude<ProfileSection, 'hub'>,
    { title: string; subtitle: string; count: number }
  > = {
    confirmed: {
      title: 'Confirmed Orders',
      subtitle: 'e-Stamp attached & approved in Submit Request',
      count: confirmedOrders.length
    },
    cancelled: {
      title: 'Cancelled Orders',
      subtitle: 'Orders marked as cancelled',
      count: cancelledOrders.length
    },
    pending: {
      title: 'Pending Orders',
      subtitle: 'Orders where e-Stamp paper is not attached yet',
      count: pendingOrders.length
    },
    submit_request: {
      title: 'Submit Request',
      subtitle: 'Review queue with Confirm & Cancel actions',
      count: submitRequests.length
    }
  };

  const currentMeta = sectionMetaMap[activeSection];

  return (
    <div className="space-y-5 pb-20 max-w-6xl mx-auto">
      {/* Dedicated Sub-Screen Header with Back to Profile */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveSection('hub')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Profile</span>
          </button>

          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              {currentMeta.title}
            </h2>
            <p className="text-xs text-slate-500 truncate">{currentMeta.subtitle}</p>
          </div>
        </div>

        <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
          {currentMeta.count} {currentMeta.count === 1 ? 'Record' : 'Records'}
        </span>
      </div>

      {/* ================= SECTION 1: CONFIRMED ================= */}
      {activeSection === 'confirmed' && (
        <div className="space-y-3">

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
    </div>
  );
};
