import React, { useMemo } from 'react';
import {
  Building2,
  Check,
  Download,
  Home,
  Plus,
  ShieldCheck,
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
  W1CoOccupant,
  W1CoOwner,
  W1CustomClause,
  W1RentLeaseState,
} from '../orderFormTypes';
import { WhiteSelect } from '../WhiteSelect';
import { AddressFieldGroup } from '../AddressFieldGroup';
import { DateOfBirthPicker, SmartDatePicker } from '../DateOfBirthPicker';
import { CompanyEntityFields } from '../CompanyEntityFields';
import { PropertyBoundariesSection } from '../PropertyBoundariesSection';
import { LatePaymentFeesSection } from '../LatePaymentFeesSection';
import { SignatoryAuthoritySection } from '../SignatoryAuthoritySection';
import { WitnessDetailsCard } from '../WitnessDetailsCard';
import { TopicHeader } from '../TopicHeader';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS,
} from '../OptionControl';
import { W1FileSlot } from './W1GstNocForm';
import { W1PricingSummaryCard } from '../W1PricingSummaryCard';

interface W1RentLeaseFormProps {
  value: W1RentLeaseState;
  onChange: (next: W1RentLeaseState) => void;
}

interface FurnishedInventoryItem {
  id: string;
  itemName: string;
  price: string;
  uniqueId: string;
  condition: string;
}

const STAMP_DENOMINATIONS = [10, 20, 50, 100, 200, 300, 500, 1000];

const UTILITY_BILL_ITEMS = [
  'Electricity Bill',
  'Water Bill',
  'Gas Bill',
  'Telephone Bill',
  'Internet / Broadband Bill',
];

function parseFurnishedItems(raw: string): FurnishedInventoryItem[] {
  const trimmed = (raw || '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item, idx) => ({
          id: String(item.id || `fi_${idx}`),
          itemName: String(item.itemName || item.name || ''),
          price: String(item.price || ''),
          uniqueId: String(item.uniqueId || item.serial || ''),
          condition: String(item.condition || 'Good / Working'),
        }));
      }
    } catch {
      // fall through
    }
  }
  return trimmed
    .split(/\s*\|\s*|\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, idx) => ({
      id: `fi_${idx}`,
      itemName: line.replace(/^\d+\.\s*/, ''),
      price: '',
      uniqueId: '',
      condition: 'Good / Working',
    }));
}

