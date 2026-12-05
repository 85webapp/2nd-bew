import { AddressData, CustomKeyValueTerm, UploadedDocumentPayload } from './w1Metadata';
import { AgreementValidityValue, DEFAULT_AGREEMENT_VALIDITY } from './AgreementValiditySection';
import { CompanyEntityDetails, DEFAULT_COMPANY_ENTITY_DETAILS } from './CompanyEntityFields';
import { DEFAULT_LATE_PAYMENT_FEES, LatePaymentFeesValue } from './LatePaymentFeesSection';
import { createInitialPropertyBoundaries, PropertyBoundariesState } from './PropertyBoundariesSection';
import { AddressProofDetails, DEFAULT_ADDRESS_PROOF_DETAILS } from './page4/AddressProofAffidavitPage4';
import { AntiRaggingAffidavitDetails, DEFAULT_ANTI_RAGGING_DETAILS } from './page4/AntiRaggingAffidavitPage4';
import { AntiRaggingRoleDetails, DEFAULT_ANTI_RAGGING_ROLE_DETAILS } from './page4/AntiRaggingRolePage';
import { ContentRightsDetails, DEFAULT_CONTENT_RIGHTS_DETAILS } from './page4/ContentRightsPage4';
import { CopyrightTransferDetails, DEFAULT_COPYRIGHT_TRANSFER_DETAILS } from './page4/CopyrightTransferPage4';
import { CreatorSponsorshipDetails, DEFAULT_CREATOR_SPONSORSHIP_DETAILS } from './page4/CreatorSponsorshipPage4';
import { DeclarationLetterDetails, DEFAULT_DECLARATION_LETTER_DETAILS } from './page4/DeclarationLetterPage4';
import { DEFAULT_DOB_CORRECTION_DETAILS, DobCorrectionDetails } from './page4/DobCorrectionAffidavitPage4';
import { DEFAULT_EQUIPMENT_LEASE_DETAILS, EquipmentLeaseDetails } from './page4/EquipmentLeasePage4';
import { DEFAULT_FIRST_CHILD_DETAILS, FirstChildAffidavitDetails } from './page4/FirstChildAffidavitPage4';
import { DEFAULT_FOUNDER_AGREEMENT_DETAILS, FounderAgreementDetails } from './page4/FounderAgreementPage4';
import { DEFAULT_FREELANCER_SERVICE_DETAILS, FreelancerServiceDetails } from './page4/FreelancerServicePage4';
import { DEFAULT_GAP_YEAR_DETAILS, GapYearAffidavitDetails } from './page4/GapYearAffidavitPage4';
import { DEFAULT_GENERAL_CONSENT_DETAILS, GeneralConsentDetails } from './page4/GeneralConsentPage4';
import { DEFAULT_INCOME_AFFIDAVIT_DETAILS, IncomeAffidavitDetails } from './page4/IncomeAffidavitPage4';
import { DEFAULT_LOSS_OF_DOCUMENT_DETAILS, LossOfDocumentDetails } from './page4/LossOfDocumentAffidavitPage4';
import { DEFAULT_NAME_CHANGE_DETAILS, NameChangeDetails } from './page4/NameChangeAffidavitPage4';
import { DEFAULT_MINOR_GUARDIAN_DETAILS, MinorGuardianDetails } from './page4/NameChangeMinorGuardianPage';
import { DEFAULT_NDA_DETAILS, NdaDetails } from './page4/NdaPage4';
import { DEFAULT_OLD_VEHICLE_DECLARATION_DETAILS, OldVehicleDeclarationDetails } from './page4/OldVehicleDeclarationPage4';
import { DEFAULT_PROPRIETORSHIP_DEED_DETAILS, ProprietorshipDeedDetails } from './page4/ProprietorshipDeedPage4';
import { DEFAULT_SINGLE_GIRL_CHILD_DETAILS, SingleGirlChildAffidavitDetails } from './page4/SingleGirlChildAffidavitPage4';
import { DEFAULT_UNEMPLOYMENT_DETAILS, UnemploymentAffidavitDetails } from './page4/UnemploymentAffidavitPage4';
import {
  createDefaultUsedElectronicsSalesDetails,
  UsedElectronicsSalesDetails,
} from './page4/UsedElectronicsSalesPage4';
import { DEFAULT_VIDEO_AUDIO_DETAILS, VideoAudioReleaseDetails } from './page4/VideoAudioReleasePage4';

export type W1FormKind =
  | 'document_wizard'
  | 'rent_lease'
  | 'commercial_noc'
  | 'gst_noc'
  | 'callback_request'
  | 'service_form';

export interface AdditionalFieldItem {
  key: string;
  label: string;
  value: string;
  type?: 'text' | 'checkbox';
}

