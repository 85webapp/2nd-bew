import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Phone,
  MessageCircle,
  Clock
} from 'lucide-react';
import { ServiceCategory, SERVICE_CATEGORIES } from '../data/servicesData';
import { VoiceGuidanceButton } from './VoiceGuidanceButton';
import { ttsService } from '../services/textToSpeechService';
import { playServiceVoice, stopServiceVoice } from '../services/googleVoiceGuidance';
import { useExampleDetails } from '../hooks/useExampleDetails';
import {
  encryptFormDataAndSign,
  submitOrderInBackground,
  getInstantCandidateOrderId,
  prefetchWizardNetworking,
  playConfirmationChime,
  buildSubmissionOverview,
  fieldEntry,
  checkboxEntry,
  DossierSection
} from '../services/encryptionService';
import { AnimatedConfirmationBadge } from './AnimatedConfirmationBadge';
import { showToast } from '../services/toastService';
import { AddressFieldGroup } from './AddressFieldGroup';
import { CircleIndicator, optionCardClass } from './OptionControl';
import { QuickCallbackRequestPanel } from './QuickCallbackRequestPanel';
import { WhiteSelect } from './WhiteSelect';

interface ServiceFormViewProps {
  category: ServiceCategory;
  title: string;
  onBack: () => void;
}

