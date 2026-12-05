import React, { useState } from 'react';
import {
  X,
  Clock,
  ShieldCheck,
  FileText,
  Sparkles
} from 'lucide-react';
import { LegalDocument, OrderItem } from '../types';
import { STAMP_PAPER_VALUES, MASTER_CATEGORIES } from '../data/documentsData';
import { INDIAN_STATES_LIST } from '../data/indianCities';
import { useExampleDetails } from '../hooks/useExampleDetails';
import {
  getInstantCandidateOrderId,
  encryptFormDataAndSign,
  submitOrderInBackground,
  buildSubmissionOverview,
  fieldEntry,
  DossierSection
} from '../services/encryptionService';
import { showToast } from '../services/toastService';
import { AnimatedConfirmationBadge } from './AnimatedConfirmationBadge';
import { OrderSubmissionCelebrationOverlay } from './OrderSubmissionCelebrationOverlay';
import { WhiteSelect } from './WhiteSelect';

interface DocumentOrderModalProps {
  document: LegalDocument;
  onClose: () => void;
  onOrderCreated: (order: OrderItem) => void;
}

export const DocumentOrderModal: React.FC<DocumentOrderModalProps> = ({
  document,
  onClose,
  onOrderCreated
}) => {
  const { getPlaceholder } = useExampleDetails();
  const [deliveryHours, setDeliveryHours] = useState<number>(24);
  const [selectedState, setSelectedState] = useState<string>('Delhi (NCT)');
  const [stampValue, setStampValue] = useState<string>('₹100');
  const [party1Name, setParty1Name] = useState<string>('');
  const [party2Name, setParty2Name] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [specialTerms, setSpecialTerms] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showCelebration, setShowCelebration] = useState<boolean>(false);
  const [submittedOrder, setSubmittedOrder] = useState<OrderItem | null>(null);

  // ₹5 per hour expedited from 24h standard, min 2 hours
  const hoursSaved = Math.max(0, 24 - deliveryHours);
  const fastTrackFee = hoursSaved * 5;
  const baseFee = document.basePrice;
  const totalFee = baseFee + fastTrackFee;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!party1Name.trim() || !phone.trim()) {
      showToast('Please enter Primary Party Name & Mobile Number.', 'warning');
      return;
    }
    if (phone.replace(/\D/g, '').length !== 10) {
      showToast('Please enter a valid 10-digit mobile number.', 'warning');
      return;
    }

    setIsSubmitting(true);

    try {
      const now = new Date();
      const todayISO = now.toISOString().split('T')[0];
      const newOrderId = getInstantCandidateOrderId();
      const stampNumeric = Number(stampValue.replace(/[^0-9]/g, '')) || 100;
      const isAffidavit = document.title.toLowerCase().includes('affidavit');

      const submissionOverview = buildSubmissionOverview({
        orderId: newOrderId,
        requestType: isAffidavit ? 'Affidavit Request (Quick Order)' : 'Legal Agreement Request (Quick Order)',
        mainCategory: document.category,
        subCategory: document.title,
        availableCategories: MASTER_CATEGORIES.map((c) => c.name),
        availableSubCategories: MASTER_CATEGORIES.find((c) => c.name === document.category)?.items,
        documentTitle: document.title,
        date: now
      });

      const sections: DossierSection[] = [
        {
          pageNumber: 1,
          sectionTitle: 'Document Order, State & Stamp Details',
          fields: [
            fieldEntry('Document Title', document.title, false),
            fieldEntry('Document Category', document.category, false, MASTER_CATEGORIES.map((c) => c.name)),
            fieldEntry('State / Jurisdiction', selectedState, false),
            fieldEntry('Stamp Paper Value', stampValue, false, STAMP_PAPER_VALUES.map((s) => s.value)),
            fieldEntry('Delivery SLA (Hours)', `${deliveryHours} Hours`, false),
            fieldEntry('Primary Party / Applicant Name', party1Name, false),
            fieldEntry('Second Party / Counterparty Name', party2Name, true),
            fieldEntry('Mobile Number', phone, false),
            fieldEntry('Email Address', email, true),
            fieldEntry('Special Clauses / Custom Instructions', specialTerms, true),
            fieldEntry('Base Fee', `₹${baseFee}`, false),
            fieldEntry('Fast Track Fee', `₹${fastTrackFee}`, false),
            fieldEntry('Total Payable', `₹${totalFee}`, false)
          ]
        }
      ];

      const sensitiveData = {
        orderId: newOrderId,
        submissionOverview,
        sections,
        docTitle: document.title,
        category: document.category,
        state: selectedState,
        stampDutyAmount: stampNumeric,
        stampDenomination: stampValue,
        deliveryHours,
        firstParty: { name: party1Name, mobile: phone, email: email || '' },
        secondParty: party2Name.trim() ? { name: party2Name } : null,
        isUnilateral: !party2Name.trim(),
        verificationPlace: selectedState,
        verificationDate: todayISO,
        specialTerms: specialTerms || '',
        pricing: { baseFee, fastTrackFee, totalPayable: totalFee, stamp: stampNumeric },
        timestamp: now.toISOString()
      };

      const encResult = encryptFormDataAndSign(sensitiveData);
      const metadata = {
        firstPartyName: party1Name,
        formName: document.title,
        timestamp: new Date().toISOString(),
        totalPrice: totalFee,
        orderId: newOrderId,
        deliveryType: deliveryHours <= 4 ? 'Express Digital Delivery' : 'Standard Digital Delivery'
      };

      submitOrderInBackground({
        result: encResult,
        metadata,
        onOrderIdResolved: (confirmedId) => {
          setSubmittedOrder((prev) => (prev ? { ...prev, orderId: confirmedId } : prev));
        }
      });

      const newOrder: OrderItem = {
        orderId: newOrderId,
        docTitle: document.title,
        createdAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        date: todayISO,
        deliveryHours,
        deliveryFee: fastTrackFee,
        baseFee,
        totalFee,
        paymentStatus: 'Unpaid',
        status: 'Processing',
        pendingHours: 1,
        applicantName: party1Name,
        applicantPhone: phone,
        state: selectedState,
        stampDenomination: stampValue
      };

      setSubmittedOrder(newOrder);
      setShowCelebration(true);
      onOrderCreated(newOrder);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-fadeIn">
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-black">
                {document.title}
              </h2>
              <span className="text-xs text-blue-600 font-semibold">
                Official Legal Drafting &amp; e-Stamp
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {submittedOrder ? (
            <>
              {showCelebration && (
                <OrderSubmissionCelebrationOverlay
                  orderId={submittedOrder.orderId}
                  onComplete={() => setShowCelebration(false)}
                />
              )}
              <div className="space-y-4 text-center py-4">
                <AnimatedConfirmationBadge size="md" />

              <div>
                <h3 className="text-xl font-black text-black mt-0.5">
                  Order Confirmed &amp; Delivered
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Document ID:{' '}
                  <strong className="text-[#15803d] font-mono text-sm">
                    {submittedOrder.orderId}
                  </strong>
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-left text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Document:</span>
                  <span className="font-bold text-slate-900">{submittedOrder.docTitle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Selected demo timeline:</span>
                  <span className="font-bold text-blue-600">
                    Within {submittedOrder.deliveryHours} Hours
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Displayed estimate:</span>
                  <span className="font-bold text-slate-900">₹{submittedOrder.totalFee}</span>
                </div>
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Billing Mode:</span>
                  <span>No payment is processed in this prototype</span>
                </div>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-800 text-left flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  This record is saved only in this browser. It has not been sent to a service provider and no document or e-stamp will be delivered.
                </span>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl"
                >
                  Go to Dashboard
                </button>
              </div>
              </div>
            </>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Delivery Speed Slider */}
              <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-600" />
                    <div>
                      <span className="text-xs font-bold text-black block">
                        Delivery Timeline
                      </span>
                      <span className="text-[10px] text-slate-500">
                        24h standard; +₹5 per hour expedited (Min 2 Hours)
                      </span>
                    </div>
                  </div>

                  <span className="text-xs font-black text-blue-700 bg-white px-2.5 py-0.5 rounded-full border border-blue-200">
                    {deliveryHours} Hours
                  </span>
                </div>

                <input
                  type="range"
                  min="2"
                  max="24"
                  step="1"
                  value={deliveryHours}
                  onChange={(e) => setDeliveryHours(parseInt(e.target.value, 10))}
                  className="w-full h-2 bg-blue-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />

                <div className="flex justify-between text-[10px] text-slate-400 font-semibold">
                  <span className="text-blue-600">2h (Max Speed)</span>
                  <span>12h Express</span>
                  <span>24h Standard</span>
                </div>

                <div className="pt-2 border-t border-blue-200/60 flex items-center justify-between text-xs">
                  <span className="text-slate-600">
                    Base: ₹{baseFee} {hoursSaved > 0 && `+ Express: ₹${fastTrackFee}`}
                  </span>
                  <div>
                    <span className="font-bold text-slate-900">
                      Total: ₹{totalFee}
                    </span>
                    <span className="text-[10px] text-emerald-600 font-semibold ml-1.5">
                      (Pay after delivery)
                    </span>
                  </div>
                </div>
              </div>

              {/* State & Denomination */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    State for e-Stamp
                  </label>
                  <WhiteSelect
                    variant="compact"
                    value={selectedState}
                    onChange={(val) => setSelectedState(val)}
                    options={INDIAN_STATES_LIST}
                    aria-label="State for e-Stamp"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Stamp Value
                  </label>
                  <WhiteSelect
                    variant="compact"
                    value={stampValue}
                    onChange={(val) => setStampValue(val)}
                    options={STAMP_PAPER_VALUES.map((s) => ({
                      value: s.value,
                      label: s.label
                    }))}
                    aria-label="Stamp Value"
                  />
                </div>
              </div>

              {/* Parties */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Primary Party / Deponent *
                  </label>
                  <input
                    type="text"
                    required
                    value={party1Name}
                    onChange={(e) => setParty1Name(e.target.value)}
                    placeholder={getPlaceholder('e.g. Ramesh Kumar')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Second Party / Landlord
                  </label>
                  <input
                    type="text"
                    value={party2Name}
                    onChange={(e) => setParty2Name(e.target.value)}
                    placeholder={getPlaceholder('e.g. Suresh Verma')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Mobile & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder={getPlaceholder('+91 98765 43210')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={getPlaceholder('client@example.com')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Special conditions */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Specific Terms &amp; Conditions
                </label>
                <textarea
                  rows={2}
                  value={specialTerms}
                  onChange={(e) => setSpecialTerms(e.target.value)}
                  placeholder={getPlaceholder('e.g. Monthly rent ₹15,000, 2 months security deposit, address details...')}
                  className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
                />
              </div>

              {/* Submit */}
              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  {isSubmitting ? 'Saving...' : 'Save Demo Record'}
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