export interface W1WitnessState {
  name: string;
  fatherName: string;
  profession: string;
  email: string;
  isAbove18: boolean;
  mobile: string;
  address: string;
  addressDetails: AddressData | null;
}

export function createEmptyWitness(): W1WitnessState {
  return {
    name: '',
    fatherName: '',
    profession: '',
    email: '',
    isAbove18: false,
    mobile: '',
    address: '',
    addressDetails: null,
  };
}

export interface W1CoOwner {
  id: string;
  name: string;
  fatherName?: string;
  pan: string;
  mobile?: string;
  address?: string;
}

export interface W1CoOccupant {
  id: string;
  name: string;
  fatherName: string;
  dob: string;
  pan: string;
}

export interface W1CustomClause {
  id: string;
  header: string;
  description: string;
}

export interface W1DocumentWizardState {
  kind: 'document_wizard';
  selectedDocTitle: string;
  selectedCategory: string;
  selectedState: string;
  stampProcurementMode: 'estamp' | 'physical_upload';
  physicalStampFile: UploadedDocumentPayload | null;
  stampValue: number;
  customStampValue: string;
  stampCostBorneBy: string;
  customSplitText: string;

  // Page 2 - First Party
  firstPartyType: 'Individual' | 'Company / Firm';
  firstPartyName: string;
  firstPartyFatherName: string;
  firstPartyDobOrAge: string;
  firstPartyPan: string;
  firstPartyEmail: string;
  firstPartyMobile: string;
  firstPartyAddress: string;
  firstPartyAddressDetails: AddressData | null;
  firstPartyCompanyName: string;
  firstPartySignatoryName: string;
  firstPartyDesignation: string;
  firstPartyCustomDesignation: string;
  firstPartyIncorporationDate: string;
  firstPartyCompanyDetails: CompanyEntityDetails;
  firstPartyEntityAuthConfirmed: boolean;
  firstChildDeponentRelation: 'Father' | 'Mother' | 'Other Guardian' | '';
  firstChildDeponentOtherRelation: string;

  // Conditional Role / Guardian Pages
  minorGuardianDetails: MinorGuardianDetails;
  antiRaggingRoleDetails: AntiRaggingRoleDetails;

  // Page 3 - Second Party
  secondPartyType: 'Individual' | 'Company / Firm';
  secondPartyName: string;
  secondPartyFatherName: string;
  secondPartyDobOrAge: string;
  secondPartyPan: string;
  secondPartyEmail: string;
  secondPartyMobile: string;
  secondPartyAddress: string;
  secondPartyAddressDetails: AddressData | null;
  secondPartyCompanyName: string;
  secondPartySignatoryName: string;
  secondPartyDesignation: string;
  secondPartyCustomDesignation: string;
  secondPartyIncorporationDate: string;
  secondPartyCompanyDetails: CompanyEntityDetails;
  secondPartyEntityAuthConfirmed: boolean;

  // Page 4 - Generic fallback & shared clauses
  purposeSummary: string;
  considerationAmount: string;
  jurisdictionCity: string;
  effectiveDate: string;
  terminationNoticeDays: string;
  agreementValidity: AgreementValidityValue;
  signatoryAuthorized: boolean;
  customClauses: W1CustomClause[];
  customTerms: CustomKeyValueTerm[];

  // Page 4 - 23 Dedicated Document Details
  contentRightsDetails: ContentRightsDetails;
  copyrightTransferDetails: CopyrightTransferDetails;
  creatorSponsorshipDetails: CreatorSponsorshipDetails;
  freelancerDetails: FreelancerServiceDetails;
  ndaDetails: NdaDetails;
  videoAudioDetails: VideoAudioReleaseDetails;
  proprietorshipDetails: ProprietorshipDeedDetails;
  founderDetails: FounderAgreementDetails;
  equipmentLeaseDetails: EquipmentLeaseDetails;
  generalConsentDetails: GeneralConsentDetails;
  declarationLetterDetails: DeclarationLetterDetails;
  oldVehicleDetails: OldVehicleDeclarationDetails;
  usedElectronicsDetails: UsedElectronicsSalesDetails;
  nameChangeDetails: NameChangeDetails;
  nameChangeProofFile: UploadedDocumentPayload | null;
  addressProofDetails: AddressProofDetails;
  dobCorrectionDetails: DobCorrectionDetails;
  lossOfDocumentDetails: LossOfDocumentDetails;
  antiRaggingDetails: AntiRaggingAffidavitDetails;
  gapYearDetails: GapYearAffidavitDetails;
  incomeAffidavitDetails: IncomeAffidavitDetails;
  unemploymentDetails: UnemploymentAffidavitDetails;
  firstChildDetails: FirstChildAffidavitDetails;
  singleGirlChildDetails: SingleGirlChildAffidavitDetails;

