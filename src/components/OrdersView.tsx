/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Orders Tab Component
 * Specifications:
 * 1. Top primary category tabs:
 *    - "Legal Document Requests" (Blue theme, nested Forms [default] | Requests tabs)
 *    - "Registration & Compliance Leads" (Green theme, nested Forms | Requests [default] tabs)
 * 2. Smart classification covers all 27+ Legal Documents & all Registration / Filing / Insurance / Bank / Web leads
 * 3. Clean filter dropdown & Search Bar + Refresh + Unlock Payload
 * 4. Card layout adapts cleanly for full Form submissions & lightweight Quick Requests with single "View" button
 */

import React, { useState } from 'react';
import { Order, OrderCategory } from '../types';
import { formatDateStandard } from '../utils/dateTime';
import { REQUEST_GROUP_IDS } from '../utils/templates';
import { extractNestedOrderContext } from '../utils/formFieldExtractor';
import { classifyOrder, extractShowStatus } from '../utils/orderClassification';
import { inspectOrderAadhaarStatus } from '../utils/aadhaarHelpers';
import {
  Search,
  FileText,
  Building2,
  CheckCircle2,
  Clock,
  ChevronRight,
  ChevronDown,
  User,
  Phone,
  Mail,
  MapPin,
  KeyRound,
  Inbox,
  RefreshCw,
  AlertCircle,
  ClipboardList,
  MessageSquarePlus,
  ShieldAlert
} from 'lucide-react';

interface OrdersViewProps {
  orders: Order[];
  onSelectOrderForView: (order: Order) => void;
  onCompleteAadhaar?: (order: Order) => void;
  onOpenUnlocker?: () => void;
  onRefreshOrders?: () => void;
  isRefreshing?: boolean;
  syncWarning?: string | null;
}

type SubmissionKindTab = 'form' | 'request';

