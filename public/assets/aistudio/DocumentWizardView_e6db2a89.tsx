import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  FileText,
  Building2,
  User,
  ShieldCheck,
  Truck,
  Download,
  Plus,
  Trash2,
  Clock,
  Sparkles,
  HelpCircle,
  ChevronRight,
  Layers
} from 'lucide-react';
import { LegalDocument, OrderItem } from '../types';
import { STATE_CATEGORIES, getSafeStampDuty, isUnilateralDocument } from '../data/stampDutyMatrix';
import { getDocumentConfig, CustomKeyValueTerm } from '../data/documentFormConfigs';
import { INITIAL_FRONT_DOCUMENTS } from '../data/documentsData';
import { getDocumentIdRule } from '../data/documentIdRequirements';
import { DateOfBirthPicker, parseDobOrAgeYears } from './DateOfBirthPicker';
import { useExampleDetails } from '../hooks/useExampleDetails';
import { AddressData, AddressFieldGroup } from './AddressFieldGroup';
import { WitnessDetailsCard } from './WitnessDetailsCard';
import { CircleIndicator, optionCardClass, TOPIC_DIVIDER_CLASS } from './OptionControl';
import {
  encryptFormDataAndSign,
  submitOrderInBackground,
  getInstantCandidateOrderId,
  getCachedConsentNoticeConfig,
  prefetchWizardNetworking,
  buildSubmissionOverview,
  fieldEntry,
  checkboxEntry,
  buildAddressAnnotatedFields,
  fetchConsentNoticeVersion,
  getDefaultNoticeVersion,
  buildConsentProof,
  UploadedDocumentPayload
} from '../services/encryptionService';
import { showToast } from '../services/toastService';
import { AnimatedConfirmationBadge } from './AnimatedConfirmationBadge';
import { OrderSubmissionCelebrationOverlay } from './OrderSubmissionCelebrationOverlay';
import {
  FinalLegalDeclarationSection,
  DEFAULT_FINAL_LEGAL_DECLARATIONS
} from './FinalLegalDeclarationSection';
import { playServiceVoice, stopServiceVoice } from '../services/googleVoiceGuidance';
import { VoiceGuidanceButton } from './VoiceGuidanceButton';
import { FormRequestTabBar, HorizontalSwipeContainer, WizardModeTab } from './FormRequestTabBar';
import { QuickCallbackRequestPanel } from './QuickCallbackRequestPanel';
import {
  CreatorSponsorshipPage4,
  CreatorSponsorshipDetails,
  DEFAULT_CREATOR_SPONSORSHIP_DETAILS,
  validateCreatorSponsorshipPage4,
  WORK_TYPE_OPTIONS,
  PAYMENT_RECEIVE_OPTIONS,
  LIVE_VIDEO_VALIDITY_OPTIONS,
  PLATFORM_OPTIONS,
  TERRITORY_OPTIONS,
  CANCELLING_AGREEMENT_OPTIONS,
  CONTENT_APPROVAL_OPTIONS,
  USAGE_RIGHTS_OPTIONS,
  BREACH_PENALTY_OPTIONS,
  LEGAL_COPYRIGHT_OPTIONS
} from './CreatorSponsorshipPage4';
import { WhiteSelect } from './WhiteSelect';
import {
  CompanyEntityFields,
  CompanyEntityDetails,
  DEFAULT_COMPANY_ENTITY_DETAILS,
  validateCompanyEntityFields,
  COMPANY_SUBTYPE_OPTIONS,
  COMPANY_DESIGNATION_OPTIONS,
  getCompanyRegFieldMeta
} from './CompanyEntityFields';
import {
  ContentRightsPage4,
  ContentRightsDetails,
  DEFAULT_CONTENT_RIGHTS_DETAILS,
  validateContentRightsPage4,
  CONTENT_NATURE_OPTIONS,
  RIGHT_TO_MODIFY_OPTIONS,
  PAYMENT_MADE_HOW_OPTIONS,
  TAXES_OPTIONS,
  ORIGINALITY_CLAIM_OPTIONS,
  USAGE_PLATFORM_OPTIONS,
  TIME_PERIOD_OPTIONS,
  REUSE_RESTRICTION_OPTIONS,
  CREATOR_NAME_OPTIONS,
  CONFIDENTIALITY_OPTIONS
} from './ContentRightsPage4';
import {
  AgreementValiditySection,
  AgreementValidityValue,
  DEFAULT_AGREEMENT_VALIDITY,
  AGREEMENT_VALIDITY_OPTIONS_LABELS,
  formatAgreementValidity,
  isAgreementValidityValid
} from './AgreementValiditySection';
import {
  CopyrightTransferPage4,
  CopyrightTransferDetails,
  DEFAULT_COPYRIGHT_TRANSFER_DETAILS,
  validateCopyrightTransferPage4,
  calculateCopyrightTransferUPStampDuty,
  COPYRIGHT_CONTENT_TYPES,
  TRANSFER_EFFECT_OPTIONS,
  RAW_SOURCE_FILE_OPTIONS,
  EDITING_RETRANSFER_OPTIONS,
  NAME_MENTION_OPTIONS,
  AI_DISCLOSURE_OPTIONS,
  EXISTING_COMMITMENTS_OPTIONS,
  REFUND_CANCELLATION_OPTIONS,
  MORAL_RESPECTFUL_USE_OPTIONS
} from './CopyrightTransferPage4';
import {
  FreelancerServicePage4,
  FreelancerOwnRulesSection,
  FreelancerServiceDetails,
  DEFAULT_FREELANCER_SERVICE_DETAILS,
  validateFreelancerServicePage4,
  getEffectiveOwnRules,
  FREELANCER_WORK_KINDS,
  FREELANCER_EXTRA_CHANGES_OPTIONS,
  FREELANCER_PAYMENT_HOW_OPTIONS,
  FREELANCER_TAXES_OPTIONS,
  FREELANCER_OWNERSHIP_OPTIONS,
  FREELANCER_CANCEL_MONEY_OPTIONS,
  FREELANCER_CONFIDENTIALITY_OPTIONS,
  FREELANCER_TOOLS_OPTIONS,
  FREELANCER_EXTRA_COST_OPTIONS,
  FREELANCER_DONE_CONFIRMATION_OPTIONS
} from './FreelancerServicePage4';
import {
  NdaPage4,
  NdaOwnRulesSection,
  NdaDetails,
  DEFAULT_NDA_DETAILS,
  validateNdaPage4,
  getEffectiveNdaOwnRules,
  formatNdaSecretDuration,
  NDA_WHO_SHARES_OPTIONS,
  NDA_WHAT_IS_SECRET_OPTIONS,
  NDA_WHY_SHARED_OPTIONS,
  NDA_HANDLING_RULES_OPTIONS,
  NDA_SHARE_WITH_TEAM_OPTIONS,
  NDA_NOT_SECRET_OPTIONS,
  NDA_RETURN_DELETE_OPTIONS,
  NDA_BREACH_OPTIONS,
  NDA_NOTICE_OPTIONS,
  NDA_WRITTEN_TERMS_OPTIONS
} from './NdaPage4';
import {
  VideoAudioReleasePage4,
  VideoAudioOwnRulesSection,
  VideoAudioReleaseDetails,
  DEFAULT_VIDEO_AUDIO_DETAILS,
  validateVideoAudioReleasePage4,
  getEffectiveVideoAudioOwnRules,
  formatVideoAudioDuration,
  VIDEO_AUDIO_MEDIA_TYPES,
  VIDEO_AUDIO_USAGE_TYPES,
  VIDEO_AUDIO_TERRITORY_OPTIONS,
  VIDEO_AUDIO_WHEN_PAID_OPTIONS,
  VIDEO_AUDIO_HOW_COUNTED_OPTIONS,
  VIDEO_AUDIO_EDITING_OPTIONS,
  VIDEO_AUDIO_IDENTITY_OPTIONS,
  VIDEO_AUDIO_RIGHTS_CONFIRM_OPTIONS,
  VIDEO_AUDIO_NOTICE_OPTIONS,
  VIDEO_AUDIO_WRITTEN_RULES_OPTIONS
} from './VideoAudioReleasePage4';
import {
  ProprietorshipDeedPage4,
  ProprietorshipSoleOwnershipSection,
  ProprietorshipDeedDetails,
  DEFAULT_PROPRIETORSHIP_DEED_DETAILS,
  validateProprietorshipDeedPage4,
  formatProprietorshipCancelNotice,
  formatProprietorshipFinancialSummary,
  PROPRIETORSHIP_TERRITORY_OPTIONS,
  PROPRIETORSHIP_PLATFORM_OPTIONS,
  PROPRIETORSHIP_NOTICE_METHOD_OPTIONS,
  PROPRIETORSHIP_WRITTEN_RULES_OPTIONS,
  PROPRIETORSHIP_TRUTH_CONFIRM_LABEL,
  PROPRIETORSHIP_RESPONSIBILITY_LABEL,
  PROPRIETORSHIP_SOLE_OWNERSHIP_LABEL
} from './ProprietorshipDeedPage4';
import {
  FounderAgreementPage4,
  FounderAgreementDetails,
  DEFAULT_FOUNDER_AGREEMENT_DETAILS,
  validateFounderAgreementPage4,
  formatFounderSplitSummary,
  formatFounderWorkCategory,
  formatFounderSellingTerritory,
  formatFounderMoneyTreatment,
  formatFounderExitRuleSummary,
  getFounderBusinessTypeMetadata,
  FOUNDER_BUSINESS_TYPE_OPTIONS,
  FOUNDER_NAME_STATUS_OPTIONS,
  FOUNDER_SELLING_TERRITORY_OPTIONS,
  FOUNDER_MONEY_MODES,
  FOUNDER_WHO_PUTS_MONEY_OPTIONS,
  FOUNDER_REMOVAL_OPTIONS,
  FOUNDER_TIME_COMMITMENT_OPTIONS,
  FOUNDER_BIG_DECISION_OPTIONS,
  FOUNDER_CONFIDENTIALITY_KEEP_PRIVATE_LABEL,
  FOUNDER_CONFIDENTIALITY_NO_MISUSE_LABEL,
  FOUNDER_DISPUTE_OPTIONS,
  FOUNDER_WRITTEN_RULES_OPTIONS,
  FOUNDER_NOTICE_OPTIONS
} from './FounderAgreementPage4';
import {
  EquipmentLeasePage4,
  EquipmentLeaseOwnRulesSection,
  EquipmentLeaseDetails,
  DEFAULT_EQUIPMENT_LEASE_DETAILS,
  validateEquipmentLeasePage4,
  getEffectiveEquipmentLeaseOwnRules,
  formatEquipmentRentSummary,
  EQUIPMENT_LEASE_PERIOD_OPTIONS,
  EQUIPMENT_CONDITION_OPTIONS,
  EQUIPMENT_MAINTENANCE_OPTIONS,
  EQUIPMENT_DAMAGE_OPTIONS,
  EQUIPMENT_SUBLEASE_OPTIONS,
  EQUIPMENT_RETURN_CONDITION_OPTIONS,
  EQUIPMENT_DISPUTE_OPTIONS,
  EQUIPMENT_WRITTEN_RULES_OPTIONS,
  EQUIPMENT_NOTICE_METHOD_OPTIONS
} from './EquipmentLeasePage4';
import { AutoExpandTextarea } from './AutoExpandTextarea';
import { SignatoryAuthoritySection, getSignatoryAuthorityCopy } from './SignatoryAuthoritySection';
import { OptionalWord, TopicHeader } from './TopicHeader';
import {
  NameChangeAffidavitPage4,
  NameChangeDetails,
  DEFAULT_NAME_CHANGE_DETAILS,
  validateNameChangePage4,
  formatAdoptedFullName,
  NAME_CHANGE_REASON_OPTIONS,
  NAME_CHANGE_PURPOSE_OPTIONS,
  NAME_CHANGE_NEWSPAPER_OPTIONS,
  NAME_CHANGE_DECLARATION_POINTS
} from './NameChangeAffidavitPage4';
import {
  NameChangeMinorGuardianPage,
  MinorGuardianDetails,
  DEFAULT_MINOR_GUARDIAN_DETAILS,
  validateMinorGuardianPage,
  MINOR_GUARDIAN_DECLARE_TEXT
} from './NameChangeMinorGuardianPage';
import {
  AddressProofAffidavitPage4,
  AddressProofDetails,
  DEFAULT_ADDRESS_PROOF_DETAILS,
  validateAddressProofPage4,
  getEffectiveWrongAddress,
  getEffectiveCorrectAddress,
  ADDRESS_PROOF_REASON_OPTIONS,
  ADDRESS_PROOF_DECLARATION_POINTS
} from './AddressProofAffidavitPage4';
import {
  DobCorrectionAffidavitPage4,
  DobCorrectionDetails,
  DEFAULT_DOB_CORRECTION_DETAILS,
  validateDobCorrectionPage4,
  DOB_CORRECTION_REASON_OPTIONS,
  DOB_CORRECTION_PURPOSE_OPTIONS,
  DOB_CORRECTION_DECLARATION_POINTS
} from './DobCorrectionAffidavitPage4';
import {
  LossOfDocumentAffidavitPage4,
  LossOfDocumentDetails,
  DEFAULT_LOSS_OF_DOCUMENT_DETAILS,
  validateLossOfDocumentPage4,
  LOSS_POLICE_REPORT_OPTIONS,
  LOSS_PURPOSE_OPTIONS,
  LOSS_DECLARATION_POINTS
} from './LossOfDocumentAffidavitPage4';
import {
  AntiRaggingRolePage,
  AntiRaggingRoleDetails,
  DEFAULT_ANTI_RAGGING_ROLE_DETAILS,
  validateAntiRaggingRolePage,
  ANTI_RAGGING_MINOR_DECLARE_TEXT
} from './AntiRaggingRolePage';
import {
  AntiRaggingAffidavitPage4,
  AntiRaggingAffidavitDetails,
  DEFAULT_ANTI_RAGGING_DETAILS,
  validateAntiRaggingPage4,
  ANTI_RAGGING_STAY_OPTIONS,
  ANTI_RAGGING_PAST_CONDUCT_OPTIONS,
  ANTI_RAGGING_DECLARATION_POINTS
} from './AntiRaggingAffidavitPage4';
import {
  GapYearAffidavitPage4,
  GapYearAffidavitDetails,
  DEFAULT_GAP_YEAR_DETAILS,
  validateGapYearPage4,
  GAP_YEAR_REASON_OPTIONS,
  GAP_YEAR_PAST_CASE_OPTIONS,
  GAP_YEAR_DECLARATION_POINTS
} from './GapYearAffidavitPage4';
import {
  IncomeAffidavitPage4,
  IncomeAffidavitDetails,
  DEFAULT_INCOME_AFFIDAVIT_DETAILS,
  validateIncomeAffidavitPage4,
  formatIncomePeriodSummary,
  formatIncomeBasisSummary,
  INCOME_BASIS_OPTIONS,
  INCOME_TAX_STATUS_OPTIONS,
  INCOME_FAMILY_MODE_OPTIONS,
  INCOME_DISPUTE_OPTIONS,
  INCOME_DECLARATION_POINTS
} from './IncomeAffidavitPage4';
import {
  UnemploymentAffidavitPage4,
  UnemploymentAffidavitDetails,
  DEFAULT_UNEMPLOYMENT_DETAILS,
  validateUnemploymentPage4,
  UNEMPLOYMENT_WORK_STATUS_OPTIONS,
  UNEMPLOYMENT_REASON_OPTIONS,
  UNEMPLOYMENT_SIDE_INCOME_OPTIONS,
  UNEMPLOYMENT_BOND_DISPUTE_OPTIONS,
  UNEMPLOYMENT_DECLARATION_POINTS
} from './UnemploymentAffidavitPage4';
import {
  FirstChildAffidavitPage4,
  FirstChildAffidavitDetails,
  DEFAULT_FIRST_CHILD_DETAILS,
  validateFirstChildPage4,
  FIRST_CHILD_BABY_BORN_OPTIONS,
  FIRST_CHILD_EARLIER_CHECK_OPTIONS,
  FIRST_CHILD_DECLARATION_POINTS
} from './FirstChildAffidavitPage4';
import {
  SingleGirlChildAffidavitPage4,
  SingleGirlChildAffidavitDetails,
  DEFAULT_SINGLE_GIRL_CHILD_DETAILS,
  validateSingleGirlChildPage4,
  SINGLE_GIRL_CHILD_STATUS_OPTIONS,
  SINGLE_GIRL_FAMILY_CHECK_OPTIONS,
  SINGLE_GIRL_CHILD_DECLARATION_POINTS
} from './SingleGirlChildAffidavitPage4';
import {
  ParentDeponentRelation,
  OtherParentsDetails,
  syncOtherParentsDefaultsForRelation,
  getEffectiveSingleParentRelations
} from './OtherParentsDetailsSection';
import {
  GeneralConsentPage4,
  GeneralConsentDetails,
  DEFAULT_GENERAL_CONSENT_DETAILS,
  validateGeneralConsentPage4,
  validateGeneralConsentDeclarations,
  formatGeneralConsentMoneySummary,
  CONSENT_STOP_OPTIONS,
  CONSENT_PRIVACY_OPTIONS,
  CONSENT_MONEY_OPTIONS,
  CONSENT_DECLARATION_CHECKBOXES
} from './GeneralConsentPage4';
import {
  DeclarationLetterPage4,
  DeclarationLetterDetails,
  DEFAULT_DECLARATION_LETTER_DETAILS,
  validateDeclarationLetterPage4,
  formatDeclarationPeriodSummary,
  formatDeclarationTypeLabel,
  DECLARATION_TYPE_OPTIONS,
  DECLARATION_SIGNING_CAPACITY_OPTIONS,
  DECLARATION_DISPUTE_CHECK_OPTIONS,
  DECLARATION_AUTHORITY_CHECKBOX_TEXT,
  DECLARATION_LETTER_CHECKBOXES
} from './DeclarationLetterPage4';
import {
  OldVehicleDeclarationPage4,
  OldVehicleDeclarationDetails,
  DEFAULT_OLD_VEHICLE_DECLARATION_DETAILS,
  validateOldVehicleDeclarationPage4,
  validateOldVehicleDeclarationDeclarations,
  OLD_VEHICLE_ROLE_OPTIONS,
  OLD_VEHICLE_CONDITION_OPTIONS,
  OLD_VEHICLE_DECLARATION_CHECKBOXES
} from './OldVehicleDeclarationPage4';
import {
  UsedElectronicsSalesPage4,
  UsedElectronicsSalesDetails,
  createDefaultUsedElectronicsSalesDetails,
  validateUsedElectronicsPage4,
  validateUsedElectronicsDeclarations,
  isPhoneOrTabletCategory,
  needsTransactionReference,
  getEffectiveGadgetName,
  getEffectiveBrandName,
  getEffectiveDeviceColor,
  computeRemainingBalanceAmount,
  formatUsedElectronicsWarrantyText,
  formatUsedElectronicsPaymentSummary,
  getAdaptiveDeviceChecks,
  getAdaptiveAccessories,
  USED_ELECTRONICS_GADGET_CATEGORIES,
  USED_ELECTRONICS_BRANDS,
  USED_ELECTRONICS_CONDITION_OPTIONS,
  USED_ELECTRONICS_ORIGIN_OPTIONS,
  USED_ELECTRONICS_INVOICE_STATUS_OPTIONS,
  USED_ELECTRONICS_LOAN_STATUS_OPTIONS,
  USED_ELECTRONICS_ACCOUNT_LOCK_OPTIONS,
  USED_ELECTRONICS_PAYMENT_STATUS_OPTIONS,
  USED_ELECTRONICS_PAYMENT_METHODS,
  USED_ELECTRONICS_WARRANTY_OPTIONS,
  USED_ELECTRONICS_RESPONSIBILITY_FIXED_LABEL,
  USED_ELECTRONICS_DECLARATION_CHECKBOXES
} from './UsedElectronicsSalesPage4';

interface DocumentWizardViewProps {
  document: LegalDocument;
  onBack: () => void;
  onOrderCreated: (order: OrderItem) => void;
  onNavigateToDashboard: () => void;
}