  // Page 5 - Witnesses & Delivery
  witness1: W1WitnessState;
  witness2: W1WitnessState;
  deliveryPreference: 'digital' | 'physical' | 'hybrid';
  shippingRecipientName?: string;
  shippingAddress: string;
  shippingPincode: string;
  shippingPhone: string;
  pricing?: {
    stamp?: number;
    effectiveStamp?: number;
    eSign?: number;
    govtPurchasing?: number;
    platformFee?: number;
    courierFee?: number;
    totalPayable?: number;
  } | null;

  additionalFields: AdditionalFieldItem[];
}

export interface W1RentLeaseState {
  kind: 'rent_lease';
  docTitle: string;
  docCategory: 'residential' | 'commercial';
  selectedState: string;
  tenancyPurpose: 'residential' | 'commercial' | 'mixed';
  mixedUseArea: string;
  stampProcurementMode: 'estamp' | 'physical_upload';
  physicalStampFile: UploadedDocumentPayload | null;
  stampValue: number;
  customStampValue: string;
  stampCostBorneBy: string;
  customSplitText: string;

  // Page 2 - Landlord
  landlordEntityType: string;
  landlordName: string;
  landlordFatherName: string;
  landlordDob: string;
  landlordPan: string;
  landlordMobile: string;
  landlordEmail: string;
  landlordAddress: string;
  landlordAddressDetails: AddressData | null;
  landlordSignatoryName: string;
  landlordDesignation: string;
  landlordCustomDesignation: string;
  landlordIncorporationDate: string;
  landlordCompanyDetails: CompanyEntityDetails;
  landlordEntityAuthConfirmed: boolean;
  coOwners: W1CoOwner[];
  isSignedThroughPOA: boolean;
  poaHolderName: string;
  poaHolderFatherName: string;
  poaDate: string;
  poaRegistrationDetails: string;
  poaFile: UploadedDocumentPayload | null;
  ownershipProofType: string;
  propertyDocFile: UploadedDocumentPayload | null;

  // Page 3 - Tenant
  tenantName: string;
  tenantFatherName: string;
  tenantDob: string;
  tenantPan: string;
  tenantMobile: string;
  tenantEmail: string;
  tenantAddress: string;
  tenantAddressDetails: AddressData | null;
  coOccupants: W1CoOccupant[];
  commSubType: string;
  commCompanyName: string;
  commSignatoryName: string;
  commSignatoryFatherName: string;
  commDesignation: string;
  commCustomDesignation: string;
  commPan: string;
  commCin: string;
  commGstin: string;
  commIncDate: string;
  commAuthDate: string;
  commEmail: string;
  commMobile: string;
  commRegisteredAddress: string;
  commRegisteredAddressDetails: AddressData | null;
  commEntityAuthConfirmed: boolean;
  authDocFile: UploadedDocumentPayload | null;

  // Page 4 - Property Details
  propertyAddress: string;
  propertyType: string;
  furnishingStatus: 'Unfurnished' | 'Semi-Furnished' | 'Fully Furnished';
  furnishedItems: string;
  buildingBoundaries: PropertyBoundariesState;

  // Page 5 - Lease Terms & Clauses
  leaseTenure: string;
  customTenure: string;
  leaseStartDate: string;
  monthlyRent: string;
  rentDueDate: string;
  securityDeposit: string;
  noticePeriod: string;
  paymentMode: string;
  utilityBillsPaidByTenant: string[];
  societyMaintenanceBy: string;
  maintenanceAmount: string;
  smallRepairCostBy: string;
  bigRepairCostBy: string;
  rentEscalation: string;
  delayedRentInterest: string;
  clauseSubletting: boolean;
  clausePetsAllowed: boolean;
  clauseStructural: boolean;
  clauseInspection: boolean;
  clauseForceMajeure: boolean;
  lockInPeriod: 'Yes' | 'No';
  lockInDuration: string;
  lockInFine: string;
  latePaymentFees: LatePaymentFeesValue;
  signatoryAuthorized: boolean;
  customClauses: W1CustomClause[];

  // Page 6 - Witnesses & Delivery
  witness1: W1WitnessState;
  witness2: W1WitnessState;
  deliveryPreference: 'digital' | 'physical' | 'hybrid';
  shippingAddress: string;
  shippingPincode: string;
  shippingPhone: string;
  pricing?: {
    stamp?: number;
    effectiveStamp?: number;
    eSign?: number;
    govtPurchasing?: number;
    platformFee?: number;
    courierFee?: number;
    totalPayable?: number;
  } | null;

  additionalFields: AdditionalFieldItem[];
}

export interface W1CommercialNocState {
  kind: 'commercial_noc';
  docTitle: string;
  selectedState: string;
  purposes: string[];
  propertyClassification: string;
  stampProcurementMode: 'estamp' | 'physical_upload';
  physicalStampFile: UploadedDocumentPayload | null;
  stampValue: number;
  customStampValue: string;
  stampCostBorneBy: string;
  customSplitText: string;

