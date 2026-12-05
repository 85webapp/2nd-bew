import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { AddressFieldGroup } from '../AddressFieldGroup';
import { AgreementValiditySection } from '../AgreementValiditySection';
import {
  COMPANY_DESIGNATION_OPTIONS,
  COMPANY_SUBTYPE_OPTIONS,
  ENTITY_AUTH_CONFIRM_LABEL,
  getCompanyFieldLabels,
  getCompanyRegFieldMeta,
  isAuthDateRequired,
  isGstinRequiredForSubType,
} from '../CompanyEntityFields';
import { DateOfBirthPicker } from '../DateOfBirthPicker';
import { CircleIndicator, TOPIC_DIVIDER_CLASS, optionCardClass } from '../OptionControl';
import { PropertyBoundariesSection } from '../PropertyBoundariesSection';
import { SignatoryAuthoritySection } from '../SignatoryAuthoritySection';
import { TopicHeader } from '../TopicHeader';
import { WhiteSelect } from '../WhiteSelect';
import {
  STATE_CATEGORIES,
  UploadedDocumentPayload,
  getSafeStampDuty,
  useExampleDetails,
  useW1Mode,
} from '../w1Metadata';
import { W1GstNocState } from '../orderFormTypes';
import { W1PricingSummaryCard } from '../W1PricingSummaryCard';

interface FileSlotProps {
  label: string;
  helper: string;
  file: UploadedDocumentPayload | null;
  fieldLabel: string;
  onChangeFile: (file: UploadedDocumentPayload | null) => void;
  required?: boolean;
}

