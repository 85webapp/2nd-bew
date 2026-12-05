import React, { useId, useMemo } from 'react';
import {
  PhoneCall,
  MapPin,
  User,
  Mail,
  FileText,
  HelpCircle,
  Sparkles,
  CheckSquare,
  Square,
} from 'lucide-react';
import {
  INITIAL_FRONT_DOCUMENTS,
  SERVICE_CATEGORIES,
  STATE_CITIES_MAP,
  normalizeIndianStateName,
  lookupPincodeSync,
  useExampleDetails,
  useW1Mode,
} from '../w1Metadata';
import { AddressFieldGroup } from '../AddressFieldGroup';
import { CircleIndicator, optionCardClass } from '../OptionControl';
import { WhiteSelect } from '../WhiteSelect';
import { W1CallbackRequestState, W1ServiceFormState } from '../orderFormTypes';

const ALL_INDIAN_STATES_UTS: string[] = [
  'Uttar Pradesh',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi (NCT)',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
  'Custom / Other State',
];

function getContextualQuestionFallback(selectedItem: string, mode: 'document' | 'registration'): {
  question: string;
  placeholder: string;
} {
  const title = (selectedItem || '').toLowerCase();
  if (mode === 'registration') {
    if (title.includes('gst')) {
      return {
        question: 'Business Constitution & Expected Monthly Turnover?',
        placeholder: 'e.g., Proprietorship / Partnership / Pvt Ltd, trading or services, premises rented or owned...',
      };
    }
    if (title.includes('udyam') || title.includes('msme')) {
      return {
        question: 'Nature of Business (Manufacturing / Services) & Staff Count?',
        placeholder: 'e.g., Retail Shop / IT Consulting / Manufacturing unit, start date & approximate investment...',
      };
    }
    if (title.includes('private limited') || title.includes('llp')) {
      return {
        question: 'Number of Proposed Directors / Partners & Preferred Company Names?',
        placeholder: 'e.g., 2 Directors, authorized capital ₹1 Lakh, suggested company names...',
      };
    }
    if (title.includes('trademark')) {
      return {
        question: 'Brand Name / Logo & Products or Services You Sell Under It?',
        placeholder: 'e.g., Brand wordmark/logo details & business class / products sold...',
      };
    }
    if (title.includes('fssai')) {
      return {
        question: 'Food Business Type (Cloud Kitchen / Restaurant / Manufacturer) & Turnover?',
        placeholder: 'e.g., Bakery / Catering / Online food delivery, annual turnover under ₹12L or above...',
      };
    }
    return {
      question: 'Business / Applicant Requirement & Preferred Timeline?',
      placeholder: 'Briefly mention your business type, urgency, or any specific document question...',
    };
  }
  if (title.includes('rent')) {
    return {
      question: 'Property Type (Residential / Commercial), Monthly Rent & Tenure?',
      placeholder: 'e.g., Residential 2BHK / Commercial Shop, Monthly rent ₹15,000, Security deposit ₹30,000...',
    };
  }
  if (title.includes('noc')) {
    return {
      question: 'Purpose of NOC (GST Registration / Trade License) & Business Name?',
      placeholder: 'e.g., Shop/office address, landlord relationship, GST or business license use...',
    };
  }
  if (title.includes('vehicle')) {
    return {
      question: 'Vehicle Registration Number, Model & Handover Status?',
      placeholder: 'e.g., UP 84 AB 1234, Bike/Car model year, token paid / full handover date...',
    };
  }
  return {
    question: 'Specific Details, Parties Involved, or Drafting Preference?',
    placeholder: 'Briefly share your requirement...',
  };
}

interface W1CallbackProps {
  value: W1CallbackRequestState;
  onChange: (next: W1CallbackRequestState) => void;
}