export const W1RentLeaseForm: React.FC<W1RentLeaseFormProps> = ({
  value,
  onChange,
}) => {
  const { readOnly } = useW1Mode();
  const { getPlaceholder } = useExampleDetails();

  const update = <K extends keyof W1RentLeaseState>(
    key: K,
    val: W1RentLeaseState[K]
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

  const isCommercial = value.docCategory === 'commercial';
  const docTitleOptions = isCommercial
    ? [
        'Commercial Shop / Office Rent Agreement',
        'Commercial Lease Deed (11 Months)',
        'Godown / Warehouse / Industrial Lease',
        'Showroom / Retail Space Lease Deed',
      ]
    : [
        '11th Month Rent Agreement',
        'Residential House / Flat Lease Deed',
        'Paying Guest (PG) / Room Rent Agreement',
        '11-Month Leave & License Agreement',
      ];

  const autoStampDuty = useMemo(
    () => getSafeStampDuty(value.docTitle || '11th Month Rent Agreement', value.selectedState),
    [value.docTitle, value.selectedState]
  );

  const activeStampValue =
    value.stampValue === -1
      ? Number(value.customStampValue) || autoStampDuty
      : value.stampValue || autoStampDuty;

  const isEntityLandlord = [
    'Company (Pvt Ltd / Ltd / LLP)',
    'Partnership Firm / LLP',
    'Private / Public Ltd Company',
    'Trust / Society / AOP',
    'Company',
  ].includes(value.landlordEntityType);

  const isJointLandlord = value.landlordEntityType === 'Joint Owners (Co-Owners)';

  const furnishedInventory = useMemo(
    () => parseFurnishedItems(value.furnishedItems),
    [value.furnishedItems]
  );

  const setFurnishedInventory = (next: FurnishedInventoryItem[]) => {
    if (readOnly) return;
    update('furnishedItems', JSON.stringify(next));
  };

  const toggleUtilityBill = (item: string) => {
    if (readOnly) return;
    const exists = value.utilityBillsPaidByTenant.includes(item);
    update(
      'utilityBillsPaidByTenant',
      exists
        ? value.utilityBillsPaidByTenant.filter((u) => u !== item)
        : [...value.utilityBillsPaidByTenant, item]
    );
  };

  return (
    <div className="space-y-6">
      {/* PAGE 1: AGREEMENT TYPE, JURISDICTION & STAMP DUTY */}
      <div
        id="w1-section-1"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5"
      >
        <div
          className={`border rounded-2xl p-4 flex items-start gap-3 ${
            isCommercial
              ? 'bg-indigo-50/70 border-indigo-200'
              : 'bg-blue-50/70 border-blue-200'
          }`}
        >
          <Home
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              isCommercial ? 'text-indigo-600' : 'text-blue-600'
            }`}
          />
          <div>
            <span className="text-xs font-black text-slate-900 block uppercase tracking-wide">
              {isCommercial
                ? 'Commercial Lease / Shop Rent Architecture'
                : 'Residential Rent & Leave-License Architecture'}
            </span>
            <p className="text-[11px] text-slate-700 mt-0.5 leading-relaxed">
              Structured under Section 17 of Registration Act 1908 &amp; Model Tenancy Guidelines
              with automated utility, security deposit, and maintenance schedules.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              Rent / Lease Document Type <span className="text-red-500">*</span>
            </label>
            <WhiteSelect
              value={value.docTitle}
              onChange={(val) => update('docTitle', val)}
              options={docTitleOptions}
              aria-label="Rent or Lease Document Type"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              State / Union Territory Selection <span className="text-red-500">*</span>
            </label>
            <WhiteSelect
              value={value.selectedState}
              onChange={(val) => update('selectedState', val)}
              options={stateOptions}
              aria-label="State Selection"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1.5">
            Nature / Purpose of Tenancy <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              { id: 'residential' as const, label: 'Purely Residential' },
              { id: 'commercial' as const, label: 'Commercial / Business Use' },
              { id: 'mixed' as const, label: 'Mixed (Residential + Office)' },
            ].map((opt) => (
              <label
                key={opt.id}
                className={optionCardClass(
                  value.tenancyPurpose === opt.id,
                  readOnly ? 'cursor-default' : '',
                  true
                )}
              >
                <input
                  type="radio"
                  checked={value.tenancyPurpose === opt.id}
                  onChange={() => update('tenancyPurpose', opt.id)}
                  className="sr-only"
                />
                <CircleIndicator checked={value.tenancyPurpose === opt.id} />
                <span className="text-xs font-bold text-slate-800">{opt.label}</span>
              </label>
            ))}
          </div>

          {value.tenancyPurpose === 'mixed' && (
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.mixedUseArea}
              onChange={(e) => update('mixedUseArea', e.target.value)}
              placeholder={getPlaceholder('Specify allowed commercial / office room or % area')}
              className="w-full mt-2.5 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900"
            />
          )}
        </div>

        {/* Stamp Paper Configuration */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-slate-700 block">
                Stamp Paper Value &amp; Mode
              </span>
              <span className="text-[11px] font-semibold text-blue-600 block mt-0.5">
                Recommended ₹{autoStampDuty} e-Stamp for {value.selectedState}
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
              Government e-Stamp Paper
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
              fieldLabel="Uploaded Physical Stamp Paper"
              file={value.physicalStampFile}
              onChangeFile={(f) => update('physicalStampFile', f)}
            />
          )}

          <div className="flex flex-wrap gap-1.5">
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
              Stamp Duty Paid By
            </label>
            <WhiteSelect
              variant="compact"
              value={value.stampCostBorneBy}
              onChange={(val) => update('stampCostBorneBy', val)}
              options={[
                'First Party (Landlord)',
                'Second Party (Tenant)',
                '50-50% Split',
                'Other / Mutually Decided',
              ]}
              aria-label="Stamp Duty Paid By"
            />
            {value.stampCostBorneBy === 'Other / Mutually Decided' && (
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.customSplitText}
                onChange={(e) => update('customSplitText', e.target.value)}
                placeholder={getPlaceholder('Specify stamp cost split details')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
            )}
          </div>
        </div>
      </div>

      {/* PAGE 2: 1ST PARTY - LANDLORD / OWNER */}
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
                Lessor / Landlord / Property Owner
              </p>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Landlord Entity Type <span className="text-red-500">*</span>
          </label>
          <WhiteSelect
            value={value.landlordEntityType}
            onChange={(val) => update('landlordEntityType', val)}
            options={[
              'Individual',
              'Joint Owners (Co-Owners)',
              'HUF (Hindu Undivided Family)',
              'Partnership Firm / LLP',
              'Private / Public Ltd Company',
              'Trust / Society / AOP',
            ]}
            aria-label="Landlord Entity Type"
          />
        </div>

        {isEntityLandlord ? (
          <CompanyEntityFields
            partyLabel="Landlord"
            companyDetails={value.landlordCompanyDetails}
            onChangeCompanyDetails={(next) => update('landlordCompanyDetails', next)}
            entityName={value.landlordName}
            onEntityNameChange={(val) => update('landlordName', val)}
            signatoryName={value.landlordSignatoryName}
            onSignatoryNameChange={(val) => update('landlordSignatoryName', val)}
            designation={value.landlordDesignation}
            onDesignationChange={(val) => update('landlordDesignation', val)}
            customDesignation={value.landlordCustomDesignation}
            onCustomDesignationChange={(val) =>
              update('landlordCustomDesignation', val)
            }
            incorporationDate={value.landlordIncorporationDate}
            onIncorporationDateChange={(val) =>
              update('landlordIncorporationDate', val)
            }
            registeredAddress={value.landlordAddress}
            registeredAddressDetails={value.landlordAddressDetails}
            onRegisteredAddressChange={(addr, det) => {
              if (readOnly) return;
              onChange({
                ...value,
                landlordAddress: addr,
                landlordAddressDetails: det || value.landlordAddressDetails,
              });
            }}
            email={value.landlordEmail}
            onEmailChange={(val) => update('landlordEmail', val)}
            mobile={value.landlordMobile}
            onMobileChange={(val) => update('landlordMobile', val)}
            companyPan={value.landlordPan}
            onCompanyPanChange={(val) => update('landlordPan', val)}
            entityAuthConfirmed={value.landlordEntityAuthConfirmed}
            onEntityAuthConfirmedChange={(val) =>
              update('landlordEntityAuthConfirmed', val)
            }
          />
        ) : (
          <>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Landlord Full Legal Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.landlordName}
                onChange={(e) => update('landlordName', e.target.value)}
                placeholder={getPlaceholder('e.g. Suresh Chandra Gupta')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  placeholder={getPlaceholder('e.g. Late Shri K.L. Gupta')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>
              <DateOfBirthPicker
                label="Age / Date of Birth"
                value={value.landlordDob}
                onChange={(val) => update('landlordDob', val)}
              />
            </div>

            <AddressFieldGroup
              label="Permanent Residential Address (Landlord)"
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    update(
                      'landlordMobile',
                      e.target.value.replace(/\D/g, '').slice(0, 10)
                    )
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
                  placeholder={getPlaceholder('landlord@example.com')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  PAN Card Number{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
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
                      e.target.value
                        .replace(/[^a-zA-Z0-9]/g, '')
                        .toUpperCase()
                        .slice(0, 10)
                    )
                  }
                  placeholder={getPlaceholder('ABCDE1234F')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
                />
              </div>
            </div>
          </>
        )}

        {isJointLandlord && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Joint Property Co-Owners
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => {
                    const next: W1CoOwner = {
                      id: `lco_${Date.now()}`,
                      name: '',
                      fatherName: '',
                      pan: '',
                    };
                    update('coOwners', [...value.coOwners, next]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg text-[11px] font-bold cursor-pointer"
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
                      onClick={() =>
                        update(
                          'coOwners',
                          value.coOwners.filter((x) => x.id !== co.id)
                        )
                      }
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
                    onChange={(e) =>
                      update(
                        'coOwners',
                        value.coOwners.map((x) =>
                          x.id === co.id ? { ...x, name: e.target.value } : x
                        )
                      )
                    }
                    placeholder={getPlaceholder('Co-owner Name')}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={co.fatherName || ''}
                    onChange={(e) =>
                      update(
                        'coOwners',
                        value.coOwners.map((x) =>
                          x.id === co.id ? { ...x, fatherName: e.target.value } : x
                        )
                      )
                    }
                    placeholder={getPlaceholder("Father's Name")}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    maxLength={10}
                    value={co.pan}
                    onChange={(e) =>
                      update(
                        'coOwners',
                        value.coOwners.map((x) =>
                          x.id === co.id
                            ? { ...x, pan: e.target.value.toUpperCase() }
                            : x
                        )
                      )
                    }
                    placeholder={getPlaceholder('PAN (Optional)')}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono uppercase text-slate-900"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Power of Attorney & Ownership Proof */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
          <label
            className={optionCardClass(
              value.isSignedThroughPOA,
              readOnly ? 'cursor-default' : '',
              true
            )}
          >
            <input
              type="checkbox"
              checked={value.isSignedThroughPOA}
              onChange={(e) => update('isSignedThroughPOA', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.isSignedThroughPOA} />
            <span className="text-xs font-bold text-slate-800">
              Agreement Signed Through Power of Attorney (POA Holder){' '}
              <span className="text-slate-400 font-normal">(Optional)</span>
            </span>
          </label>

          {value.isSignedThroughPOA && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.poaHolderName}
                onChange={(e) => update('poaHolderName', e.target.value)}
                placeholder={getPlaceholder('POA Holder Full Name')}
                className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.poaHolderFatherName}
                onChange={(e) => update('poaHolderFatherName', e.target.value)}
                placeholder={getPlaceholder("POA Holder Father's Name")}
                className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
              <SmartDatePicker
                label="POA Execution Date"
                value={value.poaDate}
                onChange={(val) => update('poaDate', val)}
              />
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.poaRegistrationDetails}
                onChange={(e) => update('poaRegistrationDetails', e.target.value)}
                placeholder={getPlaceholder('POA Registration Book / Serial No.')}
                className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
              <div className="sm:col-span-2">
                <W1FileSlot
                  label="Scanned POA Copy"
                  helper="Optional PDF / Image scan"
                  fieldLabel="Power of Attorney Copy"
                  file={value.poaFile}
                  onChangeFile={(f) => update('poaFile', f)}
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200/70 space-y-2.5">
            <label className="block text-xs font-bold text-slate-700">
              Property Ownership Proof Type{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <WhiteSelect
              variant="compact"
              value={value.ownershipProofType}
              onChange={(val) => update('ownershipProofType', val)}
              options={[
                'Registered Sale Deed / Conveyance Deed',
                'Municipal Tax Receipt / Mutation Order',
                'Electricity Bill / Allotment Letter',
                'Gift Deed / Probate / Will',
              ]}
              aria-label="Ownership Proof Type"
            />
            <W1FileSlot
              label="Property Ownership Proof Document"
              helper="Optional proof scan (PDF/JPG/PNG)"
              fieldLabel={value.ownershipProofType || 'Ownership Proof Document'}
              file={value.propertyDocFile}
              onChangeFile={(f) => update('propertyDocFile', f)}
            />
          </div>
        </div>
      </div>

      {/* PAGE 3: 2ND PARTY - TENANT / LESSEE */}
      <div
        id="w1-section-3"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-4"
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
                {isCommercial
                  ? 'Commercial Tenant / Lessee / Business Entity'
                  : 'Tenant / Lessee / Occupant'}
              </p>
            </div>
          </div>
        </div>

        {isCommercial ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tenant Business Constitution <span className="text-red-500">*</span>
                </label>
                <WhiteSelect
                  value={value.commSubType}
                  onChange={(val) => update('commSubType', val)}
                  options={[
                    'Sole Proprietorship Firm',
                    'Partnership Firm',
                    'Limited Liability Partnership (LLP)',
                    'Private Limited Company (Pvt Ltd)',
                    'Public Limited Company (Ltd)',
                    'Individual Professional',
                  ]}
                  aria-label="Tenant Business Constitution"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Registered Business / Firm Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.commCompanyName}
                  onChange={(e) => update('commCompanyName', e.target.value)}
                  placeholder={getPlaceholder('e.g. Urban Retail Traders Pvt Ltd')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Authorized Signatory / Tenant Name{' '}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.commSignatoryName}
                  onChange={(e) => update('commSignatoryName', e.target.value)}
                  placeholder={getPlaceholder('e.g. Vikram Malhotra')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Signatory Father&apos;s Name{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.commSignatoryFatherName}
                  onChange={(e) => update('commSignatoryFatherName', e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Designation <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.commDesignation}
                  onChange={(e) => update('commDesignation', e.target.value)}
                  placeholder={getPlaceholder('e.g. Director / Proprietor')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Entity PAN <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  maxLength={10}
                  value={value.commPan}
                  onChange={(e) => update('commPan', e.target.value.toUpperCase())}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  CIN / LLPIN{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.commCin}
                  onChange={(e) => update('commCin', e.target.value.toUpperCase())}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  GSTIN <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  maxLength={15}
                  value={value.commGstin}
                  onChange={(e) => update('commGstin', e.target.value.toUpperCase())}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
                />
              </div>
              <SmartDatePicker
                label="Incorporation Date"
                value={value.commIncDate}
                onChange={(val) => update('commIncDate', val)}
              />
              <SmartDatePicker
                label="Board Resolution / Auth Date"
                value={value.commAuthDate}
                onChange={(val) => update('commAuthDate', val)}
              />
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Commercial Mobile <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  inputMode="numeric"
                  maxLength={10}
                  value={value.commMobile}
                  onChange={(e) =>
                    update(
                      'commMobile',
                      e.target.value.replace(/\D/g, '').slice(0, 10)
                    )
                  }
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Commercial Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.commEmail}
                  onChange={(e) => update('commEmail', e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>

            <AddressFieldGroup
              label="Registered Corporate Office / Lessee Address"
              value={value.commRegisteredAddress}
              onChangeAddress={(addr, det) => {
                if (readOnly) return;
                onChange({
                  ...value,
                  commRegisteredAddress: addr,
                  commRegisteredAddressDetails:
                    det || value.commRegisteredAddressDetails,
                });
              }}
              required
            />

            <W1FileSlot
              label="Authorization / Board Resolution Document"
              helper="Optional supporting PDF or image"
              fieldLabel="Authorization Document"
              file={value.authDocFile}
              onChangeFile={(f) => update('authDocFile', f)}
            />

            <label
              className={optionCardClass(
                value.commEntityAuthConfirmed,
                readOnly ? 'cursor-default' : '',
                true
              )}
            >
              <input
                type="checkbox"
                checked={value.commEntityAuthConfirmed}
                onChange={(e) =>
                  update('commEntityAuthConfirmed', e.target.checked)
                }
                className="sr-only"
              />
              <CircleIndicator
                checked={value.commEntityAuthConfirmed}
                className="mt-0.5"
              />
              <span className="text-xs font-semibold text-slate-800">
                Signatory confirms authorization to execute this Commercial Lease on behalf of
                the tenant entity.
              </span>
            </label>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tenant Full Legal Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.tenantName}
                onChange={(e) => update('tenantName', e.target.value)}
                placeholder={getPlaceholder('e.g. Ankit Kumar Verma')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Father&apos;s / Husband&apos;s Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.tenantFatherName}
                  onChange={(e) => update('tenantFatherName', e.target.value)}
                  placeholder={getPlaceholder('e.g. Shri Dinesh Verma')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>
              <DateOfBirthPicker
                label="Age / Date of Birth"
                value={value.tenantDob}
                onChange={(val) => update('tenantDob', val)}
              />
            </div>

            <AddressFieldGroup
              label="Permanent Residential Address (Tenant)"
              value={value.tenantAddress}
              onChangeAddress={(addr, det) => {
                if (readOnly) return;
                onChange({
                  ...value,
                  tenantAddress: addr,
                  tenantAddressDetails: det || value.tenantAddressDetails,
                });
              }}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  value={value.tenantMobile}
                  onChange={(e) =>
                    update(
                      'tenantMobile',
                      e.target.value.replace(/\D/g, '').slice(0, 10)
                    )
                  }
                  placeholder={getPlaceholder('9811122334')}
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
                  value={value.tenantEmail}
                  onChange={(e) => update('tenantEmail', e.target.value)}
                  placeholder={getPlaceholder('ankit@example.com')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  PAN Card Number{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  maxLength={10}
                  value={value.tenantPan}
                  onChange={(e) =>
                    update(
                      'tenantPan',
                      e.target.value
                        .replace(/[^a-zA-Z0-9]/g, '')
                        .toUpperCase()
                        .slice(0, 10)
                    )
                  }
                  placeholder={getPlaceholder('FGHIJ5678K')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
                />
              </div>
            </div>

            {/* Co-Occupants */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Co-Occupants / Joint Tenants{' '}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Additional family members or roommates residing in the property
                  </span>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      const next: W1CoOccupant = {
                        id: `occ_${Date.now()}`,
                        name: '',
                        fatherName: '',
                        dob: '',
                        pan: '',
                      };
                      update('coOccupants', [...value.coOccupants, next]);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Co-Occupant
                  </button>
                )}
              </div>

              {value.coOccupants.map((occ, idx) => (
                <div
                  key={occ.id}
                  className="p-3 bg-white border border-slate-200 rounded-xl space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700">
                      Co-Occupant #{idx + 1}
                    </span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          update(
                            'coOccupants',
                            value.coOccupants.filter((o) => o.id !== occ.id)
                          )
                        }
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
                      value={occ.name}
                      onChange={(e) =>
                        update(
                          'coOccupants',
                          value.coOccupants.map((o) =>
                            o.id === occ.id ? { ...o, name: e.target.value } : o
                          )
                        )
                      }
                      placeholder={getPlaceholder('Full Legal Name')}
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={occ.dob}
                      onChange={(e) =>
                        update(
                          'coOccupants',
                          value.coOccupants.map((o) =>
                            o.id === occ.id ? { ...o, dob: e.target.value } : o
                          )
                        )
                      }
                      placeholder={getPlaceholder('Age / DOB')}
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={occ.fatherName}
                      onChange={(e) =>
                        update(
                          'coOccupants',
                          value.coOccupants.map((o) =>
                            o.id === occ.id
                              ? { ...o, fatherName: e.target.value }
                              : o
                          )
                        )
                      }
                      placeholder={getPlaceholder('Relationship / Father Name')}
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* PAGE 4: LEASED PROPERTY & FURNISHING */}
      <div
        id="w1-section-4"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5"
      >
        <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
          <Building2 className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-wide">
            Rented / Leased Property Particulars
          </h3>
        </div>

        <AddressFieldGroup
          label="Complete Rented Property Address"
          variant="property"
          value={value.propertyAddress}
          onChangeAddress={(addr) => update('propertyAddress', addr)}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Property Type <span className="text-red-500">*</span>
            </label>
            <WhiteSelect
              value={value.propertyType}
              onChange={(val) => update('propertyType', val)}
              options={
                isCommercial
                  ? [
                      'Commercial Shop / Office Space',
                      'Retail Showroom / Ground Floor Unit',
                      'Godown / Warehouse / Storage Unit',
                      'Industrial Workshop / Factory Shed',
                      'Co-Working Cabin / Commercial Floor',
                    ]
                  : [
                      '1 BHK Apartment / Flat',
                      '2 BHK Apartment',
                      '3 BHK / Penthouse Apartment',
                      'Independent House / Kothi / Villa',
                      '1 RK / Single Room / Studio Flat',
                      'PG Bed / Shared Accommodation',
                    ]
              }
              aria-label="Property Type"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Furnishing Status <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'Unfurnished' as const, label: 'Unfurnished' },
                  { id: 'Semi-Furnished' as const, label: 'Semi Furnished' },
                  { id: 'Fully Furnished' as const, label: 'Furnished' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => update('furnishingStatus', f.id)}
                  className={`py-2 px-2 rounded-xl text-xs font-bold transition-all ${
                    readOnly ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    value.furnishingStatus === f.id
                      ? 'bg-[#15803d] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 border border-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {(value.furnishingStatus === 'Semi-Furnished' ||
          value.furnishingStatus === 'Fully Furnished') && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-800 block">
                  Appliances, Furniture &amp; Fixture Inventory{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  List fixtures provided in the premises with value/condition
                </span>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() =>
                    setFurnishedInventory([
                      ...furnishedInventory,
                      {
                        id: `fi_${Date.now()}`,
                        itemName: '',
                        price: '',
                        uniqueId: '',
                        condition: 'Good / Working',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg text-[11px] font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Fixture
                </button>
              )}
            </div>

            {furnishedInventory.map((item, idx) => (
              <div
                key={item.id}
                className="p-3 bg-white border border-slate-200 rounded-xl space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700">
                    Fixture #{idx + 1}
                  </span>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        setFurnishedInventory(
                          furnishedInventory.filter((x) => x.id !== item.id)
                        )
                      }
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={item.itemName}
                    onChange={(e) =>
                      setFurnishedInventory(
                        furnishedInventory.map((x) =>
                          x.id === item.id ? { ...x, itemName: e.target.value } : x
                        )
                      )
                    }
                    placeholder={getPlaceholder('Item Name (e.g. Split AC)')}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={item.price}
                    onChange={(e) =>
                      setFurnishedInventory(
                        furnishedInventory.map((x) =>
                          x.id === item.id ? { ...x, price: e.target.value } : x
                        )
                      )
                    }
                    placeholder={getPlaceholder('Approx Value (₹)')}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={item.uniqueId}
                    onChange={(e) =>
                      setFurnishedInventory(
                        furnishedInventory.map((x) =>
                          x.id === item.id ? { ...x, uniqueId: e.target.value } : x
                        )
                      )
                    }
                    placeholder={getPlaceholder('Brand / Serial ID')}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={item.condition}
                    onChange={(e) =>
                      setFurnishedInventory(
                        furnishedInventory.map((x) =>
                          x.id === item.id ? { ...x, condition: e.target.value } : x
                        )
                      )
                    }
                    placeholder={getPlaceholder('Condition (e.g. Good)')}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        <PropertyBoundariesSection
          title="Building Boundaries (Chauhaddi)"
          subtitle="Optional four-direction boundary details for clear identification"
          value={value.buildingBoundaries}
          onChange={(b) => update('buildingBoundaries', b)}
        />
      </div>

      {/* PAGE 5: LEASE TERMS, UTILITIES, LOCK-IN & CLAUSES */}
      <div
        id="w1-section-5"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5"
      >
        {/* 1. Financial & Tenure Matrix */}
        <div className="space-y-3">
          <TopicHeader
            number={1}
            title="Financial & Tenure Matrices"
            question="Specify lease period, monthly rent, security deposit, and notice terms."
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Lease Tenure <span className="text-red-500">*</span>
              </label>
              <WhiteSelect
                variant="compact"
                value={value.leaseTenure}
                onChange={(val) => update('leaseTenure', val)}
                options={[
                  '11 Months',
                  '6 Months',
                  '1 Year (12 Months)',
                  '2 Years (24 Months)',
                  '3 Years (36 Months)',
                  '5 Years (60 Months)',
                  'Custom',
                ]}
                aria-label="Lease Tenure"
              />
              {value.leaseTenure === 'Custom' && (
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.customTenure}
                  onChange={(e) => update('customTenure', e.target.value)}
                  placeholder={getPlaceholder('Enter custom tenure')}
                  className="w-full mt-2 bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900"
                />
              )}
            </div>

            <SmartDatePicker
              label="Lease Commencement Date"
              value={value.leaseStartDate}
              onChange={(val) => update('leaseStartDate', val)}
            />

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Monthly Rent (₹) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.monthlyRent}
                onChange={(e) => update('monthlyRent', e.target.value)}
                placeholder={getPlaceholder('e.g. 18,000')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Security Deposit (₹) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.securityDeposit}
                onChange={(e) => update('securityDeposit', e.target.value)}
                placeholder={getPlaceholder('e.g. 36,000')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Monthly Rent Due Date
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.rentDueDate}
                onChange={(e) => update('rentDueDate', e.target.value)}
                placeholder={getPlaceholder('5th of every calendar month')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Termination Notice Period
              </label>
              <WhiteSelect
                variant="compact"
                value={value.noticePeriod}
                onChange={(val) => update('noticePeriod', val)}
                options={['15 Days', '1 Month', '2 Months', '3 Months']}
                aria-label="Termination Notice Period"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Rent Payment Mode
              </label>
              <WhiteSelect
                variant="compact"
                value={value.paymentMode}
                onChange={(val) => update('paymentMode', val)}
                options={[
                  'UPI / NetBanking / Bank Transfer',
                  'NEFT / RTGS / IMPS Bank Transfer',
                  'Account Payee Cheque',
                  'Cash Receipt',
                ]}
                aria-label="Rent Payment Mode"
              />
            </div>
          </div>
        </div>

        {/* 2. Utility Bills & Maintenance */}
        <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
          <TopicHeader
            number={2}
            title="Utility Bills & Maintenance Responsibility"
            question="Select utility charges payable directly by Tenant and repair allocation."
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {UTILITY_BILL_ITEMS.map((item) => {
              const checked = value.utilityBillsPaidByTenant.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleUtilityBill(item)}
                  className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 ${
                    readOnly ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    checked
                      ? 'bg-[#15803d]/10 border-[#15803d] text-slate-900'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-[#15803d] border-[#15803d] text-white'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <span className="text-xs font-bold">{item}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Society Maintenance
              </label>
              <WhiteSelect
                variant="compact"
                value={value.societyMaintenanceBy}
                onChange={(val) => update('societyMaintenanceBy', val)}
                options={[
                  'Paid by Tenant Directly',
                  'Paid by Landlord',
                  'Included in Rent',
                ]}
                aria-label="Society Maintenance"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Monthly Maintenance (₹){' '}
                <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.maintenanceAmount}
                onChange={(e) => update('maintenanceAmount', e.target.value)}
                placeholder={getPlaceholder('e.g. 2,500')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Minor Daily Repairs
              </label>
              <WhiteSelect
                variant="compact"
                value={value.smallRepairCostBy}
                onChange={(val) => update('smallRepairCostBy', val)}
                options={['Tenant', 'Landlord']}
                aria-label="Minor Daily Repairs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Major Structural Repairs
              </label>
              <WhiteSelect
                variant="compact"
                value={value.bigRepairCostBy}
                onChange={(val) => update('bigRepairCostBy', val)}
                options={['Landlord', 'Tenant']}
                aria-label="Major Structural Repairs"
              />
            </div>
          </div>
        </div>

        {/* 3. Commercial Escalation */}
        {isCommercial && (
          <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
            <TopicHeader
              number={3}
              title="Commercial Financial Configurations"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Annual Rent Escalation
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.rentEscalation}
                  onChange={(e) => update('rentEscalation', e.target.value)}
                  placeholder={getPlaceholder('e.g. 5% Annually')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Delayed Rent Interest
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.delayedRentInterest}
                  onChange={(e) => update('delayedRentInterest', e.target.value)}
                  placeholder={getPlaceholder('e.g. 12% per annum')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>
          </div>
        )}

        {/* Agreement Rules & Lock-in */}
        <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Agreement Rules &amp; Protective Clauses
            </span>
          </div>

          {[
            {
              key: 'clauseSubletting' as const,
              title: 'No Unauthorized Sub-letting',
              desc: 'Tenant shall not sub-let, assign, or part with possession of the premises without written owner consent.',
            },
            {
              key: 'clausePetsAllowed' as const,
              title: 'Pets Allowed / Domestic Animals Permitted',
              desc: 'Tenant is permitted to keep domestic pets responsibly inside the premises.',
            },
            {
              key: 'clauseStructural' as const,
              title: 'No Structural Alterations',
              desc: 'Tenant shall not make any permanent structural additions or damage load-bearing walls.',
            },
            {
              key: 'clauseInspection' as const,
              title: 'Prior Notice Inspection Right',
              desc: 'Landlord may inspect the premises at reasonable hours with prior 24-hour notice.',
            },
            {
              key: 'clauseForceMajeure' as const,
              title: 'Force Majeure Clause',
              desc: 'Protection in case of natural calamity, government order, or uninhabitable damage.',
            },
          ].map((c) => (
            <label
              key={c.key}
              className={optionCardClass(
                value[c.key],
                readOnly ? 'cursor-default' : '',
                true
              )}
            >
              <input
                type="checkbox"
                checked={value[c.key]}
                onChange={(e) => update(c.key, e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value[c.key]} className="mt-0.5" />
              <span className="text-xs text-slate-700">
                <strong>{c.title}:</strong> {c.desc}
              </span>
            </label>
          ))}

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 mt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Lock-In Period Applicable?
              </span>
              <div className="flex gap-2">
                {(['No', 'Yes'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => update('lockInPeriod', opt)}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold ${
                      readOnly ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      value.lockInPeriod === opt
                        ? 'bg-[#15803d] text-white'
                        : 'bg-white text-slate-700 border border-slate-300'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {value.lockInPeriod === 'Yes' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Lock-In Duration
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.lockInDuration}
                    onChange={(e) => update('lockInDuration', e.target.value)}
                    placeholder={getPlaceholder('e.g. 6 Months')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Early Exit Penalty / Fine
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.lockInFine}
                    onChange={(e) => update('lockInFine', e.target.value)}
                    placeholder={getPlaceholder('e.g. Remaining Lock-in Rent / 1 Month Security')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className={TOPIC_DIVIDER_CLASS}>
          <LatePaymentFeesSection
            topicNumber={isCommercial ? 4 : 3}
            radioNamePrefix="w1_rent_late_fee"
            value={value.latePaymentFees}
            onChange={(next) => update('latePaymentFees', next)}
          />
        </div>

        <div className={TOPIC_DIVIDER_CLASS}>
          <SignatoryAuthoritySection
            topicNumber={isCommercial ? 5 : 4}
            checked={value.signatoryAuthorized}
            onChange={(val) => update('signatoryAuthorized', val)}
            isEntity={isEntityLandlord}
          />
        </div>

        <div className={TOPIC_DIVIDER_CLASS}>
          <div className="flex items-center justify-between mb-2">
            <div>
              <span className="text-xs font-bold text-slate-800 block">
                Custom Lease Clauses{' '}
                <span className="text-slate-400 font-normal">(Optional)</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Add special mutually agreed stipulations
              </span>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  const next: W1CustomClause = {
                    id: `rnc_${Date.now()}`,
                    header: '',
                    description: '',
                  };
                  update('customClauses', [...value.customClauses, next]);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Custom Clause
              </button>
            )}
          </div>

          {value.customClauses.map((clause, idx) => (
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
                        'customClauses',
                        value.customClauses.filter((c) => c.id !== clause.id)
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
                    'customClauses',
                    value.customClauses.map((c) =>
                      c.id === clause.id ? { ...c, header: e.target.value } : c
                    )
                  )
                }
                placeholder={getPlaceholder('Clause Header')}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
              />
              <textarea
                rows={2}
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={clause.description}
                onChange={(e) =>
                  update(
                    'customClauses',
                    value.customClauses.map((c) =>
                      c.id === clause.id
                        ? { ...c, description: e.target.value }
                        : c
                    )
                  )
                }
                placeholder={getPlaceholder('Clause legal condition')}
                className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 resize-none"
              />
            </div>
          ))}
        </div>
      </div>

      {/* PAGE 6: WITNESSES & DELIVERY */}
      <div
        id="w1-section-6"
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
            Execution &amp; Delivery Preference
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                key: 'digital' as const,
                icon: Download,
                title: 'Digital Delivery Only',
                sub: 'Instant PDF via WhatsApp & Email',
              },
              {
                key: 'physical' as const,
                icon: Truck,
                title: 'Physical Courier Delivery',
                sub: 'Original Stamp Paper via Speed Post (+₹50)',
              },
              {
                key: 'hybrid' as const,
                icon: Building2,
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
                  Courier Contact Mobile Number <span className="text-red-500">*</span>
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