  // Page 2 - Landlord / Licensor
  landlordOwnershipType: string;
  landlordName: string;
  landlordFatherName: string;
  landlordDobOrAge: string;
  landlordPan: string;
  landlordMobile: string;
  landlordEmail: string;
  landlordAddress: string;
  landlordAddressDetails: AddressData | null;
  coOwners: W1CoOwner[];
  landlordCompanyName: string;
  landlordRegNo: string;
  landlordGstin: string;
  landlordIncDate: string;
  landlordDesignation: string;
  landlordAuthDate: string;
  landlordEntityAuthConfirmed: boolean;
  clearTitleDeclared: boolean;

  // Page 3 - Grantee Business
  businessConstitution: string;
  proposedBusinessName: string;
  granteeLegalName: string;
  granteePan: string;
  granteeCin: string;
  granteeGstin: string;
  granteeIncDate: string;
  granteeEmail: string;
  natureOfOperations: string;
  customNatureOfOperations: string;
  granteeAddress: string;
  granteeAddressDetails: AddressData | null;
  granteeSignatoryName: string;
  granteeSignatoryFatherName: string;
  granteeDesignation: string;
  granteeAuthDate: string;
  authorizationDocFile: UploadedDocumentPayload | null;
  granteeEntityAuthConfirmed: boolean;

  // Page 3B - Premises
  premisesAddress: string;
  wardNumber: string;
  propertyTaxAssessmentNo: string;
  superBuiltupArea: string;
  carpetArea: string;
  buildingBoundaries: PropertyBoundariesState;

  // Page 4 - Clearances & Clauses
  clauseMultiAgency: boolean;
  clausePhysicalVerification: boolean;
  clauseSignboard: boolean;
  clauseBooks: boolean;
  clauseStructural: boolean;
  clauseFssai: boolean;
  clauseFireSafety: boolean;
  clauseHealthTrade: boolean;
  meterLoadConsent: boolean;
  nocDuration: string;
  customNocDuration: string;
  sublettingPermission: 'Not Allowed' | 'Allowed' | '';
  propertyTaxEscalation: string;
  landlordIndemnityAccepted: boolean;
  signatoryAuthorized: boolean;
  customNocClauses: W1CustomClause[];

  // Page 5 - Witnesses & Delivery
  witness1: W1WitnessState;
  witness2: W1WitnessState;
  deliveryPreference: 'digital' | 'physical' | 'hybrid';
  shippingAddress: string;
  shippingPincode: string;
  shippingPhone: string;
  pricing?: {
    stamp?: number;
    effectiveStamp?: number;
    eSign?: number;
    govtPurchasing?: number;
    platformFee?: number;
    courierFee?: number;
    totalPayable?: number;
  } | null;

  additionalFields: AdditionalFieldItem[];
}

export interface W1GstNocState {
  kind: 'gst_noc';
  docTitle: string;
  premisesType: string;
  selectedState: string;
  stampProcurementMode: 'estamp' | 'physical_upload';
  physicalStampFile: UploadedDocumentPayload | null;
  stampValue: number;
  customStampValue: string;
  stampCostBorneBy: string;
  customSplitText: string;

  // Page 2 - Landlord
  ownershipStatus: string;
  landlordName: string;
  landlordFatherName: string;
  landlordPan: string;
  landlordMobile: string;
  landlordEmail: string;
  landlordAddress: string;
  landlordAddressDetails: AddressData | null;
  coOwners: W1CoOwner[];
  corpSubType: string;
  corpCompanyName: string;
  corpCin: string;
  corpGstin: string;
  corpIncDate: string;
  corpDesignation: string;
  corpAuthDate: string;
  landlordEntityAuthConfirmed: boolean;
  boardResolutionFile: UploadedDocumentPayload | null;

  // Page 3 - Grantee GST Entity
  constitutionOfBusiness: string;
  proposedTradeName: string;
  legalBusinessName: string;
  granteePan: string;
  granteeEmail: string;
  granteeCin: string;
  granteeGstin: string;
  granteeIncDate: string;
  granteeAddress: string;
  granteeAddressDetails: AddressData | null;
  applicantName: string;
  granteeDesignation: string;
  granteeAuthDate: string;
  signingAuthorityFile: UploadedDocumentPayload | null;
  granteeEntityAuthConfirmed: boolean;

  // Page 3B - Premises & Utility Doc
  premisesAddress: string;
  wardNumber: string;
  propertyTaxAssessmentNo: string;
  buildingBoundaries: PropertyBoundariesState;
  ownershipDocType: string;
  utilityDocFile: UploadedDocumentPayload | null;
  docOwnerNameString: string;