export const W1FileSlot: React.FC<FileSlotProps> = ({
  label,
  helper,
  file,
  fieldLabel,
  onChangeFile,
  required = false,
}) => {
  const { readOnly } = useW1Mode();

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      onChangeFile({
        fileName: picked.name,
        mimeType: picked.type || 'application/octet-stream',
        sizeBytes: picked.size,
        dataUrl,
        fieldLabel,
        uploadedAt: new Date().toISOString(),
      });
    };
    reader.readAsDataURL(picked);
  };

  return (
    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <label className="block text-xs font-bold text-slate-800">
          {label}{' '}
          {required ? (
            <span className="text-red-500">*</span>
          ) : (
            <span className="text-slate-400 font-normal">(Optional)</span>
          )}
        </label>
        <span className="text-[11px] text-slate-600 block break-words">
          {file
            ? `Attached: ${file.fileName}${
                file.sizeBytes ? ` (${Math.max(1, Math.round(file.sizeBytes / 1024))} KB)` : ''
              }`
            : helper}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {file?.dataUrl && (
          <a
            href={file.dataUrl}
            download={file.fileName || 'document'}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </a>
        )}
        {!readOnly && (
          <>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer shadow-xs transition-all">
              <UploadCloud className="w-3.5 h-3.5" />
              <span>{file ? 'Change File' : 'Upload File'}</span>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={handleSelect}
                className="sr-only"
              />
            </label>
            {file && (
              <button
                type="button"
                onClick={() => onChangeFile(null)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-600 hover:text-rose-600 text-xs font-semibold cursor-pointer"
              >
                Remove
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

interface Props {
  value: W1GstNocState;
  onChange: (next: W1GstNocState) => void;
}

export const W1GstNocForm: React.FC<Props> = ({ value, onChange }) => {
  const { readOnly } = useW1Mode();
  const { showExampleDetails, getPlaceholder } = useExampleDetails();
  const [showOptionalPremisesDetails, setShowOptionalPremisesDetails] = useState(
    Boolean(
      value.wardNumber ||
        value.propertyTaxAssessmentNo ||
        value.buildingBoundaries?.east?.placeType ||
        value.buildingBoundaries?.west?.placeType ||
        value.buildingBoundaries?.north?.placeType ||
        value.buildingBoundaries?.south?.placeType
    )
  );

  const update = <K extends keyof W1GstNocState>(key: K, val: W1GstNocState[K]) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const recommendedStamp = useMemo(
    () => getSafeStampDuty('Landlord NOC for GST', value.selectedState),
    [value.selectedState]
  );

  const activeStampValue =
    value.stampValue === -1 ? Number(value.customStampValue) || 0 : value.stampValue;
  const isStampBelowThreshold = activeStampValue < recommendedStamp;

  const isCorpLessor = value.ownershipStatus === 'Authorized Director / Partner / Trustee';
  const corpLabels = getCompanyFieldLabels(value.corpSubType);
  const corpRegMeta = getCompanyRegFieldMeta(value.corpSubType);
  const corpAuthMandatory = isAuthDateRequired(value.corpSubType);
  const corpGstinRequired = isGstinRequiredForSubType(value.corpSubType);
  const isCorpSoleProp = value.corpSubType === 'Sole Proprietorship Firm';

  const granteeLabels = getCompanyFieldLabels(value.constitutionOfBusiness);
  const granteeRegMeta = getCompanyRegFieldMeta(value.constitutionOfBusiness);
  const granteeAuthMandatory = isAuthDateRequired(value.constitutionOfBusiness);
  const granteeGstinRequired = isGstinRequiredForSubType(value.constitutionOfBusiness);
  const isGranteeSoleProp = value.constitutionOfBusiness === 'Sole Proprietorship Firm';

  const stateOptions = useMemo(() => {
    const base = [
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
    ];
    if (value.selectedState && !base.some((o) => o.value === value.selectedState)) {
      base.unshift({ value: value.selectedState, label: value.selectedState, group: 'Selected' });
    }
    return base;
  }, [value.selectedState]);

  const addCoOwner = () => {
    if (readOnly) return;
    update('coOwners', [...value.coOwners, { id: `co-${Date.now()}`, name: '', pan: '' }]);
  };

  const addCustomGstClause = () => {
    if (readOnly) return;
    update('customGstClauses', [
      ...value.customGstClauses,
      { id: `gst-${Date.now()}`, header: '', description: '' },
    ]);
  };

  return (
    <div className="space-y-6">
      {/* PAGE 1: PREMISES TYPE, STATE & STAMP DUTY */}
      <div id="w1-section-1" className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-6">
        <div className="border-b border-slate-100 pb-3">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
            Step 1 · Jurisdiction &amp; Stamp Setup
          </span>
          <h3 className="text-base font-black text-slate-900">
            Premises Type, State &amp; Stamp Duty
          </h3>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1.5">
            Type of Premises <span className="text-red-500">*</span>
          </label>
          <WhiteSelect
            value={value.premisesType}
            onChange={(val) => update('premisesType', val)}
            options={[
              'Commercial Building / Shop / Office',
              'Industrial Area / Shed / Warehouse',
              'Residential Property used for Business',
            ]}
            aria-label="Type of Premises"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1.5">
            State / Union Territory (36 States/UTs) <span className="text-red-500">*</span>
          </label>
          <WhiteSelect
            value={value.selectedState}
            onChange={(val) => update('selectedState', val)}
            options={stateOptions}
            aria-label="State / Union Territory"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-2">
            Stamp Paper Procurement Mode <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className={optionCardClass(value.stampProcurementMode === 'estamp', readOnly ? 'cursor-default' : '')}>
              <input
                type="radio"
                checked={value.stampProcurementMode === 'estamp'}
                onChange={() => update('stampProcurementMode', 'estamp')}
                className="sr-only"
              />
              <CircleIndicator checked={value.stampProcurementMode === 'estamp'} />
              <div>
                <span className="text-xs font-bold text-black block">E-Stamp Paper / Digital Stamp</span>
                <span className="text-[11px] text-slate-500">System generated official state e-stamp</span>
              </div>
            </label>

            <label className={optionCardClass(value.stampProcurementMode === 'physical_upload', readOnly ? 'cursor-default' : '')}>
              <input
                type="radio"
                checked={value.stampProcurementMode === 'physical_upload'}
                onChange={() => update('stampProcurementMode', 'physical_upload')}
                className="sr-only"
              />
              <CircleIndicator checked={value.stampProcurementMode === 'physical_upload'} />
              <div>
                <span className="text-xs font-bold text-black block">Physical Stamp Paper (User Upload)</span>
                <span className="text-[11px] text-slate-500">Upload your own pre-purchased physical stamp</span>
              </div>
            </label>
          </div>

          {value.stampProcurementMode === 'physical_upload' && (
            <div className="mt-3">
              <W1FileSlot
                label="Pre-Purchased Physical Stamp Paper"
                helper="Attach scanned front page of physical non-judicial stamp paper (PDF/JPG/PNG)"
                fieldLabel="Pre-Purchased Physical Stamp Paper"
                file={value.physicalStampFile}
                onChangeFile={(f) => update('physicalStampFile', f)}
                required
              />
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-bold text-slate-800">
              Stamp Paper Value Selection <span className="text-red-500 font-bold">*</span>
            </label>
            <span className="text-[11px] font-bold text-blue-600">
              Recommended ₹{recommendedStamp} e-Stamp for Landlord NOC for GST
            </span>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1.5 flex-nowrap sm:grid sm:grid-cols-7 sm:overflow-visible">
            {[10, 20, 50, 100, 500, 1000].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => !readOnly && onChange({ ...value, stampValue: val, customStampValue: '' })}
                className={`shrink-0 min-w-[70px] sm:min-w-0 py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                  readOnly ? 'cursor-default' : 'cursor-pointer'
                } ${
                  value.stampValue === val
                    ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                ₹{val}
              </button>
            ))}
            <button
              type="button"
              onClick={() => update('stampValue', -1)}
              className={`shrink-0 min-w-[70px] sm:min-w-0 py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                readOnly ? 'cursor-default' : 'cursor-pointer'
              } ${
                value.stampValue === -1
                  ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              Custom
            </button>
          </div>

          {value.stampValue === -1 && (
            <div className="mt-2.5">
              <input
                type="number"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.customStampValue}
                onChange={(e) => update('customStampValue', e.target.value)}
                placeholder={getPlaceholder('Enter custom stamp value in Rupees')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
              />
            </div>
          )}

          {isStampBelowThreshold && (
            <div className="mt-3 p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Note:</strong> Per {value.selectedState} regulations, the recommended minimum stamp duty is <strong>₹{recommendedStamp}</strong>.
              </span>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1.5">
            Stamp Duty Cost Paid By <span className="text-red-500 font-bold">*</span>
          </label>
          <WhiteSelect
            value={value.stampCostBorneBy}
            onChange={(val) => update('stampCostBorneBy', val)}
            options={[
              { value: 'First Party (Landlord / Owner)', label: 'First Party (Landlord / Owner)' },
              { value: 'Second Party (Business Owner / Grantee)', label: 'Second Party (Business Owner / Grantee)' },
              { value: 'Shared Equally (50-50 Split)', label: 'Shared Equally (50-50 Split)' },
              { value: 'Custom Split', label: 'Custom Ratio or Fixed Amount Split' },
            ]}
            aria-label="Stamp Duty Cost Paid By"
          />
          {value.stampCostBorneBy === 'Custom Split' && (
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.customSplitText}
              onChange={(e) => update('customSplitText', e.target.value)}
              placeholder={getPlaceholder('Enter custom ratio or division')}
              className="mt-2 w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900"
            />
          )}
        </div>
      </div>

      {/* PAGE 2: 1ST PARTY (LANDLORD / PROPERTY OWNER) */}
      <div id="w1-section-2" className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-4">
        <div className="bg-slate-50 text-slate-900 rounded-2xl p-4 sm:p-5 shadow-2xs border border-slate-200 mb-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center font-black text-lg border border-blue-200">
              1
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-wide uppercase text-slate-900">
                1st Party Details Only
              </h3>
              <p className="text-xs text-slate-600 font-medium">Landlord / Property Owner</p>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Landlord Standing &amp; Entity Type <span className="text-red-500">*</span>
          </label>
          <WhiteSelect
            value={value.ownershipStatus}
            onChange={(val) => update('ownershipStatus', val)}
            options={[
              { value: 'Sole Owner', label: 'Sole Individual Owner' },
              { value: 'Co-Owner / Joint Owner', label: 'Co-Owner / Joint Owners' },
              { value: 'Authorized Director / Partner / Trustee', label: 'Company / Firm' },
            ]}
            aria-label="Landlord Standing and Entity Type"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isCorpLessor ? corpLabels.signatoryLabel : 'Landlord Full Legal Name'}{' '}
              <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.landlordName}
              onChange={(e) => update('landlordName', e.target.value)}
              placeholder={getPlaceholder('e.g. Ramesh Chandra Verma')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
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
              placeholder={getPlaceholder('e.g. Late Shri Jagdish Verma')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isCorpLessor ? corpLabels.panLabel : 'Landlord PAN Card'}{' '}
              <span className="text-red-500">*</span>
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
                  e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)
                )
              }
              placeholder={getPlaceholder('ABCDE1234F')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-mono uppercase text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Active Mobile Number <span className="text-red-500">*</span>
            </label>
            <input
              type="tel"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              inputMode="numeric"
              maxLength={10}
              value={value.landlordMobile}
              onChange={(e) => update('landlordMobile', e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder={getPlaceholder('9876543210')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-mono text-slate-900"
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

        <AddressFieldGroup
          label={isCorpLessor ? corpLabels.addressLabel : 'Landlord Residential Address'}
          variant="standard"
          value={value.landlordAddress}
          externalDetails={value.landlordAddressDetails}
          onChangeAddress={(addr, det) =>
            !readOnly &&
            onChange({
              ...value,
              landlordAddress: addr,
              landlordAddressDetails: det || value.landlordAddressDetails,
            })
          }
          required
        />

        {value.ownershipStatus === 'Co-Owner / Joint Owner' && (
          <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">
                Joint Property Co-Owners (Optional)
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={addCoOwner}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Co-Owner</span>
                </button>
              )}
            </div>

            {value.coOwners.length === 0 && (
              <p className="text-xs text-slate-500">No additional co-owners listed.</p>
            )}

            {value.coOwners.map((co, idx) => (
              <div key={co.id} className="p-3 bg-white border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-600">Co-Owner #{idx + 1}</span>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        update(
                          'coOwners',
                          value.coOwners.filter((c) => c.id !== co.id)
                        )
                      }
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                      Co-Owner Full Name
                    </label>
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={co.name}
                      onChange={(e) =>
                        update(
                          'coOwners',
                          value.coOwners.map((c) =>
                            c.id === co.id ? { ...c, name: e.target.value } : c
                          )
                        )
                      }
                      placeholder={getPlaceholder('e.g. Sunita Verma')}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                      PAN Card Number
                    </label>
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      maxLength={10}
                      value={co.pan}
                      onChange={(e) =>
                        update(
                          'coOwners',
                          value.coOwners.map((c) =>
                            c.id === co.id
                              ? {
                                  ...c,
                                  pan: e.target.value
                                    .toUpperCase()
                                    .replace(/[^A-Z0-9]/g, '')
                                    .slice(0, 10),
                                }
                              : c
                          )
                        )
                      }
                      placeholder={getPlaceholder('ABCDE1234F')}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono uppercase text-slate-900"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {isCorpLessor && (
          <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <span className="text-xs font-bold text-blue-700 uppercase tracking-wider block">
              Corporate / Firm Lessor Credentials
            </span>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Company / Firm Type <span className="text-red-500">*</span>
              </label>
              <WhiteSelect
                value={value.corpSubType}
                onChange={(val) => update('corpSubType', val)}
                options={COMPANY_SUBTYPE_OPTIONS}
                aria-label="Corporate Landlord Subtype"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {corpLabels.entityNameLabel} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.corpCompanyName}
                  onChange={(e) => update('corpCompanyName', e.target.value)}
                  placeholder={getPlaceholder(corpLabels.entityNamePlaceholder)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {corpRegMeta.label}{' '}
                  {corpRegMeta.required ? (
                    <span className="text-red-500">*</span>
                  ) : (
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  )}
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.corpCin}
                  onChange={(e) => update('corpCin', e.target.value.toUpperCase())}
                  placeholder={getPlaceholder(corpRegMeta.placeholder)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Company / Firm GSTIN Number{' '}
                  {corpGstinRequired ? (
                    <span className="text-red-500">*</span>
                  ) : (
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  )}
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  maxLength={15}
                  value={value.corpGstin}
                  onChange={(e) =>
                    update(
                      'corpGstin',
                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15)
                    )
                  }
                  placeholder={getPlaceholder('27AABCU9603R1ZM')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
                />
              </div>
              <div>
                <DateOfBirthPicker
                  label={corpLabels.incDateLabel}
                  value={value.corpIncDate}
                  onChange={(val) => update('corpIncDate', val)}
                  required={false}
                  placeholder="DD/MM/YYYY"
                  helperText={showExampleDetails ? 'Format: DD/MM/YYYY' : undefined}
                />
              </div>
            </div>

            {!isCorpSoleProp && (
              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2.5">
                <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider block">
                  Authorized Signatory &amp; Authorization Details
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Signatory Designation <span className="text-red-500">*</span>
                    </label>
                    <WhiteSelect
                      variant="compact"
                      value={value.corpDesignation}
                      onChange={(val) => update('corpDesignation', val)}
                      options={COMPANY_DESIGNATION_OPTIONS}
                      aria-label="Corporate Landlord Designation"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Board Resolution / Auth Letter Date{' '}
                      {corpAuthMandatory ? (
                        <span className="text-red-500">*</span>
                      ) : (
                        <span className="text-slate-400 font-normal">(Optional)</span>
                      )}
                    </label>
                    <input
                      type={readOnly ? 'text' : 'date'}
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.corpAuthDate}
                      onChange={(e) => update('corpAuthDate', e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>
              </div>
            )}

            <W1FileSlot
              label="Board Resolution / Authorization Letter"
              helper="Attach signed corporate authorization (PDF/JPG/PNG)"
              fieldLabel="Corporate Board Resolution"
              file={value.boardResolutionFile}
              onChangeFile={(f) => update('boardResolutionFile', f)}
            />

            <label className={optionCardClass(value.landlordEntityAuthConfirmed, readOnly ? 'cursor-default' : '', true)}>
              <input
                type="checkbox"
                checked={value.landlordEntityAuthConfirmed}
                onChange={(e) => update('landlordEntityAuthConfirmed', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.landlordEntityAuthConfirmed} className="mt-0.5" />
              <span className="text-xs text-slate-800">
                {ENTITY_AUTH_CONFIRM_LABEL} <span className="text-red-500 font-bold">*</span>
              </span>
            </label>
          </div>
        )}
      </div>

      {/* PAGE 3: 2ND PARTY (PROPOSED GST BUSINESS ENTITY) */}
      <div id="w1-section-3" className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-4">
        <div className="bg-slate-50 text-slate-900 rounded-2xl p-4 sm:p-5 shadow-2xs border border-slate-200 mb-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-black text-lg border border-indigo-200">
              2
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-wide uppercase text-slate-900">
                2nd Party Details Only
              </h3>
              <p className="text-xs text-slate-600 font-medium">Business Owner / Grantee</p>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Constitution of Business <span className="text-red-500">*</span>
          </label>
          <WhiteSelect
            value={value.constitutionOfBusiness}
            onChange={(val) => update('constitutionOfBusiness', val)}
            options={COMPANY_SUBTYPE_OPTIONS}
            aria-label="Constitution of Business"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Proposed Trade Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.proposedTradeName}
              onChange={(e) => update('proposedTradeName', e.target.value.replace(/[@#$%^&]/g, ''))}
              placeholder={getPlaceholder('e.g. Apex Global Enterprises')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {granteeLabels.entityNameLabel} <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.legalBusinessName}
              onChange={(e) => update('legalBusinessName', e.target.value)}
              placeholder={getPlaceholder(granteeLabels.entityNamePlaceholder)}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {granteeLabels.panLabel} <span className="text-red-500">*</span>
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
                  e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)
                )
              }
              placeholder={getPlaceholder('ABCDE1234F')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-mono uppercase text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Official Email Address <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.granteeEmail}
              onChange={(e) => update('granteeEmail', e.target.value)}
              placeholder={getPlaceholder('gst@business.com')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <span className="text-xs font-bold text-blue-700 uppercase tracking-wider block">
            {isGranteeSoleProp ? 'Business Registration & GSTIN (Optional)' : 'Company / Firm Credentials'}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {granteeRegMeta.label}{' '}
                {granteeRegMeta.required && !isGranteeSoleProp ? (
                  <span className="text-red-500">*</span>
                ) : (
                  <span className="text-slate-400 font-normal">(Optional)</span>
                )}
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.granteeCin}
                onChange={(e) => update('granteeCin', e.target.value.toUpperCase())}
                placeholder={getPlaceholder(granteeRegMeta.placeholder)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Company / Firm GSTIN Number{' '}
                {granteeGstinRequired ? (
                  <span className="text-red-500">*</span>
                ) : (
                  <span className="text-slate-400 font-normal">(Optional)</span>
                )}
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                maxLength={15}
                value={value.granteeGstin}
                onChange={(e) =>
                  update(
                    'granteeGstin',
                    e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15)
                  )
                }
                placeholder={getPlaceholder('27AABCU9603R1ZM')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900"
              />
            </div>
            <div>
              <DateOfBirthPicker
                label={granteeLabels.incDateLabel}
                value={value.granteeIncDate}
                onChange={(val) => update('granteeIncDate', val)}
                required={false}
                placeholder="DD/MM/YYYY"
                helperText={showExampleDetails ? 'Format: DD/MM/YYYY' : undefined}
              />
            </div>
          </div>
        </div>

        <AddressFieldGroup
          label={granteeLabels.addressLabel}
          variant="standard"
          value={value.granteeAddress}
          externalDetails={value.granteeAddressDetails}
          onChangeAddress={(addr, det) =>
            !readOnly &&
            onChange({
              ...value,
              granteeAddress: addr,
              granteeAddressDetails: det || value.granteeAddressDetails,
            })
          }
          required
        />

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <span className="text-xs font-bold text-blue-700 uppercase tracking-wider block">
            {isGranteeSoleProp ? 'Proprietor Details' : 'Authorized Signatory & Authorization Details'}
          </span>
          <div className={isGranteeSoleProp ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-1 sm:grid-cols-3 gap-3'}>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {granteeLabels.signatoryLabel} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.applicantName}
                onChange={(e) => update('applicantName', e.target.value)}
                placeholder={getPlaceholder(granteeLabels.signatoryPlaceholder)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
              />
            </div>
            {!isGranteeSoleProp && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Signatory Designation <span className="text-red-500">*</span>
                  </label>
                  <WhiteSelect
                    variant="compact"
                    value={value.granteeDesignation}
                    onChange={(val) => update('granteeDesignation', val)}
                    options={COMPANY_DESIGNATION_OPTIONS}
                    aria-label="Grantee Signatory Designation"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Board Resolution / Auth Letter Date{' '}
                    {granteeAuthMandatory ? (
                      <span className="text-red-500">*</span>
                    ) : (
                      <span className="text-slate-400 font-normal">(Optional)</span>
                    )}
                  </label>
                  <input
                    type={readOnly ? 'text' : 'date'}
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.granteeAuthDate}
                    onChange={(e) => update('granteeAuthDate', e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </>
            )}
          </div>
        </div>

        <W1FileSlot
          label="Applicant Signing Authority / Authorization Proof"
          helper="Upload Partnership Deed, Authorization Letter, or ID Proof (PDF/JPG/PNG)"
          fieldLabel="Applicant Signing Authority Proof"
          file={value.signingAuthorityFile}
          onChangeFile={(f) => update('signingAuthorityFile', f)}
        />

        <label className={optionCardClass(value.granteeEntityAuthConfirmed, readOnly ? 'cursor-default' : '', true)}>
          <input
            type="checkbox"
            checked={value.granteeEntityAuthConfirmed}
            onChange={(e) => update('granteeEntityAuthConfirmed', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.granteeEntityAuthConfirmed} className="mt-0.5" />
          <span className="text-xs text-slate-800">
            {ENTITY_AUTH_CONFIRM_LABEL} <span className="text-red-500 font-bold">*</span>
          </span>
        </label>
      </div>

      {/* PAGE 3B: PRINCIPAL PLACE OF BUSINESS & UTILITY DOCUMENT */}
      <div id="w1-section-3b" className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
            Step 3B · Premises &amp; Utility Proof
          </span>
          <h3 className="text-base font-black text-slate-900">
            Principal Place of Business &amp; Ownership Document
          </h3>
        </div>

        <AddressFieldGroup
          label="Principal Place of Business Address"
          variant="property"
          value={value.premisesAddress}
          onChangeAddress={(addr) => update('premisesAddress', addr)}
          required
        />

        <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
          <button
            type="button"
            onClick={() => setShowOptionalPremisesDetails((prev) => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span>Optional Details</span>
            {showOptionalPremisesDetails ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {showOptionalPremisesDetails && (
            <div className="p-4 pt-2 border-t border-slate-200 space-y-4 bg-slate-50/50">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Municipal Ward / Zone <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.wardNumber}
                    onChange={(e) => update('wardNumber', e.target.value)}
                    placeholder={getPlaceholder('e.g. Ward 24, Zone 3')}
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
                    onChange={(e) => update('propertyTaxAssessmentNo', e.target.value)}
                    placeholder={getPlaceholder('e.g. TAX/2023/88910')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>

              <PropertyBoundariesSection
                title="Building Boundaries"
                value={value.buildingBoundaries}
                onChange={(b) => update('buildingBoundaries', b)}
              />
            </div>
          )}
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
          <div>
            <label className="text-xs font-bold text-slate-900 block">
              Supporting Ownership / Utility Document Type <span className="text-red-500">*</span>
            </label>
          </div>

          <WhiteSelect
            variant="compact"
            value={value.ownershipDocType}
            onChange={(val) => update('ownershipDocType', val)}
            options={[
              'Electricity Bill (Not older than 2 months)',
              'Municipal Property Tax Receipt',
              'Registered Sale Deed / Title Deed',
              'Water Bill / Landline Bill',
            ]}
            aria-label="Ownership or Utility Document Type"
          />

          <W1FileSlot
            label="Supporting Ownership / Utility Document"
            helper="Attach Scanned File (PDF/JPG/PNG)"
            fieldLabel={value.ownershipDocType || 'Supporting Utility Document'}
            file={value.utilityDocFile}
            onChangeFile={(f) => update('utilityDocFile', f)}
          />

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
              Owner Name Printed on Utility Bill / Deed{' '}
              <span className="text-slate-400 font-normal">(Optional Verification)</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.docOwnerNameString}
              onChange={(e) => update('docOwnerNameString', e.target.value)}
              placeholder={getPlaceholder('Enter name exactly as printed on electricity bill')}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900"
            />
          </div>
        </div>
      </div>

      {/* PAGE 4: STATUTORY GST COMPLIANCE & CLAUSES */}
      <div id="w1-section-4" className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5">
        <div className="space-y-2.5">
          <TopicHeader
            number={1}
            title="Statutory GST Consent Clauses"
            question="Which GST compliance, inspection, and indemnity consents apply to these premises?"
            required
          />

          <label className={optionCardClass(value.clauseRule9Physical, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseRule9Physical}
              onChange={(e) => update('clauseRule9Physical', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseRule9Physical} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Physical Verification by GST Officer (Rule 9):</strong> Landlord has no objection to physical inspection or verification of the premises by GST authorities.
            </span>
          </label>

          <label className={optionCardClass(value.clauseRule18Banner, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseRule18Banner}
              onChange={(e) => update('clauseRule18Banner', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseRule18Banner} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Display of GSTIN Signboard (Rule 18):</strong> Full consent to display the business name and 15-digit GSTIN on the entrance signboard.
            </span>
          </label>

          <label className={optionCardClass(value.clauseSec35Books, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseSec35Books}
              onChange={(e) => update('clauseSec35Books', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseSec35Books} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Maintenance of Books of Accounts (Section 35):</strong> Consent to keep business accounting records, invoices, and ledgers at these premises.
            </span>
          </label>

          <label className={optionCardClass(value.clauseTaxIndemnity, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseTaxIndemnity}
              onChange={(e) => update('clauseTaxIndemnity', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseTaxIndemnity} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Tax Liability Indemnity:</strong> All commercial taxes, GST liabilities, and penalties remain solely with the tenant/grantee, not the property owner.
            </span>
          </label>

          <label className={optionCardClass(value.clauseSubmeterConsent, readOnly ? 'cursor-default' : '', true)}>
            <input
              type="checkbox"
              checked={value.clauseSubmeterConsent}
              onChange={(e) => update('clauseSubmeterConsent', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.clauseSubmeterConsent} className="mt-0.5" />
            <span className="text-xs text-slate-700">
              <strong>Utility Sub-Meter Consent</strong>{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>: Landlord permits installation of a separate commercial electricity/water sub-meter at tenant&apos;s expense.
            </span>
          </label>
        </div>

        <div className={TOPIC_DIVIDER_CLASS}>
          <AgreementValiditySection
            topicNumber={2}
            value={value.agreementValidity}
            onChange={(val) => update('agreementValidity', val)}
          />
        </div>

        <div className={TOPIC_DIVIDER_CLASS}>
          <SignatoryAuthoritySection
            topicNumber={3}
            checked={value.signatoryAuthorized}
            onChange={(val) => update('signatoryAuthorized', val)}
            isEntity={isCorpLessor}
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
                Add custom stipulations or mutually agreed covenants
              </span>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={addCustomGstClause}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Custom Clause</span>
              </button>
            )}
          </div>

          {value.customGstClauses.length > 0 && (
            <div className="space-y-2 mt-2">
              {value.customGstClauses.map((clause, idx) => (
                <div key={clause.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">Clause #{idx + 1}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          update(
                            'customGstClauses',
                            value.customGstClauses.filter((c) => c.id !== clause.id)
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
                        'customGstClauses',
                        value.customGstClauses.map((c) =>
                          c.id === clause.id ? { ...c, header: e.target.value } : c
                        )
                      )
                    }
                    placeholder={getPlaceholder('Clause Title (e.g. Sub-meter Agreement)')}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <textarea
                    rows={2}
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={clause.description}
                    onChange={(e) =>
                      update(
                        'customGstClauses',
                        value.customGstClauses.map((c) =>
                          c.id === clause.id ? { ...c, description: e.target.value } : c
                        )
                      )
                    }
                    placeholder={getPlaceholder('Clause description or conditions')}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 resize-none"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* PAGE 5: DELIVERY MODE & COURIER ADDRESS (NO WITNESSES FOR GST NOC) */}
      <div id="w1-section-5" className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5">
        <div>
          <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block mb-2">
            Delivery &amp; Execution Preference
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className={optionCardClass(value.deliveryPreference === 'digital', readOnly ? 'cursor-default' : '', true)}>
              <input
                type="radio"
                checked={value.deliveryPreference === 'digital'}
                onChange={() => update('deliveryPreference', 'digital')}
                className="sr-only"
              />
              <CircleIndicator checked={value.deliveryPreference === 'digital'} className="mt-0.5" />
              <div>
                <span className="text-xs font-bold text-black block">Digital PDF with eSign</span>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Instant delivery directly to email &amp; dashboard
                </span>
              </div>
            </label>

            <label className={optionCardClass(value.deliveryPreference === 'physical', readOnly ? 'cursor-default' : '', true)}>
              <input
                type="radio"
                checked={value.deliveryPreference === 'physical'}
                onChange={() => update('deliveryPreference', 'physical')}
                className="sr-only"
              />
              <CircleIndicator checked={value.deliveryPreference === 'physical'} className="mt-0.5" />
              <div>
                <span className="text-xs font-bold text-black block">Physical Courier on Original Stamp</span>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Speed Post courier delivery with tracking (+₹50)
                </span>
              </div>
            </label>

            <label className={optionCardClass(value.deliveryPreference === 'hybrid', readOnly ? 'cursor-default' : '', true)}>
              <input
                type="radio"
                checked={value.deliveryPreference === 'hybrid'}
                onChange={() => update('deliveryPreference', 'hybrid')}
                className="sr-only"
              />
              <CircleIndicator checked={value.deliveryPreference === 'hybrid'} className="mt-0.5" />
              <div>
                <span className="text-xs font-bold text-black block">Standard Selection</span>
                <span className="text-[11px] font-semibold text-slate-700 block">
                  Mixed (Digitally + Physically Both)
                </span>
              </div>
            </label>
          </div>
        </div>

        {value.deliveryPreference !== 'digital' && (
          <div className="space-y-3">
            <AddressFieldGroup
              label="Courier Shipping Address"
              variant="standard"
              defaultState={value.selectedState}
              value={value.shippingAddress}
              onChangeAddress={(fullAddr, details) => {
                if (readOnly) return;
                onChange({
                  ...value,
                  shippingAddress: fullAddr,
                  shippingPincode:
                    details?.pincode !== undefined ? details.pincode : value.shippingPincode,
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
                  update('shippingPhone', e.target.value.replace(/\D/g, '').slice(0, 10))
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
          isUnilateral={true}
          savedPricing={value.pricing}
        />
      </div>
    </div>
  );
};