const isPresentValue = (val?: string | null): boolean => {
  const t = String(val || '').trim();
  return Boolean(t) && !/^(client|customer|n\/a|na|unknown|none|null|undefined|not provided|not filled|-+|_+)$/i.test(t);
};

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  onSelectOrderForView,
  onCompleteAadhaar,
  onOpenUnlocker,
  onRefreshOrders,
  isRefreshing = false,
  syncWarning = null
}) => {
  const [selectedCategory, setSelectedCategory] = useState<OrderCategory>('legal');
  // Legal defaults to 'form'; Registration & Compliance defaults to 'request'
  const [legalSubTab, setLegalSubTab] = useState<SubmissionKindTab>('form');
  const [regSubTab, setRegSubTab] = useState<SubmissionKindTab>('request');
  const [searchQuery, setSearchQuery] = useState('');

  // Dropdown filter state
  const [legalDocFilter, setLegalDocFilter] = useState<
    'all' | 'affidavits' | 'agreements' | 'noc_leases' | 'requests_group' | 'normal_doc'
  >('all');
  const [regSubFilter, setRegSubFilter] = useState<
    'all' | 'all_states' | 'filing_notices' | 'insurance_registration' | 'bank_loans' | 'website'
  >('all');

  const classifiedOrders = orders.map((order) => ({
    order,
    meta: classifyOrder(order)
  }));

  const legalEntries = classifiedOrders.filter((item) => item.meta.category === 'legal');
  const regEntries = classifiedOrders.filter((item) => item.meta.category === 'registration');

  const legalFormsCount = legalEntries.filter((item) => item.meta.submissionKind === 'form').length;
  const legalRequestsCount = legalEntries.filter((item) => item.meta.submissionKind === 'request').length;

  const regFormsCount = regEntries.filter((item) => item.meta.submissionKind === 'form').length;
  const regRequestsCount = regEntries.filter((item) => item.meta.submissionKind === 'request').length;

  const activeSubTab: SubmissionKindTab = selectedCategory === 'legal' ? legalSubTab : regSubTab;
  const isGreenTheme = selectedCategory === 'registration';

  const matchesLegalDocDropdown = (order: Order): boolean => {
    if (legalDocFilter === 'all') return true;
    const isLegacyRequestGroup =
      order.legalGroup === 'requests' || REQUEST_GROUP_IDS.includes(order.formType);
    if (legalDocFilter === 'requests_group') return isLegacyRequestGroup;
    if (legalDocFilter === 'normal_doc') return !isLegacyRequestGroup;

    const titleText = `${order.formName || ''} ${order.formType || ''} ${order.subCategory || ''} ${order.legalData?.documentTitle || ''}`.toLowerCase();
    if (legalDocFilter === 'affidavits') {
      return /affidavit|एफिडेविट|declaration|consent/.test(titleText);
    }
    if (legalDocFilter === 'noc_leases') {
      return /noc|rent|rental|lease|sublease|deed/.test(titleText);
    }
    if (legalDocFilter === 'agreements') {
      return /agreement|contract|nda|release|transfer|sponsor|influencer|freelanc|founder|vendor|supplier|sales|used\s*phone|old\s*phone|laptop|gadget|gajist|electronic|vehicle/.test(
        titleText
      );
    }
    return true;
  };

  // Filter logic
  const filteredOrders = classifiedOrders
    .filter(({ order, meta }) => {
      // 1. Primary Category (Legal Document Requests vs Registration & Compliance Leads)
      if (meta.category !== selectedCategory) return false;

      // 2. Forms vs Requests secondary toggle
      if (meta.submissionKind !== activeSubTab) return false;

      // 3. Dropdown Sub-Filter
      if (selectedCategory === 'legal') {
        if (!matchesLegalDocDropdown(order)) return false;
      } else {
        if (regSubFilter !== 'all') {
          const orderSub = meta.subCategory || order.subCategory || 'all_states';
          if (orderSub !== regSubFilter) return false;
        }
      }

      // 4. Search query (null-safe across flat and nested fields)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const nestedCtx = extractNestedOrderContext(order);
        const p1 = (
          order.legalData?.party1?.fullName ||
          order.registrationData?.applicantName ||
          nestedCtx.party1.fullName ||
          nestedCtx.clientName ||
          order.clientName ||
          ''
        ).toLowerCase();
        const fn = (order.formName || '').toLowerCase();
        const id = (order.id || '').toLowerCase();
        const phone = (
          order.legalData?.party1?.phone ||
          order.registrationData?.contactNumber ||
          nestedCtx.party1.phone ||
          nestedCtx.clientPhone ||
          order.clientPhone ||
          ''
        ).toLowerCase();
        const email = (
          order.legalData?.party1?.email ||
          order.registrationData?.email ||
          nestedCtx.party1.email ||
          nestedCtx.clientEmail ||
          order.clientEmail ||
          ''
        ).toLowerCase();
        if (
          !p1.includes(q) &&
          !fn.includes(q) &&
          !id.includes(q) &&
          !phone.includes(q) &&
          !email.includes(q)
        ) {
          return false;
        }
      }

      return true;
    })
    .map((item) => item);

  const handleSelectPrimaryCategory = (category: OrderCategory) => {
    setSelectedCategory(category);
    if (category === 'legal') {
      // Legal defaults to Forms
      setLegalSubTab('form');
      setLegalDocFilter('all');
    } else {
      // Registration & Compliance defaults to Requests
      setRegSubTab('request');
      setRegSubFilter('all');
    }
  };

  return (
    <div className="space-y-4 pb-20">
      {/* 1. Top Primary Category Switch Tabs */}
      <div className="bg-white rounded-xl border border-gray-200 p-2 shadow-xs">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleSelectPrimaryCategory('legal')}
            className={`flex items-center justify-center gap-2 py-3 px-3 sm:px-4 rounded-lg font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              selectedCategory === 'legal'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-50 border border-gray-200'
            }`}
          >
            <FileText
              className={`w-4 h-4 shrink-0 ${
                selectedCategory === 'legal' ? 'text-white' : 'text-blue-600'
              }`}
            />
            <span className="truncate">Legal Document Requests</span>
            <span
              className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                selectedCategory === 'legal'
                  ? 'bg-blue-500/50 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {legalEntries.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectPrimaryCategory('registration')}
            className={`flex items-center justify-center gap-2 py-3 px-3 sm:px-4 rounded-lg font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              selectedCategory === 'registration'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-50 border border-gray-200'
            }`}
          >
            <Building2
              className={`w-4 h-4 shrink-0 ${
                selectedCategory === 'registration' ? 'text-white' : 'text-emerald-600'
              }`}
            />
            <span className="truncate">Registration &amp; Compliance Leads</span>
            <span
              className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                selectedCategory === 'registration'
                  ? 'bg-emerald-500/50 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {regEntries.length}
            </span>
          </button>
        </div>
      </div>

      {/* 2. Secondary Swipe Bar: Forms vs Requests (Blue for Legal, Green for Registration) */}
      <div className="bg-white rounded-xl border border-gray-200 p-1.5 shadow-xs">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              selectedCategory === 'legal' ? setLegalSubTab('form') : setRegSubTab('form')
            }
            className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeSubTab === 'form'
                ? isGreenTheme
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-50 border border-gray-200'
            }`}
          >
            <ClipboardList
              className={`w-4 h-4 shrink-0 ${
                activeSubTab === 'form'
                  ? 'text-white'
                  : isGreenTheme
                    ? 'text-emerald-600'
                    : 'text-blue-600'
              }`}
            />
            <span>Forms</span>
            <span
              className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded ${
                activeSubTab === 'form'
                  ? isGreenTheme
                    ? 'bg-emerald-500/50 text-white'
                    : 'bg-blue-500/50 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {selectedCategory === 'legal' ? legalFormsCount : regFormsCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              selectedCategory === 'legal' ? setLegalSubTab('request') : setRegSubTab('request')
            }
            className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeSubTab === 'request'
                ? isGreenTheme
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-50 border border-gray-200'
            }`}
          >
            <MessageSquarePlus
              className={`w-4 h-4 shrink-0 ${
                activeSubTab === 'request'
                  ? 'text-white'
                  : isGreenTheme
                    ? 'text-emerald-600'
                    : 'text-blue-600'
              }`}
            />
            <span>Requests</span>
            <span
              className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded ${
                activeSubTab === 'request'
                  ? isGreenTheme
                    ? 'bg-emerald-500/50 text-white'
                    : 'bg-blue-500/50 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {selectedCategory === 'legal' ? legalRequestsCount : regRequestsCount}
            </span>
          </button>
        </div>
      </div>

      {/* 3. Search Bar + Clean White Dropdown Menu + Refresh + Unlock Action */}
      <div className="bg-white rounded-xl border border-gray-200 p-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Search input */}
        <div className="flex-1 min-w-[220px] relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeSubTab === 'request'
                ? 'Search by Client Name, Service / Form, Mobile, ID...'
                : 'Search by First Party Name, Form Name, Mobile, ID...'
            }
            className={`w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-2 bg-white placeholder-slate-400 ${
              isGreenTheme ? 'focus:ring-emerald-500' : 'focus:ring-blue-500'
            }`}
          />
        </div>

        {/* White Dropdown Menu & Quick Inbound Unlock */}
        <div className="flex flex-wrap items-center gap-2">
          {selectedCategory === 'legal' ? (
            <div className="relative">
              <select
                value={legalDocFilter}
                onChange={(e) => setLegalDocFilter(e.target.value as any)}
                className="appearance-none text-xs font-bold px-4 py-2 pr-8 rounded-lg border border-gray-300 bg-white text-slate-800 shadow-2xs hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer min-w-[155px]"
              >
                <option value="all">All Legal Documents</option>
                <option value="affidavits">Affidavits &amp; Declarations</option>
                <option value="agreements">Agreements &amp; Contracts</option>
                <option value="noc_leases">NOC &amp; Rent / Lease Deeds</option>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          ) : (
            <div className="relative">
              <select
                value={regSubFilter}
                onChange={(e) => setRegSubFilter(e.target.value as any)}
                className="appearance-none text-xs font-bold px-4 py-2 pr-8 rounded-lg border border-gray-300 bg-white text-slate-800 shadow-2xs hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer min-w-[175px]"
              >
                <option value="all">All Categories</option>
                <option value="all_states">Registrations &amp; Licenses (All States)</option>
                <option value="filing_notices">Filings &amp; Notices</option>
                <option value="insurance_registration">Vehicle Insurance</option>
                <option value="bank_loans">Bank &amp; Mudra Loans</option>
                <option value="website">Website, Logo &amp; Domain</option>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          )}

          {onRefreshOrders && (
            <button
              type="button"
              onClick={onRefreshOrders}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-gray-300 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh Orders from Main Database"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}

          {onOpenUnlocker && (
            <button
              type="button"
              onClick={onOpenUnlocker}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                isGreenTheme
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                  : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
              }`}
              title="Unlock Inbound Order from Website A"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Unlock Payload</span>
            </button>
          )}
        </div>
      </div>

      {syncWarning && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="truncate font-medium">Main Database Sync Notice: {syncWarning}</span>
          </div>
          {onRefreshOrders && (
            <button
              type="button"
              onClick={onRefreshOrders}
              disabled={isRefreshing}
              className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold shrink-0 cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* 4. Orders List */}
      <div className="space-y-3.5">
        {filteredOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center max-w-lg mx-auto my-6 space-y-3">
            <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Inbox className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-slate-800">
              {selectedCategory === 'legal'
                ? activeSubTab === 'form'
                  ? 'No Legal Document Forms Yet'
                  : 'No Legal Document Requests Yet'
                : activeSubTab === 'form'
                  ? 'No Registration & Compliance Forms Yet'
                  : 'No Registration & Compliance Requests Yet'}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {activeSubTab === 'request'
                ? 'Quick client requests submitted with Selected Form/Service, Full Name, Mobile Number, and optional Email/Address will appear here.'
                : 'Complete submitted forms from Website A, or payloads unlocked with your Master Key, will appear here in real-time.'}
            </p>
            {onOpenUnlocker && (
              <button
                type="button"
                onClick={onOpenUnlocker}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white shadow-xs transition-colors cursor-pointer ${
                  isGreenTheme ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Unlock Inbound Payload from Website A</span>
              </button>
            )}
          </div>
        ) : (
          filteredOrders.map(({ order, meta }) => {
            const hasStamp = Boolean(order.stampData?.verified);
            const dateStd = formatDateStandard(order.createdAt);
            const nestedCtx = extractNestedOrderContext(order);
            const party1Name =
              order.legalData?.party1?.fullName ||
              order.registrationData?.applicantName ||
              nestedCtx.party1.fullName ||
              nestedCtx.clientName ||
              order.clientName ||
              'Client';
            const contactPhone =
              order.legalData?.party1?.phone ||
              order.registrationData?.contactNumber ||
              nestedCtx.party1.phone ||
              nestedCtx.clientPhone ||
              (isPresentValue(order.clientPhone) ? order.clientPhone : '—');
            const contactEmail =
              order.legalData?.party1?.email ||
              order.registrationData?.email ||
              nestedCtx.party1.email ||
              nestedCtx.clientEmail ||
              (isPresentValue(order.clientEmail) ? order.clientEmail : '');
            const clientAddress =
              order.legalData?.party1?.address ||
              order.registrationData?.businessAddress ||
              nestedCtx.party1.address ||
              (order.rawPayload && isPresentValue(order.rawPayload.address) ? String(order.rawPayload.address) : '') ||
              (order.rawPayload && isPresentValue(order.rawPayload.fullAddress)
                ? String(order.rawPayload.fullAddress)
                : '');

            const isQuickRequest = meta.submissionKind === 'request';
            const showStatusHint = extractShowStatus(order);
            const is1HourCallback = /1[\s-]*hour(?:s|e)?\s*(?:call|callback|request)|callback/i.test(
              `${order.formName || ''} ${order.rawPayload?.requestType || ''} ${order.rawPayload?.deliveryType || ''} ${showStatusHint}`
            );
            const stampDutyAmt = Number(nestedCtx.stampDutyValue || order.stampDutyValue || 0) || 0;
            const aadhaarInfo = inspectOrderAadhaarStatus(order);
            const needsAadhaarCompletion = aadhaarInfo.needsCompletion;

            return (
              <div
                key={order.id}
                className={`bg-white rounded-xl transition-all hover:shadow-md overflow-hidden ${
                  needsAadhaarCompletion
                    ? 'border-[3px] border-black shadow-md'
                    : `border border-gray-200 shadow-xs ${
                        isGreenTheme ? 'hover:border-emerald-400' : 'hover:border-blue-400'
                      }`
                }`}
              >
                <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  {/* Left Column */}
                  <div className="space-y-1 flex-1 min-w-0">
                    <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight uppercase leading-snug">
                      {order.formName}
                    </h2>

                    <div
                      className={`font-mono text-xs font-bold tracking-wide ${
                        isGreenTheme ? 'text-emerald-600' : 'text-blue-600'
                      }`}
                    >
                      {order.id}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-800 pt-0.5">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-slate-500">
                        {isQuickRequest ? 'Full Name:' : selectedCategory === 'registration' ? 'Applicant:' : 'First Party:'}
                      </span>
                      <strong className="text-slate-900">{party1Name}</strong>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-800">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-slate-500">Mobile:</span>
                      <span className="font-mono font-medium text-slate-900">{contactPhone}</span>
                    </div>

                    {isPresentValue(contactEmail) && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-800">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="text-slate-500">Email:</span>
                        <span className="font-medium text-slate-900 break-all">{contactEmail}</span>
                      </div>
                    )}

                    {isQuickRequest && isPresentValue(clientAddress) && (
                      <div className="flex items-start gap-1.5 text-xs text-slate-800">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span className="text-slate-500 shrink-0">Address:</span>
                        <span className="font-medium text-slate-900">{clientAddress}</span>
                      </div>
                    )}

                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      {isQuickRequest ? (
                        <div
                          className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                            isGreenTheme
                              ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                              : 'text-blue-700 bg-blue-50 border-blue-200'
                          }`}
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span>{is1HourCallback ? '1-Hour Callback Request' : 'Quick Request'}</span>
                        </div>
                      ) : hasStamp ? (
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>e-Stamp Attached: {order.stampData?.uin}</span>
                        </div>
                      ) : selectedCategory === 'legal' ? (
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          <span>e-Stamp Pending</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          <ClipboardList className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Full Compliance Form</span>
                        </div>
                      )}

                      {order.photoUrl && (
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                          <span>Photo Attached</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="flex sm:flex-col items-end justify-between sm:justify-start gap-3 border-t sm:border-t-0 pt-3 sm:pt-0 border-gray-100 shrink-0">
                    <div className="text-right">
                      {!isQuickRequest && selectedCategory === 'legal' && (
                        <>
                          <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">
                            Stamp Paper Price
                          </span>
                          <div className="text-lg sm:text-xl font-black font-mono text-blue-600 leading-tight">
                            ₹ {stampDutyAmt}
                          </div>
                        </>
                      )}
                      {selectedCategory === 'registration' && stampDutyAmt > 0 && (
                        <>
                          <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">
                            Fee / Stamp
                          </span>
                          <div className="text-lg sm:text-xl font-black font-mono text-emerald-600 leading-tight">
                            ₹ {stampDutyAmt}
                          </div>
                        </>
                      )}
                      <span className="text-[11px] text-slate-500 font-medium block mt-0.5">
                        Date: {dateStd}
                      </span>
                    </div>

                    {/* Single "View" Button */}
                    <button
                      type="button"
                      onClick={() => onSelectOrderForView(order)}
                      className={`flex items-center gap-1 px-4 py-2 rounded-lg text-xs font-bold text-white shadow-sm transition-all active:scale-95 cursor-pointer ${
                        isGreenTheme
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      <span>View</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Complete Aadhaar Card Number bar (shown directly below card when masked Aadhaar / status=yes is present) */}
                {needsAadhaarCompletion && (
                  <div className="border-t-2 border-black bg-slate-50 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldAlert className="w-4 h-4 text-slate-950 shrink-0" />
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-black text-slate-950 block leading-snug">
                          Complete Aadhaar Card Number
                        </span>
                        <span className="text-[11px] font-mono text-slate-600 block">
                          {aadhaarInfo.pendingEntries.map((e) => e.currentValue).join(' • ')}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onCompleteAadhaar?.(order)}
                      className="px-4 py-2 rounded-lg text-xs font-black bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all active:scale-95 cursor-pointer shrink-0"
                    >
                      Complete
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