  // Page 4 - Statutory Clauses
  clauseRule9Physical: boolean;
  clauseRule18Banner: boolean;
  clauseSec35Books: boolean;
  clauseTaxIndemnity: boolean;
  clauseSubmeterConsent: boolean;
  agreementValidity: AgreementValidityValue;
  signatoryAuthorized: boolean;
  customGstClauses: W1CustomClause[];

  // Page 5 - Delivery (NO witnesses)
  deliveryPreference: 'digital' | 'physical' | 'hybrid';
  shippingAddress: string;
  shippingPincode: string;
  shippingPhone: string;
  pricing?: {
    stamp?: number;
    effectiveStamp?: number;
    eSign?: number;
    govtPurchasing?: number;
    platformFee?: number;
    courierFee?: number;
    totalPayable?: number;
  } | null;

  additionalFields: AdditionalFieldItem[];
}

export interface W1CallbackRequestState {
  kind: 'callback_request';
  subMode: 'document' | 'registration';
  selectedItem: string;
  categoryLabel: string;
  fullName: string;
  mobile: string;
  email: string;
  pincode: string;
  stateName: string;
  customState: string;
  district: string;
  relatedQuestion: string;
  relatedAnswer: string;
  documentChecklist: Array<{ id: string; label: string; checked: boolean }>;
  additionalFields: AdditionalFieldItem[];
}

export interface W1ServiceFormState {
  kind: 'service_form';
  categoryId: string;
  categoryTitle: string;
  selectedTitle: string;
  name: string;
  phone: string;
  email: string;

  // Insurance
  vehicleNumber: string;
  chassisNumber: string;
  engineNumber: string;
  policyExpired: 'yes' | 'no';
  policyType: 'comprehensive' | 'third_party';
  insuranceNotes: string;

  // GST Filing
  gstin: string;
  gstFrequency: 'monthly' | 'quarterly';
  selectedMonths: string[];
  selectedQuarter: string;

  // ITR Filing
  panNumber: string;
  assessmentYear: string;
  incomeSource: string;
  taxAddress: string;

  // Other Filing
  otherFilingAddress: string;
  whichFilingDetails: string;

  // Registrations / General fallback
  businessName: string;
  businessActivity: string;
  businessAddress: string;
  generalDetails: string;
  documentChecklist: Array<{ id: string; label: string; checked: boolean }>;

  additionalFields: AdditionalFieldItem[];
}

export type W1FormState =
  | W1DocumentWizardState
  | W1RentLeaseState
  | W1CommercialNocState
  | W1GstNocState
  | W1CallbackRequestState
  | W1ServiceFormState;

