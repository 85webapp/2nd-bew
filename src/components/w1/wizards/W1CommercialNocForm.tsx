import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  Download,
  Home,
  Plus,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import {
  getSafeStampDuty,
  STATE_CATEGORIES,
  useExampleDetails,
  useW1Mode,
} from '../w1Metadata';
import {
  W1CommercialNocState,
  W1CoOwner,
  W1CustomClause,
} from '../orderFormTypes';
import { WhiteSelect } from '../WhiteSelect';
import { AddressFieldGroup } from '../AddressFieldGroup';
import { DateOfBirthPicker, SmartDatePicker } from '../DateOfBirthPicker';
import { PropertyBoundariesSection } from '../PropertyBoundariesSection';
import { SignatoryAuthoritySection } from '../SignatoryAuthoritySection';
import { WitnessDetailsCard } from '../WitnessDetailsCard';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS,
} from '../OptionControl';
import { W1FileSlot } from './W1GstNocForm';
import { W1PricingSummaryCard } from '../W1PricingSummaryCard';

interface W1CommercialNocFormProps {
  value: W1CommercialNocState;
  onChange: (next: W1CommercialNocState) => void;
}

const COMMERCIAL_PURPOSES = [
  { id: 'gst_reg', label: 'GST Registration (Principal / Additional Place)' },
  { id: 'biz_license', label: 'Trade License / Municipal / Shop & Establishment Act' },
  { id: 'subletting', label: 'Commercial Sub-letting / Co-working Space Permit' },
  { id: 'bank_account', label: 'Current Bank Account / MSME / FSSAI License' },
  { id: 'statutory_reg', label: 'Company / LLP Registered Office Address Setup' },
];

const PROPERTY_CLASSIFICATIONS = [
  'Commercial Shop / Showroom',
  'Office / Corporate Suite',
  'Co-working Desk / Cabin',
  'Godown / Warehouse / Industrial Shed',
  'Residential Premises (Mixed/Commercial Use Permitted)',
];

const LANDLORD_OWNERSHIP_OPTIONS = [
  'Sole Individual',
  'Joint Owners',
  'Partnership Firm',
  'Limited Liability Partnership (LLP)',
  'Private Limited Company (Pvt Ltd)',
  'Public Limited Company (Ltd)',
  'Hindu Undivided Family (HUF)',
  'Trust / Society / AOP',
  'Sole Proprietorship Firm',
];

const BUSINESS_CONSTITUTIONS = [
  'Sole Proprietorship Firm',
  'Partnership Firm',
  'Limited Liability Partnership (LLP)',
  'Private Limited Company (Pvt Ltd)',
  'One Person Company (OPC)',
  'Public Limited Company (Ltd)',
  'Hindu Undivided Family (HUF)',
  'Trust / Society / NGO',
];

const NATURE_OF_OPERATIONS_OPTIONS = [
  'Retail / Trading & General Merchandise',
  'IT / Software / Digital Services & Consultancy',
  'Food & Beverage / Cafe / Cloud Kitchen',
  'E-Commerce Fulfillment / Warehousing & Logistics',
  'Financial / Accounting / Legal Advisory Office',
  'Healthcare / Clinic / Pharmacy',
  'Custom / Other Business Activity',
];

const STAMP_DENOMINATIONS = [10, 20, 100, 200, 500, 1000];

const NOC_DURATION_OPTIONS = [
  '1 Month',
  '2 Months',
  '3 Months',
  '6 Months',
  'Co-terminus with Tenancy',
  'Until Lease Validity',
  '11 Months',
  '1 Year',
  '2 Years',
  '3 Years',
  '5 Years',
  'Forever (until cancelled in writing)',
  'Custom',
];