export const ServiceFormView: React.FC<ServiceFormViewProps> = ({
  category,
  title: initialTitle,
  onBack
}) => {
  const { getPlaceholder } = useExampleDetails();
  const [selectedTitle, setSelectedTitle] = useState(initialTitle);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [referenceId, setReferenceId] = useState('');

  useEffect(() => {
    prefetchWizardNetworking();
    return () => {
      ttsService.stop();
      stopServiceVoice();
    };
  }, []);

  // Common Contact fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  // Insurance specific fields
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [chassisNumber, setChassisNumber] = useState('');
  const [engineNumber, setEngineNumber] = useState('');
  const [policyExpired, setPolicyExpired] = useState<'yes' | 'no'>('no');
  const [policyType, setPolicyType] = useState<'comprehensive' | 'third_party'>('comprehensive');
  const handleVehicleNumberChange = (raw: string) => {
    const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    let p1 = '';
    let p2 = '';
    let p3 = '';
    let p4 = '';

    let i = 0;
    while (i < clean.length && p1.length < 2) {
      if (/[A-Z]/.test(clean[i])) p1 += clean[i];
      i++;
    }
    while (i < clean.length && p2.length < 2) {
      if (/[0-9]/.test(clean[i])) p2 += clean[i];
      i++;
    }
    while (i < clean.length && p3.length < 2) {
      if (/[A-Z]/.test(clean[i])) {
        p3 += clean[i];
      } else if (/[0-9]/.test(clean[i]) && p3.length > 0) {
        break;
      }
      i++;
    }
    while (i < clean.length && p4.length < 4) {
      if (/[0-9]/.test(clean[i])) p4 += clean[i];
      i++;
    }

    const res = [p1, p2, p3, p4].filter(Boolean).join(' ');
    setVehicleNumber(res);
  };

  const [insuranceNotes, setInsuranceNotes] = useState('');

  // GST Filing specific fields
  const [gstin, setGstin] = useState('');
  const [gstFrequency, setGstFrequency] = useState<'monthly' | 'quarterly'>('monthly');
  const [selectedMonths, setSelectedMonths] = useState<string[]>(['October 2026']);
  const [selectedQuarter, setSelectedQuarter] = useState<string>('Q2 (Jul - Sep 2026)');

  // Income Tax Filing specific fields
  const [panNumber, setPanNumber] = useState('');
  const [assessmentYear, setAssessmentYear] = useState('AY 2026-27 (FY 2025-26)');
  const [incomeSource, setIncomeSource] = useState('Salary');
  const [taxAddress, setTaxAddress] = useState('');

  // Other Filing specific fields
  const [otherFilingAddress, setOtherFilingAddress] = useState('');
  const [whichFilingDetails, setWhichFilingDetails] = useState('');

  // Registrations (Pvt Ltd, LLP, Trademark, FSSAI) fields - NO PAN/GSTIN
  const [businessName, setBusinessName] = useState('');
  const [businessActivity, setBusinessActivity] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');

  // General fallback fields
  const [generalDetails, setGeneralDetails] = useState('');

  // Sync title when props change
  useEffect(() => {
    setSelectedTitle(initialTitle);
  }, [initialTitle]);

  const isInsurance = category.id === 'insurance';
  const isFilings = category.id === 'filings';
  const isRegistrations = category.id === 'registrations';

  const isOtherInsurance = selectedTitle.toLowerCase().includes('other');
  const isGstFiling = selectedTitle.toLowerCase().includes('gst filing');
  const isItrFiling = selectedTitle.toLowerCase().includes('income tax') || selectedTitle.toLowerCase().includes('itr');
  const isOtherFiling = selectedTitle.toLowerCase().includes('other filing');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!name.trim()) {
      showToast('Please enter your full legal name.', 'warning');
      return;
    }
    if (phone.replace(/\D/g, '').length !== 10) {
      showToast('Please enter a valid 10-digit mobile number.', 'warning');
      return;
    }
    if (!emailRegex.test(email.trim())) {
      showToast('Please enter a valid Email Address.', 'warning');
      return;
    }
    if (isItrFiling && !taxAddress.trim()) {
      showToast('Please enter your complete communication address.', 'warning');
      return;
    }
    if (isOtherFiling && !otherFilingAddress.trim()) {
      showToast('Please enter your complete address.', 'warning');
      return;
    }
    const ref = getInstantCandidateOrderId();
    const now = new Date();

    const requestTypeMap: Record<string, string> = {
      registrations: 'Registration Request',
      insurance: 'Insurance Request',
      filings: 'Tax / Compliance Filing Request',
      notices: 'Notice Handling Request',
      website: 'Website & Digital Branding Request',
      'bank-loans': 'Bank Loan & Finance File Request'
    };

    const submissionOverview = buildSubmissionOverview({
      orderId: ref,
      requestType: requestTypeMap[category.id] || `${category.title} Request`,
      mainCategory: category.title,
      subCategory: selectedTitle,
      availableCategories: SERVICE_CATEGORIES.map((c) => c.title),
      availableSubCategories: category.services,
      documentTitle: selectedTitle,
      date: now
    });

    const sections: DossierSection[] = [
      {
        pageNumber: 1,
        sectionTitle: 'Applicant & Service Selection',
        fields: [
          fieldEntry('Category', category.title, false, SERVICE_CATEGORIES.map((c) => c.title)),
          fieldEntry('Selected Service', selectedTitle, false, category.services),
          fieldEntry('Applicant Full Name', name, false),
          fieldEntry('10-Digit Mobile Number', phone, false),
          fieldEntry('Email Address', email, false)
        ]
      }
    ];

    if (isInsurance) {
      sections.push({
        pageNumber: 2,
        sectionTitle: 'Vehicle & Policy Insurance Details',
        fields: [
          fieldEntry('Vehicle Registration Number', vehicleNumber, isOtherInsurance),
          fieldEntry('Chassis Number', chassisNumber, !isOtherInsurance),
          fieldEntry('Engine Number', engineNumber, !isOtherInsurance),
          fieldEntry('Is Current Policy Expired?', policyExpired, false, ['yes', 'no']),
          fieldEntry('Preferred Policy Type', policyType, false, ['comprehensive', 'third_party']),
          fieldEntry('Additional Insurance Notes / Requirements', insuranceNotes, true)
        ]
      });
    } else if (isGstFiling) {
      const gstMonths = ['October 2026', 'September 2026', 'August 2026'];
      const gstQuarters = ['Q2 (Jul - Sep 2026)', 'Q1 (Apr - Jun 2026)', 'Q4 (Jan - Mar 2026)'];
      sections.push({
        pageNumber: 2,
        sectionTitle: 'GST Return Filing Details',
        fields: [
          fieldEntry('15-Digit GSTIN', gstin, true),
          fieldEntry('Filing Frequency', gstFrequency, false, ['monthly', 'quarterly']),
          ...gstMonths.map((m) =>
            checkboxEntry(`Return Month Selected — ${m}`, selectedMonths.includes(m), true)
          ),
          fieldEntry('Selected Return Quarter', gstFrequency === 'quarterly' ? selectedQuarter : '', true, gstQuarters)
        ]
      });
    } else if (isItrFiling) {
      sections.push({
        pageNumber: 2,
        sectionTitle: 'Income Tax Return (ITR) Details',
        fields: [
          fieldEntry('10-Character PAN Number', panNumber, false),
          fieldEntry('Assessment Year', assessmentYear, false, ['AY 2026-27 (FY 2025-26)', 'AY 2025-26 (FY 2024-25)']),
          fieldEntry('Primary Income Source', incomeSource, false, [
            'Salary',
            'Business / Profession',
            'House Property',
            'Capital Gain',
            'Other'
          ]),
          fieldEntry('Residential / Communication Address', taxAddress, false)
        ]
      });
    } else if (isOtherFiling) {
      sections.push({
        pageNumber: 2,
        sectionTitle: 'Other Filing Details',
        fields: [
          fieldEntry('Business / Applicant Address', otherFilingAddress, false),
          fieldEntry('Which Filing / Compliance Needed', whichFilingDetails, false)
        ]
      });
    } else if (isRegistrations) {
      sections.push({
        pageNumber: 2,
        sectionTitle: 'Business Registration Details',
        fields: [
          fieldEntry('Proposed Business / Firm / Brand Name', businessName, false),
          fieldEntry('Business Activity / Scope', businessActivity, true),
          fieldEntry('Registered / Operating Address', businessAddress, true)
        ]
      });
    } else {
      sections.push({
        pageNumber: 2,
        sectionTitle: `${category.title} Specific Requirements`,
        fields: [
          fieldEntry('Business / Brand Name', businessName, true),
          fieldEntry('Notice / Domain / Loan Details & Requirements', generalDetails, false)
        ]
      });
    }

    // 1. Zero-Database Client-Side Encryption
    const sensitiveData = {
      orderId: ref,
      submissionOverview,
      sections,
      category: category.title,
      service: selectedTitle,
      name,
      phone,
      email,
      // Insurance fields
      vehicleNumber: isInsurance ? vehicleNumber : undefined,
      chassisNumber: isInsurance ? chassisNumber : undefined,
      engineNumber: isInsurance ? engineNumber : undefined,
      policyExpired: isInsurance ? policyExpired : undefined,
      policyType: isInsurance ? policyType : undefined,
      insuranceNotes: isInsurance ? insuranceNotes : undefined,
      // GST Filing fields
      gstin: isGstFiling ? gstin : undefined,
      gstFrequency: isGstFiling ? gstFrequency : undefined,
      selectedMonths: isGstFiling ? selectedMonths : undefined,
      selectedQuarter: isGstFiling ? selectedQuarter : undefined,
      // ITR Filing fields
      panNumber: isItrFiling ? panNumber : undefined,
      assessmentYear: isItrFiling ? assessmentYear : undefined,
      incomeSource: isItrFiling ? incomeSource : undefined,
      taxAddress: isItrFiling ? taxAddress : undefined,
      // Other Filing fields
      otherFilingAddress: isOtherFiling ? otherFilingAddress : undefined,
      whichFilingDetails: isOtherFiling ? whichFilingDetails : undefined,
      // Registration / Notice / Website / Loan fields
      businessName,
      businessAddress,
      businessActivity,
      generalDetails,
      timestamp: now.toISOString()
    };
    const encResult = encryptFormDataAndSign(sensitiveData);

    // 2. Directly POST encrypted ciphertext & HMAC signature to Website B API;
    //    Global app counter commits ONLY when transmission succeeds.
    const metadata = {
      firstPartyName: name || 'Service Applicant',
      formName: selectedTitle,
      timestamp: new Date().toISOString(),
      totalPrice: '0',
      orderId: ref,
      deliveryType: 'Service Consultation'
    };

    submitOrderInBackground({
      result: encResult,
      metadata,
      onOrderIdResolved: (confirmedId) => {
        setReferenceId(confirmedId);
      }
    });

    setReferenceId(ref);
    setIsSubmitted(true);
    ttsService.stop();
    stopServiceVoice();
    try {
      playConfirmationChime();
    } catch {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMonthToggle = (month: string) => {
    setSelectedMonths((prev) =>
      prev.includes(month) ? prev.filter((m) => m !== month) : [...prev, month]
    );
  };

  const insuranceServices = SERVICE_CATEGORIES.find((c) => c.id === 'insurance')?.services || [];

  const handleBack = () => {
    ttsService.stop();
    stopServiceVoice();
    onBack();
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-5 animate-fadeIn pb-24 font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Top Navigation Bar with Back button on left and Voice Speaker on right */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-800 py-1.5 px-3 rounded-lg hover:bg-blue-50 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to services</span>
        </button>

        {/* High-Quality Voice Speaker with Tap-To-Stop */}
        <VoiceGuidanceButton serviceTitle={selectedTitle} />
      </div>

      {/* Title & Category Banner */}
      <div className="mb-4">
        <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
          {category.title}
        </span>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-0.5">
          {selectedTitle}
        </h1>
      </div>

      {/* 1-Hour Call Back Guarantee & Direct Call/WhatsApp Strip */}
      {!isRegistrations && (
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/90 rounded-2xl p-4 sm:p-5 mb-6 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>1-Hour Callback Guarantee</span>
                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white uppercase tracking-wider">
                  Fast Track
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5 max-w-xl">
                Submit your details below and our senior compliance executive will call you within 1 hour. Or contact us directly right now:
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="tel:+912109141007"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold border border-slate-300 shadow-2xs transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-blue-600" />
              <span>Call Support</span>
            </a>
            <a
              href={`https://wa.me/912109141007?text=${encodeURIComponent(
                `Hello Cotrix Tax Group, I need assistance with ${selectedTitle}.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Admin</span>
            </a>
          </div>
        </div>
      </div>
      )}

      {isSubmitted ? (
        /* Submission Success Confirmation */
        <div className="bg-white border border-emerald-200 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-sm animate-fadeIn">
          <AnimatedConfirmationBadge size="md" />
          <div>
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider block">
              Order Confirmed &amp; Delivered
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
              Thank You, {name || 'Applicant'}!
            </h2>
            <div className="inline-block mt-2 px-3 py-1 rounded-full bg-slate-100 text-slate-800 font-mono text-xs font-bold">
              Document ID: {referenceId}
            </div>
          </div>

          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Our compliance executive is reviewing your request for <strong className="text-slate-900">{selectedTitle}</strong> and will contact you directly within 1 hour.
          </p>

          <div className="pt-4 flex flex-wrap justify-center gap-3">
            <a
              href="tel:1800120000"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              <span>Call Support</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setIsSubmitted(false);
                setName('');
                setPhone('');
                setEmail('');
                setVehicleNumber('');
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
            >
              <span>Submit Another Request</span>
            </button>
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
            >
              <span>Return to Services</span>
            </button>
          </div>
        </div>
      ) : isRegistrations ? (
        <QuickCallbackRequestPanel
          mode="registration"
          initialItemTitle={selectedTitle}
          categoryLabel={category.title}
          onBack={handleBack}
          onItemChange={setSelectedTitle}
        />
      ) : (
        /* The Tailored Service Application Form */
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-6"
        >
          {/* A. INSURANCE SPECIFIC FORM */}
          {isInsurance && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Which Vehicle Selector */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Which Vehicle Insurance? <span className="text-rose-600">*</span>
                  </label>
                  <WhiteSelect
                    value={selectedTitle}
                    onChange={(nextTitle) => {
                      setSelectedTitle(nextTitle);
                      playServiceVoice(nextTitle, true);
                    }}
                    options={insuranceServices}
                    aria-label="Which Vehicle Insurance"
                  />
                </div>

                {/* Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Owner / Applicant Full Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={getPlaceholder('e.g. Ramesh Kumar Sharma')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* Mobile */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Mobile Number <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-sm font-semibold text-slate-400">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={10}
                      pattern="[0-9]{10}"
                      placeholder={getPlaceholder('9876543210')}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="w-full bg-white border border-slate-300 rounded-xl pl-12 pr-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                {/* Email (Mandatory) */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Email Address <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder={getPlaceholder('e.g. ramesh@example.com')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* Vehicle Registration Number (Single line) */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Vehicle Registration Number {!isOtherInsurance && <span className="text-rose-600">*</span>}
                    {isOtherInsurance && <span className="text-slate-400 font-normal"> (Optional for other vehicles)</span>}
                  </label>
                  <input
                    type="text"
                    required={!isOtherInsurance}
                    maxLength={13}
                    placeholder={getPlaceholder('e.g. UP 84 AB 1234')}
                    value={vehicleNumber}
                    onChange={(e) => handleVehicleNumberChange(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 uppercase"
                  />
                </div>

                {/* Optional Chassis Number (last 6 digits, opens numeric pad) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Chassis Number <span className="text-slate-400 font-normal">(Last 6 digits, optional)</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    placeholder={getPlaceholder('6-Digit Number')}
                    value={chassisNumber}
                    onChange={(e) => setChassisNumber(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* Optional Engine Number (last 6 digits, opens numeric pad) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Engine Number <span className="text-slate-400 font-normal">(Last 6 digits, optional)</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    placeholder={getPlaceholder('6-Digit Number')}
                    value={engineNumber}
                    onChange={(e) => setEngineNumber(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* Current Policy Expired? */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Is Current Policy Expired?
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPolicyExpired('no')}
                      className={optionCardClass(policyExpired === 'no', 'justify-center font-bold')}
                    >
                      <CircleIndicator checked={policyExpired === 'no'} />
                      <span>No (Active)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPolicyExpired('yes')}
                      className={optionCardClass(policyExpired === 'yes', 'justify-center font-bold')}
                    >
                      <CircleIndicator checked={policyExpired === 'yes'} />
                      <span>Yes (Expired)</span>
                    </button>
                  </div>
                </div>

                {/* Policy Type */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Required Policy Coverage
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPolicyType('comprehensive')}
                      className={optionCardClass(policyType === 'comprehensive', 'justify-center font-bold')}
                    >
                      <CircleIndicator checked={policyType === 'comprehensive'} />
                      <span>Comprehensive (1st Party)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPolicyType('third_party')}
                      className={optionCardClass(policyType === 'third_party', 'justify-center font-bold')}
                    >
                      <CircleIndicator checked={policyType === 'third_party'} />
                      <span>Third Party Only</span>
                    </button>
                  </div>
                </div>

                {/* Additional notes / vehicle details */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Vehicle Model / Special Request <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder={getPlaceholder('e.g. Maruti Swift Dzire VXI, 2022 model, looking for maximum NCB discount')}
                    value={insuranceNotes}
                    onChange={(e) => setInsuranceNotes(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>
          )}

          {/* B. FILINGS SPECIFIC FORMS */}
          {isFilings && (
            <div className="space-y-5">
              {/* Common Name, Phone & Mandatory Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Full Legal Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={getPlaceholder('e.g. Ramesh Kumar')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Mobile Number <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-sm font-semibold text-slate-400">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={10}
                      pattern="[0-9]{10}"
                      placeholder={getPlaceholder('9876543210')}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="w-full bg-white border border-slate-300 rounded-xl pl-12 pr-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Email Address <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder={getPlaceholder('e.g. ramesh@example.com')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* GST Filing Form */}
              {isGstFiling && (
                <div className="space-y-4 pt-2 border-t border-slate-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        GSTIN Number <span className="text-slate-400 font-normal">(Optional if pending)</span>
                      </label>
                      <input
                        type="text"
                        maxLength={15}
                        placeholder={getPlaceholder('e.g. 09ABCDE1234F1Z5')}
                        value={gstin}
                        onChange={(e) => setGstin(e.target.value.toUpperCase())}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Filing Frequency
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setGstFrequency('monthly')}
                          className={optionCardClass(gstFrequency === 'monthly', 'justify-center font-bold')}
                        >
                          <CircleIndicator checked={gstFrequency === 'monthly'} />
                          <span>Monthly (GSTR-1 / 3B)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setGstFrequency('quarterly')}
                          className={optionCardClass(gstFrequency === 'quarterly', 'justify-center font-bold')}
                        >
                          <CircleIndicator checked={gstFrequency === 'quarterly'} />
                          <span>Quarterly (QRMP / CMP-08)</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Frequency Selection details */}
                  {gstFrequency === 'monthly' ? (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Select Month(s) to File:
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {['October 2026', 'September 2026', 'August 2026'].map((m) => {
                          const isSel = selectedMonths.includes(m);
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => handleMonthToggle(m)}
                              className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                                isSel
                                  ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                                  : 'border-slate-300 text-slate-700 bg-slate-50 hover:bg-slate-100'
                              }`}
                            >
                              {m}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Select Quarter to File:
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          'Q2 (Jul - Sep 2026)',
                          'Q1 (Apr - Jun 2026)',
                          'Q4 (Jan - Mar 2026)'
                        ].map((q) => {
                          const isSel = selectedQuarter === q;
                          return (
                            <button
                              key={q}
                              type="button"
                              onClick={() => setSelectedQuarter(q)}
                              className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                                isSel
                                  ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                                  : 'border-slate-300 text-slate-700 bg-slate-50 hover:bg-slate-100'
                              }`}
                            >
                              {q}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Income Tax Return (ITR) Filing Form */}
              {isItrFiling && (
                <div className="space-y-4 pt-2 border-t border-slate-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Permanent Account Number (PAN) <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={10}
                        placeholder={getPlaceholder('e.g. ABCDE1234F')}
                        value={panNumber}
                        onChange={(e) => setPanNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Assessment Year
                      </label>
                      <WhiteSelect
                        variant="compact"
                        value={assessmentYear}
                        onChange={(val) => setAssessmentYear(val)}
                        options={[
                          'AY 2026-27 (FY 2025-26)',
                          'AY 2025-26 (FY 2024-25)'
                        ]}
                        aria-label="Assessment Year"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Primary Source of Income
                      </label>
                      <WhiteSelect
                        variant="compact"
                        value={incomeSource}
                        onChange={(val) => setIncomeSource(val)}
                        options={[
                          { value: 'Salary', label: 'Salary (Form 16)' },
                          { value: 'Business / Profession', label: 'Business / Profession (44AD / 44ADA)' },
                          { value: 'House Property', label: 'Rental / House Property' },
                          { value: 'Capital Gain', label: 'Capital Gains (Stock / Mutual Fund / Property)' },
                          { value: 'Other', label: 'Other Sources (Interest / Dividend)' }
                        ]}
                        aria-label="Primary Source of Income"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <AddressFieldGroup
                        label="Communication Address"
                        variant="standard"
                        value={taxAddress}
                        onChangeAddress={(fullAddr) => setTaxAddress(fullAddr)}
                        required
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Other Filing Form */}
              {isOtherFiling && (
                <div className="space-y-4 pt-2 border-t border-slate-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <AddressFieldGroup
                        label="Address"
                        variant="standard"
                        value={otherFilingAddress}
                        onChangeAddress={(fullAddr) => setOtherFilingAddress(fullAddr)}
                        required
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Which Filing Assistance Do You Require? <span className="text-rose-600">*</span>
                      </label>
                      <textarea
                        required
                        rows={4}
                        placeholder={getPlaceholder('Please describe what filing assistance you need (TDS Return, PF/ESIC, MCA ROC Annual Return, Professional Tax, etc.)')}
                        value={whichFilingDetails}
                        onChange={(e) => setWhichFilingDetails(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* D. FALLBACK FOR OTHER CATEGORIES (Notices, Loans, Website) */}
          {!isInsurance && !isFilings && !isRegistrations && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Full Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={getPlaceholder('Your Name')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Mobile Number <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-sm font-semibold text-slate-400">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={10}
                      pattern="[0-9]{10}"
                      placeholder={getPlaceholder('9876543210')}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="w-full bg-white border border-slate-300 rounded-xl pl-12 pr-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Email Address <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder={getPlaceholder('e.g. contact@example.com')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Requirements / Details <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder={getPlaceholder('Describe your requirement here...')}
                    value={generalDetails}
                    onChange={(e) => setGeneralDetails(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Submit Action */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-100">
            <span className="text-xs text-slate-500 font-medium">
              We never share your contact information. Confidential &amp; Encrypted.
            </span>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl px-6 py-3 cursor-pointer shadow-md shadow-blue-600/20 hover:shadow-lg transition-all"
            >
              <span>Submit</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