export function createDefaultDocumentWizardState(
  docTitle = 'Used Electronics/Gadget Sales and Purchase Agreement',
  category = 'Legal Documents'
): W1DocumentWizardState {
  return {
    kind: 'document_wizard',
    selectedDocTitle: docTitle,
    selectedCategory: category,
    selectedState: 'Uttar Pradesh',
    stampProcurementMode: 'estamp',
    physicalStampFile: null,
    stampValue: 100,
    customStampValue: '',
    stampCostBorneBy: 'First Party',
    customSplitText: '',

    firstPartyType: 'Individual',
    firstPartyName: '',
    firstPartyFatherName: '',
    firstPartyDobOrAge: '',
    firstPartyPan: '',
    firstPartyEmail: '',
    firstPartyMobile: '',
    firstPartyAddress: '',
    firstPartyAddressDetails: null,
    firstPartyCompanyName: '',
    firstPartySignatoryName: '',
    firstPartyDesignation: 'Authorized Signatory',
    firstPartyCustomDesignation: '',
    firstPartyIncorporationDate: '',
    firstPartyCompanyDetails: { ...DEFAULT_COMPANY_ENTITY_DETAILS },
    firstPartyEntityAuthConfirmed: false,
    firstChildDeponentRelation: '',
    firstChildDeponentOtherRelation: '',

    minorGuardianDetails: {
      ...DEFAULT_MINOR_GUARDIAN_DETAILS,
      father: { ...DEFAULT_MINOR_GUARDIAN_DETAILS.father },
      mother: { ...DEFAULT_MINOR_GUARDIAN_DETAILS.mother },
    },
    antiRaggingRoleDetails: {
      ...DEFAULT_ANTI_RAGGING_ROLE_DETAILS,
      parentGuardian: { ...DEFAULT_ANTI_RAGGING_ROLE_DETAILS.parentGuardian },
    },

    secondPartyType: 'Individual',
    secondPartyName: '',
    secondPartyFatherName: '',
    secondPartyDobOrAge: '',
    secondPartyPan: '',
    secondPartyEmail: '',
    secondPartyMobile: '',
    secondPartyAddress: '',
    secondPartyAddressDetails: null,
    secondPartyCompanyName: '',
    secondPartySignatoryName: '',
    secondPartyDesignation: 'Authorized Signatory',
    secondPartyCustomDesignation: '',
    secondPartyIncorporationDate: '',
    secondPartyCompanyDetails: { ...DEFAULT_COMPANY_ENTITY_DETAILS },
    secondPartyEntityAuthConfirmed: false,

    purposeSummary: '',
    considerationAmount: '',
    jurisdictionCity: '',
    effectiveDate: '',
    terminationNoticeDays: '',
    agreementValidity: { ...DEFAULT_AGREEMENT_VALIDITY },
    signatoryAuthorized: false,
    customClauses: [],
    customTerms: [],

    contentRightsDetails: { ...DEFAULT_CONTENT_RIGHTS_DETAILS },
    copyrightTransferDetails: { ...DEFAULT_COPYRIGHT_TRANSFER_DETAILS },
    creatorSponsorshipDetails: { ...DEFAULT_CREATOR_SPONSORSHIP_DETAILS },
    freelancerDetails: { ...DEFAULT_FREELANCER_SERVICE_DETAILS },
    ndaDetails: { ...DEFAULT_NDA_DETAILS },
    videoAudioDetails: { ...DEFAULT_VIDEO_AUDIO_DETAILS },
    proprietorshipDetails: { ...DEFAULT_PROPRIETORSHIP_DEED_DETAILS },
    founderDetails: { ...DEFAULT_FOUNDER_AGREEMENT_DETAILS },
    equipmentLeaseDetails: { ...DEFAULT_EQUIPMENT_LEASE_DETAILS },
    generalConsentDetails: { ...DEFAULT_GENERAL_CONSENT_DETAILS },
    declarationLetterDetails: { ...DEFAULT_DECLARATION_LETTER_DETAILS },
    oldVehicleDetails: { ...DEFAULT_OLD_VEHICLE_DECLARATION_DETAILS },
    usedElectronicsDetails: createDefaultUsedElectronicsSalesDetails(),
    nameChangeDetails: { ...DEFAULT_NAME_CHANGE_DETAILS },
    nameChangeProofFile: null,
    addressProofDetails: { ...DEFAULT_ADDRESS_PROOF_DETAILS },
    dobCorrectionDetails: { ...DEFAULT_DOB_CORRECTION_DETAILS },
    lossOfDocumentDetails: { ...DEFAULT_LOSS_OF_DOCUMENT_DETAILS },
    antiRaggingDetails: { ...DEFAULT_ANTI_RAGGING_DETAILS },
    gapYearDetails: { ...DEFAULT_GAP_YEAR_DETAILS },
    incomeAffidavitDetails: { ...DEFAULT_INCOME_AFFIDAVIT_DETAILS },
    unemploymentDetails: { ...DEFAULT_UNEMPLOYMENT_DETAILS },
    firstChildDetails: { ...DEFAULT_FIRST_CHILD_DETAILS },
    singleGirlChildDetails: { ...DEFAULT_SINGLE_GIRL_CHILD_DETAILS },

    witness1: createEmptyWitness(),
    witness2: createEmptyWitness(),
    deliveryPreference: 'digital',
    shippingRecipientName: '',
    shippingAddress: '',
    shippingPincode: '',
    shippingPhone: '',
    pricing: null,

    additionalFields: [],
  };
}