export const W1CommercialNocForm: React.FC<W1CommercialNocFormProps> = ({
  value,
  onChange,
}) => {
  const { readOnly } = useW1Mode();
  const { getPlaceholder } = useExampleDetails();
  const [showOptionalPremises, setShowOptionalPremises] = useState(
    Boolean(
      value.wardNumber ||
        value.propertyTaxAssessmentNo ||
        value.superBuiltupArea ||
        value.carpetArea
    )
  );

  const update = <K extends keyof W1CommercialNocState>(
    key: K,
    val: W1CommercialNocState[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const stateOptions = useMemo(
    () => [
      ...STATE_CATEGORIES.filter((s) => s.category === 'online_download').map((s) => ({
        value: s.name,
        label: s.label,
        group: '1. Online Purchase & Download Available (Plain Text)',
      })),
      ...STATE_CATEGORIES.filter((s) => s.category === 'online_nodownload').map((s) => ({
        value: s.name,
        label: s.label,
        group: '2. Online Purchase Available, Download Not Available (🔵 Blue Dot)',
      })),
      ...STATE_CATEGORIES.filter((s) => s.category === 'offline_only').map((s) => ({
        value: s.name,
        label: s.label,
        group: '3. Neither Online Purchase nor Download Available (⭐ Star)',
      })),
    ],
    []
  );

  const autoStampDuty = useMemo(
    () => getSafeStampDuty(value.docTitle || 'Landlord NOC for Commercial', value.selectedState),
    [value.docTitle, value.selectedState]
  );

  const activeStampValue =
    value.stampValue === -1
      ? Number(value.customStampValue) || autoStampDuty
      : value.stampValue || autoStampDuty;

  const isJointLandlord = value.landlordOwnershipType === 'Joint Owners';
  const isEntityLandlord = [
    'Partnership Firm',
    'Limited Liability Partnership (LLP)',
    'Private Limited Company (Pvt Ltd)',
    'Public Limited Company (Ltd)',
    'Hindu Undivided Family (HUF)',
    'Trust / Society / AOP',
    'Sole Proprietorship Firm',
  ].includes(value.landlordOwnershipType);

  const isCompanyGrantee = [
    'Private Limited Company (Pvt Ltd)',
    'One Person Company (OPC)',
    'Public Limited Company (Ltd)',
    'Limited Liability Partnership (LLP)',
  ].includes(value.businessConstitution);

  const togglePurpose = (id: string) => {
    if (readOnly) return;
    const exists = value.purposes.includes(id);
    update(
      'purposes',
      exists ? value.purposes.filter((p) => p !== id) : [...value.purposes, id]
    );
  };

  const addCoOwner = () => {
    if (readOnly) return;
    const next: W1CoOwner = {
      id: `co_${Date.now()}`,
      name: '',
      fatherName: '',
      pan: '',
    };
    update('coOwners', [...value.coOwners, next]);
  };

  const updateCoOwner = (id: string, patch: Partial<W1CoOwner>) => {
    if (readOnly) return;
    update(
      'coOwners',
      value.coOwners.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const removeCoOwner = (id: string) => {
    if (readOnly) return;
    update(
      'coOwners',
      value.coOwners.filter((c) => c.id !== id)
    );
  };

  const addCustomClause = () => {
    if (readOnly) return;
    const next: W1CustomClause = {
      id: `cnoc_${Date.now()}`,
      header: '',
      description: '',
    };
    update('customNocClauses', [...value.customNocClauses, next]);
  };

  return (
    <div className="space-y-6">
      {/* PAGE 1: JURISDICTION, PURPOSES & STAMP DUTY */}
      <div
        id="w1-section-1"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5"
      >
        <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 flex items-start gap-3">
          <Building2 className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <span className="text-xs font-black text-blue-950 block uppercase tracking-wide">
              Commercial NOC Legal Architecture
            </span>
            <p className="text-[11px] text-blue-800 mt-0.5 leading-relaxed">
              Multi-purpose No Objection Certificate (NOC) usable across GSTIN setup, Shops &amp;
              Establishment registration, Trade License, Current Bank Account, FSSAI, and sub-letting.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1.5">
            State / Union Territory Jurisdiction <span className="text-red-500 font-bold">*</span>
          </label>
          <WhiteSelect
            value={value.selectedState}
            onChange={(val) => update('selectedState', val)}
            options={stateOptions}
            aria-label="Jurisdiction State"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1.5">
            Commercial NOC Statutory Purposes (Select Multiple){' '}
            <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {COMMERCIAL_PURPOSES.map((p) => {
              const checked = value.purposes.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePurpose(p.id)}
                  className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                    readOnly ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    checked
                      ? 'bg-[#15803d]/10 border-[#15803d] text-slate-900 shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                      checked
                        ? 'bg-[#15803d] border-[#15803d] text-white'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <span className="text-xs font-bold leading-snug">{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1.5">
            Property Classification <span className="text-red-500 font-bold">*</span>
          </label>
          <WhiteSelect
            value={value.propertyClassification}
            onChange={(val) => update('propertyClassification', val)}
            options={PROPERTY_CLASSIFICATIONS}
            aria-label="Property Classification"
          />
        </div>

        {/* Stamp Paper Mode & Value */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-slate-700 block">
                e-Stamp Paper Value
              </span>
              <span className="text-[11px] font-semibold text-blue-600 block mt-0.5">
                Recommended ₹{autoStampDuty} e-Stamp for Commercial NOC
              </span>
            </div>
            <span className="text-xl font-black text-blue-600 shrink-0">
              ₹{activeStampValue}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => update('stampProcurementMode', 'estamp')}
              className={`py-2 px-3 rounded-xl font-bold text-xs transition-all ${
                readOnly ? 'cursor-default' : 'cursor-pointer'
              } ${
                value.stampProcurementMode === 'estamp'
                  ? 'bg-[#15803d] text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-300'
              }`}
            >
              Procure Government e-Stamp
            </button>
            <button
              type="button"
              onClick={() => update('stampProcurementMode', 'physical_upload')}
              className={`py-2 px-3 rounded-xl font-bold text-xs transition-all ${
                readOnly ? 'cursor-default' : 'cursor-pointer'
              } ${
                value.stampProcurementMode === 'physical_upload'
                  ? 'bg-[#15803d] text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-300'
              }`}
            >
              Upload Own Stamp / Deed
            </button>
          </div>

          {value.stampProcurementMode === 'physical_upload' && (
            <W1FileSlot
              label="Uploaded Physical Stamp Paper"
              helper="Attach Scanned Stamp Paper (PDF/JPG/PNG)"
              fieldLabel="Uploaded Stamp Paper"
              file={value.physicalStampFile}
              onChangeFile={(f) => update('physicalStampFile', f)}
            />
          )}

          <div className="flex flex-wrap gap-1.5 pt-1">
            {STAMP_DENOMINATIONS.map((val) => {
              const isSelected = value.stampValue === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    if (readOnly) return;
                    onChange({ ...value, stampValue: val, customStampValue: '' });
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                    readOnly ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    isSelected
                      ? 'bg-[#15803d] text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  ₹{val}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => update('stampValue', -1)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                readOnly ? 'cursor-default' : 'cursor-pointer'
              } ${
                value.stampValue === -1
                  ? 'bg-[#15803d] text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
              }`}
            >
              Custom
            </button>
          </div>

          {value.stampValue === -1 && (
            <input
              type="number"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.customStampValue}
              onChange={(e) => update('customStampValue', e.target.value)}
              placeholder={getPlaceholder('Enter custom stamp amount (₹)')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
            />
          )}

          <div className="pt-2 border-t border-slate-200/70 space-y-2">
            <label className="text-[11px] font-bold text-slate-700 block">
              Stamp Duty Cost Paid By
            </label>
            <WhiteSelect
              variant="compact"
              value={value.stampCostBorneBy}
              onChange={(val) => update('stampCostBorneBy', val)}
              options={[
                'First Party (Landlord / Owner)',
                'Second Party (Business Tenant / Grantee)',
                '50-50% Split',
                'Other / Mutually Decided',
              ]}
              aria-label="Stamp Duty Cost Paid By"
            />
            {value.stampCostBorneBy === 'Other / Mutually Decided' && (
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.customSplitText}
                onChange={(e) => update('customSplitText', e.target.value)}
                placeholder={getPlaceholder('Specify stamp duty sharing arrangement')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
            )}
          </div>
        </div>
      </div>

      {/* PAGE 2: 1ST PARTY - LANDLORD / LICENSOR */}
      <div
        id="w1-section-2"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-4"
      >
        <div className="-mt-1 bg-slate-50 text-slate-900 rounded-2xl p-3.5 sm:p-4 shadow-2xs border border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center font-black text-base border border-blue-200">
              1
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-wide uppercase text-slate-900">
                1st Party Details Only
              </h3>
              <p className="text-xs text-slate-600 font-medium">
                Property Owner / Landlord / Licensor Issuing Commercial NOC
              </p>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Landlord Ownership Type <span className="text-red-500">*</span>
          </label>
          <WhiteSelect
            value={value.landlordOwnershipType}
            onChange={(val) => update('landlordOwnershipType', val)}
            options={LANDLORD_OWNERSHIP_OPTIONS}
            aria-label="Landlord Ownership Type"
          />
        </div>

        {isEntityLandlord && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <span className="text-xs font-black text-slate-900 block uppercase tracking-wide">
              Entity / Firm Registration Particulars
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Registered Company / Firm Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.landlordCompanyName}
                  onChange={(e) => update('landlordCompanyName', e.target.value)}
                  placeholder={getPlaceholder('e.g. Apex Commercial Estates Pvt Ltd')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  CIN / LLPIN / Registration No.{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.landlordRegNo}
                  onChange={(e) => update('landlordRegNo', e.target.value.toUpperCase())}
                  placeholder={getPlaceholder('e.g. U70100DL2018PTC123456')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Entity GSTIN <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  maxLength={15}
                  value={value.landlordGstin}
                  onChange={(e) => update('landlordGstin', e.target.value.toUpperCase())}
                  placeholder={getPlaceholder('07AABCU9603R1ZM')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
                />
              </div>
              <div>
                <SmartDatePicker
                  label="Date of Incorporation"
                  value={value.landlordIncDate}
                  onChange={(val) => update('landlordIncDate', val)}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Authorized Signatory Designation <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.landlordDesignation}
                  onChange={(e) => update('landlordDesignation', e.target.value)}
                  placeholder={getPlaceholder('e.g. Director / Managing Partner')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <SmartDatePicker
                  label="Board Resolution / Auth Date"
                  value={value.landlordAuthDate}
                  onChange={(val) => update('landlordAuthDate', val)}
                />
              </div>
            </div>

            <label
              className={optionCardClass(
                value.landlordEntityAuthConfirmed,
                readOnly ? 'cursor-default' : '',
                true
              )}
            >
              <input
                type="checkbox"
                checked={value.landlordEntityAuthConfirmed}
                onChange={(e) =>
                  update('landlordEntityAuthConfirmed', e.target.checked)
                }
                className="sr-only"
              />
              <CircleIndicator
                checked={value.landlordEntityAuthConfirmed}
                className="mt-0.5"
              />
              <span className="text-xs font-semibold text-slate-800">
                I confirm I am duly authorized to sign and execute this NOC on behalf of this entity.
              </span>
            </label>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isEntityLandlord ? 'Authorized Signatory Name' : 'Landlord Full Legal Name'}{' '}
              <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.landlordName}
              onChange={(e) => update('landlordName', e.target.value)}
              placeholder={getPlaceholder('e.g. Mahendra Pratap Verma')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Father&apos;s / Husband&apos;s Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.landlordFatherName}
              onChange={(e) => update('landlordFatherName', e.target.value)}
              placeholder={getPlaceholder('e.g. Shri Harihar Verma')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DateOfBirthPicker
            label="Age / Date of Birth"
            value={value.landlordDobOrAge}
            onChange={(val) => update('landlordDobOrAge', val)}
          />
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              PAN Card Number <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              maxLength={10}
              value={value.landlordPan}
              onChange={(e) =>
                update(
                  'landlordPan',
                  e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10)
                )
              }
              placeholder={getPlaceholder('ABCDE1234F')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-mono uppercase text-slate-900"
            />
          </div>
        </div>

        <AddressFieldGroup
          label={isEntityLandlord ? 'Registered / Owner Address' : 'Permanent Residential Address'}
          value={value.landlordAddress}
          onChangeAddress={(fullAddr, details) => {
            if (readOnly) return;
            onChange({
              ...value,
              landlordAddress: fullAddr,
              landlordAddressDetails: details || value.landlordAddressDetails,
            });
          }}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Mobile Number <span className="text-red-500">*</span>
            </label>
            <input
              type="tel"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              inputMode="numeric"
              maxLength={10}
              value={value.landlordMobile}
              onChange={(e) =>
                update('landlordMobile', e.target.value.replace(/\D/g, '').slice(0, 10))
              }
              placeholder={getPlaceholder('9876543210')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Email Address <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.landlordEmail}
              onChange={(e) => update('landlordEmail', e.target.value)}
              placeholder={getPlaceholder('owner@example.com')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>
        </div>

        {isJointLandlord && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Joint Co-Owners Particulars
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={addCoOwner}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Co-Owner
                </button>
              )}
            </div>
            {value.coOwners.map((co, idx) => (
              <div
                key={co.id}
                className="p-3 bg-white border border-slate-200 rounded-xl space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700">
                    Co-Owner #{idx + 1}
                  </span>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => removeCoOwner(co.id)}
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={co.name}
                    onChange={(e) => updateCoOwner(co.id, { name: e.target.value })}
                    placeholder={getPlaceholder('Co-owner full name')}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={co.fatherName || ''}
                    onChange={(e) =>
                      updateCoOwner(co.id, { fatherName: e.target.value })
                    }
                    placeholder={getPlaceholder("Father's / Husband's Name")}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    maxLength={10}
                    value={co.pan}
                    onChange={(e) =>
                      updateCoOwner(co.id, { pan: e.target.value.toUpperCase() })
                    }
                    placeholder={getPlaceholder('PAN (Optional)')}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono uppercase text-slate-900"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        <label
          className={optionCardClass(
            value.clearTitleDeclared,
            readOnly ? 'cursor-default' : '',
            true
          )}
        >
          <input
            type="checkbox"
            checked={value.clearTitleDeclared}
            onChange={(e) => update('clearTitleDeclared', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.clearTitleDeclared} className="mt-0.5" />
          <span className="text-xs font-semibold text-slate-800">
            I solemnly declare clear marketable title, lawful possession, and unfettered legal
            authority to grant this Commercial NOC for the stated premises.
          </span>
        </label>
      </div>

      {/* PAGE 3 & 3B: 2ND PARTY (GRANTEE BUSINESS) & PREMISES BOUNDARIES */}
      <div
        id="w1-section-3"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5"
      >
        <div className="-mt-1 bg-slate-50 text-slate-900 rounded-2xl p-3.5 sm:p-4 shadow-2xs border border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-black text-base border border-indigo-200">
              2
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-wide uppercase text-slate-900">
                2nd Party Details Only
              </h3>
              <p className="text-xs text-slate-600 font-medium">
                Tenant / Occupant / Grantee Business Receiving Commercial NOC
              </p>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Constitution of Business <span className="text-red-500">*</span>
          </label>
          <WhiteSelect
            value={value.businessConstitution}
            onChange={(val) => update('businessConstitution', val)}
            options={BUSINESS_CONSTITUTIONS}
            aria-label="Business Constitution"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Proposed Business / Trade Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.proposedBusinessName}
              onChange={(e) => update('proposedBusinessName', e.target.value)}
              placeholder={getPlaceholder('e.g. Starlight Enterprises')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Legal / Registered Entity Name{' '}
              <span className="text-slate-400 font-normal">(Optional if same)</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.granteeLegalName}
              onChange={(e) => update('granteeLegalName', e.target.value)}
              placeholder={getPlaceholder('e.g. Starlight Retail Ventures Pvt Ltd')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Grantee PAN Card <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              maxLength={10}
              value={value.granteePan}
              onChange={(e) =>
                update(
                  'granteePan',
                  e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10)
                )
              }
              placeholder={getPlaceholder('ABCDE1234F')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Grantee Business Email <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.granteeEmail}
              onChange={(e) => update('granteeEmail', e.target.value)}
              placeholder={getPlaceholder('accounts@business.in')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>
        </div>

        {isCompanyGrantee && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                CIN / LLPIN <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.granteeCin}
                onChange={(e) => update('granteeCin', e.target.value.toUpperCase())}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Existing GSTIN <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.granteeGstin}
                onChange={(e) => update('granteeGstin', e.target.value.toUpperCase())}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
              />
            </div>
            <div>
              <SmartDatePicker
                label="Date of Incorporation"
                value={value.granteeIncDate}
                onChange={(val) => update('granteeIncDate', val)}
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Nature of Commercial Operations <span className="text-red-500">*</span>
          </label>
          <WhiteSelect
            value={value.natureOfOperations}
            onChange={(val) => update('natureOfOperations', val)}
            options={NATURE_OF_OPERATIONS_OPTIONS}
            aria-label="Nature of Commercial Operations"
          />
          {value.natureOfOperations === 'Custom / Other Business Activity' && (
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.customNatureOfOperations}
              onChange={(e) => update('customNatureOfOperations', e.target.value)}
              placeholder={getPlaceholder('Describe exact nature of business')}
              className="w-full mt-2 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
            />
          )}
        </div>

        <AddressFieldGroup
          label="Grantee Applicant / Registered Office Address"
          value={value.granteeAddress}
          onChangeAddress={(fullAddr, details) => {
            if (readOnly) return;
            onChange({
              ...value,
              granteeAddress: fullAddr,
              granteeAddressDetails: details || value.granteeAddressDetails,
            });
          }}
          required
        />

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
          <span className="text-xs font-bold text-slate-800 block">
            Grantee Applicant / Authorized Signatory Particulars
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Signatory / Proprietor Full Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.granteeSignatoryName}
                onChange={(e) => update('granteeSignatoryName', e.target.value)}
                placeholder={getPlaceholder('e.g. Rohan Khanna')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Father&apos;s / Husband&apos;s Name{' '}
                <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.granteeSignatoryFatherName}
                onChange={(e) => update('granteeSignatoryFatherName', e.target.value)}
                placeholder={getPlaceholder('e.g. Shri Ashok Khanna')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Signatory Designation{' '}
                <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.granteeDesignation}
                onChange={(e) => update('granteeDesignation', e.target.value)}
                placeholder={getPlaceholder('e.g. Proprietor / Director')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <SmartDatePicker
                label="Authorization Date"
                value={value.granteeAuthDate}
                onChange={(val) => update('granteeAuthDate', val)}
              />
            </div>
          </div>

          <W1FileSlot
            label="Authorization Letter / Board Resolution"
            helper="Optional supporting scan (PDF/JPG/PNG)"
            fieldLabel="Authorization Document"
            file={value.authorizationDocFile}
            onChangeFile={(f) => update('authorizationDocFile', f)}
          />

          <label
            className={optionCardClass(
              value.granteeEntityAuthConfirmed,
              readOnly ? 'cursor-default' : '',
              true
            )}
          >
            <input
              type="checkbox"
              checked={value.granteeEntityAuthConfirmed}
              onChange={(e) =>
                update('granteeEntityAuthConfirmed', e.target.checked)
              }
              className="sr-only"
            />
            <CircleIndicator
              checked={value.granteeEntityAuthConfirmed}
              className="mt-0.5"
            />
            <span className="text-xs font-semibold text-slate-800">
              Signatory confirms authorization to receive and utilize this Commercial NOC for
              the applicant business entity.
            </span>
          </label>
        </div>

        {/* PAGE 3B PREMISES */}
        <div className="pt-4 border-t border-slate-200 space-y-4">
          <div className="flex items-center gap-2">
            <Home className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Licensed Commercial Premises Details
            </span>
          </div>

          <AddressFieldGroup
            label="Exact Address of Commercial Premises (Where Business Will Operate)"
            variant="property"
            value={value.premisesAddress}
            onChangeAddress={(addr) => update('premisesAddress', addr)}
            required
          />

          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setShowOptionalPremises((prev) => !prev)}
              className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-slate-100/80 transition-colors cursor-pointer text-left"
            >
              <div>
                <span className="text-xs font-bold text-slate-800 block">
                  Optional Municipal, Area &amp; Property Boundaries
                </span>
                <span className="text-[11px] text-slate-500">
                  Ward No., Tax Assessment, Carpet/Super Area, Four-Direction Boundaries
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 transition-transform ${
                  showOptionalPremises ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showOptionalPremises && (
              <div className="p-4 pt-3 border-t border-slate-200 space-y-4 bg-slate-50/40">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Municipal Ward / Zone{' '}
                      <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.wardNumber}
                      onChange={(e) => update('wardNumber', e.target.value)}
                      placeholder={getPlaceholder('e.g. Ward 18, Zone 2')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Property Tax / Assessment No.{' '}
                      <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.propertyTaxAssessmentNo}
                      onChange={(e) =>
                        update('propertyTaxAssessmentNo', e.target.value)
                      }
                      placeholder={getPlaceholder('e.g. MCD/2024/7712')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Super Built-Up Area{' '}
                      <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.superBuiltupArea}
                      onChange={(e) => update('superBuiltupArea', e.target.value)}
                      placeholder={getPlaceholder('e.g. 1200 Sq. Ft.')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Net Carpet Area{' '}
                      <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.carpetArea}
                      onChange={(e) => update('carpetArea', e.target.value)}
                      placeholder={getPlaceholder('e.g. 950 Sq. Ft.')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <PropertyBoundariesSection
                  title="Premises Boundaries (Chauhaddi)"
                  value={value.buildingBoundaries}
                  onChange={(b) => update('buildingBoundaries', b)}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* PAGE 4: CLEARANCES & STATUTORY CLAUSES */}
      <div
        id="w1-section-4"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5"
      >
        <div className="space-y-2.5">
          <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
            1. Statutory Clearances &amp; Regulatory Consents
          </span>

          <label className={optionCardClass(value.clauseMultiAgency, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseMultiAgency}
              onChange={(e) => update('clauseMultiAgency', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseMultiAgency} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Multi-Agency Statutory Recognition:</strong> Landlord grants no objection for
              presenting this NOC before GST, Municipal Trade License, FSSAI, Labour Dept, and Banks.
            </span>
          </label>

          <label className={optionCardClass(value.clausePhysicalVerification, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clausePhysicalVerification}
              onChange={(e) => update('clausePhysicalVerification', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clausePhysicalVerification} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Officer Inspection Consent:</strong> No objection to physical inspection of the
              commercial premises by government / bank field officers.
            </span>
          </label>

          <label className={optionCardClass(value.clauseSignboard, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseSignboard}
              onChange={(e) => update('clauseSignboard', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseSignboard} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Commercial Signboard Display:</strong> Full permission to display business trade
              name, CIN/GSTIN, and statutory boards on the premises facade.
            </span>
          </label>

          <label className={optionCardClass(value.clauseBooks, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseBooks}
              onChange={(e) => update('clauseBooks', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseBooks} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Maintenance of Statutory Books &amp; Records:</strong> Permission to maintain
              accounting ledgers, invoices, and statutory registers at the said premises.
            </span>
          </label>

          <label className={optionCardClass(value.clauseStructural, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseStructural}
              onChange={(e) => update('clauseStructural', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseStructural} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Non-Structural Fit-out Permit:</strong> Tenant may carry out non-structural
              interior partitions, signage, and cabling without altering load-bearing walls.
            </span>
          </label>

          <label className={optionCardClass(value.clauseFssai, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseFssai}
              onChange={(e) => update('clauseFssai', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseFssai} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>FSSAI Food Safety License NOC</strong>{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>: Consent for food
              business licensing and FSSAI compliance at the premises.
            </span>
          </label>

          <label className={optionCardClass(value.clauseFireSafety, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseFireSafety}
              onChange={(e) => update('clauseFireSafety', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseFireSafety} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Fire &amp; Life Safety Clearance</strong>{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>: Tenant may install
              fire safety equipment and obtain Fire Department NOC if applicable.
            </span>
          </label>

          <label className={optionCardClass(value.clauseHealthTrade, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseHealthTrade}
              onChange={(e) => update('clauseHealthTrade', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseHealthTrade} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Municipal Health &amp; Trade License NOC</strong>{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>: Consent for municipal
              health trade license and sanitation inspection.
            </span>
          </label>

          <label className={optionCardClass(value.meterLoadConsent, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.meterLoadConsent}
              onChange={(e) => update('meterLoadConsent', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.meterLoadConsent} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Electricity Meter / Load Enhancement Consent</strong>{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>: Permission to apply
              for commercial electricity sub-meter or sanctioned load enhancement at tenant&apos;s cost.
            </span>
          </label>
        </div>

        <div className={`${TOPIC_DIVIDER_CLASS} grid grid-cols-1 sm:grid-cols-3 gap-3`}>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              NOC Validity Period
            </label>
            <WhiteSelect
              variant="compact"
              value={value.nocDuration}
              onChange={(val) => update('nocDuration', val)}
              options={NOC_DURATION_OPTIONS}
              aria-label="NOC Validity Period"
            />
            {value.nocDuration === 'Custom' && (
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.customNocDuration}
                onChange={(e) => update('customNocDuration', e.target.value)}
                placeholder={getPlaceholder('Specify custom duration')}
                className="w-full mt-2 bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Sub-Letting Permission
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['Not Allowed', 'Allowed'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => update('sublettingPermission', opt)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all ${
                    readOnly ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    value.sublettingPermission === opt
                      ? 'bg-[#15803d] text-white'
                      : 'bg-slate-100 text-slate-700 border border-slate-300'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Commercial Property Tax Escalation
            </label>
            <WhiteSelect
              variant="compact"
              value={value.propertyTaxEscalation}
              onChange={(val) => update('propertyTaxEscalation', val)}
              options={[
                'Fully Paid by Landlord',
                'Reimbursed by Tenant',
                'Divided on Pro-rata Basis',
                'Borne by Landlord',
                'Borne by Tenant (Commercial Differential)',
                '50-50% Shared',
              ]}
              aria-label="Commercial Property Tax Escalation"
            />
          </div>
        </div>

        <label
          className={optionCardClass(
            value.landlordIndemnityAccepted,
            readOnly ? 'cursor-default' : '',
            true
          )}
        >
          <input
            type="checkbox"
            checked={value.landlordIndemnityAccepted}
            onChange={(e) => update('landlordIndemnityAccepted', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.landlordIndemnityAccepted} className="mt-0.5" />
          <span className="text-xs font-semibold text-slate-800">
            All statutory taxes, business liabilities, penalties, and operational compliances shall
            rest solely on the Grantee Business, keeping the Property Owner indemnified.
          </span>
        </label>

        <div className={TOPIC_DIVIDER_CLASS}>
          <SignatoryAuthoritySection
            topicNumber={2}
            checked={value.signatoryAuthorized}
            onChange={(val) => update('signatoryAuthorized', val)}
            isEntity={isEntityLandlord}
          />
        </div>

        <div className={TOPIC_DIVIDER_CLASS}>
          <div className="flex items-center justify-between mb-2">
            <div>
              <span className="text-xs font-bold text-slate-800 block">
                Custom Operational Clauses{' '}
                <span className="text-slate-400 font-normal">(Optional)</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Add special terms mutually agreed between Landlord and Business
              </span>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={addCustomClause}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Custom Clause</span>
              </button>
            )}
          </div>

          {value.customNocClauses.map((clause, idx) => (
            <div
              key={clause.id}
              className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 mt-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Custom Clause #{idx + 1}
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      update(
                        'customNocClauses',
                        value.customNocClauses.filter((c) => c.id !== clause.id)
                      )
                    }
                    className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={clause.header}
                onChange={(e) =>
                  update(
                    'customNocClauses',
                    value.customNocClauses.map((c) =>
                      c.id === clause.id ? { ...c, header: e.target.value } : c
                    )
                  )
                }
                placeholder={getPlaceholder('Clause Header / Title')}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
              />
              <AutoExpandTextarea
                minRows={2}
                value={clause.description}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  update(
                    'customNocClauses',
                    value.customNocClauses.map((c) =>
                      c.id === clause.id ? { ...c, description: e.target.value } : c
                    )
                  )
                }
                placeholder={getPlaceholder('Clause legal terms and conditions')}
                className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900"
              />
            </div>
          ))}
        </div>
      </div>

      {/* PAGE 5: WITNESSES & DELIVERY */}
      <div
        id="w1-section-5"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5"
      >
        <div className="space-y-4">
          <WitnessDetailsCard
            witnessNumber={1}
            name={value.witness1.name}
            onNameChange={(v) => update('witness1', { ...value.witness1, name: v })}
            fatherName={value.witness1.fatherName}
            onFatherNameChange={(v) =>
              update('witness1', { ...value.witness1, fatherName: v })
            }
            profession={value.witness1.profession}
            onProfessionChange={(v) =>
              update('witness1', { ...value.witness1, profession: v })
            }
            email={value.witness1.email}
            onEmailChange={(v) => update('witness1', { ...value.witness1, email: v })}
            isAbove18={value.witness1.isAbove18}
            onIsAbove18Change={(v) =>
              update('witness1', { ...value.witness1, isAbove18: v })
            }
            mobile={value.witness1.mobile}
            onMobileChange={(v) => update('witness1', { ...value.witness1, mobile: v })}
            address={value.witness1.address}
            addressDetails={value.witness1.addressDetails}
            onAddressChange={(addr, det) =>
              update('witness1', {
                ...value.witness1,
                address: addr,
                addressDetails: det || value.witness1.addressDetails,
              })
            }
          />

          <WitnessDetailsCard
            witnessNumber={2}
            name={value.witness2.name}
            onNameChange={(v) => update('witness2', { ...value.witness2, name: v })}
            fatherName={value.witness2.fatherName}
            onFatherNameChange={(v) =>
              update('witness2', { ...value.witness2, fatherName: v })
            }
            profession={value.witness2.profession}
            onProfessionChange={(v) =>
              update('witness2', { ...value.witness2, profession: v })
            }
            email={value.witness2.email}
            onEmailChange={(v) => update('witness2', { ...value.witness2, email: v })}
            isAbove18={value.witness2.isAbove18}
            onIsAbove18Change={(v) =>
              update('witness2', { ...value.witness2, isAbove18: v })
            }
            mobile={value.witness2.mobile}
            onMobileChange={(v) => update('witness2', { ...value.witness2, mobile: v })}
            address={value.witness2.address}
            addressDetails={value.witness2.addressDetails}
            onAddressChange={(addr, det) =>
              update('witness2', {
                ...value.witness2,
                address: addr,
                addressDetails: det || value.witness2.addressDetails,
              })
            }
          />
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-3">
          <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
            Legal Execution &amp; Delivery Preference
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                key: 'digital' as const,
                icon: Download,
                title: 'Digital PDF + Aadhaar eSign',
                sub: 'Instant delivery via Email & WhatsApp',
              },
              {
                key: 'physical' as const,
                icon: Truck,
                title: 'Physical Speed Post Delivery',
                sub: 'Original printed stamp courier (+₹50)',
              },
              {
                key: 'hybrid' as const,
                icon: User,
                title: 'Standard Selection (Mixed)',
                sub: 'Both Digital eSign + Physical Courier',
              },
            ].map((item) => {
              const Icon = item.icon;
              const selected = value.deliveryPreference === item.key;
              return (
                <label
                  key={item.key}
                  className={optionCardClass(
                    selected,
                    readOnly ? 'cursor-default' : '',
                    true
                  )}
                >
                  <input
                    type="radio"
                    checked={selected}
                    onChange={() => update('deliveryPreference', item.key)}
                    className="sr-only"
                  />
                  <CircleIndicator checked={selected} className="mt-0.5" />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 text-blue-600" />
                      <span className="text-xs font-bold text-slate-900">
                        {item.title}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      {item.sub}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>

          {value.deliveryPreference !== 'digital' && (
            <div className="space-y-3 pt-2">
              <AddressFieldGroup
                label="Courier Shipping Address"
                defaultState={value.selectedState}
                value={value.shippingAddress}
                onChangeAddress={(fullAddr, details) => {
                  if (readOnly) return;
                  onChange({
                    ...value,
                    shippingAddress: fullAddr,
                    shippingPincode:
                      details?.pincode !== undefined
                        ? details.pincode
                        : value.shippingPincode,
                  });
                }}
                required
              />
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Courier Contact Mobile <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  inputMode="numeric"
                  maxLength={10}
                  value={value.shippingPhone}
                  onChange={(e) =>
                    update(
                      'shippingPhone',
                      e.target.value.replace(/\D/g, '').slice(0, 10)
                    )
                  }
                  placeholder={getPlaceholder('9876543210')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                />
              </div>
            </div>
          )}

          <W1PricingSummaryCard
            selectedState={value.selectedState}
            stampValue={activeStampValue}
            deliveryPreference={value.deliveryPreference}
            isUnilateral={false}
            savedPricing={value.pricing}
          />
        </div>
      </div>
    </div>
  );
};