export const W1CallbackRequestForm: React.FC<W1CallbackProps> = ({ value, onChange }) => {
  const { readOnly } = useW1Mode();
  const { getPlaceholder } = useExampleDetails();
  const datalistId = useId();

  const update = <K extends keyof W1CallbackRequestState>(key: K, v: W1CallbackRequestState[K]) => {
    if (readOnly) return;
    onChange({ ...value, [key]: v });
  };

  const selectableItems = useMemo(() => {
    if (value.subMode === 'document') {
      const titles = INITIAL_FRONT_DOCUMENTS.map((d) => d.title);
      if (value.selectedItem && !titles.includes(value.selectedItem)) {
        return [value.selectedItem, ...titles];
      }
      return titles;
    }
    const regCat = SERVICE_CATEGORIES.find((c) => c.id === 'registrations');
    const regServices = regCat ? [...regCat.services] : [];
    if (value.selectedItem && !regServices.includes(value.selectedItem)) {
      return [value.selectedItem, ...regServices];
    }
    return regServices;
  }, [value.subMode, value.selectedItem]);

  const effectiveState =
    value.stateName === 'Custom / Other State' ? value.customState.trim() : value.stateName;
  const districtSuggestions = useMemo(() => {
    const norm = normalizeIndianStateName(effectiveState || 'Uttar Pradesh');
    return STATE_CITIES_MAP[norm] || [];
  }, [effectiveState]);

  const contextual = useMemo(() => {
    const base = getContextualQuestionFallback(value.selectedItem, value.subMode);
    return {
      question: value.relatedQuestion?.trim() ? value.relatedQuestion : base.question,
      placeholder: base.placeholder,
    };
  }, [value.selectedItem, value.subMode, value.relatedQuestion]);

  const handlePincodeChange = (raw: string) => {
    if (readOnly) return;
    const clean = raw.replace(/\D/g, '').slice(0, 6);
    const nextState: W1CallbackRequestState = { ...value, pincode: clean };
    if (clean.length === 6) {
      const match = lookupPincodeSync(clean);
      if (match?.state) {
        const norm = normalizeIndianStateName(match.state);
        if (ALL_INDIAN_STATES_UTS.includes(norm)) {
          nextState.stateName = norm;
          nextState.customState = '';
        }
      }
      if (match?.city && !nextState.district) {
        nextState.district = match.city;
      }
    }
    onChange(nextState);
  };

  return (
    <div id="w1-section-1" className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="bg-gradient-to-r from-emerald-100 via-emerald-50 to-teal-100 border-b border-emerald-200 p-5 sm:p-6 text-emerald-950">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-100 border border-sky-200 text-[11px] font-bold uppercase tracking-wider text-sky-900 mb-2">
          <Sparkles className="w-3 h-3 text-sky-700" />
          Fast Assisted Desk · 1-Hour Callback
        </div>
        <h3 className="text-lg sm:text-xl font-extrabold tracking-tight text-emerald-950">
          1-Hour Callback Request
        </h3>
        <p className="mt-1 text-xs sm:text-sm text-emerald-900/85">
          Submitted callback request &amp; applicant location details.
        </p>
      </div>

      <div className="p-5 sm:p-7 space-y-5">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-emerald-700" />
            {value.subMode === 'registration'
              ? 'Selected Registration / Service'
              : 'Selected Agreement / Affidavit'}
            <span className="text-rose-600">*</span>
          </label>
          <WhiteSelect
            value={value.selectedItem}
            onChange={(val) => update('selectedItem', val)}
            options={selectableItems}
            aria-label={
              value.subMode === 'registration'
                ? 'Selected Registration / Service'
                : 'Selected Agreement / Affidavit'
            }
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-500" />
              Full Name <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.fullName}
              onChange={(e) => update('fullName', e.target.value)}
              placeholder={getPlaceholder('Enter your full name')}
              className="w-full bg-white px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <PhoneCall className="w-3.5 h-3.5 text-slate-500" />
              Mobile Number (10 Digits) <span className="text-rose-600">*</span>
            </label>
            <input
              type="tel"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              inputMode="numeric"
              maxLength={10}
              value={value.mobile}
              onChange={(e) => update('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder={getPlaceholder('10-digit WhatsApp / Calling No.')}
              className="w-full bg-white px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-slate-500" />
              Email Address <span className="text-slate-400 font-medium">(Optional)</span>
            </label>
            <input
              type="email"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.email}
              onChange={(e) => update('email', e.target.value)}
              placeholder={getPlaceholder('name@example.com (Optional)')}
              className="w-full bg-white px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              PIN Code (6 Digits) <span className="text-slate-400 font-medium">(Optional)</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              inputMode="numeric"
              maxLength={6}
              value={value.pincode}
              onChange={(e) => handlePincodeChange(e.target.value)}
              placeholder={getPlaceholder('e.g. 205001')}
              className="w-full bg-white px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                State / Union Territory
              </label>
              <WhiteSelect
                value={
                  ALL_INDIAN_STATES_UTS.includes(value.stateName)
                    ? value.stateName
                    : 'Custom / Other State'
                }
                onChange={(val) => {
                  if (readOnly) return;
                  onChange({
                    ...value,
                    stateName: val,
                    customState: val === 'Custom / Other State' ? value.customState : '',
                  });
                }}
                options={ALL_INDIAN_STATES_UTS}
                aria-label="State / Union Territory"
              />
              {(value.stateName === 'Custom / Other State' ||
                !ALL_INDIAN_STATES_UTS.includes(value.stateName)) && (
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.customState || (ALL_INDIAN_STATES_UTS.includes(value.stateName) ? '' : value.stateName)}
                  onChange={(e) => update('customState', e.target.value)}
                  placeholder={getPlaceholder('Enter custom State / Region name')}
                  className="mt-2 w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                District / City <span className="text-slate-400 font-medium">(Optional)</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                list={datalistId}
                value={value.district}
                onChange={(e) => update('district', e.target.value)}
                placeholder={getPlaceholder(`District in ${effectiveState || 'Uttar Pradesh'}`)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <datalist id={datalistId}>
                {districtSuggestions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-slate-500 shrink-0" />
            <span>{contextual.question}</span>
            <span className="text-slate-400 font-medium">(Optional)</span>
          </label>
          <textarea
            rows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.relatedAnswer}
            onChange={(e) => update('relatedAnswer', e.target.value)}
            placeholder={getPlaceholder(contextual.placeholder)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 resize-y"
          />
        </div>

        {value.documentChecklist.length > 0 && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
            <span className="text-xs font-bold text-slate-800 block uppercase tracking-wider">
              Supporting Document Readiness Checklist
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {value.documentChecklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (readOnly) return;
                    update(
                      'documentChecklist',
                      value.documentChecklist.map((d) =>
                        d.id === item.id ? { ...d, checked: !d.checked } : d
                      )
                    );
                  }}
                  className={optionCardClass(
                    item.checked,
                    `text-left ${readOnly ? 'cursor-default' : 'cursor-pointer'}`
                  )}
                >
                  {item.checked ? (
                    <CheckSquare className="w-4 h-4 text-blue-600 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="text-xs text-slate-800">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface W1ServiceFormProps {
  value: W1ServiceFormState;
  onChange: (next: W1ServiceFormState) => void;
}

export const W1ServiceForm: React.FC<W1ServiceFormProps> = ({ value, onChange }) => {
  const { readOnly } = useW1Mode();
  const { getPlaceholder } = useExampleDetails();

  const update = <K extends keyof W1ServiceFormState>(key: K, v: W1ServiceFormState[K]) => {
    if (readOnly) return;
    onChange({ ...value, [key]: v });
  };

  const lowerTitle = (value.selectedTitle || '').toLowerCase();
  const isInsurance =
    value.categoryId === 'insurance' ||
    lowerTitle.includes('insurance') ||
    Boolean(value.vehicleNumber);
  const isFilings =
    value.categoryId === 'filings' ||
    lowerTitle.includes('gst filing') ||
    lowerTitle.includes('income tax') ||
    lowerTitle.includes('itr') ||
    lowerTitle.includes('filing');
  const isGstFiling = lowerTitle.includes('gst filing') || Boolean(value.gstin);
  const isItrFiling =
    lowerTitle.includes('income tax') || lowerTitle.includes('itr') || Boolean(value.panNumber);
  const isOtherFiling = isFilings && !isGstFiling && !isItrFiling;
  const isOtherInsurance = lowerTitle.includes('other');

  const insuranceServices = useMemo(() => {
    const base = SERVICE_CATEGORIES.find((c) => c.id === 'insurance')?.services || [];
    if (value.selectedTitle && !base.includes(value.selectedTitle)) {
      return [value.selectedTitle, ...base];
    }
    return base;
  }, [value.selectedTitle]);

  const handleVehicleNumberChange = (raw: string) => {
    if (readOnly) return;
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
      if (/[A-Z]/.test(clean[i])) p3 += clean[i];
      else if (/[0-9]/.test(clean[i]) && p3.length > 0) break;
      i++;
    }
    while (i < clean.length && p4.length < 4) {
      if (/[0-9]/.test(clean[i])) p4 += clean[i];
      i++;
    }
    update('vehicleNumber', [p1, p2, p3, p4].filter(Boolean).join(' '));
  };

  const handleMonthToggle = (month: string) => {
    if (readOnly) return;
    const next = value.selectedMonths.includes(month)
      ? value.selectedMonths.filter((m) => m !== month)
      : [...value.selectedMonths, month];
    update('selectedMonths', next);
  };

  return (
    <div id="w1-section-1" className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
          {value.categoryTitle || 'Service Request'}
        </span>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5">
          {value.selectedTitle}
        </h2>
      </div>

      {/* A. INSURANCE */}
      {isInsurance && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Which Vehicle Insurance? <span className="text-rose-600">*</span>
              </label>
              <WhiteSelect
                value={value.selectedTitle}
                onChange={(nextTitle) => update('selectedTitle', nextTitle)}
                options={insuranceServices}
                aria-label="Which Vehicle Insurance"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Owner / Applicant Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder={getPlaceholder('e.g. Ramesh Kumar Sharma')}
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
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  inputMode="numeric"
                  maxLength={10}
                  value={value.phone}
                  onChange={(e) => update('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder={getPlaceholder('9876543210')}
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
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.email}
                onChange={(e) => update('email', e.target.value)}
                placeholder={getPlaceholder('e.g. ramesh@example.com')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Vehicle Registration Number{' '}
                {!isOtherInsurance ? (
                  <span className="text-rose-600">*</span>
                ) : (
                  <span className="text-slate-400 font-normal">(Optional)</span>
                )}
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                maxLength={13}
                value={value.vehicleNumber}
                onChange={(e) => handleVehicleNumberChange(e.target.value)}
                placeholder={getPlaceholder('e.g. UP 84 AB 1234')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Chassis Number <span className="text-slate-400 font-normal">(Last 6 digits, Optional)</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                inputMode="numeric"
                maxLength={6}
                value={value.chassisNumber}
                onChange={(e) => update('chassisNumber', e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={getPlaceholder('6-Digit Number')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Engine Number <span className="text-slate-400 font-normal">(Last 6 digits, Optional)</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                inputMode="numeric"
                maxLength={6}
                value={value.engineNumber}
                onChange={(e) => update('engineNumber', e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={getPlaceholder('6-Digit Number')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Is Current Policy Expired?
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => update('policyExpired', 'no')}
                  className={optionCardClass(value.policyExpired === 'no', `justify-center font-bold ${readOnly ? 'cursor-default' : ''}`)}
                >
                  <CircleIndicator checked={value.policyExpired === 'no'} />
                  <span>No (Active)</span>
                </button>
                <button
                  type="button"
                  onClick={() => update('policyExpired', 'yes')}
                  className={optionCardClass(value.policyExpired === 'yes', `justify-center font-bold ${readOnly ? 'cursor-default' : ''}`)}
                >
                  <CircleIndicator checked={value.policyExpired === 'yes'} />
                  <span>Yes (Expired)</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Required Policy Coverage
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => update('policyType', 'comprehensive')}
                  className={optionCardClass(value.policyType === 'comprehensive', `justify-center font-bold ${readOnly ? 'cursor-default' : ''}`)}
                >
                  <CircleIndicator checked={value.policyType === 'comprehensive'} />
                  <span>Comprehensive (1st Party)</span>
                </button>
                <button
                  type="button"
                  onClick={() => update('policyType', 'third_party')}
                  className={optionCardClass(value.policyType === 'third_party', `justify-center font-bold ${readOnly ? 'cursor-default' : ''}`)}
                >
                  <CircleIndicator checked={value.policyType === 'third_party'} />
                  <span>Third Party Only</span>
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Vehicle Model / Special Request <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <textarea
                rows={2}
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.insuranceNotes}
                onChange={(e) => update('insuranceNotes', e.target.value)}
                placeholder={getPlaceholder('e.g. Maruti Swift Dzire VXI, 2022 model')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>
        </div>
      )}

      {/* B. FILINGS */}
      {isFilings && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Full Legal Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder={getPlaceholder('e.g. Ramesh Kumar')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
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
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  inputMode="numeric"
                  maxLength={10}
                  value={value.phone}
                  onChange={(e) => update('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder={getPlaceholder('9876543210')}
                  className="w-full bg-white border border-slate-300 rounded-xl pl-12 pr-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Email Address <span className="text-rose-600">*</span>
              </label>
              <input
                type="email"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.email}
                onChange={(e) => update('email', e.target.value)}
                placeholder={getPlaceholder('e.g. ramesh@example.com')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          {isGstFiling && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    GSTIN Number <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    maxLength={15}
                    value={value.gstin}
                    onChange={(e) => update('gstin', e.target.value.toUpperCase())}
                    placeholder={getPlaceholder('e.g. 09ABCDE1234F1Z5')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Filing Frequency
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => update('gstFrequency', 'monthly')}
                      className={optionCardClass(value.gstFrequency === 'monthly', `justify-center font-bold ${readOnly ? 'cursor-default' : ''}`)}
                    >
                      <CircleIndicator checked={value.gstFrequency === 'monthly'} />
                      <span>Monthly (GSTR-1 / 3B)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => update('gstFrequency', 'quarterly')}
                      className={optionCardClass(value.gstFrequency === 'quarterly', `justify-center font-bold ${readOnly ? 'cursor-default' : ''}`)}
                    >
                      <CircleIndicator checked={value.gstFrequency === 'quarterly'} />
                      <span>Quarterly (QRMP / CMP-08)</span>
                    </button>
                  </div>
                </div>
              </div>

              {value.gstFrequency === 'monthly' ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select Month(s) to File:
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {Array.from(new Set(['October 2026', 'September 2026', 'August 2026', ...value.selectedMonths])).map(
                      (m) => {
                        const isSel = value.selectedMonths.includes(m);
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleMonthToggle(m)}
                            className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                              readOnly ? 'cursor-default' : 'cursor-pointer'
                            } ${
                              isSel
                                ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                                : 'border-slate-300 text-slate-700 bg-slate-50'
                            }`}
                          >
                            {m}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select Quarter to File:
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {['Q2 (Jul - Sep 2026)', 'Q1 (Apr - Jun 2026)', 'Q4 (Jan - Mar 2026)'].map((q) => {
                      const isSel = value.selectedQuarter === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          onClick={() => update('selectedQuarter', q)}
                          className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                            readOnly ? 'cursor-default' : 'cursor-pointer'
                          } ${
                            isSel
                              ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                              : 'border-slate-300 text-slate-700 bg-slate-50'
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

          {isItrFiling && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Permanent Account Number (PAN) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    maxLength={10}
                    value={value.panNumber}
                    onChange={(e) =>
                      update('panNumber', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))
                    }
                    placeholder={getPlaceholder('e.g. ABCDE1234F')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Assessment Year
                  </label>
                  <WhiteSelect
                    variant="compact"
                    value={value.assessmentYear}
                    onChange={(val) => update('assessmentYear', val)}
                    options={['AY 2026-27 (FY 2025-26)', 'AY 2025-26 (FY 2024-25)']}
                    aria-label="Assessment Year"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Primary Source of Income
                  </label>
                  <WhiteSelect
                    variant="compact"
                    value={value.incomeSource}
                    onChange={(val) => update('incomeSource', val)}
                    options={[
                      { value: 'Salary', label: 'Salary (Form 16)' },
                      { value: 'Business / Profession', label: 'Business / Profession (44AD / 44ADA)' },
                      { value: 'House Property', label: 'Rental / House Property' },
                      { value: 'Capital Gain', label: 'Capital Gains (Stock / Mutual Fund / Property)' },
                      { value: 'Other', label: 'Other Sources (Interest / Dividend)' },
                    ]}
                    aria-label="Primary Source of Income"
                  />
                </div>

                <div className="sm:col-span-2">
                  <AddressFieldGroup
                    label="Communication Address"
                    variant="standard"
                    value={value.taxAddress}
                    onChangeAddress={(fullAddr) => update('taxAddress', fullAddr)}
                    required
                  />
                </div>
              </div>
            </div>
          )}

          {isOtherFiling && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <div className="grid grid-cols-1 gap-4">
                <AddressFieldGroup
                  label="Address"
                  variant="standard"
                  value={value.otherFilingAddress}
                  onChangeAddress={(fullAddr) => update('otherFilingAddress', fullAddr)}
                  required
                />
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Which Filing Assistance Do You Require? <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    rows={4}
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.whichFilingDetails}
                    onChange={(e) => update('whichFilingDetails', e.target.value)}
                    placeholder={getPlaceholder('Describe filing assistance needed...')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* C. GENERAL (Notices / Website / Bank Loans / Registrations Fallback) */}
      {!isInsurance && !isFilings && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder={getPlaceholder('Your Name')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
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
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  inputMode="numeric"
                  maxLength={10}
                  value={value.phone}
                  onChange={(e) => update('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder={getPlaceholder('9876543210')}
                  className="w-full bg-white border border-slate-300 rounded-xl pl-12 pr-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Email Address <span className="text-rose-600">*</span>
              </label>
              <input
                type="email"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.email}
                onChange={(e) => update('email', e.target.value)}
                placeholder={getPlaceholder('e.g. contact@example.com')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
              />
            </div>

            {(value.categoryId === 'registrations' ||
              Boolean(value.businessName) ||
              Boolean(value.businessActivity) ||
              Boolean(value.businessAddress)) && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Proposed Business / Brand Name <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.businessName}
                    onChange={(e) => update('businessName', e.target.value)}
                    placeholder={getPlaceholder('e.g. Sharma Digital Enterprises')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Business Activity / Scope <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.businessActivity}
                    onChange={(e) => update('businessActivity', e.target.value)}
                    placeholder={getPlaceholder('Trading, Consulting, IT Services')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                {(Boolean(value.businessAddress) || !readOnly) && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Registered / Operating Address <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.businessAddress}
                      onChange={(e) => update('businessAddress', e.target.value)}
                      placeholder={getPlaceholder('Full operating address')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                )}
              </>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Requirements / Details <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <textarea
                rows={3}
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.generalDetails}
                onChange={(e) => update('generalDetails', e.target.value)}
                placeholder={getPlaceholder('Describe your requirement here...')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>
        </div>
      )}

      {value.documentChecklist.length > 0 && (
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
          <span className="text-xs font-bold text-slate-800 block uppercase tracking-wider">
            Supporting Document Readiness Checklist
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {value.documentChecklist.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (readOnly) return;
                  update(
                    'documentChecklist',
                    value.documentChecklist.map((d) =>
                      d.id === item.id ? { ...d, checked: !d.checked } : d
                    )
                  );
                }}
                className={optionCardClass(
                  item.checked,
                  `text-left ${readOnly ? 'cursor-default' : 'cursor-pointer'}`
                )}
              >
                {item.checked ? (
                  <CheckSquare className="w-4 h-4 text-blue-600 shrink-0" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-xs text-slate-800">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