export function createDefaultRentLeaseState(
  docTitle = '11th Month Rent Agreement',
  docCategory: 'residential' | 'commercial' = 'residential'
): W1RentLeaseState {
  return {
    kind: 'rent_lease',
    docTitle,
    docCategory,
    selectedState: 'Uttar Pradesh',
    tenancyPurpose: docCategory === 'commercial' ? 'commercial' : 'residential',
    mixedUseArea: '',
    stampProcurementMode: 'estamp',
    physicalStampFile: null,
    stampValue: docCategory === 'commercial' ? 500 : 100,
    customStampValue: '',
    stampCostBorneBy: 'First Party (Landlord)',
    customSplitText: '',

    landlordEntityType: 'Individual',
    landlordName: '',
    landlordFatherName: '',
    landlordDob: '',
    landlordPan: '',
    landlordMobile: '',
    landlordEmail: '',
    landlordAddress: '',
    landlordAddressDetails: null,
    landlordSignatoryName: '',
    landlordDesignation: 'Authorized Signatory',
    landlordCustomDesignation: '',
    landlordIncorporationDate: '',
    landlordCompanyDetails: { ...DEFAULT_COMPANY_ENTITY_DETAILS },
    landlordEntityAuthConfirmed: false,
    coOwners: [],
    isSignedThroughPOA: false,
    poaHolderName: '',
    poaHolderFatherName: '',
    poaDate: '',
    poaRegistrationDetails: '',
    poaFile: null,
    ownershipProofType: 'Registered Sale Deed / Conveyance Deed',
    propertyDocFile: null,

    tenantName: '',
    tenantFatherName: '',
    tenantDob: '',
    tenantPan: '',
    tenantMobile: '',
    tenantEmail: '',
    tenantAddress: '',
    tenantAddressDetails: null,
    coOccupants: [],
    commSubType: 'Private Limited Company (Pvt Ltd)',
    commCompanyName: '',
    commSignatoryName: '',
    commSignatoryFatherName: '',
    commDesignation: 'Director',
    commCustomDesignation: '',
    commPan: '',
    commCin: '',
    commGstin: '',
    commIncDate: '',
    commAuthDate: '',
    commEmail: '',
    commMobile: '',
    commRegisteredAddress: '',
    commRegisteredAddressDetails: null,
    commEntityAuthConfirmed: false,
    authDocFile: null,

    propertyAddress: '',
    propertyType: docCategory === 'commercial' ? 'Commercial Shop / Office Space' : '2 BHK Apartment',
    furnishingStatus: 'Semi-Furnished',
    furnishedItems: '',
    buildingBoundaries: createInitialPropertyBoundaries(),

    leaseTenure: docCategory === 'commercial' ? '3 Years (36 Months)' : '11 Months',
    customTenure: '',
    leaseStartDate: '',
    monthlyRent: '',
    rentDueDate: '5th of every calendar month',
    securityDeposit: '',
    noticePeriod: '1 Month',
    paymentMode: 'UPI / NetBanking / Bank Transfer',
    utilityBillsPaidByTenant: [],
    societyMaintenanceBy: 'Paid by Tenant Directly',
    maintenanceAmount: '',
    smallRepairCostBy: 'Tenant',
    bigRepairCostBy: 'Landlord',
    rentEscalation: '5% Annually',
    delayedRentInterest: '12% per annum',
    clauseSubletting: false,
    clausePetsAllowed: false,
    clauseStructural: false,
    clauseInspection: false,
    clauseForceMajeure: false,
    lockInPeriod: 'No',
    lockInDuration: '',
    lockInFine: '',
    latePaymentFees: { ...DEFAULT_LATE_PAYMENT_FEES },
    signatoryAuthorized: false,
    customClauses: [],

    witness1: createEmptyWitness(),
    witness2: createEmptyWitness(),
    deliveryPreference: 'digital',
    shippingAddress: '',
    shippingPincode: '',
    shippingPhone: '',
    pricing: null,

    additionalFields: [],
  };
}

export function createDefaultCommercialNocState(
  docTitle = 'Landlord NOC for Commercial & Business Setup'
): W1CommercialNocState {
  return {
    kind: 'commercial_noc',
    docTitle,
    selectedState: 'Uttar Pradesh',
    purposes: ['gst_reg', 'biz_license'],
    propertyClassification: 'Commercial Shop / Showroom',
    stampProcurementMode: 'estamp',
    physicalStampFile: null,
    stampValue: 100,
    customStampValue: '',
    stampCostBorneBy: 'First Party (Landlord / Owner)',
    customSplitText: '',

    landlordOwnershipType: 'Sole Individual',
    landlordName: '',
    landlordFatherName: '',
    landlordDobOrAge: '',
    landlordPan: '',
    landlordMobile: '',
    landlordEmail: '',
    landlordAddress: '',
    landlordAddressDetails: null,
    coOwners: [],
    landlordCompanyName: '',
    landlordRegNo: '',
    landlordGstin: '',
    landlordIncDate: '',
    landlordDesignation: 'Director',
    landlordAuthDate: '',
    landlordEntityAuthConfirmed: false,
    clearTitleDeclared: false,

    businessConstitution: 'Sole Proprietorship Firm',
    proposedBusinessName: '',
    granteeLegalName: '',
    granteePan: '',
    granteeCin: '',
    granteeGstin: '',
    granteeIncDate: '',
    granteeEmail: '',
    natureOfOperations: 'Retail / Trading & General Merchandise',
    customNatureOfOperations: '',
    granteeAddress: '',
    granteeAddressDetails: null,
    granteeSignatoryName: '',
    granteeSignatoryFatherName: '',
    granteeDesignation: 'Director',
    granteeAuthDate: '',
    authorizationDocFile: null,
    granteeEntityAuthConfirmed: false,

    premisesAddress: '',
    wardNumber: '',
    propertyTaxAssessmentNo: '',
    superBuiltupArea: '',
    carpetArea: '',
    buildingBoundaries: createInitialPropertyBoundaries(),

    clauseMultiAgency: false,
    clausePhysicalVerification: false,
    clauseSignboard: false,
    clauseBooks: false,
    clauseStructural: false,
    clauseFssai: false,
    clauseFireSafety: false,
    clauseHealthTrade: false,
    meterLoadConsent: false,
    nocDuration: 'Co-terminus with Tenancy',
    customNocDuration: '',
    sublettingPermission: 'Not Allowed',
    propertyTaxEscalation: 'Borne by Landlord',
    landlordIndemnityAccepted: false,
    signatoryAuthorized: false,
    customNocClauses: [],

    witness1: createEmptyWitness(),
    witness2: createEmptyWitness(),
    deliveryPreference: 'digital',
    shippingAddress: '',
    shippingPincode: '',
    shippingPhone: '',
    pricing: null,

    additionalFields: [],
  };
}

