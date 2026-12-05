import React, { useMemo } from 'react';
import {
  Building2,
  Download,
  FileText,
  Layers,
  Plus,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import {
  CustomKeyValueTerm,
  getDocumentConfig,
  getDocumentIdRule,
  getSafeStampDuty,
  INITIAL_FRONT_DOCUMENTS,
  isUnilateralDocument,
  normalizeIndianStateName,
  STATE_CATEGORIES,
  useExampleDetails,
  useW1Mode,
} from '../w1Metadata';
import { W1DocumentWizardState } from '../orderFormTypes';
import { WhiteSelect } from '../WhiteSelect';
import { AddressFieldGroup } from '../AddressFieldGroup';
import { DateOfBirthPicker, calculateAgeInYears } from '../DateOfBirthPicker';
import { CompanyEntityFields } from '../CompanyEntityFields';
import { TopicHeader, OptionalWord } from '../TopicHeader';
import { AgreementValiditySection } from '../AgreementValiditySection';
import { SignatoryAuthoritySection } from '../SignatoryAuthoritySection';
import { WitnessDetailsCard } from '../WitnessDetailsCard';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { CircleIndicator, TOPIC_DIVIDER_CLASS } from '../OptionControl';
import { W1FileSlot } from './W1GstNocForm';
import { W1PricingSummaryCard } from '../W1PricingSummaryCard';

import { AddressProofAffidavitPage4 } from '../page4/AddressProofAffidavitPage4';
import { AntiRaggingAffidavitPage4 } from '../page4/AntiRaggingAffidavitPage4';
import { AntiRaggingRolePage } from '../page4/AntiRaggingRolePage';
import { ContentRightsPage4 } from '../page4/ContentRightsPage4';
import { CopyrightTransferPage4, calculateCopyrightTransferUPStampDuty } from '../page4/CopyrightTransferPage4';
import { CreatorSponsorshipPage4 } from '../page4/CreatorSponsorshipPage4';
import { DeclarationLetterPage4 } from '../page4/DeclarationLetterPage4';
import { DobCorrectionAffidavitPage4 } from '../page4/DobCorrectionAffidavitPage4';
import { EquipmentLeaseOwnRulesSection, EquipmentLeasePage4 } from '../page4/EquipmentLeasePage4';
import { FirstChildAffidavitPage4 } from '../page4/FirstChildAffidavitPage4';
import type { ParentDeponentRelation } from '../OtherParentsDetailsSection';
import { FounderAgreementPage4, getFounderBusinessTypeMetadata } from '../page4/FounderAgreementPage4';
import { FreelancerOwnRulesSection, FreelancerServicePage4 } from '../page4/FreelancerServicePage4';
import { GapYearAffidavitPage4 } from '../page4/GapYearAffidavitPage4';
import { GeneralConsentPage4 } from '../page4/GeneralConsentPage4';
import { IncomeAffidavitPage4 } from '../page4/IncomeAffidavitPage4';
import { LossOfDocumentAffidavitPage4 } from '../page4/LossOfDocumentAffidavitPage4';
import { NameChangeAffidavitPage4 } from '../page4/NameChangeAffidavitPage4';
import { NameChangeMinorGuardianPage } from '../page4/NameChangeMinorGuardianPage';
import { NdaOwnRulesSection, NdaPage4 } from '../page4/NdaPage4';
import { OldVehicleDeclarationPage4 } from '../page4/OldVehicleDeclarationPage4';
import { ProprietorshipDeedPage4, ProprietorshipSoleOwnershipSection } from '../page4/ProprietorshipDeedPage4';
import { SingleGirlChildAffidavitPage4 } from '../page4/SingleGirlChildAffidavitPage4';
import { UnemploymentAffidavitPage4 } from '../page4/UnemploymentAffidavitPage4';
import { UsedElectronicsSalesPage4 } from '../page4/UsedElectronicsSalesPage4';
import { VideoAudioOwnRulesSection, VideoAudioReleasePage4 } from '../page4/VideoAudioReleasePage4';

interface W1DocumentWizardFormProps {
  value: W1DocumentWizardState;
  onChange: (next: W1DocumentWizardState) => void;
}

const STAMP_PILLS = [20, 50, 100, 200, 300, 500, 1000];

function mapParentDeponentRelation(
  rel: W1DocumentWizardState['firstChildDeponentRelation']
): ParentDeponentRelation {
  if (rel === 'Father') return 'Fathers';
  if (rel === 'Mother') return 'Mothers';
  if (rel === 'Other Guardian') return 'Others';
  return '';
}

function unmapParentDeponentRelation(
  rel: ParentDeponentRelation
): W1DocumentWizardState['firstChildDeponentRelation'] {
  if (rel === 'Fathers') return 'Father';
  if (rel === 'Mothers') return 'Mother';
  if (rel === 'Others') return 'Other Guardian';
  return '';
}

export const W1DocumentWizardForm: React.FC<W1DocumentWizardFormProps> = ({
  value,
  onChange,
}) => {
  const { readOnly } = useW1Mode();
  const { showExampleDetails, getPlaceholder } = useExampleDetails();

  const update = <K extends keyof W1DocumentWizardState>(
    key: K,
    val: W1DocumentWizardState[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const title = value.selectedDocTitle || '';
  const lowerTitle = title.toLowerCase();
  const docConfig = useMemo(() => getDocumentConfig(title), [title]);
  const docIdRule = useMemo(() => getDocumentIdRule(title), [title]);

  const isCreatorSponsorshipForm =
    title === 'Brand Sponsorship & Promotion Agreement' ||
    title === 'Influencer Collaboration Agreement' ||
    lowerTitle.includes('sponsorship') ||
    lowerTitle.includes('influencer collaboration');
  const isContentRightsForm =
    title === 'Content Rights Agreement' || lowerTitle === 'content rights agreement';
  const isCopyrightTransferForm =
    title === 'Copyright Transfer Agreement' || lowerTitle.includes('copyright transfer');
  const isFreelancerForm =
    title === 'Freelancer & Client Service Contract' || lowerTitle.includes('freelancer');
  const isNdaForm =
    title === 'Non-Disclosure Agreement (NDA)' || lowerTitle.includes('non-disclosure');
  const isVideoAudioForm =
    title === 'Video/Audio Release Form' || lowerTitle.includes('video/audio release');
  const isProprietorshipForm =
    title === 'Proprietorship Declaration Deed' || lowerTitle.includes('proprietorship declaration');
  const isFounderForm =
    title === 'Founder and Co-Founder Agreement' || lowerTitle.includes('co-founder');
  const isEquipmentLeaseForm =
    title === 'Equipment & Machinery Lease Agreement' || lowerTitle.includes('equipment & machinery');
  const isNameChangeForm =
    title === 'Name Change Affidavit' || lowerTitle.includes('name change affidavit');
  const isAddressProofForm =
    title === 'Address Proof Correction Affidavit' || lowerTitle.includes('address proof');
  const isDobCorrectionForm =
    title === 'Date of Birth Correction Affidavit' || lowerTitle.includes('date of birth correction');
  const isLossOfDocumentForm =
    title === 'Loss of Document Affidavit' || lowerTitle.includes('loss of document');
  const isAntiRaggingForm =
    title === 'Anti-Ragging Affidavit' || lowerTitle.includes('anti-ragging');
  const isGapYearForm =
    title === 'Gap Year Affidavit' || lowerTitle.includes('gap year');
  const isIncomeForm =
    title === 'Income Affidavit' || lowerTitle === 'income affidavit';
  const isUnemploymentForm =
    title === 'Unemployment Affidavit' || lowerTitle.includes('unemployment');
  const isFirstChildForm =
    title === 'First Child Affidavit' || lowerTitle.includes('first child');
  const isSingleGirlChildForm =
    title === 'Single Girl Child Affidavit' || lowerTitle.includes('single girl child');
  const isGeneralConsentForm =
    title === 'General Consent Agreement' || lowerTitle.includes('general consent');
  const isDeclarationLetterForm =
    title === 'Declaration Letter' || lowerTitle === 'declaration letter';
  const isOldVehicleDeclarationForm =
    title === 'Old Vehicle Sales and Purchase Declaration' || lowerTitle.includes('old vehicle');
  const isUsedElectronicsForm =
    title === 'Used Electronics/Gadget Sales and Purchase Agreement' ||
    (lowerTitle.includes('used electronic') && lowerTitle.includes('sales'));

  const isAffidavitDoc = lowerTitle.includes('affidavit');
  const isRentOrLeaseDoc =
    !isEquipmentLeaseForm &&
    (/\brent\b/.test(lowerTitle) || /\blease\b/.test(lowerTitle) || /\btenan/.test(lowerTitle));

  const isUnilateral = isUnilateralDocument(title) || docConfig.isUnilateral;

  const isUttarPradesh =
    normalizeIndianStateName(value.selectedState) === 'Uttar Pradesh';
  const isCopyrightTransferUP = isCopyrightTransferForm && isUttarPradesh;

  const firstPartyAge = useMemo(
    () => calculateAgeInYears(value.firstPartyDobOrAge),
    [value.firstPartyDobOrAge]
  );

  const hasPopulatedGuardian = Boolean(
    value.minorGuardianDetails?.guardianDeclared ||
      value.minorGuardianDetails?.father?.name ||
      value.minorGuardianDetails?.mother?.name
  );
  const isMinorGuardianFlow =
    (isNameChangeForm || isDobCorrectionForm) &&
    ((firstPartyAge !== null && firstPartyAge < 18) || hasPopulatedGuardian);
  const isAntiRaggingMinorStudent =
    isAntiRaggingForm && firstPartyAge !== null && firstPartyAge < 18;

  const effectiveFirstPartyPan = useMemo(() => {
    if (value.firstPartyType === 'Company / Firm') return 'mandatory';
    if (
      docIdRule.panMandatoryMinAge !== undefined &&
      firstPartyAge !== null &&
      firstPartyAge < docIdRule.panMandatoryMinAge
    ) {
      return 'optional';
    }
    return docIdRule.pan;
  }, [value.firstPartyType, docIdRule, firstPartyAge]);

  const effectiveSecondPartyPan = useMemo(() => {
    if (value.secondPartyType === 'Company / Firm') return 'mandatory';
    return docIdRule.secondPartyPan || 'optional';
  }, [value.secondPartyType, docIdRule]);

  const autoStampValue = useMemo(() => {
    if (isFounderForm && isUttarPradesh && value.founderDetails.businessType) {
      return getFounderBusinessTypeMetadata(value.founderDetails.businessType)
        .stampDutyValue;
    }
    if (isCopyrightTransferUP) {
      return calculateCopyrightTransferUPStampDuty(value.copyrightTransferDetails)
        .stampValue;
    }
    return getSafeStampDuty(title, value.selectedState);
  }, [
    title,
    value.selectedState,
    isFounderForm,
    isUttarPradesh,
    value.founderDetails.businessType,
    isCopyrightTransferUP,
    value.copyrightTransferDetails,
  ]);

  const activeStampValue =
    value.stampValue === -1
      ? Number(value.customStampValue) || autoStampValue
      : value.stampValue || autoStampValue;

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

  const hideEntityTypeToggle =
    isAddressProofForm ||
    isNameChangeForm ||
    isDobCorrectionForm ||
    isLossOfDocumentForm ||
    isAntiRaggingForm ||
    isGapYearForm ||
    isIncomeForm ||
    isUnemploymentForm ||
    isFirstChildForm ||
    isSingleGirlChildForm;

  const showPage3 = isMinorGuardianFlow || isAntiRaggingForm || !isUnilateral;

  const usesGenericPage4 =
    !isContentRightsForm &&
    !isCopyrightTransferForm &&
    !isCreatorSponsorshipForm &&
    !isFreelancerForm &&
    !isNdaForm &&
    !isVideoAudioForm &&
    !isProprietorshipForm &&
    !isFounderForm &&
    !isEquipmentLeaseForm &&
    !isGeneralConsentForm &&
    !isDeclarationLetterForm &&
    !isOldVehicleDeclarationForm &&
    !isUsedElectronicsForm &&
    !isNameChangeForm &&
    !isAddressProofForm &&
    !isDobCorrectionForm &&
    !isLossOfDocumentForm &&
    !isAntiRaggingForm &&
    !isGapYearForm &&
    !isIncomeForm &&
    !isUnemploymentForm &&
    !isFirstChildForm &&
    !isSingleGirlChildForm;

  const showExternalCustomTerms =
    !isFreelancerForm &&
    !isNdaForm &&
    !isVideoAudioForm &&
    !isProprietorshipForm &&
    !isEquipmentLeaseForm &&
    !isGeneralConsentForm &&
    !isDeclarationLetterForm &&
    !isOldVehicleDeclarationForm &&
    !isUsedElectronicsForm &&
    !isNameChangeForm &&
    !isAddressProofForm &&
    !isDobCorrectionForm &&
    !isLossOfDocumentForm &&
    !isAntiRaggingForm &&
    !isGapYearForm &&
    !isIncomeForm &&
    !isUnemploymentForm &&
    !isFirstChildForm &&
    !isSingleGirlChildForm;

  const docTitleSection = (
    <div>
      <label className="block text-xs font-bold text-slate-800 mb-1.5">
        Type of Document <span className="text-red-500 font-bold">*</span>
      </label>
      <WhiteSelect
        value={value.selectedDocTitle}
        onChange={(val) => update('selectedDocTitle', val)}
        options={Array.from(
          new Set([value.selectedDocTitle, ...INITIAL_FRONT_DOCUMENTS.map((d) => d.title)].filter(Boolean))
        )}
        aria-label="Type of Document"
      />
    </div>
  );

  const stateSelectionSection = (
    <div>
      <label className="block text-xs font-bold text-slate-800 mb-1.5">
        State / Union Territory Selection <span className="text-red-500 font-bold">*</span>
      </label>
      <WhiteSelect
        value={value.selectedState}
        onChange={(val) => update('selectedState', val)}
        options={stateOptions}
        aria-label="State / Union Territory Selection"
      />
      <span className="text-[11px] text-slate-500 mt-1 block">
        Covers all 36 States &amp; UTs with state-specific automated e-stamp procurement.
      </span>
    </div>
  );

  const updateCustomTerm = (id: string, field: 'title' | 'description', val: string) => {
    if (readOnly) return;
    update(
      'customTerms',
      value.customTerms.map((t) => (t.id === id ? { ...t, [field]: val } : t))
    );
  };

  const addCustomTerm = () => {
    if (readOnly) return;
    const next: CustomKeyValueTerm = {
      id: `term_${Date.now()}`,
      title: '',
      description: '',
    };
    update('customTerms', [...value.customTerms, next]);
  };

  return (
    <div className="space-y-6">
      {/* ================= SECTION 1: DOCUMENT, JURISDICTION & STAMP ================= */}
      <div
        id="w1-section-1"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5"
      >
        {isUsedElectronicsForm ? (
          <>
            {stateSelectionSection}
            {docTitleSection}
          </>
        ) : (
          <>
            {docTitleSection}
            {stateSelectionSection}
          </>
        )}

        {!isCopyrightTransferUP && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-slate-700 block">
                  Stamp Paper Value
                </span>
                <span className="text-[11px] font-semibold text-blue-600 block mt-0.5">
                  Recommended ₹{autoStampValue} e-Stamp for {value.selectedDocTitle}
                </span>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xl font-black text-blue-600">
                  ₹{activeStampValue}
                </span>
              </div>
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
                Upload Own Physical Stamp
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

            <div className="flex flex-wrap gap-1.5">
              {STAMP_PILLS.map((amt) => {
                const selected = value.stampValue === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      if (readOnly) return;
                      onChange({ ...value, stampValue: amt, customStampValue: '' });
                    }}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                      readOnly ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      selected
                        ? 'bg-[#15803d] text-white shadow-xs'
                        : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    ₹{amt}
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
                placeholder={getPlaceholder('Enter custom stamp paper value (₹)')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
            )}

            <div className="pt-2 border-t border-slate-200/70 space-y-2">
              <label className="text-[11px] font-bold text-slate-700 block">
                Stamp Duty Paid By <span className="text-red-500">*</span>
              </label>
              <div className={`grid ${isUnilateral ? 'grid-cols-1' : 'grid-cols-3'} gap-2`}>
                {(isUnilateral
                  ? ['First Party']
                  : ['First Party', 'Second Party', '50-50%']
                ).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => update('stampCostBorneBy', opt)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all ${
                      readOnly ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      value.stampCostBorneBy === opt
                        ? 'bg-[#15803d] text-white shadow-xs'
                        : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ================= SECTION 2: FIRST PARTY ================= */}
      <div
        id="w1-section-2"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-4"
      >
        <div className="-mt-1 bg-slate-50 text-slate-900 rounded-2xl p-3.5 sm:p-4 shadow-2xs border border-slate-200 mb-2">
          <div className="flex items-center gap-3">
            {!isProprietorshipForm && (
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center font-black text-base border border-blue-200">
                1
              </div>
            )}
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-wide uppercase text-slate-900">
                {isProprietorshipForm ? 'First Party Details' : '1st Party Details Only'}
              </h3>
              <p className="text-xs text-slate-600 font-medium">
                {docConfig.firstPartyRole}
              </p>
            </div>
          </div>
        </div>

        {(isFirstChildForm || isSingleGirlChildForm) && (
          <div className="pb-3 border-b border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-700">
                {isFirstChildForm ? 'Relation to First Child' : 'Relation to Girl Child'}{' '}
                <span className="text-red-500">*</span>
              </label>
              <span className="text-[11px] font-semibold text-slate-500 uppercase">
                {docConfig.firstPartyRole}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {(['Father', 'Mother'] as const).map((rel) => (
                <button
                  key={rel}
                  type="button"
                  onClick={() => update('firstChildDeponentRelation', rel)}
                  className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm flex items-center justify-center gap-2 ${
                    readOnly ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    value.firstChildDeponentRelation === rel
                      ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                  }`}
                >
                  <User className="w-4 h-4" />
                  <span>{rel === 'Father' ? 'Fathers' : 'Mothers'}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => update('firstChildDeponentRelation', 'Other Guardian')}
                className={`py-1.5 px-3 rounded-lg font-bold transition-all text-xs inline-flex items-center gap-1.5 ${
                  readOnly ? 'cursor-default' : 'cursor-pointer'
                } ${
                  value.firstChildDeponentRelation === 'Other Guardian'
                    ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                }`}
              >
                <span>Others</span>
              </button>
              <span className="text-[11px] text-slate-500 font-medium">
                (Select if guardian or another family member)
              </span>
            </div>

            {value.firstChildDeponentRelation === 'Other Guardian' && (
              <div className="pt-1">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isFirstChildForm ? 'Relation with Child' : 'Relation with Girl Child'}{' '}
                  <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.firstChildDeponentOtherRelation}
                  onChange={(e) =>
                    update('firstChildDeponentOtherRelation', e.target.value)
                  }
                  placeholder={getPlaceholder(
                    'e.g. Legal Guardian, Grandfather, Grandmother, Uncle, Aunt'
                  )}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>
            )}
          </div>
        )}

        {!hideEntityTypeToggle && (
          <div className="pb-3 border-b border-slate-200">
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Entity Type <span className="text-red-500">*</span>
              </label>
              <span className="text-[11px] font-semibold text-slate-500 uppercase">
                {docConfig.firstPartyRole}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => update('firstPartyType', 'Individual')}
                className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm flex items-center justify-center gap-2 ${
                  readOnly ? 'cursor-default' : 'cursor-pointer'
                } ${
                  value.firstPartyType === 'Individual'
                    ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                }`}
              >
                <User className="w-4 h-4" />
                <span>Individual</span>
              </button>
              <button
                type="button"
                onClick={() => update('firstPartyType', 'Company / Firm')}
                className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm flex items-center justify-center gap-2 ${
                  readOnly ? 'cursor-default' : 'cursor-pointer'
                } ${
                  value.firstPartyType === 'Company / Firm'
                    ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>Company / Firm</span>
              </button>
            </div>
          </div>
        )}

        {value.firstPartyType === 'Company / Firm' && !hideEntityTypeToggle ? (
          <CompanyEntityFields
            partyLabel="First Party"
            companyDetails={value.firstPartyCompanyDetails}
            onChangeCompanyDetails={(next) =>
              update('firstPartyCompanyDetails', next)
            }
            entityName={value.firstPartyCompanyName || value.firstPartyName}
            onEntityNameChange={(val) => {
              if (readOnly) return;
              onChange({
                ...value,
                firstPartyCompanyName: val,
                firstPartyName: val,
              });
            }}
            signatoryName={value.firstPartySignatoryName}
            onSignatoryNameChange={(val) => update('firstPartySignatoryName', val)}
            designation={value.firstPartyDesignation}
            onDesignationChange={(val) => update('firstPartyDesignation', val)}
            customDesignation={value.firstPartyCustomDesignation}
            onCustomDesignationChange={(val) =>
              update('firstPartyCustomDesignation', val)
            }
            incorporationDate={value.firstPartyIncorporationDate || value.firstPartyDobOrAge}
            onIncorporationDateChange={(val) => {
              if (readOnly) return;
              onChange({
                ...value,
                firstPartyIncorporationDate: val,
                firstPartyDobOrAge: val,
              });
            }}
            registeredAddress={value.firstPartyAddress}
            registeredAddressDetails={value.firstPartyAddressDetails}
            onRegisteredAddressChange={(addr, det) => {
              if (readOnly) return;
              onChange({
                ...value,
                firstPartyAddress: addr,
                firstPartyAddressDetails: det || value.firstPartyAddressDetails,
              });
            }}
            email={value.firstPartyEmail}
            onEmailChange={(val) => update('firstPartyEmail', val)}
            mobile={value.firstPartyMobile}
            onMobileChange={(val) => update('firstPartyMobile', val)}
            companyPan={value.firstPartyPan}
            onCompanyPanChange={(val) => update('firstPartyPan', val)}
            entityAuthConfirmed={value.firstPartyEntityAuthConfirmed}
            onEntityAuthConfirmedChange={(val) =>
              update('firstPartyEntityAuthConfirmed', val)
            }
            highlightOptionalWord={isUsedElectronicsForm}
          />
        ) : (
          <>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isNameChangeForm
                  ? 'Full Legal Name (Present Name)'
                  : 'Full Legal Name'}{' '}
                <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.firstPartyName}
                onChange={(e) => update('firstPartyName', e.target.value)}
                placeholder={getPlaceholder('e.g. Ramesh Kumar Sharma')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Father&apos;s / Husband&apos;s Name{' '}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.firstPartyFatherName}
                  onChange={(e) => update('firstPartyFatherName', e.target.value)}
                  placeholder={getPlaceholder('e.g. Late Shri Prem Nath Sharma')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>

              <DateOfBirthPicker
                label="Age / Date of Birth"
                value={value.firstPartyDobOrAge}
                onChange={(val) => update('firstPartyDobOrAge', val)}
                required
                allowAgeMode={isAntiRaggingForm}
                placeholder="DD/MM/YYYY"
                helperText={showExampleDetails ? 'Format: DD/MM/YYYY' : undefined}
                highlightOptionalWord={isUsedElectronicsForm}
              />
            </div>

            <AddressFieldGroup
              label="Permanent Registered Address"
              value={value.firstPartyAddress}
              onChangeAddress={(fullAddr, details) => {
                if (readOnly) return;
                onChange({
                  ...value,
                  firstPartyAddress: fullAddr,
                  firstPartyAddressDetails:
                    details || value.firstPartyAddressDetails,
                });
              }}
              required
              highlightOptionalWord={isUsedElectronicsForm}
            />

            <div
              className={`grid grid-cols-1 ${
                isMinorGuardianFlow ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
              } gap-3`}
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Email Address <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  type="email"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.firstPartyEmail}
                  onChange={(e) => update('firstPartyEmail', e.target.value)}
                  placeholder={getPlaceholder('ramesh@example.com')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mobile Number <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  type="tel"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  inputMode="numeric"
                  maxLength={10}
                  value={value.firstPartyMobile}
                  onChange={(e) =>
                    update(
                      'firstPartyMobile',
                      e.target.value.replace(/\D/g, '').slice(0, 10)
                    )
                  }
                  placeholder={getPlaceholder('9876543210')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>

              {!isMinorGuardianFlow && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    PAN Number{' '}
                    {effectiveFirstPartyPan === 'mandatory' ? (
                      <>
                        <span className="text-red-500 font-bold">*</span>
                        {docIdRule.panMandatoryMinAge !== undefined && (
                          <span className="ml-1 inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#FFF8E7] text-amber-800 border border-amber-200/80 text-[10px] font-semibold">
                            (Age {docIdRule.panMandatoryMinAge}+)
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-400 font-normal">
                        {docIdRule.panMandatoryMinAge !== undefined ? (
                          <>
                            (<OptionalWord highlight={isUsedElectronicsForm} /> if
                            Age &lt; {docIdRule.panMandatoryMinAge})
                          </>
                        ) : (
                          <>
                            (<OptionalWord highlight={isUsedElectronicsForm} />)
                          </>
                        )}
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    maxLength={10}
                    value={value.firstPartyPan}
                    onChange={(e) =>
                      update(
                        'firstPartyPan',
                        e.target.value
                          .replace(/[^a-zA-Z0-9]/g, '')
                          .toUpperCase()
                          .slice(0, 10)
                      )
                    }
                    placeholder={getPlaceholder('ABCDE1234F')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-mono uppercase text-slate-900"
                  />
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ================= SECTION 3: GUARDIAN / ANTI-RAGGING ROLE / SECOND PARTY ================= */}
      {showPage3 && (
        <div
          id="w1-section-3"
          className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-4"
        >
          {isMinorGuardianFlow && (
            <NameChangeMinorGuardianPage
              value={value.minorGuardianDetails}
              onChange={(next) => update('minorGuardianDetails', next)}
              minorAddressDetails={value.firstPartyAddressDetails}
              minorFullAddress={value.firstPartyAddress}
            />
          )}

          {isAntiRaggingForm && (
            <AntiRaggingRolePage
              value={value.antiRaggingRoleDetails}
              onChange={(next) => update('antiRaggingRoleDetails', next)}
              studentAddressDetails={value.firstPartyAddressDetails}
              studentFullAddress={value.firstPartyAddress}
              isMinorStudent={isAntiRaggingMinorStudent}
            />
          )}

          {!isUnilateral && (
            <div className="space-y-4">
              <div className="-mt-1 bg-slate-50 text-slate-900 rounded-2xl p-3.5 sm:p-4 shadow-2xs border border-slate-200 mb-2">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-black text-base border border-indigo-200">
                    2
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black tracking-wide uppercase text-slate-900">
                      2nd Party Details Only
                    </h3>
                    <p className="text-xs text-slate-600 font-medium">
                      {docConfig.secondPartyRole}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pb-3 border-b border-slate-200">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Entity Type <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">
                    {docConfig.secondPartyRole}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => update('secondPartyType', 'Individual')}
                    className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm flex items-center justify-center gap-2 ${
                      readOnly ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      value.secondPartyType === 'Individual'
                        ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                    }`}
                  >
                    <User className="w-4 h-4" />
                    <span>Individual</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => update('secondPartyType', 'Company / Firm')}
                    className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm flex items-center justify-center gap-2 ${
                      readOnly ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      value.secondPartyType === 'Company / Firm'
                        ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                    <span>Company / Firm</span>
                  </button>
                </div>
              </div>

              {value.secondPartyType === 'Company / Firm' ? (
                <CompanyEntityFields
                  partyLabel="Second Party"
                  companyDetails={value.secondPartyCompanyDetails}
                  onChangeCompanyDetails={(next) =>
                    update('secondPartyCompanyDetails', next)
                  }
                  entityName={value.secondPartyCompanyName || value.secondPartyName}
                  onEntityNameChange={(val) => {
                    if (readOnly) return;
                    onChange({
                      ...value,
                      secondPartyCompanyName: val,
                      secondPartyName: val,
                    });
                  }}
                  signatoryName={value.secondPartySignatoryName}
                  onSignatoryNameChange={(val) =>
                    update('secondPartySignatoryName', val)
                  }
                  designation={value.secondPartyDesignation}
                  onDesignationChange={(val) => update('secondPartyDesignation', val)}
                  customDesignation={value.secondPartyCustomDesignation}
                  onCustomDesignationChange={(val) =>
                    update('secondPartyCustomDesignation', val)
                  }
                  incorporationDate={
                    value.secondPartyIncorporationDate || value.secondPartyDobOrAge
                  }
                  onIncorporationDateChange={(val) => {
                    if (readOnly) return;
                    onChange({
                      ...value,
                      secondPartyIncorporationDate: val,
                      secondPartyDobOrAge: val,
                    });
                  }}
                  registeredAddress={value.secondPartyAddress}
                  registeredAddressDetails={value.secondPartyAddressDetails}
                  onRegisteredAddressChange={(addr, det) => {
                    if (readOnly) return;
                    onChange({
                      ...value,
                      secondPartyAddress: addr,
                      secondPartyAddressDetails:
                        det || value.secondPartyAddressDetails,
                    });
                  }}
                  email={value.secondPartyEmail}
                  onEmailChange={(val) => update('secondPartyEmail', val)}
                  mobile={value.secondPartyMobile}
                  onMobileChange={(val) => update('secondPartyMobile', val)}
                  companyPan={value.secondPartyPan}
                  onCompanyPanChange={(val) => update('secondPartyPan', val)}
                  entityAuthConfirmed={value.secondPartyEntityAuthConfirmed}
                  onEntityAuthConfirmedChange={(val) =>
                    update('secondPartyEntityAuthConfirmed', val)
                  }
                  highlightOptionalWord={isUsedElectronicsForm}
                />
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Full Legal Name <span className="text-red-500 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.secondPartyName}
                      onChange={(e) => update('secondPartyName', e.target.value)}
                      placeholder={getPlaceholder('e.g. Priya Sharma')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Father&apos;s / Husband&apos;s Name{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        value={value.secondPartyFatherName}
                        onChange={(e) =>
                          update('secondPartyFatherName', e.target.value)
                        }
                        placeholder={getPlaceholder('e.g. Shri Rajesh Sharma')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900"
                      />
                    </div>

                    <DateOfBirthPicker
                      label="Age / Date of Birth"
                      value={value.secondPartyDobOrAge}
                      onChange={(val) => update('secondPartyDobOrAge', val)}
                      required
                      placeholder="DD/MM/YYYY"
                      helperText={showExampleDetails ? 'Format: DD/MM/YYYY' : undefined}
                      highlightOptionalWord={isUsedElectronicsForm}
                    />
                  </div>

                  <AddressFieldGroup
                    label="Permanent Registered Address"
                    value={value.secondPartyAddress}
                    onChangeAddress={(fullAddr, details) => {
                      if (readOnly) return;
                      onChange({
                        ...value,
                        secondPartyAddress: fullAddr,
                        secondPartyAddressDetails:
                          details || value.secondPartyAddressDetails,
                      });
                    }}
                    required
                    highlightOptionalWord={isUsedElectronicsForm}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Email Address <span className="text-red-500 font-bold">*</span>
                      </label>
                      <input
                        type="email"
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        value={value.secondPartyEmail}
                        onChange={(e) => update('secondPartyEmail', e.target.value)}
                        placeholder={getPlaceholder('priya@example.com')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Mobile Number <span className="text-red-500 font-bold">*</span>
                      </label>
                      <input
                        type="tel"
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        inputMode="numeric"
                        maxLength={10}
                        value={value.secondPartyMobile}
                        onChange={(e) =>
                          update(
                            'secondPartyMobile',
                            e.target.value.replace(/\D/g, '').slice(0, 10)
                          )
                        }
                        placeholder={getPlaceholder('9811122334')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        PAN Number{' '}
                        {effectiveSecondPartyPan === 'mandatory' ? (
                          <span className="text-red-500 font-bold">*</span>
                        ) : effectiveSecondPartyPan === 'optional' ? (
                          <span className="text-slate-400 font-normal">
                            (<OptionalWord highlight={isUsedElectronicsForm} />)
                          </span>
                        ) : (
                          <span className="text-slate-400 font-normal">(N/A)</span>
                        )}
                      </label>
                      <input
                        type="text"
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        maxLength={10}
                        value={value.secondPartyPan}
                        onChange={(e) =>
                          update(
                            'secondPartyPan',
                            e.target.value
                              .replace(/[^a-zA-Z0-9]/g, '')
                              .toUpperCase()
                              .slice(0, 10)
                          )
                        }
                        placeholder={getPlaceholder('FGHIJ5678K')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-mono uppercase text-slate-900"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= SECTION 4: DOCUMENT-SPECIFIC PARAMETERS ================= */}
      <div
        id="w1-section-4"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-5"
      >
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center gap-2.5">
          <FileText className="w-4 h-4 text-blue-600 shrink-0" />
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
              Document Specific Parameters
            </span>
            <p className="text-xs text-slate-600 mt-0.5">
              Primary commercials, timelines, declarations, and specialized covenants for{' '}
              {value.selectedDocTitle}.
            </p>
          </div>
        </div>

        {isContentRightsForm ? (
          <div className="space-y-6">
            <ContentRightsPage4
              value={value.contentRightsDetails}
              onChange={(next) => update('contentRightsDetails', next)}
            />
            <div className={TOPIC_DIVIDER_CLASS}>
              <SignatoryAuthoritySection
                topicNumber={16}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            </div>
          </div>
        ) : isCopyrightTransferForm ? (
          <div className="space-y-6">
            <CopyrightTransferPage4
              value={value.copyrightTransferDetails}
              onChange={(next) => update('copyrightTransferDetails', next)}
              isUttarPradesh={isUttarPradesh}
            />
            <div className={TOPIC_DIVIDER_CLASS}>
              <SignatoryAuthoritySection
                topicNumber={18}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            </div>
          </div>
        ) : isCreatorSponsorshipForm ? (
          <div className="space-y-6">
            <CreatorSponsorshipPage4
              value={value.creatorSponsorshipDetails}
              onChange={(next) => update('creatorSponsorshipDetails', next)}
            />
            <div className={TOPIC_DIVIDER_CLASS}>
              <AgreementValiditySection
                topicNumber={16}
                value={value.agreementValidity}
                onChange={(next) => update('agreementValidity', next)}
              />
            </div>
            <div className={TOPIC_DIVIDER_CLASS}>
              <SignatoryAuthoritySection
                topicNumber={17}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            </div>
          </div>
        ) : isFreelancerForm ? (
          <div className="space-y-6">
            <FreelancerServicePage4
              value={value.freelancerDetails}
              onChange={(next) => update('freelancerDetails', next)}
            />
            <div className={TOPIC_DIVIDER_CLASS}>
              <SignatoryAuthoritySection
                topicNumber={12}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            </div>
            <FreelancerOwnRulesSection
              topicNumber={13}
              value={value.freelancerDetails}
              onChange={(next) => update('freelancerDetails', next)}
            />
          </div>
        ) : isNdaForm ? (
          <div className="space-y-6">
            <NdaPage4
              value={value.ndaDetails}
              onChange={(next) => update('ndaDetails', next)}
            />
            <div className={TOPIC_DIVIDER_CLASS}>
              <SignatoryAuthoritySection
                topicNumber={13}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            </div>
            <NdaOwnRulesSection
              topicNumber={14}
              value={value.ndaDetails}
              onChange={(next) => update('ndaDetails', next)}
            />
          </div>
        ) : isVideoAudioForm ? (
          <div className="space-y-6">
            <VideoAudioReleasePage4
              value={value.videoAudioDetails}
              onChange={(next) => update('videoAudioDetails', next)}
            />
            <div className={TOPIC_DIVIDER_CLASS}>
              <SignatoryAuthoritySection
                topicNumber={10}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            </div>
            <VideoAudioOwnRulesSection
              topicNumber={11}
              value={value.videoAudioDetails}
              onChange={(next) => update('videoAudioDetails', next)}
            />
          </div>
        ) : isProprietorshipForm ? (
          <div className="space-y-6">
            <ProprietorshipDeedPage4
              value={value.proprietorshipDetails}
              onChange={(next) => update('proprietorshipDetails', next)}
            />
            <div className={TOPIC_DIVIDER_CLASS}>
              <SignatoryAuthoritySection
                topicNumber={9}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            </div>
            <ProprietorshipSoleOwnershipSection
              topicNumber={10}
              checked={value.proprietorshipDetails.soleOwnershipDeclared}
              onChange={(checked) =>
                update('proprietorshipDetails', {
                  ...value.proprietorshipDetails,
                  soleOwnershipDeclared: checked,
                })
              }
            />
          </div>
        ) : isFounderForm ? (
          <div className="space-y-6">
            <FounderAgreementPage4
              value={value.founderDetails}
              onChange={(next) => update('founderDetails', next)}
            />
            <div className={TOPIC_DIVIDER_CLASS}>
              <SignatoryAuthoritySection
                topicNumber={14}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            </div>
          </div>
        ) : isEquipmentLeaseForm ? (
          <div className="space-y-6">
            <EquipmentLeasePage4
              value={value.equipmentLeaseDetails}
              onChange={(next) => update('equipmentLeaseDetails', next)}
            />
            <div className={TOPIC_DIVIDER_CLASS}>
              <SignatoryAuthoritySection
                topicNumber={14}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            </div>
            <EquipmentLeaseOwnRulesSection
              topicNumber={15}
              value={value.equipmentLeaseDetails}
              onChange={(next) => update('equipmentLeaseDetails', next)}
            />
          </div>
        ) : isGeneralConsentForm ? (
          <GeneralConsentPage4
            value={value.generalConsentDetails}
            onChange={(next) => update('generalConsentDetails', next)}
            signatorySection={
              <SignatoryAuthoritySection
                topicNumber={9}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            }
          />
        ) : isDeclarationLetterForm ? (
          <DeclarationLetterPage4
            value={value.declarationLetterDetails}
            onChange={(next) => update('declarationLetterDetails', next)}
          />
        ) : isOldVehicleDeclarationForm ? (
          <OldVehicleDeclarationPage4
            value={value.oldVehicleDetails}
            onChange={(next) => update('oldVehicleDetails', next)}
            signatorySection={
              <SignatoryAuthoritySection
                topicNumber={8}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            }
          />
        ) : isUsedElectronicsForm ? (
          <UsedElectronicsSalesPage4
            value={value.usedElectronicsDetails}
            onChange={(next) => update('usedElectronicsDetails', next)}
            renderSignatorySection={(topicNumber) => (
              <SignatoryAuthoritySection
                topicNumber={topicNumber}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            )}
          />
        ) : isNameChangeForm ? (
          <NameChangeAffidavitPage4
            value={value.nameChangeDetails}
            onChange={(next) => update('nameChangeDetails', next)}
            proofFile={value.nameChangeProofFile}
            onProofFileChange={(f) => update('nameChangeProofFile', f)}
          />
        ) : isAddressProofForm ? (
          <AddressProofAffidavitPage4
            value={value.addressProofDetails}
            onChange={(next) => update('addressProofDetails', next)}
            firstPartyAddressDetails={value.firstPartyAddressDetails}
          />
        ) : isDobCorrectionForm ? (
          <DobCorrectionAffidavitPage4
            value={value.dobCorrectionDetails}
            onChange={(next) => update('dobCorrectionDetails', next)}
          />
        ) : isLossOfDocumentForm ? (
          <LossOfDocumentAffidavitPage4
            value={value.lossOfDocumentDetails}
            onChange={(next) => update('lossOfDocumentDetails', next)}
          />
        ) : isAntiRaggingForm ? (
          <AntiRaggingAffidavitPage4
            value={value.antiRaggingDetails}
            onChange={(next) => update('antiRaggingDetails', next)}
          />
        ) : isGapYearForm ? (
          <GapYearAffidavitPage4
            value={value.gapYearDetails}
            onChange={(next) => update('gapYearDetails', next)}
          />
        ) : isIncomeForm ? (
          <IncomeAffidavitPage4
            value={value.incomeAffidavitDetails}
            onChange={(next) => update('incomeAffidavitDetails', next)}
          />
        ) : isUnemploymentForm ? (
          <UnemploymentAffidavitPage4
            value={value.unemploymentDetails}
            onChange={(next) => update('unemploymentDetails', next)}
          />
        ) : isFirstChildForm ? (
          <FirstChildAffidavitPage4
            value={value.firstChildDetails}
            onChange={(next) => update('firstChildDetails', next)}
            deponentRelation={mapParentDeponentRelation(
              value.firstChildDeponentRelation
            )}
            deponentOtherRelation={value.firstChildDeponentOtherRelation}
          />
        ) : isSingleGirlChildForm ? (
          <SingleGirlChildAffidavitPage4
            value={value.singleGirlChildDetails}
            onChange={(next) => update('singleGirlChildDetails', next)}
            deponentRelation={mapParentDeponentRelation(
              value.firstChildDeponentRelation
            )}
            deponentOtherRelation={value.firstChildDeponentOtherRelation}
          />
        ) : usesGenericPage4 ? (
          <div className="space-y-6">
            <div className="space-y-2">
              <TopicHeader
                number={1}
                title="Deliverables & Scope of Work"
                question="What are the exact commitments, deliverables, or declaration facts?"
                required
              />
              <AutoExpandTextarea
                minRows={2}
                value={value.purposeSummary}
                onChange={(e) => update('purposeSummary', e.target.value)}
                placeholder={getPlaceholder(
                  'Detail the exact commitments, deliverables, or declaration facts...'
                )}
                className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900"
              />
            </div>

            <div className={`${TOPIC_DIVIDER_CLASS} grid grid-cols-1 sm:grid-cols-2 gap-4`}>
              <div className="space-y-2">
                <TopicHeader
                  number={2}
                  title="Financial Consideration / Fee (₹)"
                  question="What is the agreed fee or financial consideration?"
                  required
                />
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.considerationAmount}
                  onChange={(e) => update('considerationAmount', e.target.value)}
                  placeholder={getPlaceholder('e.g. 50,000 or Nil (for family deeds)')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>

              <div className="space-y-2">
                <TopicHeader
                  number={3}
                  title={
                    isRentOrLeaseDoc
                      ? 'Validity / Duration (Max 11 Months)'
                      : 'Validity / Duration'
                  }
                  question="What is the term or validity duration?"
                  required
                />
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.effectiveDate}
                  onChange={(e) => update('effectiveDate', e.target.value)}
                  placeholder={getPlaceholder('e.g. 11 Months / 1 Year / Perpetual')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>
            </div>

            <div className={`${TOPIC_DIVIDER_CLASS} grid grid-cols-1 sm:grid-cols-2 gap-4`}>
              <div className="space-y-2">
                <TopicHeader
                  number={4}
                  title="Territory / Platforms"
                  question="Where will this agreement or deed apply?"
                  required
                />
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.jurisdictionCity}
                  onChange={(e) => update('jurisdictionCity', e.target.value)}
                  placeholder={getPlaceholder('e.g. Pan India / Instagram & YouTube')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>

              <div className="space-y-2">
                <TopicHeader
                  number={5}
                  title="Termination / Notice Period"
                  question="How much notice is required to terminate early?"
                  required
                />
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.terminationNoticeDays}
                  onChange={(e) => update('terminationNoticeDays', e.target.value)}
                  placeholder={getPlaceholder('e.g. 15 Days written notice')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900"
                />
              </div>
            </div>

            {!isRentOrLeaseDoc && (
              <div className={TOPIC_DIVIDER_CLASS}>
                <AgreementValiditySection
                  topicNumber={6}
                  value={value.agreementValidity}
                  onChange={(next) => update('agreementValidity', next)}
                  isAffidavit={isAffidavitDoc}
                />
              </div>
            )}

            <div className={TOPIC_DIVIDER_CLASS}>
              <SignatoryAuthoritySection
                topicNumber={isRentOrLeaseDoc ? 6 : 7}
                checked={value.signatoryAuthorized}
                onChange={(checked) => update('signatoryAuthorized', checked)}
                isEntity={value.firstPartyType === 'Company / Firm'}
              />
            </div>
          </div>
        ) : null}

        {showExternalCustomTerms && (
          <div className="pt-4 border-t border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-800 block">
                  Custom Terms &amp; Policies{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </span>
                <span className="text-[11px] text-slate-400">
                  Box 1: Title (Short) · Box 2: Description (Paragraph)
                </span>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={addCustomTerm}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Custom Term</span>
                </button>
              )}
            </div>

            {value.customTerms.map((term, index) => (
              <div
                key={term.id}
                className="p-3.5 bg-slate-50/80 border border-slate-200 rounded-xl space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-blue-700">
                    Custom Clause #{index + 1}
                  </span>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        update(
                          'customTerms',
                          value.customTerms.filter((t) => t.id !== term.id)
                        )
                      }
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                    Title (Short)
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={term.title}
                    onChange={(e) => updateCustomTerm(term.id, 'title', e.target.value)}
                    placeholder={getPlaceholder('e.g. Exclusivity / Custom Covenant')}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                    Description (Paragraph)
                  </label>
                  <AutoExpandTextarea
                    minRows={2}
                    value={term.description}
                    onChange={(e) =>
                      updateCustomTerm(term.id, 'description', e.target.value)
                    }
                    placeholder={getPlaceholder(
                      'Describe exact legal condition or liability rule...'
                    )}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ================= SECTION 5: WITNESSES & DELIVERY ================= */}
      <div
        id="w1-section-5"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-6"
      >
        {docIdRule.requireWitnesses && (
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
              onMobileChange={(v) =>
                update('witness1', { ...value.witness1, mobile: v })
              }
              address={value.witness1.address}
              addressDetails={value.witness1.addressDetails}
              onAddressChange={(addr, det) =>
                update('witness1', {
                  ...value.witness1,
                  address: addr,
                  addressDetails: det || value.witness1.addressDetails,
                })
              }
              highlightOptionalWord={isUsedElectronicsForm}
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
              onMobileChange={(v) =>
                update('witness2', { ...value.witness2, mobile: v })
              }
              address={value.witness2.address}
              addressDetails={value.witness2.addressDetails}
              onAddressChange={(addr, det) =>
                update('witness2', {
                  ...value.witness2,
                  address: addr,
                  addressDetails: det || value.witness2.addressDetails,
                })
              }
              highlightOptionalWord={isUsedElectronicsForm}
            />
          </div>
        )}

        <div
          className={`${
            docIdRule.requireWitnesses ? 'pt-4 border-t border-slate-200' : ''
          } space-y-3`}
        >
          <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
            Delivery Preference Selection
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div
              onClick={() => update('deliveryPreference', 'digital')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  update('deliveryPreference', 'digital');
                }
              }}
              className={`p-3.5 rounded-xl border transition-colors ${
                readOnly ? 'cursor-default' : 'cursor-pointer'
              } ${
                value.deliveryPreference === 'digital'
                  ? 'bg-blue-50/75 border-blue-300'
                  : 'bg-white border-slate-200 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between w-full mb-1.5">
                <Download
                  className={`w-5 h-5 ${
                    value.deliveryPreference === 'digital'
                      ? 'text-blue-600'
                      : 'text-slate-400'
                  }`}
                />
                <CircleIndicator checked={value.deliveryPreference === 'digital'} />
              </div>
              <h4 className="text-xs sm:text-sm font-bold text-black">
                Digital Delivery Only
              </h4>
              <span className="text-[11px] text-slate-500 block mt-0.5 leading-snug">
                Instant PDF via WhatsApp &amp; Email
              </span>
              <div className="mt-2 text-xs font-semibold text-emerald-600">
                Ready in 1-2 hours · Zero shipping charge
              </div>
            </div>

            <div
              onClick={() => update('deliveryPreference', 'physical')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  update('deliveryPreference', 'physical');
                }
              }}
              className={`p-3.5 rounded-xl border transition-colors ${
                readOnly ? 'cursor-default' : 'cursor-pointer'
              } ${
                value.deliveryPreference === 'physical'
                  ? 'bg-blue-50/75 border-blue-300'
                  : 'bg-white border-slate-200 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between w-full mb-1.5">
                <Truck
                  className={`w-5 h-5 ${
                    value.deliveryPreference === 'physical'
                      ? 'text-blue-600'
                      : 'text-slate-400'
                  }`}
                />
                <CircleIndicator checked={value.deliveryPreference === 'physical'} />
              </div>
              <h4 className="text-xs sm:text-sm font-bold text-black">
                Physical Courier Delivery
              </h4>
              <span className="text-[11px] text-slate-500 block mt-0.5 leading-snug">
                Original Stamp Paper via Speed Post
              </span>
              <div className="mt-2 text-xs font-semibold text-blue-600">
                +₹50 Flat Courier Charge
              </div>
            </div>

            <div
              onClick={() => update('deliveryPreference', 'hybrid')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  update('deliveryPreference', 'hybrid');
                }
              }}
              className={`p-3.5 rounded-xl border transition-colors ${
                readOnly ? 'cursor-default' : 'cursor-pointer'
              } ${
                value.deliveryPreference === 'hybrid'
                  ? 'bg-blue-50/75 border-blue-300'
                  : 'bg-white border-slate-200 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between w-full mb-1.5">
                <Layers
                  className={`w-5 h-5 ${
                    value.deliveryPreference === 'hybrid'
                      ? 'text-blue-600'
                      : 'text-slate-400'
                  }`}
                />
                <CircleIndicator checked={value.deliveryPreference === 'hybrid'} />
              </div>
              <h4 className="text-xs sm:text-sm font-bold text-black">
                Standard Selection
              </h4>
              <span className="text-[11px] text-slate-500 block mt-0.5 leading-snug">
                Mixed (Digitally + Physically Both)
              </span>
              <div className="mt-2 text-xs font-semibold text-blue-600">
                Digital 1-2 hrs + Speed Post
              </div>
            </div>
          </div>

          {value.deliveryPreference !== 'digital' && (
            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Recipient Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.shippingRecipientName || ''}
                  onChange={(e) => update('shippingRecipientName', e.target.value)}
                  placeholder={getPlaceholder('Full name of person receiving courier')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <AddressFieldGroup
                label="Doorstep Courier Shipping Address"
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
            isUnilateral={isUnilateral}
            savedPricing={value.pricing}
          />
        </div>
      </div>
    </div>
  );
};