export const DocumentWizardView: React.FC<DocumentWizardViewProps> = ({
  document: initialDoc,
  onBack,
  onOrderCreated,
  onNavigateToDashboard
}) => {
  const { showExampleDetails, getPlaceholder } = useExampleDetails();
  const [activeTab, setActiveTab] = useState<WizardModeTab>('form');
  // Current document selection (can be swapped via Page 1 dropdown)
  const [selectedDocTitle, setSelectedDocTitle] = useState(initialDoc.title);

  useEffect(() => {
    return () => {
      stopServiceVoice();
    };
  }, []);

  // Configuration for currently selected document
  const docConfig = useMemo(() => {
    return getDocumentConfig(selectedDocTitle);
  }, [selectedDocTitle]);

  const isUnilateral = useMemo(() => {
    return isUnilateralDocument(selectedDocTitle) || docConfig.isUnilateral;
  }, [selectedDocTitle, docConfig]);

  const isCreatorSponsorshipForm = useMemo(() => {
    return (
      selectedDocTitle === 'Brand Sponsorship & Promotion Agreement' ||
      selectedDocTitle === 'Influencer Collaboration Agreement'
    );
  }, [selectedDocTitle]);

  const isContentRightsForm = useMemo(() => {
    return selectedDocTitle === 'Content Rights Agreement';
  }, [selectedDocTitle]);

  const isCopyrightTransferForm = useMemo(() => {
    return selectedDocTitle === 'Copyright Transfer Agreement';
  }, [selectedDocTitle]);

  const isFreelancerForm = useMemo(() => {
    return selectedDocTitle === 'Freelancer & Client Service Contract';
  }, [selectedDocTitle]);

  const isNdaForm = useMemo(() => {
    return selectedDocTitle === 'Non-Disclosure Agreement (NDA)';
  }, [selectedDocTitle]);

  const isVideoAudioForm = useMemo(() => {
    return selectedDocTitle === 'Video/Audio Release Form';
  }, [selectedDocTitle]);

  const isProprietorshipForm = useMemo(() => {
    return selectedDocTitle === 'Proprietorship Declaration Deed';
  }, [selectedDocTitle]);

  const isFounderForm = useMemo(() => {
    return selectedDocTitle === 'Founder and Co-Founder Agreement';
  }, [selectedDocTitle]);

  const isEquipmentLeaseForm = useMemo(() => {
    return selectedDocTitle === 'Equipment & Machinery Lease Agreement';
  }, [selectedDocTitle]);

  const isNameChangeForm = useMemo(() => {
    return selectedDocTitle === 'Name Change Affidavit';
  }, [selectedDocTitle]);

  const isAddressProofForm = useMemo(() => {
    return selectedDocTitle === 'Address Proof Correction Affidavit';
  }, [selectedDocTitle]);

  const isDobCorrectionForm = useMemo(() => {
    return selectedDocTitle === 'Date of Birth Correction Affidavit';
  }, [selectedDocTitle]);

  const isLossOfDocumentForm = useMemo(() => {
    return selectedDocTitle === 'Loss of Document Affidavit';
  }, [selectedDocTitle]);

  const isAntiRaggingForm = useMemo(() => {
    return selectedDocTitle === 'Anti-Ragging Affidavit';
  }, [selectedDocTitle]);

  const isGapYearForm = useMemo(() => {
    return selectedDocTitle === 'Gap Year Affidavit';
  }, [selectedDocTitle]);

  const isIncomeForm = useMemo(() => {
    return selectedDocTitle === 'Income Affidavit';
  }, [selectedDocTitle]);

  const isUnemploymentForm = useMemo(() => {
    return selectedDocTitle === 'Unemployment Affidavit';
  }, [selectedDocTitle]);

  const isFirstChildForm = useMemo(() => {
    return selectedDocTitle === 'First Child Affidavit';
  }, [selectedDocTitle]);

  const isSingleGirlChildForm = useMemo(() => {
    return selectedDocTitle === 'Single Girl Child Affidavit';
  }, [selectedDocTitle]);

  const isGeneralConsentForm = useMemo(() => {
    return selectedDocTitle === 'General Consent Agreement';
  }, [selectedDocTitle]);

  const isDeclarationLetterForm = useMemo(() => {
    return selectedDocTitle === 'Declaration Letter';
  }, [selectedDocTitle]);

  const isOldVehicleDeclarationForm = useMemo(() => {
    return selectedDocTitle === 'Old Vehicle Sales and Purchase Declaration';
  }, [selectedDocTitle]);

  const isUsedElectronicsForm = useMemo(() => {
    const lower = selectedDocTitle.toLowerCase();
    return (
      selectedDocTitle === 'Used Electronics/Gadget Sales and Purchase Agreement' ||
      (lower.includes('used electronic') && lower.includes('sales and purchase'))
    );
  }, [selectedDocTitle]);

  const isRentOrLeaseDoc = useMemo(() => {
    if (isEquipmentLeaseForm) return false;
    const t = selectedDocTitle.toLowerCase();
    return (
      /\brent\b/.test(t) ||
      /\b(sub-?lease|lease)\b/.test(t) ||
      /\btenan/.test(t)
    );
  }, [selectedDocTitle, isEquipmentLeaseForm]);

  const isAffidavitDoc = useMemo(() => {
    return selectedDocTitle.toLowerCase().includes('affidavit');
  }, [selectedDocTitle]);

  // Page index (1 to 5). If isUnilateral (and not under-18 Name Change minor), step 3 is skipped
  const [currentPage, setCurrentPage] = useState<number>(1);

  // --- PAGE 1: Document & State Selection ---
  const [selectedState, setSelectedState] = useState<string>('Uttar Pradesh');
  const [paidBy, setPaidBy] = useState<'First Party' | 'Second Party' | '50-50%'>('First Party');
  const [founderDetails, setFounderDetails] = useState<FounderAgreementDetails>(
    DEFAULT_FOUNDER_AGREEMENT_DETAILS
  );
  const [copyrightTransferDetails, setCopyrightTransferDetails] = useState<CopyrightTransferDetails>(
    DEFAULT_COPYRIGHT_TRANSFER_DETAILS
  );
  const isUttarPradesh = useMemo(
    () => selectedState.replace(/[🔵⭐]/g, '').trim().includes('Uttar Pradesh'),
    [selectedState]
  );
  const isCopyrightTransferUP = isCopyrightTransferForm && isUttarPradesh;
  // Auto-calculated stamp value from matrix (respecting UP ₹100 / ₹750 Founder rule and dynamic Copyright Transfer UP rule)
  const autoStampValue = useMemo(() => {
    if (isFounderForm && isUttarPradesh && founderDetails.businessType) {
      return getFounderBusinessTypeMetadata(founderDetails.businessType).stampDutyValue;
    }
    if (isCopyrightTransferUP) {
      return calculateCopyrightTransferUPStampDuty(copyrightTransferDetails).stampValue;
    }
    return getSafeStampDuty(selectedDocTitle, selectedState);
  }, [
    selectedDocTitle,
    selectedState,
    isFounderForm,
    isUttarPradesh,
    founderDetails.businessType,
    isCopyrightTransferUP,
    copyrightTransferDetails
  ]);
  const [overrideStampValue, setOverrideStampValue] = useState<number | null>(null);
  const activeStampValue = overrideStampValue ?? autoStampValue;

  // Whenever state or doc title changes, reset override
  useEffect(() => {
    setOverrideStampValue(null);
  }, [selectedDocTitle, selectedState]);

  // Master Statutory ID Requirements (PAN, Aadhaar & Witnesses) for current document
  const docIdRule = useMemo(() => {
    return getDocumentIdRule(selectedDocTitle);
  }, [selectedDocTitle]);

  const STANDARD_DESIGNATIONS = [
    'Authorized Signatory',
    'Managing Director',
    'Director',
    'Proprietor',
    'Partner',
    'POA Holder',
    'Other'
  ];

  // --- PAGE 2: First Party Details ---
  const [firstPartyEntityType, setFirstPartyEntityType] = useState<'Individual' | 'Company'>('Individual');
  const [firstPartyCompanyDetails, setFirstPartyCompanyDetails] = useState<CompanyEntityDetails>(
    DEFAULT_COMPANY_ENTITY_DETAILS
  );
  const [firstPartyName, setFirstPartyName] = useState('');
  const [firstPartySignatory, setFirstPartySignatory] = useState('');
  const [firstPartyDesignation, setFirstPartyDesignation] = useState('Authorized Signatory');
  const [firstPartyCustomDesignation, setFirstPartyCustomDesignation] = useState('');
  const [firstPartyFatherName, setFirstPartyFatherName] = useState('');
  const [firstPartyAgeOrIncDate, setFirstPartyAgeOrIncDate] = useState('');
  const [firstPartyAddress, setFirstPartyAddress] = useState('');
  const [firstPartyAddressDetails, setFirstPartyAddressDetails] = useState<AddressData | null>(null);
  const [firstPartyEmail, setFirstPartyEmail] = useState('');
  const [firstPartyMobile, setFirstPartyMobile] = useState('');
  const [firstPartyPan, setFirstPartyPan] = useState('');
  const [firstPartyEntityAuthConfirmed, setFirstPartyEntityAuthConfirmed] = useState(false);
  const [showFirstPartyEntityAuthError, setShowFirstPartyEntityAuthError] = useState(false);

  // --- PAGE 3: Second Party Details (Bilateral only) ---
  const [secondPartyEntityType, setSecondPartyEntityType] = useState<'Individual' | 'Company'>('Individual');
  const [secondPartyCompanyDetails, setSecondPartyCompanyDetails] = useState<CompanyEntityDetails>(
    DEFAULT_COMPANY_ENTITY_DETAILS
  );
  const [secondPartyName, setSecondPartyName] = useState('');
  const [secondPartySignatory, setSecondPartySignatory] = useState('');
  const [secondPartyDesignation, setSecondPartyDesignation] = useState('Authorized Signatory');
  const [secondPartyCustomDesignation, setSecondPartyCustomDesignation] = useState('');
  const [secondPartyFatherName, setSecondPartyFatherName] = useState('');
  const [secondPartyAgeOrIncDate, setSecondPartyAgeOrIncDate] = useState('');
  const [secondPartyAddress, setSecondPartyAddress] = useState('');
  const [secondPartyAddressDetails, setSecondPartyAddressDetails] = useState<AddressData | null>(null);
  const [secondPartyEmail, setSecondPartyEmail] = useState('');
  const [secondPartyMobile, setSecondPartyMobile] = useState('');
  const [secondPartyPan, setSecondPartyPan] = useState('');
  const [secondPartyEntityAuthConfirmed, setSecondPartyEntityAuthConfirmed] = useState(false);
  const [showSecondPartyEntityAuthError, setShowSecondPartyEntityAuthError] = useState(false);

  // Conditional Age Check (supports both DD/MM/YYYY and "<N> Years" age format)
  const firstPartyAge = useMemo(() => {
    return parseDobOrAgeYears(firstPartyAgeOrIncDate);
  }, [firstPartyAgeOrIncDate]);

  // Force Individual entity type whenever Name Change, Address Proof, DOB Correction, Loss of Document, Anti-Ragging, Gap Year, Income, Unemployment, First Child, or Single Girl Child Affidavit is selected
  useEffect(() => {
    if (
      (isNameChangeForm || isAddressProofForm || isDobCorrectionForm || isLossOfDocumentForm || isAntiRaggingForm || isGapYearForm || isIncomeForm || isUnemploymentForm || isFirstChildForm || isSingleGirlChildForm) &&
      firstPartyEntityType !== 'Individual'
    ) {
      setFirstPartyEntityType('Individual');
    }
  }, [isNameChangeForm, isAddressProofForm, isDobCorrectionForm, isLossOfDocumentForm, isAntiRaggingForm, isGapYearForm, isIncomeForm, isUnemploymentForm, isFirstChildForm, isSingleGirlChildForm, firstPartyEntityType]);

  const isMinorGuardianFlow = useMemo(() => {
    return (
      (isNameChangeForm || isAddressProofForm || isDobCorrectionForm) &&
      firstPartyEntityType === 'Individual' &&
      firstPartyAge !== null &&
      firstPartyAge < 18
    );
  }, [isNameChangeForm, isAddressProofForm, isDobCorrectionForm, firstPartyEntityType, firstPartyAge]);

  const isAntiRaggingMinorStudent = useMemo(() => {
    return isAntiRaggingForm && firstPartyAge !== null && firstPartyAge < 18;
  }, [isAntiRaggingForm, firstPartyAge]);

  const effectiveFirstPartyPan = useMemo(() => {
    if (isMinorGuardianFlow) {
      return 'not_applicable';
    }
    if (docIdRule.panMandatoryMinAge !== undefined && firstPartyAge !== null) {
      return firstPartyAge >= docIdRule.panMandatoryMinAge ? 'mandatory' : 'optional';
    }
    return docIdRule.pan;
  }, [docIdRule, firstPartyAge, isMinorGuardianFlow]);

  const effectiveSecondPartyPan = docIdRule.secondPartyPan ?? docIdRule.pan;
  const requireWitnesses = docIdRule.requireWitnesses;

  // Strict 10-char PAN input sanitization
  const handlePanInput = (raw: string, setter: (val: string) => void) => {
    const sanitized = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    setter(sanitized);
  };

  // --- PAGE 4: Core Document Specific Details ---
  const [scopeOfWork, setScopeOfWork] = useState('');
  const [considerationAmount, setConsiderationAmount] = useState('');
  const [durationMonths, setDurationMonths] = useState('');
  const [exclusivityTerritory, setExclusivityTerritory] = useState('');
  const [noticePeriod, setNoticePeriod] = useState('');
  const [creatorDetails, setCreatorDetails] = useState<CreatorSponsorshipDetails>(
    DEFAULT_CREATOR_SPONSORSHIP_DETAILS
  );
  const [contentRightsDetails, setContentRightsDetails] = useState<ContentRightsDetails>(
    DEFAULT_CONTENT_RIGHTS_DETAILS
  );
  const [freelancerDetails, setFreelancerDetails] = useState<FreelancerServiceDetails>(
    DEFAULT_FREELANCER_SERVICE_DETAILS
  );
  const [ndaDetails, setNdaDetails] = useState<NdaDetails>(
    DEFAULT_NDA_DETAILS
  );
  const [videoAudioDetails, setVideoAudioDetails] = useState<VideoAudioReleaseDetails>(
    DEFAULT_VIDEO_AUDIO_DETAILS
  );
  const [proprietorshipDetails, setProprietorshipDetails] = useState<ProprietorshipDeedDetails>(
    DEFAULT_PROPRIETORSHIP_DEED_DETAILS
  );
  const [equipmentLeaseDetails, setEquipmentLeaseDetails] = useState<EquipmentLeaseDetails>(
    DEFAULT_EQUIPMENT_LEASE_DETAILS
  );
  const [nameChangeDetails, setNameChangeDetails] = useState<NameChangeDetails>(
    DEFAULT_NAME_CHANGE_DETAILS
  );
  const [nameChangeProofFile, setNameChangeProofFile] = useState<UploadedDocumentPayload | null>(null);
  const [addressProofDetails, setAddressProofDetails] = useState<AddressProofDetails>(
    DEFAULT_ADDRESS_PROOF_DETAILS
  );
  const [dobCorrectionDetails, setDobCorrectionDetails] = useState<DobCorrectionDetails>(
    DEFAULT_DOB_CORRECTION_DETAILS
  );
  const [lossOfDocumentDetails, setLossOfDocumentDetails] = useState<LossOfDocumentDetails>(
    DEFAULT_LOSS_OF_DOCUMENT_DETAILS
  );
  const [antiRaggingRoleDetails, setAntiRaggingRoleDetails] = useState<AntiRaggingRoleDetails>(
    DEFAULT_ANTI_RAGGING_ROLE_DETAILS
  );
  const [antiRaggingDetails, setAntiRaggingDetails] = useState<AntiRaggingAffidavitDetails>(
    DEFAULT_ANTI_RAGGING_DETAILS
  );
  const [gapYearDetails, setGapYearDetails] = useState<GapYearAffidavitDetails>(
    DEFAULT_GAP_YEAR_DETAILS
  );
  const [incomeDetails, setIncomeDetails] = useState<IncomeAffidavitDetails>(
    DEFAULT_INCOME_AFFIDAVIT_DETAILS
  );
  const [unemploymentDetails, setUnemploymentDetails] = useState<UnemploymentAffidavitDetails>(
    DEFAULT_UNEMPLOYMENT_DETAILS
  );
  const [firstChildRelation, setFirstChildRelation] = useState<ParentDeponentRelation>('');
  const [firstChildOtherRelation, setFirstChildOtherRelation] = useState('');
  const [firstChildDetails, setFirstChildDetails] = useState<FirstChildAffidavitDetails>(
    DEFAULT_FIRST_CHILD_DETAILS
  );
  const [singleGirlChildRelation, setSingleGirlChildRelation] = useState<ParentDeponentRelation>('');
  const [singleGirlChildOtherRelation, setSingleGirlChildOtherRelation] = useState('');
  const [singleGirlChildDetails, setSingleGirlChildDetails] = useState<SingleGirlChildAffidavitDetails>(
    DEFAULT_SINGLE_GIRL_CHILD_DETAILS
  );
  const [minorGuardianDetails, setMinorGuardianDetails] = useState<MinorGuardianDetails>(
    DEFAULT_MINOR_GUARDIAN_DETAILS
  );
  const [generalConsentDetails, setGeneralConsentDetails] = useState<GeneralConsentDetails>(
    DEFAULT_GENERAL_CONSENT_DETAILS
  );
  const [declarationLetterDetails, setDeclarationLetterDetails] = useState<DeclarationLetterDetails>(
    DEFAULT_DECLARATION_LETTER_DETAILS
  );
  const [oldVehicleDeclarationDetails, setOldVehicleDeclarationDetails] =
    useState<OldVehicleDeclarationDetails>(DEFAULT_OLD_VEHICLE_DECLARATION_DETAILS);
  const [usedElectronicsDetails, setUsedElectronicsDetails] =
    useState<UsedElectronicsSalesDetails>(createDefaultUsedElectronicsSalesDetails);
  const [verificationStateTouched, setVerificationStateTouched] = useState(false);
  const [verificationCityTouched, setVerificationCityTouched] = useState(false);

  // Reset manual Verification Place touched flags when switching document type
  useEffect(() => {
    setVerificationStateTouched(false);
    setVerificationCityTouched(false);
  }, [selectedDocTitle]);

  // Auto-sync Verification Place State & City from Permanent Registered Address until manually edited
  useEffect(() => {
    const defaultState = firstPartyAddressDetails?.state || selectedState || 'Uttar Pradesh';
    const defaultCity = firstPartyAddressDetails?.city || '';
    setNameChangeDetails((prev) => {
      const nextState = verificationStateTouched ? prev.verificationState : defaultState;
      const nextCity = verificationCityTouched ? prev.verificationCity : defaultCity;
      if (nextState === prev.verificationState && nextCity === prev.verificationCity) {
        return prev;
      }
      return {
        ...prev,
        verificationState: nextState,
        verificationCity: nextCity
      };
    });
    setAddressProofDetails((prev) => {
      const nextState = verificationStateTouched ? prev.verificationState : defaultState;
      const nextCity = verificationCityTouched ? prev.verificationCity : defaultCity;
      if (nextState === prev.verificationState && nextCity === prev.verificationCity) {
        return prev;
      }
      return {
        ...prev,
        verificationState: nextState,
        verificationCity: nextCity
      };
    });
    setDobCorrectionDetails((prev) => {
      const nextState = verificationStateTouched ? prev.verificationState : defaultState;
      const nextCity = verificationCityTouched ? prev.verificationCity : defaultCity;
      if (nextState === prev.verificationState && nextCity === prev.verificationCity) {
        return prev;
      }
      return {
        ...prev,
        verificationState: nextState,
        verificationCity: nextCity
      };
    });
    setLossOfDocumentDetails((prev) => {
      const nextState = verificationStateTouched ? prev.verificationState : defaultState;
      const nextCity = verificationCityTouched ? prev.verificationCity : defaultCity;
      if (nextState === prev.verificationState && nextCity === prev.verificationCity) {
        return prev;
      }
      return {
        ...prev,
        verificationState: nextState,
        verificationCity: nextCity
      };
    });
    setAntiRaggingDetails((prev) => {
      const nextState = verificationStateTouched ? prev.verificationState : defaultState;
      const nextCity = verificationCityTouched ? prev.verificationCity : defaultCity;
      if (nextState === prev.verificationState && nextCity === prev.verificationCity) {
        return prev;
      }
      return {
        ...prev,
        verificationState: nextState,
        verificationCity: nextCity
      };
    });
    setGapYearDetails((prev) => {
      const nextState = verificationStateTouched ? prev.verificationState : defaultState;
      const nextCity = verificationCityTouched ? prev.verificationCity : defaultCity;
      if (nextState === prev.verificationState && nextCity === prev.verificationCity) {
        return prev;
      }
      return {
        ...prev,
        verificationState: nextState,
        verificationCity: nextCity
      };
    });
    setIncomeDetails((prev) => {
      const nextState = verificationStateTouched ? prev.verificationState : defaultState;
      const nextCity = verificationCityTouched ? prev.verificationCity : defaultCity;
      if (nextState === prev.verificationState && nextCity === prev.verificationCity) {
        return prev;
      }
      return {
        ...prev,
        verificationState: nextState,
        verificationCity: nextCity
      };
    });
    setUnemploymentDetails((prev) => {
      const nextState = verificationStateTouched ? prev.verificationState : defaultState;
      const nextCity = verificationCityTouched ? prev.verificationCity : defaultCity;
      if (nextState === prev.verificationState && nextCity === prev.verificationCity) {
        return prev;
      }
      return {
        ...prev,
        verificationState: nextState,
        verificationCity: nextCity
      };
    });
    setFirstChildDetails((prev) => {
      const nextState = verificationStateTouched ? prev.verificationState : defaultState;
      const nextCity = verificationCityTouched ? prev.verificationCity : defaultCity;
      if (nextState === prev.verificationState && nextCity === prev.verificationCity) {
        return prev;
      }
      return {
        ...prev,
        verificationState: nextState,
        verificationCity: nextCity
      };
    });
    setSingleGirlChildDetails((prev) => {
      const nextState = verificationStateTouched ? prev.verificationState : defaultState;
      const nextCity = verificationCityTouched ? prev.verificationCity : defaultCity;
      if (nextState === prev.verificationState && nextCity === prev.verificationCity) {
        return prev;
      }
      return {
        ...prev,
        verificationState: nextState,
        verificationCity: nextCity
      };
    });
    setGeneralConsentDetails((prev) => {
      const nextState = verificationStateTouched ? prev.executionState : defaultState;
      const nextCity = verificationCityTouched ? prev.executionCity : defaultCity;
      if (nextState === prev.executionState && nextCity === prev.executionCity) {
        return prev;
      }
      return {
        ...prev,
        executionState: nextState,
        executionCity: nextCity
      };
    });
    setDeclarationLetterDetails((prev) => {
      const nextState = verificationStateTouched ? prev.signingState : defaultState;
      const nextCity = verificationCityTouched ? prev.signingCity : defaultCity;
      if (nextState === prev.signingState && nextCity === prev.signingCity) {
        return prev;
      }
      return {
        ...prev,
        signingState: nextState,
        signingCity: nextCity
      };
    });
    setOldVehicleDeclarationDetails((prev) => {
      const nextCity = verificationCityTouched ? prev.cityWhereSigned : defaultCity;
      if (nextCity === prev.cityWhereSigned) {
        return prev;
      }
      return {
        ...prev,
        cityWhereSigned: nextCity
      };
    });
    setUsedElectronicsDetails((prev) => {
      const nextCity = verificationCityTouched ? prev.handoverCity : defaultCity;
      if (nextCity === prev.handoverCity) {
        return prev;
      }
      return {
        ...prev,
        handoverCity: nextCity
      };
    });
  }, [firstPartyAddressDetails, selectedState, verificationStateTouched, verificationCityTouched]);

  // Auto-sync Other Parents default relations when Page 2 parent relation changes
  useEffect(() => {
    if (!firstChildRelation) return;
    setFirstChildDetails((prev) => ({
      ...prev,
      otherParents: syncOtherParentsDefaultsForRelation(prev.otherParents, firstChildRelation)
    }));
  }, [firstChildRelation]);

  useEffect(() => {
    if (!singleGirlChildRelation) return;
    setSingleGirlChildDetails((prev) => ({
      ...prev,
      otherParents: syncOtherParentsDefaultsForRelation(prev.otherParents, singleGirlChildRelation)
    }));
  }, [singleGirlChildRelation]);

  const [agreementValidity, setAgreementValidity] = useState<AgreementValidityValue>(
    DEFAULT_AGREEMENT_VALIDITY
  );
  const [signatoryAuthorized, setSignatoryAuthorized] = useState(false);
  const [showSignatoryError, setShowSignatoryError] = useState(false);
  const [showSoleOwnershipError, setShowSoleOwnershipError] = useState(false);

  // Key-Value Pair Custom Terms (Empty array by default)
  const [customTerms, setCustomTerms] = useState<CustomKeyValueTerm[]>([]);

  const addCustomTerm = () => {
    setCustomTerms((prev) => [
      ...prev,
      {
        id: `term-${Date.now()}`,
        title: '',
        description: ''
      }
    ]);
  };

  const updateCustomTerm = (id: string, field: 'title' | 'description', val: string) => {
    setCustomTerms((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: val } : t))
    );
  };

  const removeCustomTerm = (id: string) => {
    setCustomTerms((prev) => prev.filter((t) => t.id !== id));
  };

  // --- PAGE 5: Witness & Delivery Preferences + Pricing ---
  // Witness 1
  const [w1Name, setW1Name] = useState('');
  const [w1FatherName, setW1FatherName] = useState('');
  const [w1Profession, setW1Profession] = useState('');
  const [w1Email, setW1Email] = useState('');
  const [w1Above18, setW1Above18] = useState(false);
  const [w1Address, setW1Address] = useState('');
  const [w1Mobile, setW1Mobile] = useState('');

  // Witness 2
  const [w2Name, setW2Name] = useState('');
  const [w2FatherName, setW2FatherName] = useState('');
  const [w2Profession, setW2Profession] = useState('');
  const [w2Email, setW2Email] = useState('');
  const [w2Above18, setW2Above18] = useState(false);
  const [w2Address, setW2Address] = useState('');
  const [w2Mobile, setW2Mobile] = useState('');

  // Delivery preference: 'digital' | 'physical'
  const [deliveryType, setDeliveryType] = useState<'digital' | 'physical' | 'hybrid'>('digital');
  // Physical courier address
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingPincode, setShippingPincode] = useState('');
  const [shippingRecipientName, setShippingRecipientName] = useState('');
  const [shippingPhone, setShippingPhone] = useState('');

  // 5 Required Legal Declaration & Disclaimer Checkboxes
  const [declarations, setDeclarations] = useState<boolean[]>([
    ...DEFAULT_FINAL_LEGAL_DECLARATIONS
  ]);
  const [consentNoticeVersion, setConsentNoticeVersion] = useState<string>(() =>
    getDefaultNoticeVersion()
  );
  const [consentError, setConsentError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    prefetchWizardNetworking();
    fetchConsentNoticeVersion().then((ver) => {
      if (mounted && ver) setConsentNoticeVersion(ver);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<OrderItem | null>(null);
  const [submissionSecurityDetails, setSubmissionSecurityDetails] = useState<{
    encryptedPayload: string;
    signature: string;
    websiteBUrl: string;
  } | null>(null);

  // --- PRICING CALCULATION ---
  const pricing = useMemo(() => {
    const stamp = activeStampValue;
    // eSign: Bilateral = ₹30 + GST (Party 1) + ₹30 + GST (Party 2) = ₹70
    // Unilateral = ₹30 + GST (Deponent) = ₹35
    const eSign = isUnilateral ? 35 : 70;
    // Govt e-Sign purchasing charges: ₹40 (bilateral) or ₹20 (unilateral)
    const govtPurchasing = isUnilateral ? 20 : 40;
    // Platform fee: ₹49 (Explicit user amendment)
    const platformFee = 49;
    // Physical / Standard Hybrid Courier surcharge: +₹50
    const courierFee = deliveryType === 'digital' ? 0 : 50;

    const rawTotal = stamp + eSign + govtPurchasing + platformFee + courierFee;

    // Charm pricing ending in 9
    const remainder = rawTotal % 10;
    const totalPayable = remainder === 9 ? rawTotal : rawTotal + ((9 - remainder + 10) % 10);

    return {
      stamp,
      eSign,
      govtPurchasing,
      platformFee,
      courierFee,
      totalPayable
    };
  }, [activeStampValue, isUnilateral, deliveryType]);

  // Handle Page navigation with validation
  const validatePage = (pageNumber: number): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (pageNumber === 1) {
      if (!selectedDocTitle.trim() || !selectedState.trim()) {
        showToast('Please confirm document type and state.', 'warning');
        return false;
      }
      return true;
    }

    if (pageNumber === 2) {
      if (firstPartyEntityType === 'Company') {
        const companyErr = validateCompanyEntityFields({
          partyLabel: 'First Party',
          entityName: firstPartyName,
          signatoryName: firstPartySignatory,
          designation: firstPartyDesignation,
          customDesignation: firstPartyCustomDesignation,
          registeredAddress: firstPartyAddress,
          email: firstPartyEmail,
          mobile: firstPartyMobile,
          companyPan: firstPartyPan,
          companyDetails: firstPartyCompanyDetails,
          entityAuthConfirmed: firstPartyEntityAuthConfirmed
        });
        if (!firstPartyEntityAuthConfirmed) {
          setShowFirstPartyEntityAuthError(true);
        }
        if (companyErr) {
          showToast(companyErr, 'warning');
          return false;
        }
        return true;
      }

      if (isFirstChildForm) {
        if (!firstChildRelation) {
          showToast('Please select Relation to First Child (Fathers, Mothers, or Others).', 'warning');
          return false;
        }
        if (firstChildRelation === 'Others' && !firstChildOtherRelation.trim()) {
          showToast('Please enter your Relation with Child.', 'warning');
          return false;
        }
      }

      if (isSingleGirlChildForm) {
        if (!singleGirlChildRelation) {
          showToast('Please select Relation to Girl Child (Fathers, Mothers, or Others).', 'warning');
          return false;
        }
        if (singleGirlChildRelation === 'Others' && !singleGirlChildOtherRelation.trim()) {
          showToast('Please enter your Relation with Girl Child.', 'warning');
          return false;
        }
      }

      if (!firstPartyName.trim()) {
        showToast('Please enter Full Legal Name for First Party.', 'warning');
        return false;
      }
      if ((docIdRule.panMandatoryMinAge !== undefined || isAntiRaggingForm) && firstPartyAge === null) {
        showToast(
          isAntiRaggingForm
            ? 'Please enter a valid Date of Birth (DD/MM/YYYY) or Age in Years for the student.'
            : 'Please enter a valid Date of Birth (DD/MM/YYYY) to verify age eligibility.',
          'warning'
        );
        return false;
      }
      if (!firstPartyAddress.trim()) {
        showToast('Please enter Address for First Party.', 'warning');
        return false;
      }
      if (!emailRegex.test(firstPartyEmail.trim())) {
        showToast('Please enter a valid Email Address for First Party.', 'warning');
        return false;
      }
      const cleanMobile1 = firstPartyMobile.replace(/\D/g, '');
      if (cleanMobile1.length !== 10) {
        showToast('Please enter a valid 10-digit Mobile Number for First Party.', 'warning');
        return false;
      }
      if (effectiveFirstPartyPan === 'mandatory') {
        if (!firstPartyPan.trim() || firstPartyPan.trim().length !== 10) {
          const reasonMsg = docIdRule.panMandatoryMinAge !== undefined
            ? `PAN Card is Mandatory for ${selectedDocTitle} when Age is ${docIdRule.panMandatoryMinAge}+ years.`
            : `PAN Card is Mandatory for ${selectedDocTitle}.`;
          showToast(`${reasonMsg} Please enter a valid 10-character PAN.`, 'warning');
          return false;
        }
      } else if (
        effectiveFirstPartyPan !== 'not_applicable' &&
        firstPartyPan.trim().length > 0 &&
        firstPartyPan.trim().length !== 10
      ) {
        showToast('If entering First Party PAN Number, please enter a valid 10-character PAN.', 'warning');
        return false;
      }
      return true;
    }

    if (pageNumber === 3) {
      if (isAntiRaggingForm) {
        const roleErr = validateAntiRaggingRolePage(antiRaggingRoleDetails, isAntiRaggingMinorStudent);
        if (roleErr) {
          showToast(roleErr, 'warning');
          return false;
        }
        return true;
      }
      if (isMinorGuardianFlow) {
        const guardianErr = validateMinorGuardianPage(minorGuardianDetails);
        if (guardianErr) {
          showToast(guardianErr, 'warning');
          return false;
        }
        return true;
      }
      if (!isUnilateral) {
        if (secondPartyEntityType === 'Company') {
          const companyErr = validateCompanyEntityFields({
            partyLabel: 'Second Party',
            entityName: secondPartyName,
            signatoryName: secondPartySignatory,
            designation: secondPartyDesignation,
            customDesignation: secondPartyCustomDesignation,
            registeredAddress: secondPartyAddress,
            email: secondPartyEmail,
            mobile: secondPartyMobile,
            companyPan: secondPartyPan,
            companyDetails: secondPartyCompanyDetails,
            entityAuthConfirmed: secondPartyEntityAuthConfirmed
          });
          if (!secondPartyEntityAuthConfirmed) {
            setShowSecondPartyEntityAuthError(true);
          }
          if (companyErr) {
            showToast(companyErr, 'warning');
            return false;
          }
          return true;
        }

        if (!secondPartyName.trim()) {
          showToast('Please enter Full Legal Name for Second Party.', 'warning');
          return false;
        }
        if (!secondPartyAddress.trim()) {
          showToast('Please enter Address for Second Party.', 'warning');
          return false;
        }
        if (!emailRegex.test(secondPartyEmail.trim())) {
          showToast('Please enter a valid Email Address for Second Party.', 'warning');
          return false;
        }
        const cleanMobile2 = secondPartyMobile.replace(/\D/g, '');
        if (cleanMobile2.length !== 10) {
          showToast('Please enter a valid 10-digit Mobile Number for Second Party.', 'warning');
          return false;
        }
        if (effectiveSecondPartyPan === 'mandatory') {
          if (!secondPartyPan.trim() || secondPartyPan.trim().length !== 10) {
            showToast(`Second Party 10-character PAN Card is Mandatory for ${selectedDocTitle}.`, 'warning');
            return false;
          }
        } else if (secondPartyPan.trim().length > 0 && secondPartyPan.trim().length !== 10) {
          showToast('If entering Second Party PAN Number, please enter a valid 10-character PAN.', 'warning');
          return false;
        }
      }
      return true;
    }

    if (pageNumber === 4) {
      if (isContentRightsForm) {
        const err = validateContentRightsPage4(contentRightsDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isCopyrightTransferForm) {
        const err = validateCopyrightTransferPage4(copyrightTransferDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isCreatorSponsorshipForm) {
        const err = validateCreatorSponsorshipPage4(creatorDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
        if (!isAgreementValidityValid(agreementValidity)) {
          showToast('Please select Agreement Validity.', 'warning');
          return false;
        }
      } else if (isFreelancerForm) {
        const err = validateFreelancerServicePage4(freelancerDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isNdaForm) {
        const err = validateNdaPage4(ndaDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isVideoAudioForm) {
        const err = validateVideoAudioReleasePage4(videoAudioDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isProprietorshipForm) {
        const err = validateProprietorshipDeedPage4(proprietorshipDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isFounderForm) {
        const err = validateFounderAgreementPage4(founderDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isEquipmentLeaseForm) {
        const err = validateEquipmentLeasePage4(equipmentLeaseDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isNameChangeForm) {
        const err = validateNameChangePage4(nameChangeDetails, nameChangeProofFile);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isAddressProofForm) {
        const err = validateAddressProofPage4(addressProofDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isDobCorrectionForm) {
        const err = validateDobCorrectionPage4(dobCorrectionDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isLossOfDocumentForm) {
        const err = validateLossOfDocumentPage4(lossOfDocumentDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isAntiRaggingForm) {
        const err = validateAntiRaggingPage4(antiRaggingDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isGapYearForm) {
        const err = validateGapYearPage4(gapYearDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isIncomeForm) {
        const err = validateIncomeAffidavitPage4(incomeDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isUnemploymentForm) {
        const err = validateUnemploymentPage4(unemploymentDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isFirstChildForm) {
        const err = validateFirstChildPage4(firstChildDetails, firstChildRelation);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isSingleGirlChildForm) {
        const err = validateSingleGirlChildPage4(singleGirlChildDetails, singleGirlChildRelation);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isGeneralConsentForm) {
        const err = validateGeneralConsentPage4(generalConsentDetails, { skipDeclarations: true });
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isDeclarationLetterForm) {
        const err = validateDeclarationLetterPage4(declarationLetterDetails);
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isOldVehicleDeclarationForm) {
        const err = validateOldVehicleDeclarationPage4(oldVehicleDeclarationDetails, {
          skipDeclarations: true
        });
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else if (isUsedElectronicsForm) {
        const err = validateUsedElectronicsPage4(usedElectronicsDetails, {
          skipDeclarations: true
        });
        if (err) {
          showToast(err, 'warning');
          return false;
        }
      } else {
        if (!scopeOfWork.trim()) {
          showToast('Please fill in Deliverables & Scope of Work.', 'warning');
          return false;
        }
        if (!considerationAmount.trim()) {
          showToast('Please enter Financial Consideration / Fee.', 'warning');
          return false;
        }
        if (!isRentOrLeaseDoc && !durationMonths.trim()) {
          showToast('Please enter Validity / Duration.', 'warning');
          return false;
        }
        if (isRentOrLeaseDoc && !durationMonths.trim()) {
          showToast('Please select Validity / Duration.', 'warning');
          return false;
        }
        if (!exclusivityTerritory.trim()) {
          showToast('Please enter Territory / Platforms.', 'warning');
          return false;
        }
        if (!noticePeriod.trim()) {
          showToast('Please enter Termination / Notice Period.', 'warning');
          return false;
        }
        if (!isRentOrLeaseDoc && !isAgreementValidityValid(agreementValidity)) {
          showToast('Please select Agreement Validity.', 'warning');
          return false;
        }
      }

      if (!isNameChangeForm && !isAddressProofForm && !isDobCorrectionForm && !isLossOfDocumentForm && !isAntiRaggingForm && !isGapYearForm && !isIncomeForm && !isUnemploymentForm && !isFirstChildForm && !isSingleGirlChildForm && !isDeclarationLetterForm && !signatoryAuthorized) {
        setShowSignatoryError(true);
        const copy = getSignatoryAuthorityCopy(firstPartyEntityType === 'Company');
        showToast(
          `Please tick "${copy.checkboxLabel}" under ${copy.title}.`,
          'warning'
        );
        return false;
      }

      if (isGeneralConsentForm) {
        const declErr = validateGeneralConsentDeclarations(generalConsentDetails);
        if (declErr) {
          showToast(declErr, 'warning');
          return false;
        }
      }

      if (isOldVehicleDeclarationForm) {
        const declErr = validateOldVehicleDeclarationDeclarations(oldVehicleDeclarationDetails);
        if (declErr) {
          showToast(declErr, 'warning');
          return false;
        }
      }

      if (isUsedElectronicsForm) {
        const declErr = validateUsedElectronicsDeclarations(usedElectronicsDetails);
        if (declErr) {
          showToast(declErr, 'warning');
          return false;
        }
      }

      if (isProprietorshipForm && !proprietorshipDetails.soleOwnershipDeclared) {
        setShowSoleOwnershipError(true);
        showToast(
          'Please tick the Sole Ownership / No Partners declaration before continuing.',
          'warning'
        );
        return false;
      }

      return true;
    }

    return true;
  };

  const handleNext = () => {
    if (!validatePage(currentPage)) return;

    if (currentPage === 2 && isUnilateral && !isMinorGuardianFlow && !isAntiRaggingForm) {
      // Skip Page 3 completely for unilateral declarations (unless minor applicant requires Guardian Page or Anti-Ragging Role Page)!
      setCurrentPage(4);
    } else {
      setCurrentPage((prev) => Math.min(5, prev + 1));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrev = () => {
    if (currentPage === 4 && isUnilateral && !isMinorGuardianFlow && !isAntiRaggingForm) {
      // Skip backwards over Page 3
      setCurrentPage(2);
    } else {
      setCurrentPage((prev) => Math.max(1, prev - 1));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (requireWitnesses) {
      if (!w1Name.trim() || !w1FatherName.trim() || !w1Address.trim()) {
        showToast('Witness 1 Name, Father/Husband Name, and Address are mandatory.', 'warning');
        return;
      }
      if (!emailRegex.test(w1Email.trim())) {
        showToast('Please enter a valid Email Address for Witness 1.', 'warning');
        return;
      }
      if (w1Mobile.replace(/\D/g, '').length !== 10) {
        showToast('Please enter a valid 10-digit Mobile Number for Witness 1.', 'warning');
        return;
      }
      if (!w1Above18) {
        showToast('Please confirm that Witness 1 is above 18+.', 'warning');
        return;
      }

      if (!w2Name.trim() || !w2FatherName.trim() || !w2Address.trim()) {
        showToast('Witness 2 Name, Father/Husband Name, and Address are mandatory.', 'warning');
        return;
      }
      if (!emailRegex.test(w2Email.trim())) {
        showToast('Please enter a valid Email Address for Witness 2.', 'warning');
        return;
      }
      if (w2Mobile.replace(/\D/g, '').length !== 10) {
        showToast('Please enter a valid 10-digit Mobile Number for Witness 2.', 'warning');
        return;
      }
      if (!w2Above18) {
        showToast('Please confirm that Witness 2 is above 18+.', 'warning');
        return;
      }
    }

    if (deliveryType !== 'digital') {
      if (!shippingRecipientName.trim() || !shippingAddress.trim() || shippingPincode.replace(/\D/g, '').length !== 6) {
        showToast('Please enter Recipient Name, Shipping Address, and 6-digit Pincode.', 'warning');
        return;
      }
      if (shippingPhone.replace(/\D/g, '').length !== 10) {
        showToast('Please enter a valid 10-digit Physical Delivery Phone Number.', 'warning');
        return;
      }
    }

    // Verify all 5 Legal Declaration & Platform Disclaimer checkboxes
    if (declarations.some((val) => !val)) {
      const msg = 'Please tick all 5 required checkboxes under Final Legal Declaration & Platform Disclaimer before submitting.';
      setConsentError(msg);
      showToast(msg, 'warning');
      return;
    }

    setConsentError(null);
    setIsSubmitting(true);

    try {
      const now = new Date();
      const todayISO = now.toISOString().split('T')[0];
      const cachedConfig = getCachedConsentNoticeConfig();
      const newOrderId = getInstantCandidateOrderId();
      const consentProof = buildConsentProof(
        declarations,
        cachedConfig.noticeVersion || consentNoticeVersion,
        {
          documentId: newOrderId,
          draftReferenceId: newOrderId,
          documentType: selectedDocTitle
        },
        {
          serverTimestampUTC: cachedConfig.serverTimestampUTC,
          serverTimestampIST: cachedConfig.serverTimestampIST,
          ipAddress: cachedConfig.ipAddress
        }
      );

      const resolvedDocMeta = INITIAL_FRONT_DOCUMENTS.find((d) => d.title === selectedDocTitle);
      const resolvedMainCategory = resolvedDocMeta?.category || initialDoc.category || 'Legal Document';
      const lowerTitle = selectedDocTitle.toLowerCase();
      const inferredRequestType = lowerTitle.includes('affidavit') || resolvedMainCategory.toLowerCase().includes('affidavit')
        ? 'Affidavit Request'
        : lowerTitle.includes('noc')
        ? 'NOC Request'
        : lowerTitle.includes('will') || lowerTitle.includes('power of attorney')
        ? 'Legal Deed / Authorization Request'
        : 'Agreement Request';

      const submissionOverview = buildSubmissionOverview({
        orderId: newOrderId,
        requestType: inferredRequestType,
        mainCategory: resolvedMainCategory,
        subCategory: selectedDocTitle,
        availableCategories: Array.from(new Set(INITIAL_FRONT_DOCUMENTS.map((d) => d.category))),
        availableSubCategories: INITIAL_FRONT_DOCUMENTS.map((d) => d.title),
        documentTitle: selectedDocTitle,
        date: now
      });

      const stateOptions = STATE_CATEGORIES.map((s) => s.name);
      const docTitleOptions = INITIAL_FRONT_DOCUMENTS.map((d) => d.title);

      const sections = [
        {
          pageNumber: 1,
          sectionTitle: 'Page 1: Document Type, Jurisdiction & Stamp Selection',
          fields: [
            fieldEntry('Selected Document Type', selectedDocTitle, false, docTitleOptions),
            fieldEntry('Document Category', resolvedMainCategory, false, Array.from(new Set(INITIAL_FRONT_DOCUMENTS.map((d) => d.category)))),
            fieldEntry('Execution Nature', isUnilateral ? 'Unilateral (1 Party)' : 'Bilateral (2 Parties)', false, ['Unilateral (1 Party)', 'Bilateral (2 Parties)']),
            fieldEntry('Selected State / Union Territory', selectedState, false, stateOptions),
            fieldEntry('Stamp Paper Value (INR)', `₹${activeStampValue}`, false, ['₹10', '₹20', '₹50', '₹100', '₹200', '₹500', '₹750']),
            fieldEntry('Stamp Paper Override Applied', overrideStampValue !== null ? `Yes (₹${overrideStampValue})` : `Default Recommended (₹${autoStampValue})`, true),
            fieldEntry('Stamp Duty Paid By', paidBy, false, isUnilateral ? ['First Party'] : ['First Party', 'Second Party', '50-50%'])
          ]
        },
        {
          pageNumber: 2,
          sectionTitle: `Page 2: 1st Party Details (${docConfig.firstPartyRole})`,
          fields:
            firstPartyEntityType === 'Company'
              ? [
                  fieldEntry('First Party Entity Type', 'Company / Firm', false, ['Individual', 'Company / Firm']),
                  fieldEntry('First Party Company / Firm Structure', firstPartyCompanyDetails.subType, false, COMPANY_SUBTYPE_OPTIONS),
                  fieldEntry('First Party Registered Company / Firm Name', firstPartyName, false),
                  fieldEntry(`First Party ${getCompanyRegFieldMeta(firstPartyCompanyDetails.subType).label}`, firstPartyCompanyDetails.regNumber, !getCompanyRegFieldMeta(firstPartyCompanyDetails.subType).required),
                  fieldEntry('First Party Company / Firm GSTIN Number', firstPartyCompanyDetails.gstin, true),
                  fieldEntry('First Party Company / Firm PAN Card', firstPartyPan, false),
                  fieldEntry('First Party Date of Incorporation', firstPartyAgeOrIncDate, true),
                  fieldEntry('First Party Email Address', firstPartyEmail, false),
                  fieldEntry('First Party Registered Office / Business Address', firstPartyAddress, false),
                  ...buildAddressAnnotatedFields('First Party', firstPartyAddress, firstPartyAddressDetails, true),
                  fieldEntry('First Party Authorized Signatory / Proprietor Name', firstPartySignatory, false),
                  fieldEntry('First Party Signatory Designation', firstPartyDesignation === 'Other' ? firstPartyCustomDesignation : firstPartyDesignation, false, COMPANY_DESIGNATION_OPTIONS),
                  fieldEntry('First Party Authorized Mobile Number', firstPartyMobile, false),
                  fieldEntry('First Party Board Resolution / Auth Letter Date', firstPartyCompanyDetails.authLetterDate, true),
                  fieldEntry('First Party Authorization Ref No.', firstPartyCompanyDetails.authLetterRef, true),
                  checkboxEntry('First Party Entity Signing Authorization Confirmed', firstPartyEntityAuthConfirmed, false)
                ]
              : [
                  ...(isFirstChildForm
                    ? [
                        fieldEntry('First Party Relation to First Child', firstChildRelation, false, ['Fathers', 'Mothers', 'Others']),
                        ...(firstChildRelation === 'Others'
                          ? [fieldEntry('First Party Relation with Child', firstChildOtherRelation, false)]
                          : [])
                      ]
                    : isSingleGirlChildForm
                    ? [
                        fieldEntry('First Party Relation to Girl Child', singleGirlChildRelation, false, ['Fathers', 'Mothers', 'Others']),
                        ...(singleGirlChildRelation === 'Others'
                          ? [fieldEntry('First Party Relation with Girl Child', singleGirlChildOtherRelation, false)]
                          : [])
                      ]
                    : [
                        fieldEntry('First Party Entity Type', firstPartyEntityType, false, ['Individual', 'Company'])
                      ]),
                  fieldEntry(isNameChangeForm ? 'First Party Full Legal Name (Present Name)' : 'First Party Full Legal Name', firstPartyName, false),
                  fieldEntry("First Party Father's / Husband's Name", firstPartyFatherName, true),
                  fieldEntry('First Party Age / Date of Birth', firstPartyAgeOrIncDate, true),
                  fieldEntry('First Party Email Address', firstPartyEmail, false),
                  fieldEntry('First Party Complete Permanent Address', firstPartyAddress, false),
                  ...buildAddressAnnotatedFields('First Party', firstPartyAddress, firstPartyAddressDetails, false),
                  fieldEntry('First Party Mobile Number', firstPartyMobile, false),
                  ...(isMinorGuardianFlow
                    ? []
                    : [fieldEntry('First Party PAN Card Number', firstPartyPan, effectiveFirstPartyPan !== 'mandatory')])
                ]
        },
        {
          pageNumber: 3,
          sectionTitle: isAntiRaggingForm
            ? 'Page 3: Affidavit Role & Parent / Guardian Details'
            : isMinorGuardianFlow
            ? 'Page 3: Parent / Lawful Guardian Details (Minor Applicant)'
            : isUnilateral
            ? 'Page 3: 2nd Party Details (Skipped — Unilateral Document)'
            : `Page 3: 2nd Party Details (${docConfig.secondPartyRole})`,
          fields: isAntiRaggingForm
            ? (() => {
                const roleFields = [
                  fieldEntry(
                    'Who is making this affidavit?',
                    antiRaggingRoleDetails.makerRole,
                    false,
                    ['As a student', 'As a parent or guardian']
                  )
                ];
                if (antiRaggingRoleDetails.makerRole === 'As a parent or guardian') {
                  const pg = antiRaggingRoleDetails.parentGuardian;
                  const prefix =
                    pg.relation === 'Fathers'
                      ? "Father's"
                      : pg.relation === 'Mothers'
                      ? "Mother's"
                      : "Guardian's";
                  roleFields.push(
                    fieldEntry('Select Parents / Relationship', pg.relation, false, [
                      'Fathers',
                      'Mothers',
                      'Guardian'
                    ]),
                    ...(pg.relation === 'Guardian'
                      ? [fieldEntry('Relationship with Student', pg.customRelation, false)]
                      : []),
                    fieldEntry(`${prefix} Name`, pg.name, false),
                    fieldEntry(`${prefix} Date of Birth / Age`, pg.dobOrAge, false),
                    fieldEntry(`${prefix} Phone Number`, pg.phone, false),
                    fieldEntry(`${prefix} Email Address`, pg.email, false),
                    checkboxEntry('Same residential address of use', pg.sameAddressAsStudent, true),
                    fieldEntry(`${prefix} Residential Address`, pg.address, false),
                    ...(isAntiRaggingMinorStudent
                      ? [
                          checkboxEntry(
                            ANTI_RAGGING_MINOR_DECLARE_TEXT,
                            antiRaggingRoleDetails.minorGuardianDeclared,
                            false
                          )
                        ]
                      : [])
                  );
                }
                return roleFields;
              })()
            : isMinorGuardianFlow
            ? (() => {
                const parentRole = minorGuardianDetails.selectedParent;
                const activeParent =
                  parentRole === 'Mothers' ? minorGuardianDetails.mother : minorGuardianDetails.father;
                const prefix = parentRole === 'Mothers' ? "Mother's" : "Father's";
                return [
                  fieldEntry('Select Parents', parentRole, false, ['Fathers', 'Mothers']),
                  fieldEntry(`${prefix} Name`, activeParent.name, false),
                  fieldEntry(`${prefix} Date of Birth`, activeParent.dob, false),
                  fieldEntry(`${prefix} Phone Number`, activeParent.phone, false),
                  fieldEntry(`${prefix} Email Address`, activeParent.email, false),
                  checkboxEntry('Same residential address of use', activeParent.sameAddressAsMinor, true),
                  fieldEntry(`${prefix} Residential Address`, activeParent.address, false),
                  fieldEntry(`${prefix} PAN Card Number`, activeParent.pan, false),
                  checkboxEntry(MINOR_GUARDIAN_DECLARE_TEXT, minorGuardianDetails.guardianDeclared, false)
                ];
              })()
            : isUnilateral
            ? [fieldEntry('Second Party Applicable', 'No — Unilateral Affidavit / Declaration', true)]
            : secondPartyEntityType === 'Company'
            ? [
                fieldEntry('Second Party Entity Type', 'Company / Firm', false, ['Individual', 'Company / Firm']),
                fieldEntry('Second Party Company / Firm Structure', secondPartyCompanyDetails.subType, false, COMPANY_SUBTYPE_OPTIONS),
                fieldEntry('Second Party Registered Company / Firm Name', secondPartyName, false),
                fieldEntry(`Second Party ${getCompanyRegFieldMeta(secondPartyCompanyDetails.subType).label}`, secondPartyCompanyDetails.regNumber, !getCompanyRegFieldMeta(secondPartyCompanyDetails.subType).required),
                fieldEntry('Second Party Company / Firm GSTIN Number', secondPartyCompanyDetails.gstin, true),
                fieldEntry('Second Party Company / Firm PAN Card', secondPartyPan, false),
                fieldEntry('Second Party Date of Incorporation', secondPartyAgeOrIncDate, true),
                fieldEntry('Second Party Email Address', secondPartyEmail, false),
                fieldEntry('Second Party Registered Office / Business Address', secondPartyAddress, false),
                ...buildAddressAnnotatedFields('Second Party', secondPartyAddress, secondPartyAddressDetails, true),
                fieldEntry('Second Party Authorized Signatory / Proprietor Name', secondPartySignatory, false),
                fieldEntry('Second Party Signatory Designation', secondPartyDesignation === 'Other' ? secondPartyCustomDesignation : secondPartyDesignation, false, COMPANY_DESIGNATION_OPTIONS),
                fieldEntry('Second Party Authorized Mobile Number', secondPartyMobile, false),
                fieldEntry('Second Party Board Resolution / Auth Letter Date', secondPartyCompanyDetails.authLetterDate, true),
                fieldEntry('Second Party Authorization Ref No.', secondPartyCompanyDetails.authLetterRef, true),
                checkboxEntry('Second Party Entity Signing Authorization Confirmed', secondPartyEntityAuthConfirmed, false)
              ]
            : [
                fieldEntry('Second Party Entity Type', secondPartyEntityType, false, ['Individual', 'Company']),
                fieldEntry('Second Party Full Legal Name', secondPartyName, false),
                fieldEntry("Second Party Father's / Husband's Name", secondPartyFatherName, true),
                fieldEntry('Second Party Age / Date of Birth', secondPartyAgeOrIncDate, true),
                fieldEntry('Second Party Email Address', secondPartyEmail, false),
                fieldEntry('Second Party Complete Permanent Address', secondPartyAddress, false),
                ...buildAddressAnnotatedFields('Second Party', secondPartyAddress, secondPartyAddressDetails, false),
                fieldEntry('Second Party Mobile Number', secondPartyMobile, false),
                fieldEntry('Second Party PAN Card Number', secondPartyPan, effectiveSecondPartyPan !== 'mandatory')
              ]
        },
        {
          pageNumber: 4,
          sectionTitle: 'Page 4: Core Legal Scope & Custom Terms',
          fields: isContentRightsForm
            ? [
                fieldEntry(
                  'Nature of Content',
                  contentRightsDetails.natureOfContent === 'Others'
                    ? `Others: ${contentRightsDetails.natureOfContentCustom}`
                    : contentRightsDetails.natureOfContent,
                  false,
                  CONTENT_NATURE_OPTIONS
                ),
                fieldEntry('Content Title', contentRightsDetails.contentTitle, true),
                fieldEntry('Content Description', contentRightsDetails.contentDescription, true),
                fieldEntry(
                  'Type of Rights Granted',
                  contentRightsDetails.rightsGrantedType === 'full_ownership'
                    ? 'Full ownership forever (Buyer becomes the owner)'
                    : contentRightsDetails.rightsGrantedType === 'exclusive_timed'
                    ? `Only buyer can use it for ${contentRightsDetails.exclusiveNumber} ${contentRightsDetails.exclusiveUnit} time (Exclusive)`
                    : 'Buyer and other people can also use it (Non-Exclusive)',
                  false
                ),
                fieldEntry('Right to Modify', contentRightsDetails.rightToModify, false, RIGHT_TO_MODIFY_OPTIONS),
                fieldEntry(
                  'Total Payment / Fee Amount (₹)',
                  contentRightsDetails.paymentAmount ? `₹${contentRightsDetails.paymentAmount}` : '',
                  true
                ),
                fieldEntry('How will the payment be made?', contentRightsDetails.paymentMadeHow, false, PAYMENT_MADE_HOW_OPTIONS),
                fieldEntry(
                  'When should the payment be cleared?',
                  contentRightsDetails.paymentClearedWhen === 'immediate'
                    ? 'Immediately on delivery'
                    : contentRightsDetails.paymentClearedWhen === 'within'
                    ? `Within ${contentRightsDetails.paymentClearedNumber} ${contentRightsDetails.paymentClearedUnit} of delivery`
                    : `Custom: ${contentRightsDetails.paymentClearedCustom}`,
                  false
                ),
                fieldEntry('Taxes / GST', contentRightsDetails.taxesIncluded, false, TAXES_OPTIONS),
                fieldEntry('Late Fees Applicable', contentRightsDetails.hasLateFee, false, ['Yes', 'No']),
                ...(contentRightsDetails.hasLateFee === 'Yes'
                  ? [
                      fieldEntry(
                        'Grace Days Before Late Fees Start',
                        `${contentRightsDetails.lateFeeGraceNumber} ${contentRightsDetails.lateFeeGraceUnit}`,
                        false
                      ),
                      fieldEntry(
                        'Late Fee Charge',
                        contentRightsDetails.lateFeeType === 'Fixed'
                          ? `Fixed: ₹${contentRightsDetails.lateFeeFixedAmount}`
                          : `Percentage: ${contentRightsDetails.lateFeePercentValue}% ${contentRightsDetails.lateFeePercentPeriod}`,
                        false
                      )
                    ]
                  : []),
                fieldEntry('Originality and Third Party Claim', contentRightsDetails.originalityClaim, false, ORIGINALITY_CLAIM_OPTIONS),
                fieldEntry('Content Format and File Proof (Content Link)', contentRightsDetails.contentLink, true),
                fieldEntry('Usage / Platform Limit', contentRightsDetails.usagePlatforms.join(', '), false, USAGE_PLATFORM_OPTIONS),
                fieldEntry(
                  'Time Period / Validity',
                  contentRightsDetails.usageTimePeriod === 'Custom'
                    ? `Custom: ${contentRightsDetails.usageTimePeriodCustom}`
                    : contentRightsDetails.usageTimePeriod,
                  false,
                  TIME_PERIOD_OPTIONS
                ),
                fieldEntry('Reuse / Release Restriction', contentRightsDetails.reuseRestriction, false, REUSE_RESTRICTION_OPTIONS),
                fieldEntry('Take Down / Removal if Dispute Happens', contentRightsDetails.takeDownOnDispute, false, ['Yes', 'No']),
                fieldEntry('Creator Name Credit', contentRightsDetails.creatorNameCredit, false, CREATOR_NAME_OPTIONS),
                fieldEntry('Confidentiality / Project Privacy', contentRightsDetails.confidentiality, false, CONFIDENTIALITY_OPTIONS),
                fieldEntry('Agreement Validity', formatAgreementValidity(contentRightsDetails.agreementValidity), false, AGREEMENT_VALIDITY_OPTIONS_LABELS),
                fieldEntry(
                  'Termination / Cancellation Notice',
                  contentRightsDetails.terminationNoticeType === 'immediate'
                    ? 'Immediate'
                    : contentRightsDetails.terminationNoticeType === '7_days'
                    ? '7 days notice'
                    : `${contentRightsDetails.terminationNoticeNumber} ${contentRightsDetails.terminationNoticeUnit} notice`,
                  false
                ),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                fieldEntry(
                  'Custom Terms Added',
                  customTerms.length > 0
                    ? customTerms.map((t, i) => `${i + 1}. ${t.title || 'Untitled'}: ${t.description}`).join(' | ')
                    : '',
                  true
                )
              ]
            : isCopyrightTransferForm
            ? [
                fieldEntry(
                  'Content Type',
                  copyrightTransferDetails.contentType === 'Other'
                    ? `Other: ${copyrightTransferDetails.contentTypeCustom}`
                    : copyrightTransferDetails.contentType,
                  false,
                  COPYRIGHT_CONTENT_TYPES
                ),
                fieldEntry('Work Title', copyrightTransferDetails.workTitle, true),
                fieldEntry('Project Name', copyrightTransferDetails.projectName, true),
                fieldEntry('Description (Short Summary)', copyrightTransferDetails.workDescription, true),
                fieldEntry('Content Link', copyrightTransferDetails.contentLink, true),
                fieldEntry(
                  'Transfer Scope and Type',
                  copyrightTransferDetails.transferScope === 'complete_forever'
                    ? 'Complete transfer forever (Full rights move to the buyer)'
                    : copyrightTransferDetails.transferScope === 'specific_period'
                    ? `Transfer for a specific time period: ${copyrightTransferDetails.transferPeriodNumber} ${copyrightTransferDetails.transferPeriodUnit}`
                    : `Transfer only for specific uses or platform: ${copyrightTransferDetails.transferSpecificUses}`,
                  false
                ),
                fieldEntry(
                  'Past Use / Prior Publication',
                  copyrightTransferDetails.pastUseStatus === 'new_unpublished'
                    ? 'No, it is completely new and unpublished'
                    : `Yes, it was published earlier (${copyrightTransferDetails.pastUseDetails})`,
                  false
                ),
                fieldEntry(
                  'When Does Transfer Take Effect?',
                  copyrightTransferDetails.transferEffectTiming,
                  false,
                  TRANSFER_EFFECT_OPTIONS
                ),
                fieldEntry(
                  'Raw / Source File',
                  copyrightTransferDetails.rawSourceFile,
                  false,
                  RAW_SOURCE_FILE_OPTIONS
                ),
                fieldEntry(
                  'Editing, Changes and Re-transfer',
                  copyrightTransferDetails.editingAndRetransfer,
                  false,
                  EDITING_RETRANSFER_OPTIONS
                ),
                fieldEntry(
                  'Name Mention',
                  copyrightTransferDetails.nameMention,
                  false,
                  NAME_MENTION_OPTIONS
                ),
                fieldEntry(
                  'Total Payment / Fee Amount (₹)',
                  copyrightTransferDetails.paymentAmount ? `₹${copyrightTransferDetails.paymentAmount}` : '',
                  true
                ),
                fieldEntry('How will the payment be made?', copyrightTransferDetails.paymentMadeHow, false, PAYMENT_MADE_HOW_OPTIONS),
                fieldEntry(
                  'When should the payment be cleared?',
                  copyrightTransferDetails.paymentClearedWhen === 'immediate'
                    ? 'Immediately on delivery'
                    : copyrightTransferDetails.paymentClearedWhen === 'within'
                    ? `Within ${copyrightTransferDetails.paymentClearedNumber} ${copyrightTransferDetails.paymentClearedUnit} of delivery`
                    : `Custom: ${copyrightTransferDetails.paymentClearedCustom}`,
                  false
                ),
                fieldEntry('Taxes / GST', copyrightTransferDetails.taxesIncluded, false, TAXES_OPTIONS),
                fieldEntry('Late Fees Applicable', copyrightTransferDetails.hasLateFee, false, ['Yes', 'No']),
                ...(copyrightTransferDetails.hasLateFee === 'Yes'
                  ? [
                      fieldEntry(
                        'Grace Days Before Late Fees Start',
                        `${copyrightTransferDetails.lateFeeGraceNumber} ${copyrightTransferDetails.lateFeeGraceUnit}`,
                        false
                      ),
                      fieldEntry(
                        'Late Fee Charge',
                        copyrightTransferDetails.lateFeeType === 'Fixed'
                          ? `Fixed: ₹${copyrightTransferDetails.lateFeeFixedAmount}`
                          : `Percentage: ${copyrightTransferDetails.lateFeePercentValue}% ${copyrightTransferDetails.lateFeePercentPeriod}`,
                        false
                      )
                    ]
                  : []),
                fieldEntry('Originality and Third Party Claim', copyrightTransferDetails.originalityClaim, false, ORIGINALITY_CLAIM_OPTIONS),
                fieldEntry('AI Generated Content Disclosure', copyrightTransferDetails.aiDisclosure, false, AI_DISCLOSURE_OPTIONS),
                fieldEntry('Existing Commitments / Conflict', copyrightTransferDetails.existingCommitments, false, EXISTING_COMMITMENTS_OPTIONS),
                fieldEntry(
                  'Delivery Proof / Acceptance',
                  copyrightTransferDetails.deliveryAcceptance === 'on_delivery'
                    ? 'As soon as files are delivered'
                    : copyrightTransferDetails.deliveryAcceptance === 'within_days'
                    ? `Within ${copyrightTransferDetails.deliveryAcceptanceDays} days unless objected`
                    : 'Only after written confirmation from the buyer',
                  false
                ),
                fieldEntry('Refund / Cancellation if Work is Not Done', copyrightTransferDetails.refundCancellation, false, REFUND_CANCELLATION_OPTIONS),
                fieldEntry('Moral / Respectful Use Condition', copyrightTransferDetails.moralRespectfulUse, false, MORAL_RESPECTFUL_USE_OPTIONS),
                fieldEntry('Confidentiality / Project Privacy', copyrightTransferDetails.confidentiality, false, CONFIDENTIALITY_OPTIONS),
                fieldEntry('Agreement Validity', formatAgreementValidity(copyrightTransferDetails.agreementValidity), false, AGREEMENT_VALIDITY_OPTIONS_LABELS),
                ...(isUttarPradesh
                  ? (() => {
                      const upInfo = calculateCopyrightTransferUPStampDuty(copyrightTransferDetails);
                      return [
                        fieldEntry('Recommended UP e-Stamp Value', `₹${upInfo.stampValue}`, false),
                        fieldEntry('UP Stamp Act Note', upInfo.note, false)
                      ];
                    })()
                  : []),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                fieldEntry(
                  'Custom Terms Added',
                  customTerms.length > 0
                    ? customTerms.map((t, i) => `${i + 1}. ${t.title || 'Untitled'}: ${t.description}`).join(' | ')
                    : '',
                  true
                )
              ]
            : isCreatorSponsorshipForm
            ? [
                fieldEntry(
                  'What work need to be done',
                  creatorDetails.workType === 'Custom / Other'
                    ? `Custom / Other: ${creatorDetails.workTypeCustom}`
                    : creatorDetails.workType,
                  false,
                  WORK_TYPE_OPTIONS
                ),
                fieldEntry('Describe your work or video', creatorDetails.workDescription, true),
                fieldEntry(
                  'How much is the total payment?',
                  creatorDetails.totalPayment
                    ? `₹${creatorDetails.totalPayment}${creatorDetails.addExtraGst ? ` (+ ${creatorDetails.gstRate} Extra GST)` : ''}`
                    : creatorDetails.addExtraGst
                    ? `+ ${creatorDetails.gstRate} Extra GST`
                    : '',
                  true
                ),
                fieldEntry('Add extra GST', creatorDetails.addExtraGst ? `Yes (${creatorDetails.gstRate})` : 'No', true),
                fieldEntry(
                  'Payment receive',
                  creatorDetails.paymentReceive === 'Custom'
                    ? `Custom: ${creatorDetails.paymentReceiveCustom}`
                    : creatorDetails.paymentReceive,
                  false,
                  PAYMENT_RECEIVE_OPTIONS
                ),
                fieldEntry(
                  'Validity of live video',
                  creatorDetails.liveVideoValidity === 'Custom'
                    ? `Custom: ${creatorDetails.liveVideoCustomNumber} ${creatorDetails.liveVideoCustomUnit}`
                    : creatorDetails.liveVideoValidity,
                  false,
                  LIVE_VIDEO_VALIDITY_OPTIONS
                ),
                fieldEntry(
                  'Platform',
                  creatorDetails.platforms
                    .map((p) =>
                      p === 'Custom / Other' && creatorDetails.platformCustom.trim()
                        ? `Custom / Other: ${creatorDetails.platformCustom.trim()}`
                        : p
                    )
                    .join(', '),
                  false,
                  PLATFORM_OPTIONS.map((p) => p.label)
                ),
                fieldEntry(
                  'Territory',
                  creatorDetails.territory === 'Specific State / City Only'
                    ? `Specific State / City Only: ${creatorDetails.territorySpecific}`
                    : creatorDetails.territory,
                  false,
                  TERRITORY_OPTIONS
                ),
                fieldEntry(
                  'Cancelling the Agreement',
                  creatorDetails.cancellingAgreement,
                  false,
                  CANCELLING_AGREEMENT_OPTIONS
                ),
                fieldEntry(
                  'Content Approval',
                  creatorDetails.contentApproval,
                  false,
                  CONTENT_APPROVAL_OPTIONS
                ),
                fieldEntry(
                  'Exclusivity / Competitor',
                  creatorDetails.exclusivityOption === 'yes'
                    ? 'Yes, creator can work with anyone anytime'
                    : `No, creator cannot promote competing brand during ${creatorDetails.exclusivityNumber} ${creatorDetails.exclusivityUnit} and after the campaign`,
                  false,
                  [
                    'Yes, creator can work with anyone anytime',
                    'No, creator cannot promote competing brand during [duration] and after the campaign'
                  ]
                ),
                fieldEntry(
                  'Usage Rights / Paid Ads',
                  creatorDetails.usageRightsPaidAds,
                  false,
                  USAGE_RIGHTS_OPTIONS
                ),
                fieldEntry(
                  'Video Modification',
                  creatorDetails.videoModificationOption === 'unlimited'
                    ? 'Unlimited'
                    : `Maximum ${creatorDetails.videoModificationCount} edits`,
                  false,
                  ['Maximum [1-100] edits', 'Unlimited']
                ),
                fieldEntry(
                  'Breach of Contract and Penalties',
                  creatorDetails.breachPenalty,
                  false,
                  BREACH_PENALTY_OPTIONS
                ),
                fieldEntry(
                  'Legal Problems or Copyright Problem — Who is Responsible?',
                  creatorDetails.legalCopyrightResponsibility,
                  false,
                  LEGAL_COPYRIGHT_OPTIONS
                ),
                fieldEntry('Late Payment Fees', creatorDetails.latePayment.hasLateFee, false, ['Yes', 'No']),
                ...(creatorDetails.latePayment.hasLateFee === 'Yes'
                  ? [
                      fieldEntry(
                        'Grace Period',
                        `${creatorDetails.latePayment.lateFeeGraceNumber} ${creatorDetails.latePayment.lateFeeGraceUnit}`,
                        false
                      ),
                      fieldEntry(
                        'Late Fee Charge',
                        creatorDetails.latePayment.lateFeeType === 'Fixed'
                          ? `Fixed: ₹${creatorDetails.latePayment.lateFeeFixedAmount}`
                          : `Percentage: ${creatorDetails.latePayment.lateFeePercentValue}% ${creatorDetails.latePayment.lateFeePercentPeriod}`,
                        false
                      )
                    ]
                  : []),
                fieldEntry('Agreement Validity', formatAgreementValidity(agreementValidity), false, AGREEMENT_VALIDITY_OPTIONS_LABELS),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                fieldEntry(
                  'Custom Terms Added',
                  customTerms.length > 0
                    ? customTerms.map((t, i) => `${i + 1}. ${t.title || 'Untitled'}: ${t.description}`).join(' | ')
                    : '',
                  true
                )
              ]
            : isFreelancerForm
            ? [
                fieldEntry(
                  'Work Type',
                  freelancerDetails.workKind === 'Other Work'
                    ? `Other Work: ${freelancerDetails.workKindCustom}`
                    : freelancerDetails.workKind,
                  false,
                  FREELANCER_WORK_KINDS
                ),
                fieldEntry('What Work Will You Do', freelancerDetails.workTaskText, false),
                fieldEntry('Description', freelancerDetails.workDescription, true),
                fieldEntry('Finish & Delivery Time', `${freelancerDetails.finishNumber} ${freelancerDetails.finishUnit}`, false),
                fieldEntry('Extra Changes', freelancerDetails.extraChanges, false, FREELANCER_EXTRA_CHANGES_OPTIONS),
                fieldEntry('Total Agreed Fee (₹)', freelancerDetails.paymentAmount ? `₹${freelancerDetails.paymentAmount}` : '', true),
                fieldEntry('Payment Method', freelancerDetails.paymentHow, false, FREELANCER_PAYMENT_HOW_OPTIONS),
                fieldEntry(
                  'When Payment Comes',
                  freelancerDetails.paymentWhenType === 'before_start'
                    ? 'Before starting / at the start.'
                    : freelancerDetails.paymentWhenType === 'on_delivery'
                    ? 'When work is delivered.'
                    : `Within ${freelancerDetails.paymentWhenNumber} ${freelancerDetails.paymentWhenUnit} of getting the bill.`,
                  false
                ),
                fieldEntry('Taxes / GST', freelancerDetails.taxesOption, false, FREELANCER_TAXES_OPTIONS),
                fieldEntry('Late Payment Fees', freelancerDetails.hasLateFee, false, ['Yes', 'No']),
                ...(freelancerDetails.hasLateFee === 'Yes'
                  ? [
                      fieldEntry('Grace Period', `${freelancerDetails.lateFeeGraceNumber} ${freelancerDetails.lateFeeGraceUnit}`, false),
                      fieldEntry(
                        'Late Fee Charge',
                        freelancerDetails.lateFeeType === 'Fixed'
                          ? `Fixed: ₹${freelancerDetails.lateFeeFixedAmount}`
                          : `Percentage: ${freelancerDetails.lateFeePercentValue}% ${freelancerDetails.lateFeePercentPeriod}`,
                        false
                      )
                    ]
                  : []),
                fieldEntry('Who Owns the Work', freelancerDetails.workOwnership, false, FREELANCER_OWNERSHIP_OPTIONS),
                fieldEntry(
                  'Canceling Notice Period',
                  freelancerDetails.cancelNoticeType === 'stop_immediately'
                    ? 'Stop right away.'
                    : freelancerDetails.cancelNoticeType === 'cannot_stop'
                    ? 'Cannot stop early.'
                    : `${freelancerDetails.cancelNoticeNumber} ${freelancerDetails.cancelNoticeUnit} notice.`,
                  false
                ),
                fieldEntry('Early Stop Money Rule', freelancerDetails.cancelMoneyRule, false, FREELANCER_CANCEL_MONEY_OPTIONS),
                fieldEntry('Keep Things Private', freelancerDetails.keepPrivate, false, FREELANCER_CONFIDENTIALITY_OPTIONS),
                fieldEntry('Tools and Materials', freelancerDetails.toolsAndMaterials, false, FREELANCER_TOOLS_OPTIONS),
                fieldEntry('Extra Cost or Expenses', freelancerDetails.extraCostExpenses, false, FREELANCER_EXTRA_COST_OPTIONS),
                fieldEntry('Work Completion Confirmation', freelancerDetails.workDoneConfirmation, false, FREELANCER_DONE_CONFIRMATION_OPTIONS),
                fieldEntry('Agreement Validity', formatAgreementValidity(freelancerDetails.agreementValidity), false, AGREEMENT_VALIDITY_OPTIONS_LABELS),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                fieldEntry('Has Own Rules?', freelancerDetails.hasOwnRules, false, ['Yes', 'No']),
                fieldEntry(
                  'Your Own Rules List',
                  freelancerDetails.hasOwnRules === 'Yes'
                    ? getEffectiveOwnRules(freelancerDetails).map((r, i) => `${i + 1}. ${r}`).join(' | ')
                    : 'None',
                  freelancerDetails.hasOwnRules !== 'Yes'
                )
              ]
            : isNdaForm
            ? [
                fieldEntry('Who Shares Secret Information?', ndaDetails.whoSharesSecret, false, NDA_WHO_SHARES_OPTIONS),
                fieldEntry(
                  'What is Secret (Categories)',
                  ndaDetails.secretCategories.join(', ') +
                    (ndaDetails.secretCategories.includes('Other Secret Information') && ndaDetails.secretOtherDetail
                      ? ` (${ndaDetails.secretOtherDetail})`
                      : ''),
                  false,
                  NDA_WHAT_IS_SECRET_OPTIONS
                ),
                fieldEntry('Secret Topic', ndaDetails.secretTopicTitle, false),
                fieldEntry('Secret Project Description', ndaDetails.secretProjectDescription, false),
                fieldEntry(
                  'Why Secret Information is Shared',
                  ndaDetails.sharePurposeType === 'Other reason'
                    ? `Other reason: ${ndaDetails.sharePurposeOther}`
                    : ndaDetails.sharePurposeType,
                  false,
                  NDA_WHY_SHARED_OPTIONS
                ),
                fieldEntry('Purpose Details', ndaDetails.sharePurposeDetails, false),
                fieldEntry(
                  'How Secret Information Must Be Handled',
                  ndaDetails.handlingRules.join(' | '),
                  false,
                  NDA_HANDLING_RULES_OPTIONS
                ),
                fieldEntry('Extra Care Rules', ndaDetails.handlingExtraRules, true),
                fieldEntry('Share with Team or Staff', ndaDetails.shareWithTeam, false, NDA_SHARE_WITH_TEAM_OPTIONS),
                fieldEntry(
                  'What is Not Secret?',
                  ndaDetails.notSecretExclusions.join(' | '),
                  false,
                  NDA_NOT_SECRET_OPTIONS
                ),
                fieldEntry('How long to hide secret information', formatNdaSecretDuration(ndaDetails), false),
                fieldEntry(
                  'Return or delete secret files',
                  ndaDetails.returnOrDeleteFiles === 'Custom'
                    ? `Custom: ${ndaDetails.returnOrDeleteCustom}`
                    : ndaDetails.returnOrDeleteFiles,
                  false,
                  NDA_RETURN_DELETE_OPTIONS
                ),
                fieldEntry(
                  'If NDA breaks',
                  ndaDetails.breachConsequence === 'Pay a fixed penalty amount'
                    ? `${ndaDetails.breachConsequence} (Fixed Penalty: ₹${ndaDetails.breachFixedPenaltyAmount})`
                    : ndaDetails.breachConsequence,
                  false,
                  NDA_BREACH_OPTIONS
                ),
                fieldEntry('Official notice and proof', ndaDetails.officialNoticeMethod, false, NDA_NOTICE_OPTIONS),
                fieldEntry(
                  'Specific Notice Address',
                  ndaDetails.specificNoticeAddress,
                  ndaDetails.officialNoticeMethod !== 'Specific email or address for notice'
                ),
                fieldEntry(
                  'Only written terms and changes',
                  ndaDetails.writtenTermsRules.join(' | '),
                  false,
                  NDA_WRITTEN_TERMS_OPTIONS
                ),
                fieldEntry('Agreement Validity', formatAgreementValidity(ndaDetails.agreementValidity), false, AGREEMENT_VALIDITY_OPTIONS_LABELS),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                fieldEntry('Has Own Rules?', ndaDetails.hasOwnRules, false, ['Yes', 'No']),
                fieldEntry(
                  'Your Extra Rules List',
                  ndaDetails.hasOwnRules === 'Yes'
                    ? getEffectiveNdaOwnRules(ndaDetails).map((r, i) => `${i + 1}. ${r}`).join(' | ')
                    : 'None',
                  ndaDetails.hasOwnRules !== 'Yes'
                )
              ]
            : isVideoAudioForm
            ? [
                fieldEntry(
                  'What video or audio is included?',
                  videoAudioDetails.mediaTypes.join(', '),
                  false,
                  VIDEO_AUDIO_MEDIA_TYPES
                ),
                fieldEntry('Recording Details (Date, Place, Topic/Title)', videoAudioDetails.mediaDetails, false),
                fieldEntry(
                  'How it can be used?',
                  videoAudioDetails.usageTypes.join(', ') +
                    (videoAudioDetails.usageTypes.includes('Other uses') && videoAudioDetails.usageCustom
                      ? ` (${videoAudioDetails.usageCustom})`
                      : ''),
                  false,
                  VIDEO_AUDIO_USAGE_TYPES
                ),
                fieldEntry(
                  'Where it can be used',
                  videoAudioDetails.territoryType === 'Specific country or region'
                    ? `Specific country or region: ${videoAudioDetails.territoryCustom}`
                    : videoAudioDetails.territoryType,
                  false,
                  VIDEO_AUDIO_TERRITORY_OPTIONS
                ),
                fieldEntry('How long it can be used', formatVideoAudioDuration(videoAudioDetails), false),
                fieldEntry(
                  'Payment or free release',
                  videoAudioDetails.releasePaymentType === 'paid'
                    ? `Paid release — ₹${videoAudioDetails.paymentAmount}`
                    : 'Free release (no payment)',
                  false,
                  ['Paid release', 'Free release (no payment)']
                ),
                fieldEntry(
                  'When payment will be made',
                  videoAudioDetails.paymentWhen,
                  videoAudioDetails.releasePaymentType !== 'paid',
                  VIDEO_AUDIO_WHEN_PAID_OPTIONS
                ),
                fieldEntry(
                  'How payment will be counted as paid',
                  videoAudioDetails.paymentCountedHow,
                  videoAudioDetails.releasePaymentType !== 'paid',
                  VIDEO_AUDIO_HOW_COUNTED_OPTIONS
                ),
                fieldEntry('Editing and changes', videoAudioDetails.editingAllowed, false, VIDEO_AUDIO_EDITING_OPTIONS),
                fieldEntry(
                  'Showing your name or identity',
                  videoAudioDetails.identityDisplay === 'Other'
                    ? `Other: ${videoAudioDetails.identityCustom}`
                    : videoAudioDetails.identityDisplay,
                  false,
                  VIDEO_AUDIO_IDENTITY_OPTIONS
                ),
                fieldEntry(
                  'No claim or objection confirmation',
                  videoAudioDetails.rightsConfirmChecks.join(' | '),
                  false,
                  VIDEO_AUDIO_RIGHTS_CONFIRM_OPTIONS
                ),
                fieldEntry(
                  'Official notice method',
                  videoAudioDetails.officialNoticeMethod,
                  false,
                  VIDEO_AUDIO_NOTICE_OPTIONS
                ),
                fieldEntry(
                  'Written rules confirmation',
                  videoAudioDetails.writtenRulesChecks.join(' | '),
                  false,
                  VIDEO_AUDIO_WRITTEN_RULES_OPTIONS
                ),
                fieldEntry('Agreement Validity', formatAgreementValidity(videoAudioDetails.agreementValidity), false, AGREEMENT_VALIDITY_OPTIONS_LABELS),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                fieldEntry('Has Own Rules?', videoAudioDetails.hasOwnRules, false, ['Yes', 'No']),
                fieldEntry(
                  'Your Extra Rules List',
                  videoAudioDetails.hasOwnRules === 'Yes'
                    ? getEffectiveVideoAudioOwnRules(videoAudioDetails).map((r, i) => `${i + 1}. ${r}`).join(' | ')
                    : 'None',
                  videoAudioDetails.hasOwnRules !== 'Yes'
                )
              ]
            : isProprietorshipForm
            ? [
                fieldEntry('Deliverables & Scope of Work', proprietorshipDetails.declarationFacts, false),
                fieldEntry('Business / Proprietorship Name', proprietorshipDetails.businessName, true),
                fieldEntry(
                  'Financial Condition & Fees',
                  formatProprietorshipFinancialSummary(proprietorshipDetails),
                  false
                ),
                fieldEntry(
                  'Territory',
                  proprietorshipDetails.territory === 'Specific State / City'
                    ? `Specific State / City: ${proprietorshipDetails.territorySpecific}`
                    : proprietorshipDetails.territory,
                  false,
                  PROPRIETORSHIP_TERRITORY_OPTIONS
                ),
                fieldEntry(
                  'Applicable Platform',
                  proprietorshipDetails.applicablePlatform === 'Specific website, app, or online'
                    ? `Specific website, app, or online: ${proprietorshipDetails.platformWebsiteOrApp}`
                    : proprietorshipDetails.applicablePlatform === 'Other platform or medium'
                    ? `Other platform or medium: ${proprietorshipDetails.platformOtherDetail}`
                    : proprietorshipDetails.applicablePlatform,
                  false,
                  PROPRIETORSHIP_PLATFORM_OPTIONS
                ),
                fieldEntry(
                  'Cancel and Notice Period',
                  formatProprietorshipCancelNotice(proprietorshipDetails),
                  false
                ),
                fieldEntry(
                  'Official Notice Method',
                  proprietorshipDetails.officialNoticeMethod,
                  false,
                  PROPRIETORSHIP_NOTICE_METHOD_OPTIONS
                ),
                fieldEntry(
                  'Only Written Rules & Changes',
                  proprietorshipDetails.writtenRulesChecks.join(' | '),
                  false,
                  PROPRIETORSHIP_WRITTEN_RULES_OPTIONS
                ),
                checkboxEntry(
                  PROPRIETORSHIP_TRUTH_CONFIRM_LABEL,
                  proprietorshipDetails.truthConfirmed,
                  false
                ),
                checkboxEntry(
                  PROPRIETORSHIP_RESPONSIBILITY_LABEL,
                  proprietorshipDetails.responsibilityAccepted,
                  false
                ),
                fieldEntry(
                  'Extra Note',
                  proprietorshipDetails.hasExtraNote ? proprietorshipDetails.extraNoteText : '',
                  true
                ),
                fieldEntry(
                  'Declaration Validity',
                  formatAgreementValidity(proprietorshipDetails.declarationValidity),
                  false,
                  AGREEMENT_VALIDITY_OPTIONS_LABELS
                ),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                checkboxEntry(
                  `Sole Ownership / No Partners (${PROPRIETORSHIP_SOLE_OWNERSHIP_LABEL})`,
                  proprietorshipDetails.soleOwnershipDeclared,
                  false
                )
              ]
            : isFounderForm
            ? (() => {
                const founderBusinessMeta = getFounderBusinessTypeMetadata(
                  founderDetails.businessType
                );
                return [
                fieldEntry(
                  'Business Type & Stamp Duty',
                  founderDetails.businessType,
                  false,
                  [...FOUNDER_BUSINESS_TYPE_OPTIONS]
                ),
                fieldEntry(
                  'business_structure',
                  founderBusinessMeta.business_structure,
                  false
                ),
                fieldEntry(
                  'applicable_stamp_duty_up',
                  founderBusinessMeta.applicable_stamp_duty_up,
                  false
                ),
                fieldEntry(
                  'agreement_nature',
                  founderBusinessMeta.agreement_nature,
                  false
                ),
                fieldEntry(
                  'Name & Registered Status',
                  founderDetails.nameRegisteredStatus,
                  false,
                  [...FOUNDER_NAME_STATUS_OPTIONS]
                ),
                ...(founderDetails.nameRegisteredStatus !==
                'Not finalized yet — will decide the name later'
                  ? [
                      fieldEntry(
                        'Business / Project Name',
                        founderDetails.businessProjectName,
                        false
                      )
                    ]
                  : []),
                fieldEntry('Business / Project Details', founderDetails.businessProjectDetails, false),
                fieldEntry('Work / Product / Category', formatFounderWorkCategory(founderDetails), false),
                fieldEntry(
                  'Where to Sell / Provide Service',
                  formatFounderSellingTerritory(founderDetails),
                  false,
                  [...FOUNDER_SELLING_TERRITORY_OPTIONS]
                ),
                fieldEntry('Ownership & Share Split', formatFounderSplitSummary(founderDetails), false),
                fieldEntry('Founder Role', founderDetails.founderRoleDetails, false),
                fieldEntry('Co-Founder Role', founderDetails.coFounderRoleDetails, false),
                fieldEntry(
                  'Money, Investment & Expenses Mode',
                  founderDetails.moneyContributionMode,
                  false,
                  FOUNDER_MONEY_MODES
                ),
                ...(founderDetails.moneyContributionMode === 'Both put in agreed money or share'
                  ? [
                      fieldEntry('Founder Money / Share (₹)', founderDetails.founderMoneyAmount, false),
                      fieldEntry('Co-Founder Money / Share (₹)', founderDetails.coFounderMoneyAmount, false),
                      fieldEntry('How Money Will Be Counted', founderDetails.moneyCountedMethods.join(', '), false),
                      fieldEntry('Added Money Treated As', formatFounderMoneyTreatment(founderDetails), false)
                    ]
                  : founderDetails.moneyContributionMode === 'One puts money, other puts work / time'
                  ? [
                      fieldEntry(
                        'Who Puts Money',
                        founderDetails.whoPutsMoney,
                        false,
                        [...FOUNDER_WHO_PUTS_MONEY_OPTIONS]
                      ),
                      fieldEntry('Amount (₹) & Work / Time Details', founderDetails.oneMoneyOtherWorkDetails, false),
                      fieldEntry('Added Money Treated As', formatFounderMoneyTreatment(founderDetails), false)
                    ]
                  : [fieldEntry('Expense Share / Investment Condition', founderDetails.expenseShareCondition, false)]),
                fieldEntry(
                  'Leaving or Exit Rule',
                  formatFounderExitRuleSummary(founderDetails),
                  false
                ),
                fieldEntry(
                  'Removing a Founder for No Work or Breach',
                  founderDetails.founderRemovalRule,
                  false,
                  FOUNDER_REMOVAL_OPTIONS
                ),
                fieldEntry(
                  'Time Commitment & Competing Work',
                  founderDetails.timeCommitmentRule,
                  false,
                  FOUNDER_TIME_COMMITMENT_OPTIONS
                ),
                fieldEntry(
                  'Big Decisions & Spending Approval',
                  founderDetails.bigDecisionRulesSelected.join(' | '),
                  false,
                  FOUNDER_BIG_DECISION_OPTIONS
                ),
                fieldEntry(
                  'Amount / Decision Limit',
                  founderDetails.spendingLimitDecisionDetails,
                  true
                ),
                checkboxEntry(
                  FOUNDER_CONFIDENTIALITY_KEEP_PRIVATE_LABEL,
                  founderDetails.confidentialityKeepPrivate,
                  false
                ),
                checkboxEntry(
                  FOUNDER_CONFIDENTIALITY_NO_MISUSE_LABEL,
                  founderDetails.confidentialityNoMisuse,
                  false
                ),
                fieldEntry(
                  'Confidentiality Extra Details',
                  founderDetails.hasConfidentialityExtra ? founderDetails.confidentialityExtraDetails : '',
                  true
                ),
                fieldEntry(
                  'Handling Dispute',
                  founderDetails.disputeResolutionMethod,
                  false,
                  FOUNDER_DISPUTE_OPTIONS
                ),
                fieldEntry(
                  'Only Written Rules & Amendments',
                  founderDetails.writtenRulesChecks.join(' | '),
                  false,
                  FOUNDER_WRITTEN_RULES_OPTIONS
                ),
                fieldEntry(
                  'Official Notice Method',
                  founderDetails.officialNoticeMethod,
                  false,
                  FOUNDER_NOTICE_OPTIONS
                ),
                fieldEntry(
                  'Agreement Validity',
                  formatAgreementValidity(founderDetails.agreementValidity),
                  false,
                  AGREEMENT_VALIDITY_OPTIONS_LABELS
                ),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                fieldEntry(
                  'Custom Terms Added',
                  customTerms.length > 0
                    ? customTerms.map((t, i) => `${i + 1}. ${t.title || 'Untitled'}: ${t.description}`).join(' | ')
                    : '',
                  true
                )
              ];
              })()
            : isEquipmentLeaseForm
            ? [
                fieldEntry(
                  'Lease Period (Max 11 Months)',
                  equipmentLeaseDetails.leasePeriod,
                  false,
                  EQUIPMENT_LEASE_PERIOD_OPTIONS
                ),
                fieldEntry('Equipment / Machinery Type', equipmentLeaseDetails.equipmentType, false),
                fieldEntry('Main Work / Function', equipmentLeaseDetails.mainWorkFunction, false),
                fieldEntry('Vehicle / Registration / Serial / Model Number', equipmentLeaseDetails.serialModelNumber, false),
                fieldEntry('Other Identification Marks / Accessories', equipmentLeaseDetails.otherMarksAccessories, true),
                fieldEntry('Number of Units / Quantity', equipmentLeaseDetails.quantityUnits, false),
                fieldEntry(
                  'Condition at Handover',
                  equipmentLeaseDetails.conditionAtHandover === 'Used / Running Condition'
                    ? `Used / Running Condition — ${equipmentLeaseDetails.conditionUsedExplain}`
                    : equipmentLeaseDetails.conditionAtHandover === 'Needs Repair / As Is'
                    ? `Needs Repair / As Is — ${equipmentLeaseDetails.conditionRepairExplain}`
                    : equipmentLeaseDetails.conditionAtHandover,
                  false,
                  EQUIPMENT_CONDITION_OPTIONS
                ),
                fieldEntry('Purpose of Lease / Allowed Work', equipmentLeaseDetails.allowedWorkPurpose, false),
                fieldEntry('Which work is not allowed?', equipmentLeaseDetails.disallowedWork, false),
                fieldEntry('Lease Start Date', equipmentLeaseDetails.leaseStartDate, false),
                fieldEntry('Location / Site Area', equipmentLeaseDetails.locationSiteArea, false),
                fieldEntry('Lease Rent and Payment Terms', formatEquipmentRentSummary(equipmentLeaseDetails), false),
                fieldEntry(
                  'Security Deposit or Advance',
                  equipmentLeaseDetails.securityDepositType === 'none'
                    ? 'No Security Deposit or Advance'
                    : `₹${equipmentLeaseDetails.securityDepositAmount} | Return: ${
                        equipmentLeaseDetails.depositRefundPolicy === 'Custom return condition'
                          ? equipmentLeaseDetails.depositRefundCustom
                          : equipmentLeaseDetails.depositRefundPolicy
                      }`,
                  false
                ),
                fieldEntry(
                  'Maintenance, Repair and Running Cost',
                  equipmentLeaseDetails.maintenanceResponsibility === 'Custom Arrangement'
                    ? `Custom (${equipmentLeaseDetails.maintenanceCustomParty}): ${equipmentLeaseDetails.maintenanceCustomDetail}`
                    : equipmentLeaseDetails.maintenanceResponsibility ===
                        'Owner handles major maintenance/repairs and User handles daily use/running cost' &&
                      equipmentLeaseDetails.maintenanceSpecialCondition.trim()
                    ? `${equipmentLeaseDetails.maintenanceResponsibility} | Special Condition: ${equipmentLeaseDetails.maintenanceSpecialCondition.trim()}`
                    : equipmentLeaseDetails.maintenanceResponsibility,
                  false,
                  EQUIPMENT_MAINTENANCE_OPTIONS
                ),
                fieldEntry(
                  'Damage, Loss or Theft Responsibility',
                  equipmentLeaseDetails.damageResponsibilities.join(' | ') +
                    (equipmentLeaseDetails.hasDamageExtraDetails && equipmentLeaseDetails.damageExtraDetails.trim()
                      ? ` | Extra details: ${equipmentLeaseDetails.damageExtraDetails.trim()}`
                      : ''),
                  false,
                  EQUIPMENT_DAMAGE_OPTIONS
                ),
                fieldEntry(
                  'No Sub-Leasing or Transfer to Others',
                  equipmentLeaseDetails.subLeaseRule === 'Allowed only with written consent of Owner'
                    ? `Allowed only with written consent of Owner (${equipmentLeaseDetails.subLeasePermissionCondition})`
                    : equipmentLeaseDetails.subLeaseRule,
                  false,
                  EQUIPMENT_SUBLEASE_OPTIONS
                ),
                fieldEntry(
                  'Cancellation Notice Period',
                  `${equipmentLeaseDetails.cancelNoticeNumber} ${equipmentLeaseDetails.cancelNoticeUnit}`,
                  false
                ),
                fieldEntry(
                  'Return Condition',
                  equipmentLeaseDetails.returnConditions.join(' | ') +
                    (equipmentLeaseDetails.returnConditionNote.trim()
                      ? ` | Note: ${equipmentLeaseDetails.returnConditionNote.trim()}`
                      : ''),
                  false,
                  EQUIPMENT_RETURN_CONDITION_OPTIONS
                ),
                fieldEntry(
                  'Handling a Dispute',
                  equipmentLeaseDetails.disputeMethod ===
                    'As per courts / rules of the state or city where the agreement is made' &&
                    equipmentLeaseDetails.disputeCityState.trim()
                    ? `${equipmentLeaseDetails.disputeMethod} (${equipmentLeaseDetails.disputeCityState.trim()})`
                    : equipmentLeaseDetails.disputeMethod,
                  false,
                  EQUIPMENT_DISPUTE_OPTIONS
                ),
                fieldEntry(
                  'Only Written Rules',
                  equipmentLeaseDetails.writtenRulesChecks.join(' | '),
                  false,
                  EQUIPMENT_WRITTEN_RULES_OPTIONS
                ),
                fieldEntry(
                  'Official Notice Methods',
                  equipmentLeaseDetails.noticeMethods.join(' | '),
                  false,
                  EQUIPMENT_NOTICE_METHOD_OPTIONS
                ),
                fieldEntry(
                  'Agreement Validity',
                  formatAgreementValidity(equipmentLeaseDetails.agreementValidity),
                  false,
                  AGREEMENT_VALIDITY_OPTIONS_LABELS
                ),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                fieldEntry('Has Own Rules?', equipmentLeaseDetails.hasOwnRules, false, ['Yes', 'No']),
                fieldEntry(
                  'Your Extra Rules List',
                  equipmentLeaseDetails.hasOwnRules === 'Yes'
                    ? getEffectiveEquipmentLeaseOwnRules(equipmentLeaseDetails).map((r, i) => `${i + 1}. ${r}`).join(' | ')
                    : 'None',
                  equipmentLeaseDetails.hasOwnRules !== 'Yes'
                )
              ]
            : isGeneralConsentForm
            ? [
                fieldEntry('What this consent is for (Clear scope of consent)', generalConsentDetails.consentScope, false),
                fieldEntry('What is not included (Limits or excluded things)', generalConsentDetails.excludedLimits, true),
                fieldEntry('Start Date', generalConsentDetails.startDate, false),
                fieldEntry(
                  'Stop or taking back',
                  generalConsentDetails.stopTakingBackChoice ===
                    'Yes, can be stopped or taken back with written notice'
                    ? `Yes (${generalConsentDetails.stopNoticeHowWorks})`
                    : generalConsentDetails.stopTakingBackChoice,
                  false,
                  [...CONSENT_STOP_OPTIONS]
                ),
                fieldEntry('Key Conditions', generalConsentDetails.keyConditions, false),
                fieldEntry(
                  'Record, Data, and Privacy',
                  generalConsentDetails.privacyChoice ===
                    'Yes, specific details, records, or access are involved'
                    ? `Yes (${generalConsentDetails.privacySharedDetails})`
                    : generalConsentDetails.privacyChoice,
                  false,
                  [...CONSENT_PRIVACY_OPTIONS]
                ),
                fieldEntry(
                  'Money or Payment Check',
                  formatGeneralConsentMoneySummary(generalConsentDetails),
                  false,
                  [...CONSENT_MONEY_OPTIONS]
                ),
                fieldEntry(
                  'Agreement Validity',
                  formatAgreementValidity(generalConsentDetails.agreementValidity),
                  false,
                  AGREEMENT_VALIDITY_OPTIONS_LABELS
                ),
                fieldEntry(
                  'Execution City & State',
                  `${generalConsentDetails.executionCity}, ${generalConsentDetails.executionState}`,
                  false
                ),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                checkboxEntry(CONSENT_DECLARATION_CHECKBOXES.freeWill, generalConsentDetails.confirmFreeWill, false),
                checkboxEntry(CONSENT_DECLARATION_CHECKBOXES.lawfulUse, generalConsentDetails.confirmLawfulUse, false),
                checkboxEntry(CONSENT_DECLARATION_CHECKBOXES.breachLiability, generalConsentDetails.confirmBreachLiability, false),
                checkboxEntry(CONSENT_DECLARATION_CHECKBOXES.finalAgree, generalConsentDetails.confirmFinalAgree, false)
              ]
            : isDeclarationLetterForm
            ? [
                fieldEntry(
                  'Type of Declaration',
                  formatDeclarationTypeLabel(declarationLetterDetails),
                  false,
                  [...DECLARATION_TYPE_OPTIONS]
                ),
                fieldEntry(
                  'Full Declaration Detail',
                  declarationLetterDetails.declarationFullDetail,
                  false
                ),
                fieldEntry(
                  'Start Date or Time Period',
                  formatDeclarationPeriodSummary(declarationLetterDetails),
                  false
                ),
                fieldEntry(
                  'Application / Bill / Account / Reference Number',
                  declarationLetterDetails.referenceNumber,
                  true
                ),
                fieldEntry(
                  'Addressed To (Office / Bank / Department / Company / Person)',
                  declarationLetterDetails.addressedTo,
                  false
                ),
                fieldEntry(
                  'Exact Reason / Purpose',
                  declarationLetterDetails.purposeReason,
                  false
                ),
                fieldEntry(
                  'Supporting Proof or Record',
                  declarationLetterDetails.supportingProof,
                  true
                ),
                fieldEntry(
                  'Signing Capacity',
                  declarationLetterDetails.signingCapacity,
                  false,
                  [...DECLARATION_SIGNING_CAPACITY_OPTIONS]
                ),
                fieldEntry(
                  'Notice, Dispute, or Case Check',
                  declarationLetterDetails.disputeCheckChoice ===
                    'Yes, there is a notice, issue, or case'
                    ? `Yes (${declarationLetterDetails.disputeDetails})`
                    : declarationLetterDetails.disputeCheckChoice,
                  false,
                  [...DECLARATION_DISPUTE_CHECK_OPTIONS]
                ),
                fieldEntry(
                  'City & State of Signing',
                  `${declarationLetterDetails.signingCity}, ${declarationLetterDetails.signingState}`,
                  false
                ),
                checkboxEntry(
                  DECLARATION_AUTHORITY_CHECKBOX_TEXT,
                  declarationLetterDetails.confirmDeclarationAuthority,
                  false
                ),
                checkboxEntry(
                  DECLARATION_LETTER_CHECKBOXES.freeWill,
                  declarationLetterDetails.confirmFreeWill,
                  false
                ),
                checkboxEntry(
                  DECLARATION_LETTER_CHECKBOXES.trueFacts,
                  declarationLetterDetails.confirmTrueFacts,
                  false
                ),
                checkboxEntry(
                  DECLARATION_LETTER_CHECKBOXES.updateAndLiability,
                  declarationLetterDetails.confirmUpdateAndLiability,
                  false
                ),
                checkboxEntry(
                  DECLARATION_LETTER_CHECKBOXES.finalAgree,
                  declarationLetterDetails.confirmFinalAgree,
                  false
                )
              ]
            : isOldVehicleDeclarationForm
            ? [
                fieldEntry(
                  'Role of Seller and Buyer',
                  oldVehicleDeclarationDetails.partyRole,
                  false,
                  [...OLD_VEHICLE_ROLE_OPTIONS]
                ),
                fieldEntry(
                  'Vehicle Number / RC No.',
                  oldVehicleDeclarationDetails.vehicleNumber,
                  false
                ),
                fieldEntry(
                  'Chassis Number',
                  oldVehicleDeclarationDetails.chassisNumber,
                  false
                ),
                fieldEntry(
                  'Engine Number',
                  oldVehicleDeclarationDetails.engineNumber,
                  false
                ),
                fieldEntry(
                  'Brand, Model, Year & Color',
                  oldVehicleDeclarationDetails.brandModelYearColor,
                  false
                ),
                fieldEntry(
                  'Agreed Price & Payment Status',
                  oldVehicleDeclarationDetails.agreedPriceAndPaymentStatus,
                  false
                ),
                fieldEntry(
                  'Handover Date, Time & Place',
                  oldVehicleDeclarationDetails.handoverDateTimePlace,
                  false
                ),
                fieldEntry(
                  'Liability & Handover Terms',
                  oldVehicleDeclarationDetails.liabilityAndHandoverTerms,
                  false
                ),
                fieldEntry(
                  'RTO, Papers, Insurance & Loan Details',
                  oldVehicleDeclarationDetails.rtoPapersInsuranceLoanDetails,
                  false
                ),
                fieldEntry(
                  'Vehicle Condition, Dues, and Case Check',
                  oldVehicleDeclarationDetails.conditionChoice ===
                    'Yes, there is a loan, tax due, fault, or case detail'
                    ? `Yes (${oldVehicleDeclarationDetails.conditionIssueDetails})`
                    : oldVehicleDeclarationDetails.conditionChoice,
                  false,
                  [...OLD_VEHICLE_CONDITION_OPTIONS]
                ),
                fieldEntry(
                  'City Where Signed',
                  oldVehicleDeclarationDetails.cityWhereSigned,
                  false
                ),
                fieldEntry(
                  'City / Court Place for Disputes',
                  oldVehicleDeclarationDetails.disputeCourtPlace,
                  false
                ),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                checkboxEntry(
                  OLD_VEHICLE_DECLARATION_CHECKBOXES.handoverLiability,
                  oldVehicleDeclarationDetails.confirmHandoverLiability,
                  false
                ),
                checkboxEntry(
                  OLD_VEHICLE_DECLARATION_CHECKBOXES.rtoAndNoHiding,
                  oldVehicleDeclarationDetails.confirmRtoAndNoHiding,
                  false
                ),
                checkboxEntry(
                  OLD_VEHICLE_DECLARATION_CHECKBOXES.breachLiability,
                  oldVehicleDeclarationDetails.confirmBreachLiability,
                  false
                ),
                checkboxEntry(
                  OLD_VEHICLE_DECLARATION_CHECKBOXES.finalAgree,
                  oldVehicleDeclarationDetails.confirmFinalAgree,
                  false
                )
              ]
            : isUsedElectronicsForm
            ? (() => {
                const remBalance = computeRemainingBalanceAmount(usedElectronicsDetails);
                const isPartial =
                  usedElectronicsDetails.paymentStatus ===
                  'Partial advance paid, balance pending';
                return [
                  fieldEntry(
                    'Gadget Category',
                    getEffectiveGadgetName(usedElectronicsDetails),
                    false,
                    [...USED_ELECTRONICS_GADGET_CATEGORIES]
                  ),
                  fieldEntry(
                    'Brand Name',
                    getEffectiveBrandName(usedElectronicsDetails),
                    false,
                    [...USED_ELECTRONICS_BRANDS]
                  ),
                  fieldEntry(
                    'Model Name & Variant',
                    usedElectronicsDetails.modelNameAndVariant,
                    false
                  ),
                  fieldEntry(
                    'Verified Functional Checkpoints',
                    usedElectronicsDetails.deviceCheckpoints.join(', '),
                    true,
                    getAdaptiveDeviceChecks(usedElectronicsDetails.gadgetCategory)
                  ),
                  fieldEntry(
                    'Serial Number',
                    usedElectronicsDetails.serialNumber,
                    isPhoneOrTabletCategory(usedElectronicsDetails.gadgetCategory)
                  ),
                  fieldEntry(
                    'IMEI Number',
                    usedElectronicsDetails.imeiNumber,
                    !isPhoneOrTabletCategory(usedElectronicsDetails.gadgetCategory)
                  ),
                  ...(isPhoneOrTabletCategory(usedElectronicsDetails.gadgetCategory)
                    ? [
                        fieldEntry(
                          'Secondary IMEI (IMEI 2)',
                          usedElectronicsDetails.secondaryImei,
                          true
                        )
                      ]
                    : []),
                  fieldEntry(
                    'Device Color',
                    getEffectiveDeviceColor(usedElectronicsDetails),
                    false
                  ),
                  fieldEntry(
                    'Physical & Working Condition',
                    usedElectronicsDetails.conditionDefectDetails.trim()
                      ? `${usedElectronicsDetails.physicalCondition} (${usedElectronicsDetails.conditionDefectDetails.trim()})`
                      : usedElectronicsDetails.physicalCondition,
                    false,
                    [...USED_ELECTRONICS_CONDITION_OPTIONS]
                  ),
                  fieldEntry(
                    'Accessories Included',
                    usedElectronicsDetails.accessoriesIncluded.join(', '),
                    false,
                    getAdaptiveAccessories(usedElectronicsDetails.gadgetCategory)
                  ),
                  fieldEntry(
                    'Device Ownership Origin',
                    usedElectronicsDetails.ownershipOrigin,
                    false,
                    [...USED_ELECTRONICS_ORIGIN_OPTIONS]
                  ),
                  fieldEntry(
                    'Original Purchase Invoice Status',
                    usedElectronicsDetails.invoiceStatus,
                    false,
                    [...USED_ELECTRONICS_INVOICE_STATUS_OPTIONS]
                  ),
                  fieldEntry(
                    'Active Loan / EMI / Finance Status',
                    usedElectronicsDetails.loanEmiStatus,
                    false,
                    [...USED_ELECTRONICS_LOAN_STATUS_OPTIONS]
                  ),
                  fieldEntry(
                    'Account & Lock Removal Status',
                    usedElectronicsDetails.accountLockStatus,
                    false,
                    [...USED_ELECTRONICS_ACCOUNT_LOCK_OPTIONS]
                  ),
                  fieldEntry(
                    'Total Sale Amount (INR)',
                    `₹${usedElectronicsDetails.totalSaleAmount}`,
                    false
                  ),
                  fieldEntry(
                    'Payment Status',
                    usedElectronicsDetails.paymentStatus,
                    false,
                    [...USED_ELECTRONICS_PAYMENT_STATUS_OPTIONS]
                  ),
                  ...(isPartial
                    ? [
                        fieldEntry(
                          'Advance Amount Paid (INR)',
                          `₹${usedElectronicsDetails.advanceAmountPaid}`,
                          false
                        ),
                        fieldEntry(
                          'Remaining Balance Due (INR)',
                          remBalance !== null ? `₹${remBalance}` : 'Pending',
                          false
                        ),
                        fieldEntry(
                          'Due Date of Remaining Balance',
                          usedElectronicsDetails.remainingBalanceDueDate,
                          false
                        )
                      ]
                    : []),
                  fieldEntry(
                    'Payment Method',
                    usedElectronicsDetails.paymentMethod,
                    false,
                    [...USED_ELECTRONICS_PAYMENT_METHODS]
                  ),
                  ...(needsTransactionReference(usedElectronicsDetails.paymentMethod)
                    ? [
                        fieldEntry(
                          'Transaction ID / UTR Number',
                          usedElectronicsDetails.transactionOrUtrId,
                          true
                        )
                      ]
                    : []),
                  fieldEntry(
                    'Handover & Agreement Date',
                    usedElectronicsDetails.handoverDate,
                    false
                  ),
                  fieldEntry(
                    'Handover City / Location',
                    usedElectronicsDetails.handoverCity,
                    false
                  ),
                  fieldEntry(
                    'Warranty & Return Policy',
                    formatUsedElectronicsWarrantyText(usedElectronicsDetails),
                    false,
                    [...USED_ELECTRONICS_WARRANTY_OPTIONS]
                  ),
                  checkboxEntry(
                    USED_ELECTRONICS_RESPONSIBILITY_FIXED_LABEL,
                    usedElectronicsDetails.responsibilityAfterHandoverConfirmed,
                    false
                  ),
                  checkboxEntry(
                    `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                    signatoryAuthorized,
                    false
                  ),
                  checkboxEntry(
                    USED_ELECTRONICS_DECLARATION_CHECKBOXES.ownershipNonStolen,
                    usedElectronicsDetails.confirmOwnershipNonStolen,
                    false
                  ),
                  checkboxEntry(
                    USED_ELECTRONICS_DECLARATION_CHECKBOXES.buyerInspection,
                    usedElectronicsDetails.confirmBuyerInspection,
                    false
                  ),
                  checkboxEntry(
                    USED_ELECTRONICS_DECLARATION_CHECKBOXES.dataPrivacyClearance,
                    usedElectronicsDetails.confirmDataPrivacyClearance,
                    false
                  ),
                  checkboxEntry(
                    USED_ELECTRONICS_DECLARATION_CHECKBOXES.platformNeutrality,
                    usedElectronicsDetails.confirmPlatformNeutrality,
                    false
                  )
                ];
              })()
            : isNameChangeForm
            ? [
                fieldEntry('New First Name', nameChangeDetails.newFirstName, false),
                fieldEntry('New Middle Name', nameChangeDetails.newMiddleName, true),
                fieldEntry('New Surname / Last Name', nameChangeDetails.newLastName, true),
                fieldEntry('Adopted Full Name', formatAdoptedFullName(nameChangeDetails), false),
                fieldEntry(
                  'Reason for Name Change',
                  nameChangeDetails.reasonForChange === 'Other Reason' &&
                    nameChangeDetails.reasonOtherDetail.trim()
                    ? `Other Reason: ${nameChangeDetails.reasonOtherDetail.trim()}`
                    : nameChangeDetails.reasonForChange,
                  false,
                  [...NAME_CHANGE_REASON_OPTIONS]
                ),
                fieldEntry('Proof Document Name', nameChangeDetails.proofDocumentName, false),
                fieldEntry('ID / Document Type and Number', nameChangeDetails.existingIdTypeAndNumber, false),
                checkboxEntry(
                  'Supporting Proof — Document Details Selected',
                  nameChangeDetails.showProofDetails,
                  true
                ),
                fieldEntry(
                  'Document Details (Point-by-Point)',
                  nameChangeDetails.showProofDetails ? nameChangeDetails.proofDetails : '',
                  !nameChangeDetails.showProofDetails
                ),
                checkboxEntry(
                  'Supporting Proof — Upload Document Selected',
                  nameChangeDetails.showProofUpload,
                  true
                ),
                fieldEntry(
                  'Uploaded Proof Document',
                  nameChangeDetails.showProofUpload && nameChangeProofFile
                    ? `${nameChangeProofFile.fileName} (${Math.max(1, Math.round(nameChangeProofFile.sizeBytes / 1024))} KB)`
                    : '',
                  !nameChangeDetails.showProofUpload
                ),
                fieldEntry('Where Name Will Be Updated', nameChangeDetails.whereNameWillBeUpdated, true),
                fieldEntry(
                  'Purpose of Affidavit',
                  nameChangeDetails.purposeOfAffidavit ===
                    'Specific Purpose / Gazette / Publication / Other' &&
                    nameChangeDetails.purposeSpecificDetail.trim()
                    ? `${nameChangeDetails.purposeOfAffidavit}: ${nameChangeDetails.purposeSpecificDetail.trim()}`
                    : nameChangeDetails.purposeOfAffidavit,
                  false,
                  [...NAME_CHANGE_PURPOSE_OPTIONS]
                ),
                fieldEntry(
                  'Newspaper or Official Notice',
                  nameChangeDetails.newspaperNoticeChoice,
                  false,
                  [...NAME_CHANGE_NEWSPAPER_OPTIONS]
                ),
                fieldEntry(
                  'Newspaper / Notice Detail',
                  nameChangeDetails.newspaperNoticeChoice ===
                    'Yes, I will publish it in a newspaper or official notice if required.'
                    ? nameChangeDetails.newspaperNoticeDetail
                    : '',
                  true
                ),
                checkboxEntry(
                  NAME_CHANGE_DECLARATION_POINTS.goodFaith,
                  nameChangeDetails.confirmGoodFaithNoFraud,
                  false
                ),
                checkboxEntry(
                  NAME_CHANGE_DECLARATION_POINTS.samePerson,
                  nameChangeDetails.confirmSamePerson,
                  false
                ),
                checkboxEntry(
                  NAME_CHANGE_DECLARATION_POINTS.renounceFormer,
                  nameChangeDetails.confirmRenounceFormerName,
                  false
                ),
                checkboxEntry(
                  NAME_CHANGE_DECLARATION_POINTS.trueAndAgree,
                  nameChangeDetails.confirmTrueAndAgreeTerms,
                  false
                ),
                fieldEntry('Verification Place (State / UT)', nameChangeDetails.verificationState, false),
                fieldEntry('Verification Place (City / Place)', nameChangeDetails.verificationCity, false)
              ]
            : isAddressProofForm
            ? [
                fieldEntry('ID or Document Name (Wrong Address)', addressProofDetails.wrongDocName, false),
                fieldEntry('ID or Document Number (Wrong Address)', addressProofDetails.wrongDocNumber, false),
                fieldEntry('Where Will You Submit This? (Office / Bank / Dept)', addressProofDetails.submitOfficeBankName, true),
                fieldEntry(
                  'Wrong or Old Address Input Mode',
                  addressProofDetails.wrongAddressMode === 'direct_type' ? 'Direct Type Address' : 'Step by Step Address',
                  false,
                  ['Step by Step Address', 'Direct Type Address']
                ),
                fieldEntry('Wrong or Old Address', getEffectiveWrongAddress(addressProofDetails), false),
                fieldEntry(
                  'Correct Address Input Mode',
                  addressProofDetails.correctAddressMode === 'direct_type' ? 'Direct Type Address' : 'Step by Step Address',
                  false,
                  ['Step by Step Address', 'Direct Type Address']
                ),
                fieldEntry('Correct Full Address', getEffectiveCorrectAddress(addressProofDetails), false),
                checkboxEntry(
                  'Proof: ID Card (Aadhaar / Voter ID / Passport / Driving Licence)',
                  addressProofDetails.hasIdCardProof,
                  true
                ),
                ...(addressProofDetails.hasIdCardProof
                  ? [
                      fieldEntry('ID Card Document Name / Details', addressProofDetails.idCardProofDetails, false),
                      fieldEntry('ID Card Document / Identification Number', addressProofDetails.idCardProofNumber, false)
                    ]
                  : []),
                checkboxEntry(
                  'Proof: Bills or Agreements (Electricity / Water / Gas / Rent Agreement / Property Paper)',
                  addressProofDetails.hasBillOrAgreementProof,
                  true
                ),
                ...(addressProofDetails.hasBillOrAgreementProof
                  ? [
                      fieldEntry('Bills or Agreements Proof Details', addressProofDetails.billOrAgreementDetails, true),
                      fieldEntry('Bills or Agreements Document / Account / Consumer Number', addressProofDetails.billOrAgreementNumber, false)
                    ]
                  : []),
                checkboxEntry('Proof: Other Address Proof', addressProofDetails.hasOtherAddressProof, true),
                ...(addressProofDetails.hasOtherAddressProof
                  ? [
                      fieldEntry('Other Proof Name & Details', addressProofDetails.otherAddressProofDetails, false),
                      fieldEntry('Other Proof Document / Identification Number', addressProofDetails.otherAddressProofNumber, false)
                    ]
                  : []),
                fieldEntry(
                  'Reason for Address Change',
                  addressProofDetails.reasonForChange === 'Other Reason' &&
                    addressProofDetails.reasonOtherDetail.trim()
                    ? `Other Reason: ${addressProofDetails.reasonOtherDetail.trim()}`
                    : addressProofDetails.reasonForChange,
                  false,
                  [...ADDRESS_PROOF_REASON_OPTIONS]
                ),
                checkboxEntry(
                  ADDRESS_PROOF_DECLARATION_POINTS.honestUse,
                  addressProofDetails.confirmHonestUse,
                  false
                ),
                checkboxEntry(
                  ADDRESS_PROOF_DECLARATION_POINTS.samePerson,
                  addressProofDetails.confirmSamePerson,
                  false
                ),
                checkboxEntry(
                  ADDRESS_PROOF_DECLARATION_POINTS.trueAndAgree,
                  addressProofDetails.confirmTrueAndAgree,
                  false
                ),
                fieldEntry('Verification Place (State / UT)', addressProofDetails.verificationState, false),
                fieldEntry('Verification Place (City / Place)', addressProofDetails.verificationCity, false)
              ]
            : isDobCorrectionForm
            ? [
                fieldEntry('ID or Document Name (Wrong DOB)', dobCorrectionDetails.wrongDocName, false),
                fieldEntry('ID or Document Number (Wrong DOB)', dobCorrectionDetails.wrongDocNumber, false),
                fieldEntry('Where Will You Submit This? (Office / School / Sport / Bank / Dept)', dobCorrectionDetails.submitOfficeOrDeptName, true),
                fieldEntry('Wrong Date of Birth', dobCorrectionDetails.wrongDob, false),
                fieldEntry('Correct Date of Birth', dobCorrectionDetails.correctDob, false),
                checkboxEntry(
                  'Proof: Birth certificate or municipal record',
                  dobCorrectionDetails.hasBirthCertificateProof,
                  true
                ),
                ...(dobCorrectionDetails.hasBirthCertificateProof
                  ? [
                      fieldEntry('Birth certificate / registration details', dobCorrectionDetails.birthCertificateDetails, false),
                      fieldEntry('Birth certificate specific number', dobCorrectionDetails.birthCertificateNumber, true)
                    ]
                  : []),
                checkboxEntry(
                  'Proof: School certificate / marksheet / passport / or government ID',
                  dobCorrectionDetails.hasSchoolOrGovtIdProof,
                  true
                ),
                ...(dobCorrectionDetails.hasSchoolOrGovtIdProof
                  ? [
                      fieldEntry('School / Govt ID document name', dobCorrectionDetails.schoolOrGovtDocName, false),
                      fieldEntry('School / Govt ID document number', dobCorrectionDetails.schoolOrGovtDocNumber, false)
                    ]
                  : []),
                checkboxEntry('Proof: Other proof', dobCorrectionDetails.hasOtherProof, true),
                ...(dobCorrectionDetails.hasOtherProof
                  ? [
                      fieldEntry('Other proof name', dobCorrectionDetails.otherProofName, false),
                      fieldEntry('Other proof detail', dobCorrectionDetails.otherProofDetail, false)
                    ]
                  : []),
                fieldEntry(
                  'Reason for wrong Date of Birth',
                  dobCorrectionDetails.reasonForWrongDob === 'Other reason' &&
                    dobCorrectionDetails.reasonOtherDetail.trim()
                    ? `Other reason: ${dobCorrectionDetails.reasonOtherDetail.trim()}`
                    : dobCorrectionDetails.reasonForWrongDob,
                  false,
                  [...DOB_CORRECTION_REASON_OPTIONS]
                ),
                fieldEntry(
                  'Purpose of Date of Birth change',
                  dobCorrectionDetails.purposes
                    .map((p) =>
                      p === 'Other reason' && dobCorrectionDetails.purposeOtherDetail.trim()
                        ? `Other reason: ${dobCorrectionDetails.purposeOtherDetail.trim()}`
                        : p
                    )
                    .join(' | '),
                  false,
                  [...DOB_CORRECTION_PURPOSE_OPTIONS]
                ),
                fieldEntry(
                  'Important Note / Details (Authority Request)',
                  dobCorrectionDetails.importantAuthorityNote,
                  true
                ),
                checkboxEntry(
                  DOB_CORRECTION_DECLARATION_POINTS.samePersonAndNoCheat,
                  dobCorrectionDetails.confirmSamePersonAndNoCheat,
                  false
                ),
                checkboxEntry(
                  DOB_CORRECTION_DECLARATION_POINTS.noHiddenDispute,
                  dobCorrectionDetails.confirmNoHiddenDispute,
                  false
                ),
                checkboxEntry(
                  DOB_CORRECTION_DECLARATION_POINTS.giveUpWrongDob,
                  dobCorrectionDetails.confirmGiveUpWrongDob,
                  false
                ),
                checkboxEntry(
                  DOB_CORRECTION_DECLARATION_POINTS.trueAndAgree,
                  dobCorrectionDetails.confirmTrueAndAgree,
                  false
                ),
                fieldEntry('Verification City (State / UT)', dobCorrectionDetails.verificationState, false),
                fieldEntry('Verification City (City / Place)', dobCorrectionDetails.verificationCity, false)
              ]
            : isLossOfDocumentForm
            ? [
                fieldEntry('Lost Document Name', lossOfDocumentDetails.lostDocumentName, false),
                fieldEntry('Lost Document Number', lossOfDocumentDetails.lostDocumentNumber, false),
                fieldEntry('Lost Document Details', lossOfDocumentDetails.lostDocumentDetails, false),
                fieldEntry('Date of Loss', lossOfDocumentDetails.dateOfLoss, false),
                fieldEntry('Lost Document Place', lossOfDocumentDetails.lostPlace, false),
                fieldEntry('How the Document Was Lost', lossOfDocumentDetails.howLostDescription, false),
                fieldEntry(
                  'Search and Police Report Status',
                  lossOfDocumentDetails.searchAndPoliceStatus,
                  false,
                  [...LOSS_POLICE_REPORT_OPTIONS]
                ),
                fieldEntry(
                  'Police Station / NCR / Lost Report Reference',
                  lossOfDocumentDetails.policeReportReference,
                  true
                ),
                fieldEntry('Search Reason or Note', lossOfDocumentDetails.searchReasonOrNote, true),
                fieldEntry(
                  'Purpose of Affidavit',
                  lossOfDocumentDetails.purposes.join(' | '),
                  false,
                  [...LOSS_PURPOSE_OPTIONS]
                ),
                fieldEntry(
                  'Office, Bank, School, or Department Name',
                  lossOfDocumentDetails.officeBankSchoolDeptName,
                  false
                ),
                fieldEntry('Exact Purpose', lossOfDocumentDetails.exactPurposeText, false),
                fieldEntry('Verification City (State / UT)', lossOfDocumentDetails.verificationState, false),
                fieldEntry('Verification City (City / Place)', lossOfDocumentDetails.verificationCity, false),
                checkboxEntry(
                  LOSS_DECLARATION_POINTS.notSecurityOrHeld,
                  lossOfDocumentDetails.confirmNotSecurityOrHeld,
                  false
                ),
                checkboxEntry(
                  LOSS_DECLARATION_POINTS.ifFoundLater,
                  lossOfDocumentDetails.confirmIfFoundLater,
                  false
                ),
                checkboxEntry(
                  LOSS_DECLARATION_POINTS.honestIntent,
                  lossOfDocumentDetails.confirmHonestIntent,
                  false
                ),
                checkboxEntry(
                  LOSS_DECLARATION_POINTS.trueAndAgree,
                  lossOfDocumentDetails.confirmTrueAndAgree,
                  false
                )
              ]
            : isAntiRaggingForm
            ? [
                fieldEntry('College / University / Institute Name', antiRaggingDetails.collegeUniversityName, false),
                fieldEntry('Course Name', antiRaggingDetails.courseName, false),
                fieldEntry('Class / Year', antiRaggingDetails.classOrYear, false),
                fieldEntry('Session', antiRaggingDetails.session, false),
                fieldEntry('Roll Number', antiRaggingDetails.rollNumber, true),
                fieldEntry('Admission / Application No.', antiRaggingDetails.admissionOrApplicationNumber, true),
                fieldEntry('Admission Date', antiRaggingDetails.admissionDate, true),
                fieldEntry(
                  'Hostel and Stay Details',
                  antiRaggingDetails.stayType,
                  false,
                  [...ANTI_RAGGING_STAY_OPTIONS]
                ),
                ...(antiRaggingDetails.stayType === ANTI_RAGGING_STAY_OPTIONS[1]
                  ? [
                      fieldEntry('Hostel Name', antiRaggingDetails.hostelName, true),
                      fieldEntry('Room Details / Room No.', antiRaggingDetails.hostelRoomDetails, true)
                    ]
                  : antiRaggingDetails.stayType === ANTI_RAGGING_STAY_OPTIONS[2]
                  ? [
                      fieldEntry('Stay Address', antiRaggingDetails.pgStayAddress, true),
                      fieldEntry('Area / Locality', antiRaggingDetails.pgStayArea, true)
                    ]
                  : []),
                fieldEntry(
                  'Past Conduct and Case Check',
                  antiRaggingDetails.pastConductStatus,
                  false,
                  [...ANTI_RAGGING_PAST_CONDUCT_OPTIONS]
                ),
                fieldEntry(
                  'Past Conduct / Case Full Details',
                  antiRaggingDetails.pastConductStatus === ANTI_RAGGING_PAST_CONDUCT_OPTIONS[1]
                    ? antiRaggingDetails.pastConductDetails
                    : '',
                  antiRaggingDetails.pastConductStatus !== ANTI_RAGGING_PAST_CONDUCT_OPTIONS[1]
                ),
                fieldEntry('Verification City (State / UT)', antiRaggingDetails.verificationState, false),
                fieldEntry('Verification City (City / Place)', antiRaggingDetails.verificationCity, false),
                checkboxEntry(ANTI_RAGGING_DECLARATION_POINTS.noRaggingPromise, antiRaggingDetails.confirmNoRaggingPromise, false),
                checkboxEntry(ANTI_RAGGING_DECLARATION_POINTS.knowRulesAndPunishment, antiRaggingDetails.confirmKnowRulesAndPunishment, false),
                checkboxEntry(ANTI_RAGGING_DECLARATION_POINTS.agreeStrictAction, antiRaggingDetails.confirmAgreeStrictAction, false),
                checkboxEntry(ANTI_RAGGING_DECLARATION_POINTS.followAndReport, antiRaggingDetails.confirmFollowAndReport, false),
                checkboxEntry(ANTI_RAGGING_DECLARATION_POINTS.trueAndAgree, antiRaggingDetails.confirmTrueAndAgree, false)
              ]
            : isGapYearForm
            ? [
                fieldEntry('Gap Start Date / Period', gapYearDetails.gapStartDate, false),
                fieldEntry('Gap End Date / Period', gapYearDetails.gapEndDate, false),
                fieldEntry('Last Course / Class / Job & School / College / Company / End Year', gapYearDetails.lastEducationOrWork, false),
                fieldEntry('Last Education / Work Place', gapYearDetails.lastEducationOrWorkPlace, false),
                fieldEntry(
                  'Reason for Gap',
                  gapYearDetails.reasonForGap === GAP_YEAR_REASON_OPTIONS[3]
                    ? `${gapYearDetails.reasonForGap}: ${gapYearDetails.reasonClearDetail}`
                    : gapYearDetails.reasonForGap,
                  false,
                  [...GAP_YEAR_REASON_OPTIONS]
                ),
                fieldEntry('What You Did During Gap', gapYearDetails.activitiesDuringGap, false),
                checkboxEntry('Any Proof or Document Available', gapYearDetails.hasProofAvailable, true),
                ...(gapYearDetails.hasProofAvailable
                  ? [
                      fieldEntry('Document / Proof Name', gapYearDetails.proofDocumentName, false),
                      fieldEntry('Proof Full Explanation', gapYearDetails.proofFullExplanation, false)
                    ]
                  : []),
                fieldEntry('College, Company, and Purpose', gapYearDetails.collegeJobAndPurpose, false),
                fieldEntry(
                  'Any Ban or Past Case Check',
                  gapYearDetails.pastCaseOrBanStatus,
                  false,
                  [...GAP_YEAR_PAST_CASE_OPTIONS]
                ),
                fieldEntry(
                  'Past Case / Ban Full Details',
                  gapYearDetails.pastCaseOrBanStatus === GAP_YEAR_PAST_CASE_OPTIONS[1]
                    ? gapYearDetails.pastCaseOrBanDetails
                    : '',
                  gapYearDetails.pastCaseOrBanStatus !== GAP_YEAR_PAST_CASE_OPTIONS[1]
                ),
                fieldEntry('Verification City (State / UT)', gapYearDetails.verificationState, false),
                fieldEntry('Verification City (City / Place)', gapYearDetails.verificationCity, false),
                checkboxEntry(GAP_YEAR_DECLARATION_POINTS.noConflictingCourse, gapYearDetails.confirmNoConflictingCourse, false),
                checkboxEntry(GAP_YEAR_DECLARATION_POINTS.genuineGapNoCheat, gapYearDetails.confirmGenuineGapNoCheat, false),
                checkboxEntry(GAP_YEAR_DECLARATION_POINTS.noHiddenFactConsequences, gapYearDetails.confirmNoHiddenFactConsequences, false),
                checkboxEntry(GAP_YEAR_DECLARATION_POINTS.trueAndAgree, gapYearDetails.confirmTrueAndAgree, false)
              ]
            : isIncomeForm
            ? [
                fieldEntry('Income Year / Period Mode', incomeDetails.periodMode, false),
                fieldEntry('Income Year / Time Period', formatIncomePeriodSummary(incomeDetails), false),
                checkboxEntry('Source: Job or Salary', incomeDetails.hasJobSalary, true),
                ...(incomeDetails.hasJobSalary
                  ? [fieldEntry('Employer / Company Name or Details', incomeDetails.jobSalaryDetails, false)]
                  : []),
                checkboxEntry('Source: Business / Shop / Firm / Work or Freelance', incomeDetails.hasBusinessWork, true),
                ...(incomeDetails.hasBusinessWork
                  ? [fieldEntry('Business / Firm / Work Name or Details', incomeDetails.businessWorkDetails, false)]
                  : []),
                checkboxEntry('Source: Rent / Property / Bank Interest or Investments', incomeDetails.hasRentInvestments, true),
                ...(incomeDetails.hasRentInvestments
                  ? [fieldEntry('Rent / Property / Investment Source Details', incomeDetails.rentInvestmentsDetails, false)]
                  : []),
                checkboxEntry('Source: Other Incomes / No Regular Income', incomeDetails.hasOtherIncome, true),
                ...(incomeDetails.hasOtherIncome
                  ? [fieldEntry('Other Incomes Full Details', incomeDetails.otherIncomeDetails, false)]
                  : []),
                fieldEntry('Total Income (₹)', `₹${incomeDetails.totalIncomeRupees}`, false),
                fieldEntry('Income Basis', formatIncomeBasisSummary(incomeDetails), false, [...INCOME_BASIS_OPTIONS]),
                fieldEntry('Income Proof Details', incomeDetails.incomeProofDetails, false),
                fieldEntry('Tax Return / ITR Status', incomeDetails.taxReturnStatus, false, [...INCOME_TAX_STATUS_OPTIONS]),
                ...(incomeDetails.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[0]
                  ? [fieldEntry('ITR / Acknowledgment / Tax Details', incomeDetails.itrOrTaxDetails, false)]
                  : incomeDetails.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[1]
                  ? [fieldEntry('Reason for No Tax Return Filed', incomeDetails.noTaxReturnReason, false)]
                  : []),
                fieldEntry('Purpose and Department (Office / Court / Bank)', incomeDetails.purposeAndDepartment, false),
                fieldEntry('Family or Household Income Scope', incomeDetails.familyIncomeMode, false, [...INCOME_FAMILY_MODE_OPTIONS]),
                ...(incomeDetails.familyIncomeMode === INCOME_FAMILY_MODE_OPTIONS[1]
                  ? [fieldEntry('Family Member Details and Income', incomeDetails.familyIncomeDetails, false)]
                  : []),
                fieldEntry('Dependents / Family Note', incomeDetails.dependentsFamilyNote, true),
                fieldEntry('Tax Notice / Dispute Status', incomeDetails.taxNoticeDisputeStatus, false, [...INCOME_DISPUTE_OPTIONS]),
                ...(incomeDetails.taxNoticeDisputeStatus === INCOME_DISPUTE_OPTIONS[1]
                  ? [fieldEntry('Tax Notice / Dispute Full Details', incomeDetails.taxNoticeDisputeDetails, false)]
                  : []),
                fieldEntry('Verification City (State / UT)', incomeDetails.verificationState, false),
                fieldEntry('Verification City (City / Place)', incomeDetails.verificationCity, false),
                checkboxEntry(INCOME_DECLARATION_POINTS.trueAndAllSources, incomeDetails.confirmTrueAndAllSources, false),
                checkboxEntry(INCOME_DECLARATION_POINTS.noFraudPurpose, incomeDetails.confirmNoFraudPurpose, false),
                checkboxEntry(INCOME_DECLARATION_POINTS.acceptLegalActionIfFalse, incomeDetails.confirmAcceptLegalActionIfFalse, false),
                checkboxEntry(INCOME_DECLARATION_POINTS.trueAndAgree, incomeDetails.confirmTrueAndAgree, false)
              ]
            : isUnemploymentForm
            ? [
                fieldEntry(
                  'Current Work Status',
                  unemploymentDetails.currentWorkStatus,
                  false,
                  [...UNEMPLOYMENT_WORK_STATUS_OPTIONS]
                ),
                ...(unemploymentDetails.currentWorkStatus === UNEMPLOYMENT_WORK_STATUS_OPTIONS[1]
                  ? [fieldEntry('Current Situation Details', unemploymentDetails.currentSituationDetail, false)]
                  : []),
                fieldEntry('Unemployed Since', unemploymentDetails.unemployedSinceDate, false),
                fieldEntry('Last Company / Office Name', unemploymentDetails.lastCompanyName, true),
                fieldEntry('Last Role / Designation', unemploymentDetails.lastRoleDesignation, true),
                fieldEntry('Last Working Date', unemploymentDetails.lastWorkingDate, true),
                fieldEntry(
                  'Reason for Unemployment',
                  unemploymentDetails.reasonForUnemployment,
                  false,
                  [...UNEMPLOYMENT_REASON_OPTIONS]
                ),
                ...(unemploymentDetails.reasonForUnemployment === UNEMPLOYMENT_REASON_OPTIONS[3]
                  ? [fieldEntry('Other Reason Details', unemploymentDetails.otherReasonDetail, false)]
                  : []),
                fieldEntry('Company, Department, Bank, Court, or Scheme Name', unemploymentDetails.recipientEntityName, false),
                fieldEntry('Exact Reason / Purpose', unemploymentDetails.exactPurposeReason, false),
                fieldEntry(
                  'Side Income or Business Check',
                  unemploymentDetails.sideIncomeStatus,
                  false,
                  [...UNEMPLOYMENT_SIDE_INCOME_OPTIONS]
                ),
                ...(unemploymentDetails.sideIncomeStatus === UNEMPLOYMENT_SIDE_INCOME_OPTIONS[1]
                  ? [fieldEntry('Side Income / Business Full Details', unemploymentDetails.sideIncomeDetails, false)]
                  : []),
                fieldEntry(
                  'Job Bond, Notice & Exit Check',
                  unemploymentDetails.bondOrDisputeStatus,
                  false,
                  [...UNEMPLOYMENT_BOND_DISPUTE_OPTIONS]
                ),
                ...(unemploymentDetails.bondOrDisputeStatus === UNEMPLOYMENT_BOND_DISPUTE_OPTIONS[1]
                  ? [fieldEntry('Job Bond / Notice / Dispute Details', unemploymentDetails.bondOrDisputeDetails, false)]
                  : []),
                fieldEntry('Verification City (State / UT)', unemploymentDetails.verificationState, false),
                fieldEntry('Verification City (City / Place)', unemploymentDetails.verificationCity, false),
                checkboxEntry(UNEMPLOYMENT_DECLARATION_POINTS.noActivePayrollOrRestriction, unemploymentDetails.confirmNoActivePayrollOrRestriction, false),
                checkboxEntry(UNEMPLOYMENT_DECLARATION_POINTS.trueWorkStatusShared, unemploymentDetails.confirmTrueWorkStatusShared, false),
                checkboxEntry(UNEMPLOYMENT_DECLARATION_POINTS.honestStatementConsequences, unemploymentDetails.confirmHonestStatementConsequences, false),
                checkboxEntry(UNEMPLOYMENT_DECLARATION_POINTS.trueAndAgree, unemploymentDetails.confirmTrueAndAgree, false)
              ]
            : isFirstChildForm
            ? (() => {
                const buildParentSectionFields = (parents: OtherParentsDetails, rel: ParentDeponentRelation) => {
                  const mRel = getEffectiveSingleParentRelations(parents.mother);
                  const fRel = getEffectiveSingleParentRelations(parents.father);
                  if (rel === 'Fathers') {
                    return [
                      fieldEntry("Child's Mother's Full Name", parents.mother.fullName, false),
                      fieldEntry("Child's Mother's Date of Birth", parents.mother.dateOfBirth, false),
                      fieldEntry("Mother's Relation with Child", mRel.relationWithChild, false),
                      fieldEntry("Mother's Relation with Deponent", mRel.relationWithDeponent, false)
                    ];
                  }
                  if (rel === 'Mothers') {
                    return [
                      fieldEntry("Child's Father's Full Name", parents.father.fullName, false),
                      fieldEntry("Child's Father's Date of Birth", parents.father.dateOfBirth, false),
                      fieldEntry("Father's Relation with Child", fRel.relationWithChild, false),
                      fieldEntry("Father's Relation with Deponent", fRel.relationWithDeponent, false)
                    ];
                  }
                  return [
                    fieldEntry("Father's Full Name", parents.father.fullName, false),
                    fieldEntry("Father's Date of Birth", parents.father.dateOfBirth, false),
                    fieldEntry("Father's Relation with Child", fRel.relationWithChild, false),
                    fieldEntry("Father's Relation with Deponent", fRel.relationWithDeponent, false),
                    fieldEntry("Mother's Full Name", parents.mother.fullName, false),
                    fieldEntry("Mother's Date of Birth", parents.mother.dateOfBirth, false),
                    fieldEntry("Mother's Relation with Child", mRel.relationWithChild, false),
                    fieldEntry("Mother's Relation with Deponent", mRel.relationWithDeponent, false)
                  ];
                };
                return [
                  ...buildParentSectionFields(firstChildDetails.otherParents, firstChildRelation),
                  fieldEntry('Child Full Name', firstChildDetails.childFullName, true),
                  fieldEntry('Birth Date or Expected Period', firstChildDetails.birthDateOrExpectedPeriod, false),
                  fieldEntry(
                    'Has the baby been born yet?',
                    firstChildDetails.babyBornStatus,
                    false,
                    [...FIRST_CHILD_BABY_BORN_OPTIONS]
                  ),
                  fieldEntry(
                    'Gender of Child',
                    firstChildDetails.babyBornStatus === FIRST_CHILD_BABY_BORN_OPTIONS[0]
                      ? firstChildDetails.childGender
                      : 'Not Born Yet',
                    firstChildDetails.babyBornStatus !== FIRST_CHILD_BABY_BORN_OPTIONS[0]
                  ),
                  fieldEntry('Hospital Name', firstChildDetails.hospitalName, false),
                  fieldEntry('Birth Place / City', firstChildDetails.birthPlace, false),
                  fieldEntry('Birth Slip Number', firstChildDetails.birthSlipNumber, true),
                  fieldEntry(
                    'Earlier Child or Family Check',
                    firstChildDetails.earlierChildStatus,
                    false,
                    [...FIRST_CHILD_EARLIER_CHECK_OPTIONS]
                  ),
                  fieldEntry(
                    'Earlier Child / Special Situation Details',
                    firstChildDetails.earlierChildStatus === FIRST_CHILD_EARLIER_CHECK_OPTIONS[1]
                      ? firstChildDetails.earlierChildDetails
                      : '',
                    firstChildDetails.earlierChildStatus !== FIRST_CHILD_EARLIER_CHECK_OPTIONS[1]
                  ),
                  fieldEntry('Purpose (Exact Reason)', firstChildDetails.purposeExactReason, false),
                  fieldEntry('Scheme or Office Name', firstChildDetails.schemeOrOfficeName, false),
                  fieldEntry('Verification City', firstChildDetails.verificationCity, false),
                  fieldEntry('Verification State / UT', firstChildDetails.verificationState, false),
                  checkboxEntry(FIRST_CHILD_DECLARATION_POINTS.confirmFirstChild, firstChildDetails.confirmFirstChild, false),
                  checkboxEntry(FIRST_CHILD_DECLARATION_POINTS.noHiddenFactOrCheat, firstChildDetails.confirmNoHiddenFactOrCheat, false),
                  checkboxEntry(FIRST_CHILD_DECLARATION_POINTS.acceptActionIfFalse, firstChildDetails.confirmAcceptActionIfFalse, false),
                  checkboxEntry(FIRST_CHILD_DECLARATION_POINTS.trueAndAgree, firstChildDetails.confirmTrueAndAgree, false)
                ];
              })()
            : isSingleGirlChildForm
            ? (() => {
                const parents = singleGirlChildDetails.otherParents;
                const mRel = getEffectiveSingleParentRelations(parents.mother);
                const fRel = getEffectiveSingleParentRelations(parents.father);
                const parentFields =
                  singleGirlChildRelation === 'Fathers'
                    ? [
                        fieldEntry("Girl Child's Mother's Full Name", parents.mother.fullName, false),
                        fieldEntry("Girl Child's Mother's Date of Birth", parents.mother.dateOfBirth, false),
                        fieldEntry("Mother's Relation with Girl Child", mRel.relationWithChild, false),
                        fieldEntry("Mother's Relation with Deponent", mRel.relationWithDeponent, false)
                      ]
                    : singleGirlChildRelation === 'Mothers'
                    ? [
                        fieldEntry("Girl Child's Father's Full Name", parents.father.fullName, false),
                        fieldEntry("Girl Child's Father's Date of Birth", parents.father.dateOfBirth, false),
                        fieldEntry("Father's Relation with Girl Child", fRel.relationWithChild, false),
                        fieldEntry("Father's Relation with Deponent", fRel.relationWithDeponent, false)
                      ]
                    : [
                        fieldEntry("Father's Full Name", parents.father.fullName, false),
                        fieldEntry("Father's Date of Birth", parents.father.dateOfBirth, false),
                        fieldEntry("Father's Relation with Girl Child", fRel.relationWithChild, false),
                        fieldEntry("Father's Relation with Deponent", fRel.relationWithDeponent, false),
                        fieldEntry("Mother's Full Name", parents.mother.fullName, false),
                        fieldEntry("Mother's Date of Birth", parents.mother.dateOfBirth, false),
                        fieldEntry("Mother's Relation with Girl Child", mRel.relationWithChild, false),
                        fieldEntry("Mother's Relation with Deponent", mRel.relationWithDeponent, false)
                      ];
                return [
                  ...parentFields,
                  fieldEntry("Girl Child's Full Name", singleGirlChildDetails.girlChildFullName, false),
                  fieldEntry('Girl Child Date of Birth', singleGirlChildDetails.girlChildDob, false),
                  fieldEntry('School / College Name', singleGirlChildDetails.schoolCollegeName, false),
                  fieldEntry('Class and Roll Number / Admission Number', singleGirlChildDetails.classAndRollOrAdmissionNo, true),
                  fieldEntry(
                    'Single Girl Child Status',
                    singleGirlChildDetails.singleGirlChildStatus,
                    false,
                    [...SINGLE_GIRL_CHILD_STATUS_OPTIONS]
                  ),
                  fieldEntry(
                    'How She Qualifies Under the Rules',
                    singleGirlChildDetails.singleGirlChildStatus === SINGLE_GIRL_CHILD_STATUS_OPTIONS[1]
                      ? singleGirlChildDetails.singleGirlRuleQualification
                      : '',
                    singleGirlChildDetails.singleGirlChildStatus !== SINGLE_GIRL_CHILD_STATUS_OPTIONS[1]
                  ),
                  fieldEntry(
                    'Family and Other Child Check',
                    singleGirlChildDetails.familyAndOtherChildStatus,
                    false,
                    [...SINGLE_GIRL_FAMILY_CHECK_OPTIONS]
                  ),
                  fieldEntry(
                    'Family / Past Marriage / Rules Details',
                    singleGirlChildDetails.familyAndOtherChildStatus === SINGLE_GIRL_FAMILY_CHECK_OPTIONS[1]
                      ? singleGirlChildDetails.familyAndOtherChildDetails
                      : '',
                    singleGirlChildDetails.familyAndOtherChildStatus !== SINGLE_GIRL_FAMILY_CHECK_OPTIONS[1]
                  ),
                  fieldEntry('Purpose & Scholarship / Scheme / School / Board / Office', singleGirlChildDetails.purposeAndRecipientDetails, false),
                  fieldEntry('Verification City', singleGirlChildDetails.verificationCity, false),
                  fieldEntry('Verification State / UT', singleGirlChildDetails.verificationState, false),
                  checkboxEntry(SINGLE_GIRL_CHILD_DECLARATION_POINTS.confirmSingleGirlChild, singleGirlChildDetails.confirmSingleGirlChild, false),
                  checkboxEntry(SINGLE_GIRL_CHILD_DECLARATION_POINTS.noHiddenFactOrCheat, singleGirlChildDetails.confirmNoHiddenFactOrCheat, false),
                  checkboxEntry(SINGLE_GIRL_CHILD_DECLARATION_POINTS.acceptActionIfFalse, singleGirlChildDetails.confirmAcceptActionIfFalse, false),
                  checkboxEntry(SINGLE_GIRL_CHILD_DECLARATION_POINTS.trueAndAgree, singleGirlChildDetails.confirmTrueAndAgree, false)
                ];
              })()
            : [
                fieldEntry(docConfig.coreSectionTitle || 'Scope / Statement / Core Clauses', scopeOfWork, true),
                fieldEntry('Consideration / Financial Terms', considerationAmount, true),
                fieldEntry('Duration / Validity Months', durationMonths, true),
                fieldEntry('Territory / Jurisdiction Scope', exclusivityTerritory, true),
                fieldEntry('Notice Period / Termination Clause', noticePeriod, true),
                ...(!isRentOrLeaseDoc
                  ? [
                      fieldEntry(
                        'Agreement Validity',
                        formatAgreementValidity(agreementValidity),
                        false,
                        AGREEMENT_VALIDITY_OPTIONS_LABELS
                      )
                    ]
                  : []),
                checkboxEntry(
                  `${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').title} (${getSignatoryAuthorityCopy(firstPartyEntityType === 'Company').checkboxLabel})`,
                  signatoryAuthorized,
                  false
                ),
                fieldEntry(
                  'Custom Terms Added',
                  customTerms.length > 0
                    ? customTerms.map((t, i) => `${i + 1}. ${t.title || 'Untitled'}: ${t.description}`).join(' | ')
                    : '',
                  true
                )
              ]
        },
        {
          pageNumber: 5,
          sectionTitle: requireWitnesses
            ? 'Page 5: Witnesses & Delivery Details'
            : 'Page 5: Delivery Details (Witnesses Not Applicable)',
          fields: [
            ...(requireWitnesses
              ? [
                  fieldEntry('Witness 1 Full Legal Name', w1Name, false),
                  fieldEntry("Witness 1 Father's / Husband's Name", w1FatherName, false),
                  fieldEntry('Witness 1 Email Address', w1Email, false),
                  fieldEntry('Witness 1 Profession / Job Title', w1Profession, true),
                  fieldEntry('Witness 1 Residential Address', w1Address, false),
                  fieldEntry('Witness 1 Mobile Number', w1Mobile, false),
                  checkboxEntry('Witness 1 is above 18+', w1Above18, false),
                  fieldEntry('Witness 2 Full Legal Name', w2Name, false),
                  fieldEntry("Witness 2 Father's / Husband's Name", w2FatherName, false),
                  fieldEntry('Witness 2 Email Address', w2Email, false),
                  fieldEntry('Witness 2 Profession / Job Title', w2Profession, true),
                  fieldEntry('Witness 2 Residential Address', w2Address, false),
                  fieldEntry('Witness 2 Mobile Number', w2Mobile, false),
                  checkboxEntry('Witness 2 is above 18+', w2Above18, false)
                ]
              : [
                  fieldEntry('Witnesses Applicable', 'No — Unilateral Affidavit / Proprietorship Declaration Deed', true)
                ]),
            fieldEntry(
              'Delivery Mode Selected',
              deliveryType === 'physical'
                ? 'Physical Courier Delivery (+₹50)'
                : deliveryType === 'hybrid'
                ? 'Standard Selection — Mixed (Digital + Physical Both) (+₹50)'
                : 'Digital Delivery Only (Free)',
              false,
              [
                'Digital Delivery Only (Free)',
                'Physical Courier Delivery (+₹50)',
                'Standard Selection — Mixed (Digital + Physical Both) (+₹50)'
              ]
            ),
            fieldEntry('Shipping Recipient Name', shippingRecipientName, deliveryType === 'digital'),
            fieldEntry('Shipping Delivery Phone', shippingPhone, deliveryType === 'digital'),
            fieldEntry('Shipping Street Address', shippingAddress, deliveryType === 'digital'),
            fieldEntry('Shipping Pincode', shippingPincode, deliveryType === 'digital'),
            fieldEntry('Total Amount Payable Post-Delivery', `₹${pricing.totalPayable}`, false)
          ]
        }
      ];

      // 1. Gather complete sensitive details for zero-database encryption
      const sensitivePayload = {
        orderId: newOrderId,
        submissionOverview,
        submittedDate: submissionOverview.submittedDate,
        submittedTime: submissionOverview.submittedTime,
        requestType: submissionOverview.requestType,
        mainCategory: submissionOverview.mainCategory,
        subCategory: submissionOverview.subCategory,
        docTitle: selectedDocTitle,
        category: resolvedMainCategory,
        state: selectedState,
        paidBy,
        stampDutyAmount: activeStampValue,
        isUnilateral,
        firstPartyAddressDetails,
        secondPartyAddressDetails: isUnilateral ? null : secondPartyAddressDetails,
        verificationDate: todayISO,
        ...(isFounderForm
          ? (() => {
              const founderMeta = getFounderBusinessTypeMetadata(founderDetails.businessType);
              return {
                business_structure: founderMeta.business_structure,
                applicable_stamp_duty_up: founderMeta.applicable_stamp_duty_up,
                agreement_nature: founderMeta.agreement_nature
              };
            })()
          : {}),
        firstParty: {
          entityType: firstPartyEntityType,
          ...(isFirstChildForm
            ? {
                relationToFirstChild: firstChildRelation,
                otherRelationWithChild: firstChildRelation === 'Others' ? firstChildOtherRelation : ''
              }
            : isSingleGirlChildForm
            ? {
                relationToGirlChild: singleGirlChildRelation,
                otherRelationWithGirlChild: singleGirlChildRelation === 'Others' ? singleGirlChildOtherRelation : ''
              }
            : {}),
          companyDetails: firstPartyEntityType === 'Company' ? firstPartyCompanyDetails : null,
          name: firstPartyName,
          signatory: firstPartySignatory,
          designation: firstPartyDesignation === 'Other' ? firstPartyCustomDesignation : firstPartyDesignation,
          fatherName: firstPartyFatherName,
          ageOrIncDate: firstPartyAgeOrIncDate,
          address: firstPartyAddress,
          addressDetails: firstPartyAddressDetails,
          email: firstPartyEmail,
          mobile: firstPartyMobile,
          pan: isMinorGuardianFlow ? '' : firstPartyPan,
          entityAuthConfirmed: firstPartyEntityType === 'Company' ? firstPartyEntityAuthConfirmed : undefined
        },
        minorGuardian: isMinorGuardianFlow ? minorGuardianDetails : null,
        antiRaggingRole: isAntiRaggingForm ? antiRaggingRoleDetails : null,
        secondParty: isUnilateral ? null : {
          entityType: secondPartyEntityType,
          companyDetails: secondPartyEntityType === 'Company' ? secondPartyCompanyDetails : null,
          name: secondPartyName,
          signatory: secondPartySignatory,
          designation: secondPartyDesignation === 'Other' ? secondPartyCustomDesignation : secondPartyDesignation,
          fatherName: secondPartyFatherName,
          ageOrIncDate: secondPartyAgeOrIncDate,
          address: secondPartyAddress,
          addressDetails: secondPartyAddressDetails,
          email: secondPartyEmail,
          mobile: secondPartyMobile,
          pan: secondPartyPan,
          entityAuthConfirmed: secondPartyEntityType === 'Company' ? secondPartyEntityAuthConfirmed : undefined
        },
        documentDetails: isContentRightsForm
          ? {
              scopeOfWork: `${contentRightsDetails.natureOfContent}${contentRightsDetails.contentTitle ? ` — ${contentRightsDetails.contentTitle}` : ''}`,
              considerationAmount: contentRightsDetails.paymentAmount ? `₹${contentRightsDetails.paymentAmount}` : '',
              durationMonths: formatAgreementValidity(contentRightsDetails.agreementValidity),
              exclusivityTerritory: contentRightsDetails.usagePlatforms.join(', '),
              noticePeriod:
                contentRightsDetails.terminationNoticeType === 'immediate'
                  ? 'Immediate'
                  : contentRightsDetails.terminationNoticeType === '7_days'
                  ? '7 days notice'
                  : `${contentRightsDetails.terminationNoticeNumber} ${contentRightsDetails.terminationNoticeUnit} notice`,
              contentRightsDetails,
              signatoryAuthorized
            }
          : isCopyrightTransferForm
          ? {
              scopeOfWork: `${
                copyrightTransferDetails.contentType === 'Other'
                  ? copyrightTransferDetails.contentTypeCustom
                  : copyrightTransferDetails.contentType
              }${copyrightTransferDetails.workTitle ? ` — ${copyrightTransferDetails.workTitle}` : ''}`,
              considerationAmount: copyrightTransferDetails.paymentAmount
                ? `₹${copyrightTransferDetails.paymentAmount}`
                : '',
              durationMonths: formatAgreementValidity(copyrightTransferDetails.agreementValidity),
              exclusivityTerritory:
                copyrightTransferDetails.transferScope === 'complete_forever'
                  ? 'Complete transfer forever'
                  : copyrightTransferDetails.transferScope === 'specific_period'
                  ? `${copyrightTransferDetails.transferPeriodNumber} ${copyrightTransferDetails.transferPeriodUnit}`
                  : copyrightTransferDetails.transferSpecificUses,
              noticePeriod: copyrightTransferDetails.refundCancellation,
              ...(isUttarPradesh
                ? {
                    recommendedUpStampValue: calculateCopyrightTransferUPStampDuty(
                      copyrightTransferDetails
                    ).stampValue,
                    upStampActNote: calculateCopyrightTransferUPStampDuty(
                      copyrightTransferDetails
                    ).note
                  }
                : {}),
              copyrightTransferDetails,
              signatoryAuthorized
            }
          : isCreatorSponsorshipForm
          ? {
              scopeOfWork: `${
                creatorDetails.workType === 'Custom / Other'
                  ? creatorDetails.workTypeCustom
                  : creatorDetails.workType
              }${creatorDetails.workDescription ? ` — ${creatorDetails.workDescription}` : ''}`,
              considerationAmount: creatorDetails.totalPayment
                ? `₹${creatorDetails.totalPayment}${creatorDetails.addExtraGst ? ` (+ ${creatorDetails.gstRate} Extra GST)` : ''}`
                : '',
              durationMonths: formatAgreementValidity(agreementValidity),
              exclusivityTerritory: `${
                creatorDetails.territory === 'Specific State / City Only'
                  ? creatorDetails.territorySpecific
                  : creatorDetails.territory
              } | Platforms: ${creatorDetails.platforms.join(', ')}`,
              noticePeriod: creatorDetails.cancellingAgreement,
              creatorSponsorshipDetails: creatorDetails,
              agreementValidity,
              signatoryAuthorized
            }
          : isFreelancerForm
          ? {
              scopeOfWork: `${
                freelancerDetails.workKind === 'Other Work'
                  ? freelancerDetails.workKindCustom
                  : freelancerDetails.workKind
              } — ${freelancerDetails.workTaskText}`,
              considerationAmount: freelancerDetails.paymentAmount
                ? `₹${freelancerDetails.paymentAmount}`
                : '',
              durationMonths: formatAgreementValidity(freelancerDetails.agreementValidity),
              exclusivityTerritory: 'As per Freelancer Service Contract',
              noticePeriod:
                freelancerDetails.cancelNoticeType === 'stop_immediately'
                  ? 'Stop right away'
                  : freelancerDetails.cancelNoticeType === 'cannot_stop'
                  ? 'Cannot stop early'
                  : `${freelancerDetails.cancelNoticeNumber} ${freelancerDetails.cancelNoticeUnit} notice`,
              freelancerDetails: {
                ...freelancerDetails,
                ownRules: getEffectiveOwnRules(freelancerDetails)
              },
              signatoryAuthorized
            }
          : isNdaForm
          ? {
              scopeOfWork: `${ndaDetails.secretTopicTitle} — ${ndaDetails.secretProjectDescription}`,
              considerationAmount: ndaDetails.breachFixedPenaltyAmount
                ? `Fixed Penalty: ₹${ndaDetails.breachFixedPenaltyAmount}`
                : 'Non-Disclosure Confidentiality Covenant',
              durationMonths: formatAgreementValidity(ndaDetails.agreementValidity),
              exclusivityTerritory: formatNdaSecretDuration(ndaDetails),
              noticePeriod: ndaDetails.officialNoticeMethod,
              ndaDetails: {
                ...ndaDetails,
                ownRules: getEffectiveNdaOwnRules(ndaDetails)
              },
              signatoryAuthorized
            }
          : isVideoAudioForm
          ? {
              scopeOfWork: `${videoAudioDetails.mediaTypes.join(', ')} — ${videoAudioDetails.mediaDetails}`,
              considerationAmount:
                videoAudioDetails.releasePaymentType === 'paid' && videoAudioDetails.paymentAmount
                  ? `₹${videoAudioDetails.paymentAmount}`
                  : 'Free Release (No Payment)',
              durationMonths: formatAgreementValidity(videoAudioDetails.agreementValidity),
              exclusivityTerritory: `${
                videoAudioDetails.territoryType === 'Specific country or region'
                  ? videoAudioDetails.territoryCustom
                  : videoAudioDetails.territoryType
              } | Duration: ${formatVideoAudioDuration(videoAudioDetails)}`,
              noticePeriod: videoAudioDetails.officialNoticeMethod,
              videoAudioDetails: {
                ...videoAudioDetails,
                ownRules: getEffectiveVideoAudioOwnRules(videoAudioDetails)
              },
              signatoryAuthorized
            }
          : isProprietorshipForm
          ? {
              scopeOfWork: `${proprietorshipDetails.businessName ? `${proprietorshipDetails.businessName} — ` : ''}${proprietorshipDetails.declarationFacts}`,
              considerationAmount: formatProprietorshipFinancialSummary(proprietorshipDetails),
              durationMonths: formatAgreementValidity(proprietorshipDetails.declarationValidity),
              exclusivityTerritory: `${
                proprietorshipDetails.territory === 'Specific State / City'
                  ? proprietorshipDetails.territorySpecific
                  : proprietorshipDetails.territory
              } | Platform: ${
                proprietorshipDetails.applicablePlatform === 'Specific website, app, or online'
                  ? proprietorshipDetails.platformWebsiteOrApp
                  : proprietorshipDetails.applicablePlatform === 'Other platform or medium'
                  ? proprietorshipDetails.platformOtherDetail
                  : proprietorshipDetails.applicablePlatform
              }`,
              noticePeriod: formatProprietorshipCancelNotice(proprietorshipDetails),
              proprietorshipDetails,
              signatoryAuthorized
            }
          : isFounderForm
          ? (() => {
              const founderMeta = getFounderBusinessTypeMetadata(founderDetails.businessType);
              return {
                business_structure: founderMeta.business_structure,
                applicable_stamp_duty_up: founderMeta.applicable_stamp_duty_up,
                agreement_nature: founderMeta.agreement_nature,
                scopeOfWork: `${
                  founderDetails.nameRegisteredStatus !==
                    'Not finalized yet — will decide the name later' &&
                  founderDetails.businessProjectName.trim()
                    ? `${founderDetails.businessProjectName.trim()} — `
                    : ''
                }${founderDetails.businessProjectDetails}${
                  formatFounderWorkCategory(founderDetails)
                    ? ` (${formatFounderWorkCategory(founderDetails)})`
                    : ''
                }`,
                considerationAmount: `${formatFounderSplitSummary(founderDetails)} | ${founderDetails.moneyContributionMode}${
                  formatFounderMoneyTreatment(founderDetails)
                    ? ` (${formatFounderMoneyTreatment(founderDetails)})`
                    : ''
                }`,
                durationMonths: formatAgreementValidity(founderDetails.agreementValidity),
                exclusivityTerritory: `${formatFounderSellingTerritory(founderDetails)} | ${founderDetails.timeCommitmentRule}`,
                noticePeriod: formatFounderExitRuleSummary(founderDetails),
                founderDetails: {
                  ...founderDetails,
                  business_structure: founderMeta.business_structure,
                  applicable_stamp_duty_up: founderMeta.applicable_stamp_duty_up,
                  agreement_nature: founderMeta.agreement_nature
                },
                signatoryAuthorized
              };
            })()
          : isGeneralConsentForm
          ? {
              scopeOfWork: generalConsentDetails.consentScope,
              considerationAmount: formatGeneralConsentMoneySummary(generalConsentDetails),
              durationMonths: formatAgreementValidity(generalConsentDetails.agreementValidity),
              exclusivityTerritory: `${generalConsentDetails.executionCity}, ${generalConsentDetails.executionState}`,
              noticePeriod:
                generalConsentDetails.stopTakingBackChoice ===
                'Yes, can be stopped or taken back with written notice'
                  ? generalConsentDetails.stopNoticeHowWorks
                  : generalConsentDetails.stopTakingBackChoice,
              generalConsentDetails,
              signatoryAuthorized
            }
          : isDeclarationLetterForm
          ? {
              scopeOfWork: `${formatDeclarationTypeLabel(declarationLetterDetails)}: ${declarationLetterDetails.declarationFullDetail}`,
              considerationAmount: `Addressed to: ${declarationLetterDetails.addressedTo} | Reason: ${declarationLetterDetails.purposeReason}`,
              durationMonths: formatDeclarationPeriodSummary(declarationLetterDetails),
              exclusivityTerritory: `${declarationLetterDetails.signingCity}, ${declarationLetterDetails.signingState}`,
              noticePeriod:
                declarationLetterDetails.disputeCheckChoice ===
                'Yes, there is a notice, issue, or case'
                  ? declarationLetterDetails.disputeDetails
                  : declarationLetterDetails.disputeCheckChoice,
              declarationLetterDetails
            }
          : isOldVehicleDeclarationForm
          ? {
              scopeOfWork: `${oldVehicleDeclarationDetails.vehicleNumber} (${oldVehicleDeclarationDetails.brandModelYearColor}) — ${oldVehicleDeclarationDetails.partyRole}`,
              considerationAmount: oldVehicleDeclarationDetails.agreedPriceAndPaymentStatus,
              durationMonths: oldVehicleDeclarationDetails.handoverDateTimePlace,
              exclusivityTerritory: `${oldVehicleDeclarationDetails.cityWhereSigned} (Disputes: ${oldVehicleDeclarationDetails.disputeCourtPlace})`,
              noticePeriod: oldVehicleDeclarationDetails.liabilityAndHandoverTerms,
              oldVehicleDeclarationDetails,
              signatoryAuthorized
            }
          : isUsedElectronicsForm
          ? {
              scopeOfWork: `${getEffectiveBrandName(usedElectronicsDetails)} ${usedElectronicsDetails.modelNameAndVariant} (${getEffectiveGadgetName(usedElectronicsDetails)} | Color: ${getEffectiveDeviceColor(usedElectronicsDetails)}${usedElectronicsDetails.serialNumber.trim() ? ` | SN: ${usedElectronicsDetails.serialNumber.trim()}` : ''}${usedElectronicsDetails.imeiNumber.trim() ? ` | IMEI: ${usedElectronicsDetails.imeiNumber.trim()}` : ''})`,
              considerationAmount: formatUsedElectronicsPaymentSummary(usedElectronicsDetails),
              durationMonths: formatUsedElectronicsWarrantyText(usedElectronicsDetails),
              exclusivityTerritory: `${usedElectronicsDetails.handoverCity} (Handover Date: ${usedElectronicsDetails.handoverDate})`,
              noticePeriod: `${usedElectronicsDetails.accountLockStatus} | ${usedElectronicsDetails.loanEmiStatus}`,
              usedElectronicsDetails,
              signatoryAuthorized
            }
          : isNameChangeForm
          ? {
              scopeOfWork: `Present Name: ${firstPartyName} -> Adopted New Name: ${formatAdoptedFullName(nameChangeDetails)} (${nameChangeDetails.reasonForChange})`,
              considerationAmount: 'Not Applicable (Name Change Affidavit)',
              durationMonths: 'Permanent / Lifetime',
              exclusivityTerritory: `${nameChangeDetails.verificationCity}, ${nameChangeDetails.verificationState}`,
              noticePeriod: nameChangeDetails.newspaperNoticeChoice,
              nameChangeDetails,
              minorGuardianDetails: isMinorGuardianFlow ? minorGuardianDetails : null
            }
          : isAddressProofForm
          ? {
              scopeOfWork: `${addressProofDetails.wrongDocName} (${addressProofDetails.wrongDocNumber}): Correct Address "${getEffectiveCorrectAddress(addressProofDetails)}"`,
              considerationAmount: 'Not Applicable (Address Proof Correction Affidavit)',
              durationMonths: 'Permanent Record Correction',
              exclusivityTerritory: `${addressProofDetails.verificationCity}, ${addressProofDetails.verificationState}`,
              noticePeriod: addressProofDetails.reasonForChange,
              addressProofDetails,
              minorGuardianDetails: isMinorGuardianFlow ? minorGuardianDetails : null
            }
          : isDobCorrectionForm
          ? {
              scopeOfWork: `${dobCorrectionDetails.wrongDocName} (${dobCorrectionDetails.wrongDocNumber}): Wrong DOB ${dobCorrectionDetails.wrongDob} -> Correct DOB ${dobCorrectionDetails.correctDob}`,
              considerationAmount: 'Not Applicable (Date of Birth Correction Affidavit)',
              durationMonths: 'Permanent Record Correction',
              exclusivityTerritory: `${dobCorrectionDetails.verificationCity}, ${dobCorrectionDetails.verificationState}`,
              noticePeriod: dobCorrectionDetails.reasonForWrongDob,
              dobCorrectionDetails,
              minorGuardianDetails: isMinorGuardianFlow ? minorGuardianDetails : null
            }
          : isLossOfDocumentForm
          ? {
              scopeOfWork: `Lost ${lossOfDocumentDetails.lostDocumentName} (${lossOfDocumentDetails.lostDocumentNumber}) on ${lossOfDocumentDetails.dateOfLoss} at ${lossOfDocumentDetails.lostPlace}`,
              considerationAmount: 'Not Applicable (Loss of Document Affidavit)',
              durationMonths: 'Permanent Sworn Declaration',
              exclusivityTerritory: `${lossOfDocumentDetails.verificationCity}, ${lossOfDocumentDetails.verificationState}`,
              noticePeriod: lossOfDocumentDetails.searchAndPoliceStatus,
              lossOfDocumentDetails
            }
          : isAntiRaggingForm
          ? {
              scopeOfWork: `${antiRaggingDetails.collegeUniversityName} — ${antiRaggingDetails.courseName} (${antiRaggingDetails.classOrYear}, Session ${antiRaggingDetails.session})`,
              considerationAmount: 'Not Applicable (Anti-Ragging Affidavit)',
              durationMonths: `Academic Session ${antiRaggingDetails.session}`,
              exclusivityTerritory: `${antiRaggingDetails.verificationCity}, ${antiRaggingDetails.verificationState}`,
              noticePeriod: antiRaggingDetails.stayType,
              antiRaggingDetails,
              antiRaggingRoleDetails
            }
          : isGapYearForm
          ? {
              scopeOfWork: `Gap from ${gapYearDetails.gapStartDate} to ${gapYearDetails.gapEndDate} (${gapYearDetails.reasonForGap}) — For ${gapYearDetails.collegeJobAndPurpose}`,
              considerationAmount: 'Not Applicable (Gap Year Affidavit)',
              durationMonths: `${gapYearDetails.gapStartDate} to ${gapYearDetails.gapEndDate}`,
              exclusivityTerritory: `${gapYearDetails.verificationCity}, ${gapYearDetails.verificationState}`,
              noticePeriod: gapYearDetails.pastCaseOrBanStatus,
              gapYearDetails
            }
          : isIncomeForm
          ? {
              scopeOfWork: `Income ₹${incomeDetails.totalIncomeRupees} (${formatIncomeBasisSummary(incomeDetails)}) for ${formatIncomePeriodSummary(incomeDetails)} — Purpose: ${incomeDetails.purposeAndDepartment}`,
              considerationAmount: `₹${incomeDetails.totalIncomeRupees} (${formatIncomeBasisSummary(incomeDetails)})`,
              durationMonths: formatIncomePeriodSummary(incomeDetails),
              exclusivityTerritory: `${incomeDetails.verificationCity}, ${incomeDetails.verificationState}`,
              noticePeriod: incomeDetails.taxNoticeDisputeStatus,
              incomeDetails
            }
          : isUnemploymentForm
          ? {
              scopeOfWork: `Unemployed since ${unemploymentDetails.unemployedSinceDate} (${unemploymentDetails.reasonForUnemployment}) — For ${unemploymentDetails.recipientEntityName}: ${unemploymentDetails.exactPurposeReason}`,
              considerationAmount: 'Not Applicable (Unemployment Affidavit)',
              durationMonths: `Since ${unemploymentDetails.unemployedSinceDate}`,
              exclusivityTerritory: `${unemploymentDetails.verificationCity}, ${unemploymentDetails.verificationState}`,
              noticePeriod: unemploymentDetails.bondOrDisputeStatus,
              unemploymentDetails
            }
          : isFirstChildForm
          ? {
              scopeOfWork: `First Child (${firstChildDetails.childFullName || 'Not Named Yet'}, DOB/Expected: ${firstChildDetails.birthDateOrExpectedPeriod}) at ${firstChildDetails.hospitalName}, ${firstChildDetails.birthPlace} — Purpose: ${firstChildDetails.purposeExactReason} (${firstChildDetails.schemeOrOfficeName})`,
              considerationAmount: 'Not Applicable (First Child Affidavit)',
              durationMonths: firstChildDetails.birthDateOrExpectedPeriod,
              exclusivityTerritory: `${firstChildDetails.verificationCity}, ${firstChildDetails.verificationState}`,
              noticePeriod: firstChildDetails.earlierChildStatus,
              firstChildDetails
            }
          : isSingleGirlChildForm
          ? {
              scopeOfWork: `Single Girl Child (${singleGirlChildDetails.girlChildFullName}, DOB: ${singleGirlChildDetails.girlChildDob}, ${singleGirlChildDetails.schoolCollegeName}) — Purpose: ${singleGirlChildDetails.purposeAndRecipientDetails}`,
              considerationAmount: 'Not Applicable (Single Girl Child Affidavit)',
              durationMonths: singleGirlChildDetails.girlChildDob,
              exclusivityTerritory: `${singleGirlChildDetails.verificationCity}, ${singleGirlChildDetails.verificationState}`,
              noticePeriod: singleGirlChildDetails.singleGirlChildStatus,
              singleGirlChildDetails
            }
          : {
              scopeOfWork,
              considerationAmount,
              durationMonths,
              exclusivityTerritory,
              noticePeriod,
              agreementValidity: !isRentOrLeaseDoc ? agreementValidity : undefined,
              signatoryAuthorized
            },
        witnesses: requireWitnesses
          ? [
              { name: w1Name, fatherName: w1FatherName, email: w1Email, profession: w1Profession, address: w1Address, mobile: w1Mobile, isAbove18: w1Above18 },
              { name: w2Name, fatherName: w2FatherName, email: w2Email, profession: w2Profession, address: w2Address, mobile: w2Mobile, isAbove18: w2Above18 }
            ]
          : [],
        pricing,
        delivery: {
          type: deliveryType,
          recipientName: deliveryType !== 'digital' ? shippingRecipientName : undefined,
          shippingAddress: deliveryType !== 'digital' ? shippingAddress : undefined,
          pincode: deliveryType !== 'digital' ? shippingPincode : undefined,
          shippingPhone: deliveryType !== 'digital' ? shippingPhone : undefined
        },
        customTerms,
        signatoryAuthorized,
        sections,
        uploadedDocuments:
          isNameChangeForm && nameChangeDetails.showProofUpload && nameChangeProofFile
            ? [nameChangeProofFile]
            : [],
        photoUrl:
          isNameChangeForm &&
          nameChangeDetails.showProofUpload &&
          nameChangeProofFile?.mimeType?.startsWith('image/')
            ? nameChangeProofFile.dataUrl
            : undefined,
        declarationsAccepted: true,
        consentProof,
        timestamp: now.toISOString()
      };

      // 2. Client-Side AES-256 Encryption & HMAC Signature (combined order + consentProof)
      const encResult = encryptFormDataAndSign(sensitivePayload);
      const { encryptedPayload, signature, websiteBUrl } = encResult;

      // 3. Directly POST encrypted ciphertext & HMAC signature to Website B API;
      //    Global app counter commits ONLY when encrypted transmission succeeds.
      const metadata = {
        firstPartyName: firstPartyName || 'Applicant',
        formName: selectedDocTitle,
        timestamp: new Date().toISOString(),
        totalPrice: pricing.totalPayable,
        orderId: newOrderId,
        deliveryType:
          deliveryType === 'hybrid'
            ? 'Digital + Physical Courier'
            : deliveryType === 'physical'
              ? 'Physical Hardcopy Courier'
              : 'Digital Copy'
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
        docTitle: selectedDocTitle,
        createdAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        date: todayISO,
        deliveryHours: 24,
        deliveryFee: pricing.courierFee,
        baseFee: pricing.totalPayable - pricing.courierFee,
        totalFee: pricing.totalPayable,
        paymentStatus: 'Unpaid',
        status: 'Processing',
        pendingHours: 1,
        applicantName: firstPartyName,
        applicantPhone: firstPartyMobile,
        state: selectedState,
        stampDenomination: `₹${pricing.stamp}`,
        isPhysicalCourier: deliveryType !== 'digital',
        shippingAddress: deliveryType !== 'digital' ? shippingAddress : undefined,
        pincode: deliveryType !== 'digital' ? shippingPincode : undefined,
        shippingPhone: deliveryType !== 'digital' ? shippingPhone : undefined,
        shippingStatus: deliveryType !== 'digital' ? 'Pending Dispatch' : 'Not Ordered'
      };

      setSubmittedOrder(newOrder);
      setShowCelebration(true);
      setSubmissionSecurityDetails({ encryptedPayload, signature, websiteBUrl });
      onOrderCreated(newOrder);
      setIsSubmitting(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Submission error:', err);
      setConsentError('Submission failed due to a network or server error. Please try again.');
      setIsSubmitting(false);
    }
  };

  // Human-readable step display
  const getStepNumberDisplay = () => {
    if (isUnilateral && !isMinorGuardianFlow && !isAntiRaggingForm) {
      if (currentPage === 1) return 'Page 1 of 4';
      if (currentPage === 2) return 'Page 2 of 4';
      if (currentPage === 4) return 'Page 3 of 4';
      return 'Page 4 of 4';
    }
    return `Page ${currentPage} of 5`;
  };

  const getStepTitle = () => {
    switch (currentPage) {
      case 1:
        return 'Document & State Selection';
      case 2:
        return `First Party Details (${docConfig.firstPartyRole})`;
      case 3:
        return isAntiRaggingForm
          ? 'Affidavit Role & Parent / Guardian Details'
          : isMinorGuardianFlow
          ? 'Parent / Lawful Guardian Details'
          : `Second Party Details (${docConfig.secondPartyRole})`;
      case 4:
        return docConfig.coreSectionTitle;
      case 5:
        return 'Witness & Delivery Preferences';
      default:
        return 'Document Wizard';
    }
  };

  if (submittedOrder && showCelebration) {
    return (
      <OrderSubmissionCelebrationOverlay
        orderId={submittedOrder.orderId}
        onComplete={() => setShowCelebration(false)}
      />
    );
  }

  // If order was successfully submitted, show final confirmation view
  if (submittedOrder) {
    return (
      <div className="w-full max-w-3xl mx-auto px-4 py-8 animate-fadeIn pb-24">
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 shadow-lg text-center space-y-6">
          <AnimatedConfirmationBadge />

          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-black">
              Order Confirmed &amp; Delivered
            </h1>
            <div className="mt-3 inline-block bg-slate-50 border border-slate-300 rounded-xl px-4 py-2">
              <span className="text-xs text-slate-500 mr-2">Document ID:</span>
              <span className="font-mono font-black text-[#15803d] text-base">
                {submittedOrder.orderId}
              </span>
            </div>
          </div>

          {/* Details Card */}
          <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 text-left text-xs sm:text-sm space-y-3">
            <div className="flex justify-between border-b border-slate-200/80 pb-2">
              <span className="text-slate-500">Document Type:</span>
              <span className="font-bold text-black">{submittedOrder.docTitle}</span>
            </div>
            <div className="flex justify-between border-b border-slate-200/80 pb-2">
              <span className="text-slate-500">First Party / Applicant:</span>
              <span className="font-bold text-slate-900">{submittedOrder.applicantName}</span>
            </div>
            <div className="flex justify-between border-b border-slate-200/80 pb-2">
              <span className="text-slate-500">State Jurisdiction:</span>
              <span className="font-bold text-slate-900">{submittedOrder.state}</span>
            </div>
            <div className="flex justify-between border-b border-slate-200/80 pb-2">
              <span className="text-slate-500">Stamp Paper Denomination:</span>
              <span className="font-bold text-[#15803d]">{submittedOrder.stampDenomination}</span>
            </div>
            <div className="flex justify-between border-b border-slate-200/80 pb-2">
              <span className="text-slate-500">Delivery Preference:</span>
              <span className="font-bold text-slate-900">
                {deliveryType === 'hybrid'
                  ? 'Standard (Digital 1-2 hrs + Speed Post)'
                  : deliveryType === 'physical'
                  ? 'Physical Courier (Speed Post)'
                  : 'Digital Copy (WhatsApp & Email)'}
              </span>
            </div>
            <div className="flex justify-between pt-1 font-bold text-base text-black">
              <span>Final Payment (Pay After Delivery):</span>
              <span className="text-[#15803d]">₹{submittedOrder.totalFee}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onNavigateToDashboard}
              className="w-full sm:w-auto px-8 py-3.5 bg-slate-900 hover:bg-black active:bg-slate-800 text-white font-bold text-sm rounded-xl shadow-md cursor-pointer transition-all"
            >
              Go to Dashboard &amp; Track Status
            </button>
            <button
              type="button"
              onClick={onBack}
              className="w-full sm:w-auto px-6 py-3.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold text-sm rounded-xl cursor-pointer transition-all"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div data-document-wizard className="w-full max-w-4xl mx-auto px-4 py-5 animate-fadeIn pb-28">
      {/* Top Navigation & Step Indicator */}
      <div className="mb-6">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-blue-600 transition-colors py-1.5 px-3 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Cancel &amp; Return</span>
          </button>

          <VoiceGuidanceButton serviceTitle={selectedDocTitle} />
        </div>

        {/* Progress Bar */}
        {activeTab === 'form' && (
          <div className="w-full bg-slate-200 h-1.5 rounded-full mt-3 overflow-hidden">
            <div
              className="bg-blue-600 h-full transition-all duration-300"
              style={{
                width: `${(currentPage / 5) * 100}%`
              }}
            />
          </div>
        )}

        {/* Title Header */}
        <div className="mt-4">
          <h1 className="text-2xl sm:text-3xl font-black text-black">
            {selectedDocTitle}
          </h1>
          <span className="text-sm font-bold text-[#15803d] block mt-0.5">
            Architecture
          </span>
        </div>

        {(currentPage === 1 || activeTab === 'request') && (
          <FormRequestTabBar
            activeTab={activeTab}
            onChangeTab={setActiveTab}
            className="mt-4"
          />
        )}
      </div>

      <HorizontalSwipeContainer activeTab={activeTab} onChangeTab={setActiveTab}>
      {activeTab === 'request' ? (
        <QuickCallbackRequestPanel
          mode="document"
          initialItemTitle={selectedDocTitle}
          categoryLabel={initialDoc.category}
          onBack={onBack}
          onSwitchToForm={() => setActiveTab('form')}
        />
      ) : (
      /* Main Wizard Form Container */
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7">
        {/* ================= PAGE 1 ================= */}
        {currentPage === 1 && (() => {
          const docTypeSection = (
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Type of Document <span className="text-red-500 font-bold">*</span>
              </label>
              <WhiteSelect
                value={selectedDocTitle}
                onChange={(val) => {
                  setSelectedDocTitle(val);
                  playServiceVoice(val, true);
                }}
                options={INITIAL_FRONT_DOCUMENTS.map((doc) => doc.title)}
                aria-label="Type of Document"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Auto-selected from your previous click. You can switch to any agreement or affidavit.
              </span>
            </div>
          );

          const stateSelectionSection = (
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                State / Union Territory Selection <span className="text-red-500 font-bold">*</span>
              </label>
              <WhiteSelect
                value={selectedState}
                onChange={setSelectedState}
                aria-label="State / Union Territory Selection"
                options={[
                  ...STATE_CATEGORIES.filter((s) => s.category === 'online_download').map((s) => ({
                    value: s.name,
                    label: s.label,
                    group: '1. Online Purchase & Download Available (Plain Text)'
                  })),
                  ...STATE_CATEGORIES.filter((s) => s.category === 'online_nodownload').map((s) => ({
                    value: s.name,
                    label: s.label,
                    group: '2. Online Purchase Available, Download Not Available (🔵 Blue Dot)'
                  })),
                  ...STATE_CATEGORIES.filter((s) => s.category === 'offline_only').map((s) => ({
                    value: s.name,
                    label: s.label,
                    group: '3. Neither Online Purchase nor Download Available (⭐ Star)'
                  }))
                ]}
              />
              <span className="text-[11px] text-slate-500 mt-1 block">
                Covers all 36 States &amp; UTs with state-specific automated e-stamp procurement.
              </span>
            </div>
          );

          return (
          <div className="space-y-6 animate-fadeIn">
            {isUsedElectronicsForm ? (
              <>
                {stateSelectionSection}
                {docTypeSection}
              </>
            ) : (
              <>
                {docTypeSection}
                {stateSelectionSection}
              </>
            )}

            {/* Stamp Paper Value (Hidden in Step 1 for Copyright Transfer Agreement when UP is selected — calculated dynamically in Step 2 / Page 4) */}
            {!isCopyrightTransferUP && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-slate-700 block">
                      Stamp Paper Value
                    </span>
                    <span className="text-[11px] font-semibold text-blue-600 block mt-0.5">
                      Recommended ₹{autoStampValue} e-Stamp for {selectedDocTitle}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xl font-black text-blue-600">
                      ₹{activeStampValue}
                    </span>
                  </div>
                </div>

                {/* Optional Custom Stamp Paper Override */}
                <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Need a higher denomination?</span>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin flex-nowrap">
                    {[20, 50, 100, 200, 300, 500, 1000].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setOverrideStampValue(val)}
                        className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          activeStampValue === val
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-blue-400'
                        }`}
                      >
                        ₹{val}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Stamp Duty Paid By */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Stamp Duty Paid By
              </label>
              <WhiteSelect
                value={paidBy}
                onChange={(val) => setPaidBy(val as any)}
                aria-label="Stamp Duty Paid By"
                options={
                  isUnilateral
                    ? [{ value: 'First Party', label: `First Party (${docConfig.firstPartyRole})` }]
                    : [
                        { value: 'First Party', label: `First Party (${docConfig.firstPartyRole})` },
                        { value: 'Second Party', label: `Second Party (${docConfig.secondPartyRole})` },
                        { value: '50-50%', label: '50-50% Shared Equally' }
                      ]
                }
              />
            </div>
          </div>
          );
        })()}

        {/* ================= PAGE 2: FIRST PARTY ================= */}
        {currentPage === 2 && (
          <div className="space-y-4 animate-fadeIn">
            {/* Page 2 Distinct Header - Soft eye-friendly styling */}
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

            {/* Relation to First Child / Girl Child (First Child & Single Girl Child Affidavits ONLY) */}
            {(isFirstChildForm || isSingleGirlChildForm) && (() => {
              const activeRel = isFirstChildForm ? firstChildRelation : singleGirlChildRelation;
              const setActiveRel = isFirstChildForm ? setFirstChildRelation : setSingleGirlChildRelation;
              const activeOtherRel = isFirstChildForm ? firstChildOtherRelation : singleGirlChildOtherRelation;
              const setActiveOtherRel = isFirstChildForm ? setFirstChildOtherRelation : setSingleGirlChildOtherRelation;
              const relationHeading = isFirstChildForm ? 'Relation to First Child' : 'Relation to Girl Child';
              const customBoxLabel = isFirstChildForm ? 'Relation with Child' : 'Relation with Girl Child';

              return (
                <div className="pb-3 border-b border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {relationHeading} <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[11px] font-semibold text-slate-500 uppercase">
                      {docConfig.firstPartyRole}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveRel('Fathers')}
                      className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2 ${
                        activeRel === 'Fathers'
                          ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                      }`}
                    >
                      <User className="w-4 h-4" />
                      <span>Fathers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveRel('Mothers')}
                      className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2 ${
                        activeRel === 'Mothers'
                          ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                      }`}
                    >
                      <User className="w-4 h-4" />
                      <span>Mothers</span>
                    </button>
                  </div>

                  {/* Compact Others option right below Fathers / Mothers */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveRel('Others')}
                      className={`py-1.5 px-3 rounded-lg font-bold transition-all text-xs cursor-pointer inline-flex items-center gap-1.5 ${
                        activeRel === 'Others'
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

                  {activeRel === 'Others' && (
                    <div className="pt-1 animate-fadeIn">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {customBoxLabel} <span className="text-red-500 font-bold">*</span>
                      </label>
                      <input
                        type="text"
                        value={activeOtherRel}
                        onChange={(e) => setActiveOtherRel(e.target.value)}
                        placeholder={getPlaceholder('e.g. Legal Guardian, Grandfather, Grandmother, Uncle, Aunt')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Entity Type: Label on Top, options wide & spacious below (Hidden for Name Change, Address Proof, DOB Correction, Loss of Document, Anti-Ragging, Gap Year, Income, Unemployment, First Child, and Single Girl Child Affidavits) */}
            {!isAddressProofForm && !isNameChangeForm && !isDobCorrectionForm && !isLossOfDocumentForm && !isAntiRaggingForm && !isGapYearForm && !isIncomeForm && !isUnemploymentForm && !isFirstChildForm && !isSingleGirlChildForm && (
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
                  onClick={() => setFirstPartyEntityType('Individual')}
                  className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2 ${
                    firstPartyEntityType === 'Individual'
                      ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                  }`}
                >
                  <User className="w-4 h-4" />
                  <span>Individual</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFirstPartyEntityType('Company')}
                  className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2 ${
                    firstPartyEntityType === 'Company'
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

            {firstPartyEntityType === 'Company' ? (
              <CompanyEntityFields
                partyLabel="First Party"
                companyDetails={firstPartyCompanyDetails}
                onChangeCompanyDetails={setFirstPartyCompanyDetails}
                entityName={firstPartyName}
                onEntityNameChange={setFirstPartyName}
                signatoryName={firstPartySignatory}
                onSignatoryNameChange={setFirstPartySignatory}
                designation={firstPartyDesignation}
                onDesignationChange={setFirstPartyDesignation}
                customDesignation={firstPartyCustomDesignation}
                onCustomDesignationChange={setFirstPartyCustomDesignation}
                incorporationDate={firstPartyAgeOrIncDate}
                onIncorporationDateChange={setFirstPartyAgeOrIncDate}
                registeredAddress={firstPartyAddress}
                onRegisteredAddressChange={setFirstPartyAddress}
                email={firstPartyEmail}
                onEmailChange={setFirstPartyEmail}
                mobile={firstPartyMobile}
                onMobileChange={setFirstPartyMobile}
                companyPan={firstPartyPan}
                onCompanyPanChange={setFirstPartyPan}
                entityAuthConfirmed={firstPartyEntityAuthConfirmed}
                onEntityAuthConfirmedChange={(val) => {
                  setFirstPartyEntityAuthConfirmed(val);
                  if (val) setShowFirstPartyEntityAuthError(false);
                }}
                showEntityAuthError={showFirstPartyEntityAuthError}
                highlightOptionalWord={isUsedElectronicsForm}
              />
            ) : (
              <>
                {/* Full Legal Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isNameChangeForm ? 'Full Legal Name (Present Name)' : 'Full Legal Name'}{' '}
                    <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={firstPartyName}
                    onChange={(e) => setFirstPartyName(e.target.value)}
                    placeholder={getPlaceholder('e.g. Ramesh Kumar Sharma')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* Father's / Husband's Name & Age / DOB Picker */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Father's / Husband's Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={firstPartyFatherName}
                      onChange={(e) => setFirstPartyFatherName(e.target.value)}
                      placeholder={getPlaceholder('e.g. Late Shri Prem Nath Sharma')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <DateOfBirthPicker
                      label="Age / Date of Birth"
                      value={firstPartyAgeOrIncDate}
                      onChange={setFirstPartyAgeOrIncDate}
                      required={true}
                      allowAgeMode={isAntiRaggingForm}
                      placeholder="DD/MM/YYYY"
                      helperText={showExampleDetails ? 'Format: DD/MM/YYYY' : undefined}
                      highlightOptionalWord={isUsedElectronicsForm}
                    />
                  </div>
                </div>

                {/* Permanent Address with Standardized 7-Field Group */}
                <AddressFieldGroup
                  label="Permanent Registered Address"
                  value={firstPartyAddress}
                  onChangeAddress={(fullAddr, details) => {
                    setFirstPartyAddress(fullAddr);
                    if (details) setFirstPartyAddressDetails(details);
                  }}
                  required
                  highlightOptionalWord={isUsedElectronicsForm}
                />

                {/* Email, Mobile, PAN (No Aadhaar; PAN hidden when minor applicant < 18 opens Guardian Page) */}
                <div className={`grid grid-cols-1 ${isMinorGuardianFlow ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Email Address <span className="text-red-500 font-bold">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={firstPartyEmail}
                      onChange={(e) => setFirstPartyEmail(e.target.value)}
                      placeholder={getPlaceholder('ramesh@example.com')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Mobile Number <span className="text-red-500 font-bold">*</span>
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={firstPartyMobile}
                      onChange={(e) => setFirstPartyMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder={getPlaceholder('9876543210')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                              (<OptionalWord highlight={isUsedElectronicsForm} /> if Age &lt; {docIdRule.panMandatoryMinAge})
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
                      required={effectiveFirstPartyPan === 'mandatory'}
                      maxLength={10}
                      value={firstPartyPan}
                      onChange={(e) => handlePanInput(e.target.value, setFirstPartyPan)}
                      onKeyDown={(e) => {
                        const hasSelection = (e.currentTarget.selectionStart ?? 0) !== (e.currentTarget.selectionEnd ?? 0);
                        if (!hasSelection && firstPartyPan.length >= 10 && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                          e.preventDefault();
                        }
                      }}
                      placeholder={getPlaceholder('ABCDE1234F')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-mono uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* ================= PAGE 3A: MINOR GUARDIAN / PARENT DETAILS (Under 18 Applicant) ================= */}
        {currentPage === 3 && isMinorGuardianFlow && (
          <NameChangeMinorGuardianPage
            value={minorGuardianDetails}
            onChange={setMinorGuardianDetails}
            minorAddressDetails={firstPartyAddressDetails}
            minorFullAddress={firstPartyAddress}
          />
        )}

        {/* ================= PAGE 3B: ANTI-RAGGING AFFIDAVIT ROLE & PARENT/GUARDIAN DETAILS ================= */}
        {currentPage === 3 && isAntiRaggingForm && (
          <AntiRaggingRolePage
            value={antiRaggingRoleDetails}
            onChange={setAntiRaggingRoleDetails}
            studentAddressDetails={firstPartyAddressDetails}
            studentFullAddress={firstPartyAddress}
            isMinorStudent={isAntiRaggingMinorStudent}
          />
        )}

        {/* ================= PAGE 3: SECOND PARTY (Only for Bilateral) ================= */}
        {currentPage === 3 && !isUnilateral && (
          <div className="space-y-4 animate-fadeIn">
            {/* Page 3 Distinct Header - Soft eye-friendly styling */}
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

            {/* Entity Type: Label on Top, options wide & spacious below */}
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
                  onClick={() => setSecondPartyEntityType('Individual')}
                  className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2 ${
                    secondPartyEntityType === 'Individual'
                      ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                  }`}
                >
                  <User className="w-4 h-4" />
                  <span>Individual</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSecondPartyEntityType('Company')}
                  className={`py-2.5 px-4 rounded-xl font-bold transition-all text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2 ${
                    secondPartyEntityType === 'Company'
                      ? 'bg-[#15803d] text-white shadow-sm ring-2 ring-[#15803d]/30'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  <span>Company / Firm</span>
                </button>
              </div>
            </div>

            {secondPartyEntityType === 'Company' ? (
              <CompanyEntityFields
                partyLabel="Second Party"
                companyDetails={secondPartyCompanyDetails}
                onChangeCompanyDetails={setSecondPartyCompanyDetails}
                entityName={secondPartyName}
                onEntityNameChange={setSecondPartyName}
                signatoryName={secondPartySignatory}
                onSignatoryNameChange={setSecondPartySignatory}
                designation={secondPartyDesignation}
                onDesignationChange={setSecondPartyDesignation}
                customDesignation={secondPartyCustomDesignation}
                onCustomDesignationChange={setSecondPartyCustomDesignation}
                incorporationDate={secondPartyAgeOrIncDate}
                onIncorporationDateChange={setSecondPartyAgeOrIncDate}
                registeredAddress={secondPartyAddress}
                onRegisteredAddressChange={setSecondPartyAddress}
                email={secondPartyEmail}
                onEmailChange={setSecondPartyEmail}
                mobile={secondPartyMobile}
                onMobileChange={setSecondPartyMobile}
                companyPan={secondPartyPan}
                onCompanyPanChange={setSecondPartyPan}
                entityAuthConfirmed={secondPartyEntityAuthConfirmed}
                onEntityAuthConfirmedChange={(val) => {
                  setSecondPartyEntityAuthConfirmed(val);
                  if (val) setShowSecondPartyEntityAuthError(false);
                }}
                showEntityAuthError={showSecondPartyEntityAuthError}
                highlightOptionalWord={isUsedElectronicsForm}
              />
            ) : (
              <>
                {/* Full Legal Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Full Legal Name <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={secondPartyName}
                    onChange={(e) => setSecondPartyName(e.target.value)}
                    placeholder={getPlaceholder('e.g. Priya Sharma')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* Father's / Husband's Name & Age / DOB Picker */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Father's / Husband's Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={secondPartyFatherName}
                      onChange={(e) => setSecondPartyFatherName(e.target.value)}
                      placeholder={getPlaceholder('e.g. Shri Rajesh Sharma')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <DateOfBirthPicker
                      label="Age / Date of Birth"
                      value={secondPartyAgeOrIncDate}
                      onChange={setSecondPartyAgeOrIncDate}
                      required={true}
                      placeholder="DD/MM/YYYY"
                      helperText={showExampleDetails ? 'Format: DD/MM/YYYY' : undefined}
                      highlightOptionalWord={isUsedElectronicsForm}
                    />
                  </div>
                </div>

                {/* Permanent Address with Standardized 7-Field Group */}
                <AddressFieldGroup
                  label="Permanent Registered Address"
                  value={secondPartyAddress}
                  onChangeAddress={(fullAddr, details) => {
                    setSecondPartyAddress(fullAddr);
                    if (details) setSecondPartyAddressDetails(details);
                  }}
                  required
                  highlightOptionalWord={isUsedElectronicsForm}
                />

                {/* Email, Mobile, PAN (No Aadhaar) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Email Address <span className="text-red-500 font-bold">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={secondPartyEmail}
                      onChange={(e) => setSecondPartyEmail(e.target.value)}
                      placeholder={getPlaceholder('priya@example.com')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Mobile Number <span className="text-red-500 font-bold">*</span>
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={secondPartyMobile}
                      onChange={(e) => setSecondPartyMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder={getPlaceholder('9811122334')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      PAN Number {effectiveSecondPartyPan === 'mandatory' ? <span className="text-red-500 font-bold">*</span> : effectiveSecondPartyPan === 'optional' ? <span className="text-slate-400 font-normal">(<OptionalWord highlight={isUsedElectronicsForm} />)</span> : <span className="text-slate-400 font-normal">(N/A)</span>}
                    </label>
                    <input
                      type="text"
                      required={effectiveSecondPartyPan === 'mandatory'}
                      maxLength={10}
                      value={secondPartyPan}
                      onChange={(e) => handlePanInput(e.target.value, setSecondPartyPan)}
                      onKeyDown={(e) => {
                        const hasSelection = (e.currentTarget.selectionStart ?? 0) !== (e.currentTarget.selectionEnd ?? 0);
                        if (!hasSelection && secondPartyPan.length >= 10 && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                          e.preventDefault();
                        }
                      }}
                      placeholder={getPlaceholder('FGHIJ5678K')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-mono uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ================= PAGE 4: CORE DOCUMENT SPECIFICS ================= */}
        {currentPage === 4 && (
          <div className="space-y-5 animate-fadeIn">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                Document Specific Parameters
              </span>
              <p className="text-xs text-slate-600 mt-0.5">
                Configure primary commercials, timelines, and specialized covenants for this deed.
              </p>
            </div>

            {isContentRightsForm ? (
              <div className="space-y-6">
                <ContentRightsPage4
                  value={contentRightsDetails}
                  onChange={setContentRightsDetails}
                />
                <div className={TOPIC_DIVIDER_CLASS}>
                  <SignatoryAuthoritySection
                    topicNumber={16}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                </div>
              </div>
            ) : isCopyrightTransferForm ? (
              <div className="space-y-6">
                <CopyrightTransferPage4
                  value={copyrightTransferDetails}
                  onChange={setCopyrightTransferDetails}
                  isUttarPradesh={isUttarPradesh}
                />
                <div className={TOPIC_DIVIDER_CLASS}>
                  <SignatoryAuthoritySection
                    topicNumber={18}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                </div>
              </div>
            ) : isCreatorSponsorshipForm ? (
              <div className="space-y-6">
                <CreatorSponsorshipPage4
                  value={creatorDetails}
                  onChange={setCreatorDetails}
                />
                <div className={TOPIC_DIVIDER_CLASS}>
                  <AgreementValiditySection
                    topicNumber={16}
                    value={agreementValidity}
                    onChange={setAgreementValidity}
                  />
                </div>
                <div className={TOPIC_DIVIDER_CLASS}>
                  <SignatoryAuthoritySection
                    topicNumber={17}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                </div>
              </div>
            ) : isFreelancerForm ? (
              <div className="space-y-6">
                <FreelancerServicePage4
                  value={freelancerDetails}
                  onChange={setFreelancerDetails}
                />
                <div className={TOPIC_DIVIDER_CLASS}>
                  <SignatoryAuthoritySection
                    topicNumber={12}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                </div>
                <FreelancerOwnRulesSection
                  topicNumber={13}
                  value={freelancerDetails}
                  onChange={setFreelancerDetails}
                />
              </div>
            ) : isNdaForm ? (
              <div className="space-y-6">
                <NdaPage4
                  value={ndaDetails}
                  onChange={setNdaDetails}
                />
                <div className={TOPIC_DIVIDER_CLASS}>
                  <SignatoryAuthoritySection
                    topicNumber={13}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                </div>
                <NdaOwnRulesSection
                  topicNumber={14}
                  value={ndaDetails}
                  onChange={setNdaDetails}
                />
              </div>
            ) : isVideoAudioForm ? (
              <div className="space-y-6">
                <VideoAudioReleasePage4
                  value={videoAudioDetails}
                  onChange={setVideoAudioDetails}
                />
                <div className={TOPIC_DIVIDER_CLASS}>
                  <SignatoryAuthoritySection
                    topicNumber={10}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                </div>
                <VideoAudioOwnRulesSection
                  topicNumber={11}
                  value={videoAudioDetails}
                  onChange={setVideoAudioDetails}
                />
              </div>
            ) : isProprietorshipForm ? (
              <div className="space-y-6">
                <ProprietorshipDeedPage4
                  value={proprietorshipDetails}
                  onChange={setProprietorshipDetails}
                />
                <div className={TOPIC_DIVIDER_CLASS}>
                  <SignatoryAuthoritySection
                    topicNumber={9}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                </div>
                <ProprietorshipSoleOwnershipSection
                  topicNumber={10}
                  checked={proprietorshipDetails.soleOwnershipDeclared}
                  onChange={(checked) => {
                    setProprietorshipDetails((prev) => ({
                      ...prev,
                      soleOwnershipDeclared: checked
                    }));
                    if (checked) setShowSoleOwnershipError(false);
                  }}
                  showError={showSoleOwnershipError}
                />
              </div>
            ) : isFounderForm ? (
              <div className="space-y-6">
                <FounderAgreementPage4
                  value={founderDetails}
                  onChange={setFounderDetails}
                />
                <div className={TOPIC_DIVIDER_CLASS}>
                  <SignatoryAuthoritySection
                    topicNumber={14}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                </div>
              </div>
            ) : isEquipmentLeaseForm ? (
              <div className="space-y-6">
                <EquipmentLeasePage4
                  value={equipmentLeaseDetails}
                  onChange={setEquipmentLeaseDetails}
                />
                <div className={TOPIC_DIVIDER_CLASS}>
                  <SignatoryAuthoritySection
                    topicNumber={14}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                </div>
                <EquipmentLeaseOwnRulesSection
                  topicNumber={15}
                  value={equipmentLeaseDetails}
                  onChange={setEquipmentLeaseDetails}
                />
              </div>
            ) : isGeneralConsentForm ? (
              <GeneralConsentPage4
                value={generalConsentDetails}
                onChange={setGeneralConsentDetails}
                onExecutionStateManualEdit={() => setVerificationStateTouched(true)}
                onExecutionCityManualEdit={() => setVerificationCityTouched(true)}
                signatorySection={
                  <SignatoryAuthoritySection
                    topicNumber={9}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                }
              />
            ) : isDeclarationLetterForm ? (
              <DeclarationLetterPage4
                value={declarationLetterDetails}
                onChange={setDeclarationLetterDetails}
                onSigningStateManualEdit={() => setVerificationStateTouched(true)}
                onSigningCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : isOldVehicleDeclarationForm ? (
              <OldVehicleDeclarationPage4
                value={oldVehicleDeclarationDetails}
                onChange={setOldVehicleDeclarationDetails}
                onCityWhereSignedManualEdit={() => setVerificationCityTouched(true)}
                signatorySection={
                  <SignatoryAuthoritySection
                    topicNumber={8}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                }
              />
            ) : isUsedElectronicsForm ? (
              <UsedElectronicsSalesPage4
                value={usedElectronicsDetails}
                onChange={setUsedElectronicsDetails}
                onHandoverCityManualEdit={() => setVerificationCityTouched(true)}
                renderSignatorySection={(topicNumber) => (
                  <SignatoryAuthoritySection
                    topicNumber={topicNumber}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                )}
              />
            ) : isNameChangeForm ? (
              <NameChangeAffidavitPage4
                value={nameChangeDetails}
                onChange={setNameChangeDetails}
                proofFile={nameChangeProofFile}
                onProofFileChange={setNameChangeProofFile}
                onVerificationStateManualEdit={() => setVerificationStateTouched(true)}
                onVerificationCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : isAddressProofForm ? (
              <AddressProofAffidavitPage4
                value={addressProofDetails}
                onChange={setAddressProofDetails}
                firstPartyAddressDetails={firstPartyAddressDetails}
                onVerificationStateManualEdit={() => setVerificationStateTouched(true)}
                onVerificationCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : isDobCorrectionForm ? (
              <DobCorrectionAffidavitPage4
                value={dobCorrectionDetails}
                onChange={setDobCorrectionDetails}
                onVerificationStateManualEdit={() => setVerificationStateTouched(true)}
                onVerificationCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : isLossOfDocumentForm ? (
              <LossOfDocumentAffidavitPage4
                value={lossOfDocumentDetails}
                onChange={setLossOfDocumentDetails}
                onVerificationStateManualEdit={() => setVerificationStateTouched(true)}
                onVerificationCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : isAntiRaggingForm ? (
              <AntiRaggingAffidavitPage4
                value={antiRaggingDetails}
                onChange={setAntiRaggingDetails}
                onVerificationStateManualEdit={() => setVerificationStateTouched(true)}
                onVerificationCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : isGapYearForm ? (
              <GapYearAffidavitPage4
                value={gapYearDetails}
                onChange={setGapYearDetails}
                onVerificationStateManualEdit={() => setVerificationStateTouched(true)}
                onVerificationCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : isIncomeForm ? (
              <IncomeAffidavitPage4
                value={incomeDetails}
                onChange={setIncomeDetails}
                onVerificationStateManualEdit={() => setVerificationStateTouched(true)}
                onVerificationCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : isUnemploymentForm ? (
              <UnemploymentAffidavitPage4
                value={unemploymentDetails}
                onChange={setUnemploymentDetails}
                onVerificationStateManualEdit={() => setVerificationStateTouched(true)}
                onVerificationCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : isFirstChildForm ? (
              <FirstChildAffidavitPage4
                value={firstChildDetails}
                onChange={setFirstChildDetails}
                deponentRelation={firstChildRelation}
                deponentOtherRelation={firstChildOtherRelation}
                onVerificationStateManualEdit={() => setVerificationStateTouched(true)}
                onVerificationCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : isSingleGirlChildForm ? (
              <SingleGirlChildAffidavitPage4
                value={singleGirlChildDetails}
                onChange={setSingleGirlChildDetails}
                deponentRelation={singleGirlChildRelation}
                deponentOtherRelation={singleGirlChildOtherRelation}
                onVerificationStateManualEdit={() => setVerificationStateTouched(true)}
                onVerificationCityManualEdit={() => setVerificationCityTouched(true)}
              />
            ) : (
              <div className="space-y-6">
                {/* 1. Deliverables & Scope of Work */}
                <div className="space-y-2">
                  <TopicHeader
                    number={1}
                    title="Deliverables & Scope of Work"
                    question="What are the exact commitments, deliverables, or declaration facts?"
                    required
                  />
                  <AutoExpandTextarea
                    minRows={2}
                    value={scopeOfWork}
                    onChange={(e) => setScopeOfWork(e.target.value)}
                    placeholder={getPlaceholder('Detail the exact commitments, deliverables, or declaration facts...')}
                    className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* 2 & 3. Commercial Considerations & Duration */}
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
                      value={considerationAmount}
                      onChange={(e) => setConsiderationAmount(e.target.value)}
                      placeholder={getPlaceholder('e.g. 50,000 or Nil (for family deeds)')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div className="space-y-2">
                    <TopicHeader
                      number={3}
                      title={isRentOrLeaseDoc ? 'Validity / Duration (Max 11 Months)' : 'Validity / Duration'}
                      question="What is the term or validity duration?"
                      required
                    />
                    {isRentOrLeaseDoc ? (
                      <div>
                        <WhiteSelect
                          variant="compact"
                          value={durationMonths}
                          placeholder="Select duration"
                          onChange={setDurationMonths}
                          aria-label="Validity / Duration"
                          options={[
                            { value: '11 Months', label: '11 Months (Registration Exempt)' },
                            '10 Months',
                            '9 Months',
                            '8 Months',
                            '7 Months',
                            '6 Months',
                            '5 Months',
                            '4 Months',
                            '3 Months',
                            '2 Months',
                            '1 Month'
                          ]}
                        />
                        <span className="text-[10px] text-blue-700 mt-1 block">
                          Legal Rule: Under the Registration Act 1908, 11 months is the standard limit for unregistered lease agreements.
                        </span>
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={durationMonths}
                        onChange={(e) => setDurationMonths(e.target.value)}
                        placeholder={getPlaceholder('e.g. 11 Months / 1 Year / Perpetual')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    )}
                  </div>
                </div>

                {/* 4 & 5. Territory & Notice Period */}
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
                      value={exclusivityTerritory}
                      onChange={(e) => setExclusivityTerritory(e.target.value)}
                      placeholder={getPlaceholder('e.g. Pan India / Instagram & YouTube')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                      value={noticePeriod}
                      onChange={(e) => setNoticePeriod(e.target.value)}
                      placeholder={getPlaceholder('e.g. 15 Days written notice')}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                {!isRentOrLeaseDoc && (
                  <div className={TOPIC_DIVIDER_CLASS}>
                    <AgreementValiditySection
                      topicNumber={6}
                      value={agreementValidity}
                      onChange={setAgreementValidity}
                      isAffidavit={isAffidavitDoc}
                    />
                  </div>
                )}

                <div className={TOPIC_DIVIDER_CLASS}>
                  <SignatoryAuthoritySection
                    topicNumber={isRentOrLeaseDoc ? 6 : 7}
                    checked={signatoryAuthorized}
                    onChange={(checked) => {
                      setSignatoryAuthorized(checked);
                      if (checked) setShowSignatoryError(false);
                    }}
                    showError={showSignatoryError}
                    isEntity={firstPartyEntityType === 'Company'}
                  />
                </div>
              </div>
            )}

            {/* Custom Terms / Policies: Key-Value Pair format */}
            {!isFreelancerForm && !isNdaForm && !isVideoAudioForm && !isProprietorshipForm && !isEquipmentLeaseForm && !isGeneralConsentForm && !isDeclarationLetterForm && !isOldVehicleDeclarationForm && !isUsedElectronicsForm && !isNameChangeForm && !isAddressProofForm && !isDobCorrectionForm && !isLossOfDocumentForm && !isAntiRaggingForm && !isGapYearForm && !isIncomeForm && !isUnemploymentForm && !isFirstChildForm && !isSingleGirlChildForm && (
            <div className="-mx-5 px-5 sm:-mx-7 sm:px-7 pt-4 border-t border-slate-200/80">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Custom Terms &amp; Policies (Key-Value Pair Format)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Box 1: Title (Short) · Box 2: Description (Paragraph)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={addCustomTerm}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Custom Term</span>
                </button>
              </div>

              <div className="space-y-3">
                {customTerms.map((term, index) => (
                  <div
                    key={term.id}
                    className="p-3.5 bg-slate-50/80 border border-slate-200 rounded-xl relative space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-blue-700">
                        Custom Clause #{index + 1}
                      </span>
                      {customTerms.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeCustomTerm(term.id)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                          title="Remove clause"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Box 1: Title - Short */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Title (Short)
                      </label>
                      <input
                        type="text"
                        value={term.title}
                        onChange={(e) => updateCustomTerm(term.id, 'title', e.target.value)}
                        placeholder={getPlaceholder('e.g. No-Deletion Timeline / Exclusivity Period')}
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>

                    {/* Box 2: Description - Paragraph */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Description (Paragraph)
                      </label>
                      <AutoExpandTextarea
                        minRows={2}
                        value={term.description}
                        onChange={(e) => updateCustomTerm(term.id, 'description', e.target.value)}
                        placeholder={getPlaceholder('Describe the exact legal condition, liability limit, or rule...')}
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            )}
          </div>
        )}

        {/* ================= PAGE 5: WITNESS & DELIVERY PREFERENCES + PRICING ================= */}
        {currentPage === 5 && (
          <form onSubmit={handleSubmit} className="space-y-6 animate-fadeIn">
            {/* Witness 1 & Witness 2 (Hidden for Affidavits & Proprietorship Declaration Deed) */}
            {requireWitnesses && (
              <div className="space-y-4">
                <WitnessDetailsCard
                  witnessNumber={1}
                  name={w1Name}
                  onNameChange={setW1Name}
                  fatherName={w1FatherName}
                  onFatherNameChange={setW1FatherName}
                  profession={w1Profession}
                  onProfessionChange={setW1Profession}
                  email={w1Email}
                  onEmailChange={setW1Email}
                  isAbove18={w1Above18}
                  onIsAbove18Change={setW1Above18}
                  mobile={w1Mobile}
                  onMobileChange={setW1Mobile}
                  address={w1Address}
                  onAddressChange={setW1Address}
                  highlightOptionalWord={isUsedElectronicsForm}
                />

                <WitnessDetailsCard
                  witnessNumber={2}
                  name={w2Name}
                  onNameChange={setW2Name}
                  fatherName={w2FatherName}
                  onFatherNameChange={setW2FatherName}
                  profession={w2Profession}
                  onProfessionChange={setW2Profession}
                  email={w2Email}
                  onEmailChange={setW2Email}
                  isAbove18={w2Above18}
                  onIsAbove18Change={setW2Above18}
                  mobile={w2Mobile}
                  onMobileChange={setW2Mobile}
                  address={w2Address}
                  onAddressChange={setW2Address}
                  highlightOptionalWord={isUsedElectronicsForm}
                />
              </div>
            )}

            {/* Delivery Preferences: Digital vs Physical Courier vs Standard (Mixed Both) */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Delivery Preference Selection
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Digital Delivery */}
                <div
                  onClick={() => setDeliveryType('digital')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDeliveryType('digital');
                    }
                  }}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    deliveryType === 'digital'
                      ? 'bg-blue-50/75 border-blue-300'
                      : 'bg-white border-slate-200 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between w-full mb-1.5">
                    <Download className={`w-5 h-5 ${deliveryType === 'digital' ? 'text-blue-600' : 'text-slate-400'}`} />
                    <CircleIndicator checked={deliveryType === 'digital'} />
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

                {/* Physical Stamp Paper Courier */}
                <div
                  onClick={() => setDeliveryType('physical')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDeliveryType('physical');
                    }
                  }}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    deliveryType === 'physical'
                      ? 'bg-blue-50/75 border-blue-300'
                      : 'bg-white border-slate-200 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between w-full mb-1.5">
                    <Truck className={`w-5 h-5 ${deliveryType === 'physical' ? 'text-blue-600' : 'text-slate-400'}`} />
                    <CircleIndicator checked={deliveryType === 'physical'} />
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

                {/* Standard Selection: Mixed Digitally + Physically Both */}
                <div
                  onClick={() => setDeliveryType('hybrid')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDeliveryType('hybrid');
                    }
                  }}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    deliveryType === 'hybrid'
                      ? 'bg-blue-50/75 border-blue-300'
                      : 'bg-white border-slate-200 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between w-full mb-1.5">
                    <Layers className={`w-5 h-5 ${deliveryType === 'hybrid' ? 'text-blue-600' : 'text-slate-400'}`} />
                    <CircleIndicator checked={deliveryType === 'hybrid'} />
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-black">
                    Standard Selection
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-700 block mt-0.5">
                    Mixed (Digitally + Physically Both)
                  </span>
                  <ul className="mt-1 space-y-0.5 text-[11px] text-slate-500 leading-snug">
                    <li>• Digital copy received in 1-2 hours</li>
                    <li>• Physical copy received by Speed Post</li>
                  </ul>
                  <div className="mt-2 text-xs font-semibold text-blue-600">
                    +₹50 Flat Courier Charge
                  </div>
                </div>
              </div>

              {/* Physical / Standard Hybrid Delivery Alert Notice and Shipping Form */}
              {deliveryType !== 'digital' && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3 animate-fadeIn">
                  <div className="flex items-start gap-2.5 text-amber-900 text-xs sm:text-sm">
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>Important Dispatch Timeline Notice:</strong>
                      <p className="mt-0.5 text-amber-800">
                        Delivery will take <strong>2 business days</strong> for physical dispatch via Speed Post. Your digital copy will still be provided immediately within <strong>1-2 hours</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-amber-200/70 space-y-3">
                    <span className="text-xs font-bold text-amber-950 uppercase tracking-wider block">
                      Doorstep Shipping Details
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-amber-900 mb-0.5">
                          Recipient Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={shippingRecipientName}
                          onChange={(e) => setShippingRecipientName(e.target.value)}
                          placeholder={getPlaceholder('e.g. Ramesh Kumar')}
                          className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-amber-900 mb-0.5">
                          Delivery Phone Number <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          required
                          value={shippingPhone}
                          onChange={(e) => setShippingPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder={getPlaceholder('9876543210')}
                          className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <AddressFieldGroup
                      label="Delivery Shipping Address"
                      variant="standard"
                      defaultState={selectedState || 'Uttar Pradesh'}
                      value={shippingAddress}
                      onChangeAddress={(fullAddr, details) => {
                        setShippingAddress(fullAddr);
                        if (details?.pincode !== undefined) {
                          setShippingPincode(details.pincode);
                        }
                      }}
                      required
                      className="bg-white"
                      highlightOptionalWord={isUsedElectronicsForm}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Final Legal Declaration & Platform Disclaimer (Scrollable Notice + 5 Required Checkboxes) */}
            <FinalLegalDeclarationSection
              declarations={declarations}
              onChange={(next) => {
                setDeclarations(next);
                if (consentError) setConsentError(null);
              }}
              noticeVersion={consentNoticeVersion}
              context={{ documentType: selectedDocTitle }}
              errorMessage={consentError}
            />

            {/* DYNAMIC PRICING CALCULATOR (At the Bottom Right Above Action Bar) */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-3 border-b border-slate-200">
                <div>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                    Total Legal Fee &amp; Disbursements
                  </span>
                  <div className="text-xl sm:text-2xl font-black text-black mt-0.5 tabular-nums">
                    After delivery you will pay: <span className="text-blue-600">₹{pricing.totalPayable}</span>
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-xs font-bold text-emerald-700">
                    Zero Upfront Payment
                  </span>
                </div>
              </div>

              {/* Breakdown */}
              <div className="space-y-1.5 text-xs text-slate-600 tabular-nums">
                <div className="flex justify-between">
                  <span>Stamp Paper Value ({selectedState} Matrix):</span>
                  <span className="font-semibold text-slate-900">₹{pricing.stamp}</span>
                </div>
                <div className="flex justify-between">
                  <span>
                    Digital e-Sign ({isUnilateral ? '1 Party' : '2 Parties'} + GST):
                  </span>
                  <span className="font-semibold text-slate-900">₹{pricing.eSign}</span>
                </div>
                <div className="flex justify-between">
                  <span>Government e-Sign Purchasing Charges:</span>
                  <span className="font-semibold text-slate-900">₹{pricing.govtPurchasing}</span>
                </div>
                <div className="flex justify-between">
                  <span>Platform Fee (Cotex Compliance):</span>
                  <span className="font-semibold text-slate-900">₹{pricing.platformFee}</span>
                </div>
                {pricing.courierFee > 0 && (
                  <div className="flex justify-between text-blue-700 font-semibold">
                    <span>
                      {deliveryType === 'hybrid'
                        ? 'Standard Mixed Delivery (Speed Post Courier):'
                        : 'Physical Speed Post Courier Surcharge:'}
                    </span>
                    <span>+₹{pricing.courierFee}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-sm text-black">
                  <span>Total Amount Due (Post-Delivery):</span>
                  <span className="text-blue-600">₹{pricing.totalPayable}</span>
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handlePrev}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting || !declarations.every(Boolean)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs sm:text-sm shadow-md disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer transition-all"
              >
                {isSubmitting ? 'Submitting...' : 'I Agree & Submit'}
                <CheckCircle2 className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* Step Navigation Controls for Pages 1 to 4 */}
        {currentPage < 5 && (
          <div className="flex items-center justify-between pt-6 border-t border-slate-200 mt-6">
            <button
              type="button"
              onClick={currentPage === 1 ? onBack : handlePrev}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{currentPage === 1 ? 'Cancel' : 'Previous'}</span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs sm:text-sm shadow-xs cursor-pointer transition-all"
            >
              <span>Next</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
      )}
      </HorizontalSwipeContainer>
    </div>
  );
};