export function createDefaultGstNocState(
  docTitle = 'Landlord NOC for GST Registration'
): W1GstNocState {
  return {
    kind: 'gst_noc',
    docTitle,
    premisesType: 'Commercial Building / Shop / Office',
    selectedState: 'Uttar Pradesh',
    stampProcurementMode: 'estamp',
    physicalStampFile: null,
    stampValue: 100,
    customStampValue: '',
    stampCostBorneBy: 'First Party (Landlord / Owner)',
    customSplitText: '',

    ownershipStatus: 'Sole Owner',
    landlordName: '',
    landlordFatherName: '',
    landlordPan: '',
    landlordMobile: '',
    landlordEmail: '',
    landlordAddress: '',
    landlordAddressDetails: null,
    coOwners: [],
    corpSubType: 'Private Limited Company (Pvt Ltd)',
    corpCompanyName: '',
    corpCin: '',
    corpGstin: '',
    corpIncDate: '',
    corpDesignation: 'Director',
    corpAuthDate: '',
    landlordEntityAuthConfirmed: false,
    boardResolutionFile: null,

    constitutionOfBusiness: 'Sole Proprietorship Firm',
    proposedTradeName: '',
    legalBusinessName: '',
    granteePan: '',
    granteeEmail: '',
    granteeCin: '',
    granteeGstin: '',
    granteeIncDate: '',
    granteeAddress: '',
    granteeAddressDetails: null,
    applicantName: '',
    granteeDesignation: 'Director',
    granteeAuthDate: '',
    signingAuthorityFile: null,
    granteeEntityAuthConfirmed: false,

    premisesAddress: '',
    wardNumber: '',
    propertyTaxAssessmentNo: '',
    buildingBoundaries: createInitialPropertyBoundaries(),
    ownershipDocType: 'Electricity Bill (Not older than 2 months)',
    utilityDocFile: null,
    docOwnerNameString: '',

    clauseRule9Physical: false,
    clauseRule18Banner: false,
    clauseSec35Books: false,
    clauseTaxIndemnity: false,
    clauseSubmeterConsent: false,
    agreementValidity: { ...DEFAULT_AGREEMENT_VALIDITY },
    signatoryAuthorized: false,
    customGstClauses: [],

    deliveryPreference: 'digital',
    shippingAddress: '',
    shippingPincode: '',
    shippingPhone: '',
    pricing: null,

    additionalFields: [],
  };
}

export function createDefaultCallbackRequestState(
  selectedItem = 'GST Registration',
  subMode: 'document' | 'registration' = 'registration'
): W1CallbackRequestState {
  return {
    kind: 'callback_request',
    subMode,
    selectedItem,
    categoryLabel: subMode === 'registration' ? 'Registrations' : 'Agreements & Affidavits',
    fullName: '',
    mobile: '',
    email: '',
    pincode: '',
    stateName: 'Uttar Pradesh',
    customState: '',
    district: '',
    relatedQuestion: '',
    relatedAnswer: '',
    documentChecklist: [],
    additionalFields: [],
  };
}

export function createDefaultServiceFormState(
  categoryId = 'insurance',
  categoryTitle = 'Insurance',
  selectedTitle = 'Four-Wheeler Car Insurance'
): W1ServiceFormState {
  return {
    kind: 'service_form',
    categoryId,
    categoryTitle,
    selectedTitle,
    name: '',
    phone: '',
    email: '',

    vehicleNumber: '',
    chassisNumber: '',
    engineNumber: '',
    policyExpired: 'no',
    policyType: 'comprehensive',
    insuranceNotes: '',

    gstin: '',
    gstFrequency: 'monthly',
    selectedMonths: [],
    selectedQuarter: 'Q2 (Jul - Sep 2026)',

    panNumber: '',
    assessmentYear: 'AY 2026-27 (FY 2025-26)',
    incomeSource: 'Salary',
    taxAddress: '',

    otherFilingAddress: '',
    whichFilingDetails: '',

    businessName: '',
    businessActivity: '',
    businessAddress: '',
    generalDetails: '',
    documentChecklist: [],

    additionalFields: [],
  };
}
