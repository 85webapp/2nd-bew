import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { WhiteSelect } from '../WhiteSelect';
import { TopicHeader } from '../TopicHeader';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { SmartDatePicker } from '../DateOfBirthPicker';
import {
  AgreementValiditySection,
  AgreementValidityValue,
  DEFAULT_AGREEMENT_VALIDITY,
  isAgreementValidityValid
} from '../AgreementValiditySection';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS,
  SUBQUESTION_DIVIDER_CLASS
} from '../OptionControl';
import { useW1Mode } from '../w1Metadata';

export interface EquipmentLeaseDetails {
  leasePeriod: string;
  equipmentType: string;
  mainWorkFunction: string;
  serialModelNumber: string;
  otherMarksAccessories: string;
  quantityUnits: string;
  conditionAtHandover: string;
  conditionUsedExplain: string;
  conditionRepairExplain: string;
  allowedWorkPurpose: string;
  disallowedWork: string;
  leaseStartDate: string;
  locationSiteArea: string;
  rentMode: '' | 'fixed_periodic' | 'lumpsum' | 'free';
  fixedRentAmount: string;
  fixedRentPeriod: 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';
  lumpsumAmount: string;
  lumpsumPaymentDate: string;
  rentPaymentCountedHow: string[];
  freeRentCondition: string;
  securityDepositType: '' | 'none' | 'yes_taken';
  securityDepositAmount: string;
  depositRefundPolicy: string;
  depositRefundCustom: string;
  maintenanceResponsibility: string;
  maintenanceSpecialCondition: string;
  maintenanceCustomParty: 'Owner' | 'User' | 'Shared 50-50%';
  maintenanceCustomDetail: string;
  damageResponsibilities: string[];
  hasDamageExtraDetails: boolean;
  damageExtraDetails: string;
  subLeaseRule: string;
  subLeasePermissionCondition: string;
  cancelNoticeNumber: string;
  cancelNoticeUnit: 'Day' | 'Week' | 'Month' | 'Year';
  returnConditions: string[];
  returnConditionNote: string;
  disputeMethod: string;
  disputeCityState: string;
  writtenRulesChecks: string[];
  noticeMethods: string[];
  agreementValidity: AgreementValidityValue;
  hasOwnRules: '' | 'Yes' | 'No';
  ownRules: string[];
  ownRuleDraft: string;
}

export const EQUIPMENT_LEASE_PERIOD_OPTIONS = [
  '1 Month',
  '2 Months',
  '3 Months',
  '4 Months',
  '5 Months',
  '6 Months',
  '7 Months',
  '8 Months',
  '9 Months',
  '10 Months',
  '11 Months'
];

export const EQUIPMENT_CONDITION_OPTIONS = [
  'Brand New / Unused',
  'Good Working Condition',
  'Used / Running Condition',
  'Needs Repair / As Is'
];

export const EQUIPMENT_RENT_COUNTED_OPTIONS = [
  'Online transfer / Bank receipt',
  'Cash with signed receipt',
  'Cheque with cleared'
];

export const EQUIPMENT_DEPOSIT_REFUND_OPTIONS = [
  'Return after safe equipment return and clearing all dues',
  'Adjust against final rent / damages as agreed',
  'Custom return condition'
];

export const EQUIPMENT_MAINTENANCE_OPTIONS = [
  'User handles routine care, running cost, and damage repair during use',
  'Owner handles major maintenance/repairs and User handles daily use/running cost',
  'Custom Arrangement'
];

export const EQUIPMENT_DAMAGE_OPTIONS = [
  "User is responsible for damage, loss, or theft while in User's possession and control.",
  'User must inform Owner immediately in writing if any damage, accident, or theft happens.'
];

export const EQUIPMENT_SUBLEASE_OPTIONS = [
  'Not allowed without prior written permission from Owner',
  'Allowed only with written consent of Owner'
];

export const EQUIPMENT_RETURN_CONDITION_OPTIONS = [
  'Must be returned in agreed working condition (normal wear and tear allowed)',
  'Return transport, handover cost, and place as agreed'
];

export const EQUIPMENT_DISPUTE_OPTIONS = [
  'Try to settle together in writing first',
  'As per courts / rules of the state or city where the agreement is made',
  'As per law'
];

export const EQUIPMENT_WRITTEN_RULES_OPTIONS = [
  'Only what is written in this agreement counts; old verbal talks do not count.',
  'Any changes later must be in writing agreed by both parties.'
];

export const EQUIPMENT_NOTICE_METHOD_OPTIONS = [
  'By email or address given above',
  'By email or post (Speed Post / Registered Post)',
  'By any clear written message'
];

const NUMBERS_1_TO_31 = Array.from({ length: 31 }, (_, i) => String(i + 1));

export const DEFAULT_EQUIPMENT_LEASE_DETAILS: EquipmentLeaseDetails = {
  leasePeriod: '',
  equipmentType: '',
  mainWorkFunction: '',
  serialModelNumber: '',
  otherMarksAccessories: '',
  quantityUnits: '',
  conditionAtHandover: '',
  conditionUsedExplain: '',
  conditionRepairExplain: '',
  allowedWorkPurpose: '',
  disallowedWork: '',
  leaseStartDate: '',
  locationSiteArea: '',
  rentMode: '',
  fixedRentAmount: '',
  fixedRentPeriod: 'Monthly',
  lumpsumAmount: '',
  lumpsumPaymentDate: '',
  rentPaymentCountedHow: [],
  freeRentCondition: '',
  securityDepositType: '',
  securityDepositAmount: '',
  depositRefundPolicy: '',
  depositRefundCustom: '',
  maintenanceResponsibility: '',
  maintenanceSpecialCondition: '',
  maintenanceCustomParty: 'Owner',
  maintenanceCustomDetail: '',
  damageResponsibilities: [],
  hasDamageExtraDetails: false,
  damageExtraDetails: '',
  subLeaseRule: '',
  subLeasePermissionCondition: '',
  cancelNoticeNumber: '15',
  cancelNoticeUnit: 'Day',
  returnConditions: [],
  returnConditionNote: '',
  disputeMethod: '',
  disputeCityState: '',
  writtenRulesChecks: [...EQUIPMENT_WRITTEN_RULES_OPTIONS],
  noticeMethods: [],
  agreementValidity: DEFAULT_AGREEMENT_VALIDITY,
  hasOwnRules: '',
  ownRules: [],
  ownRuleDraft: ''
};

export function getEffectiveEquipmentLeaseOwnRules(d: EquipmentLeaseDetails): string[] {
  const draft = d.ownRuleDraft.trim();
  return draft ? [...d.ownRules, draft] : d.ownRules;
}

export function formatEquipmentRentSummary(d: EquipmentLeaseDetails): string {
  if (d.rentMode === 'fixed_periodic') {
    const counted = d.rentPaymentCountedHow.length > 0 ? ` | Payment Counted: ${d.rentPaymentCountedHow.join(', ')}` : '';
    return `Fixed Amount: ₹${d.fixedRentAmount} (${d.fixedRentPeriod})${counted}`;
  }
  if (d.rentMode === 'lumpsum') {
    const dt = d.lumpsumPaymentDate ? ` | Payment Date: ${d.lumpsumPaymentDate}` : '';
    const counted = d.rentPaymentCountedHow.length > 0 ? ` | Payment Counted: ${d.rentPaymentCountedHow.join(', ')}` : '';
    return `Lumpsum / Project Based: ₹${d.lumpsumAmount}${dt}${counted}`;
  }
  if (d.rentMode === 'free') {
    return d.freeRentCondition.trim()
      ? `Free / No Rent (${d.freeRentCondition.trim()})`
      : 'Free / No Rent';
  }
  return '';
}

export function validateEquipmentLeasePage4(d: EquipmentLeaseDetails): string | null {
  if (!d.leasePeriod.trim()) return 'Please select the Lease Period (1 to 11 Months) at the top.';
  if (!d.equipmentType.trim()) return 'Please enter Equipment / Machinery Type under Topic 1.';
  if (!d.mainWorkFunction.trim()) return 'Please enter Main Work / Function under Topic 1.';
  if (!d.serialModelNumber.trim()) return 'Please enter Vehicle / Registration / Serial / Model Number under Topic 1.';
  if (!d.quantityUnits.trim()) return 'Please enter Number of Units / Quantity under Topic 2.';
  if (!d.conditionAtHandover) return 'Please select Condition at Handover under Topic 2.';
  if (d.conditionAtHandover === 'Used / Running Condition' && !d.conditionUsedExplain.trim()) {
    return 'Please fill in Detailed Explain for Used / Running Condition under Topic 2.';
  }
  if (d.conditionAtHandover === 'Needs Repair / As Is' && !d.conditionRepairExplain.trim()) {
    return 'Please fill in Present Conditions Explain for Needs Repair / As Is under Topic 2.';
  }
  if (!d.allowedWorkPurpose.trim()) return 'Please fill in Purpose of Lease / Allowed Work under Topic 3.';
  if (!d.disallowedWork.trim()) return 'Please specify Which work is not allowed under Topic 3.';
  if (!d.leaseStartDate.trim() || d.leaseStartDate.trim().length < 10) {
    return 'Please enter a valid Lease Start Date (DD/MM/YYYY) under Topic 4.';
  }
  if (!d.locationSiteArea.trim()) return 'Please enter Location / Site Area under Topic 4.';
  if (!d.rentMode) return 'Please select Lease Rent & Payment mode under Topic 5.';
  if (d.rentMode === 'fixed_periodic') {
    if (!d.fixedRentAmount.trim()) return 'Please enter Fixed Rent Amount (₹) under Topic 5.';
    if (d.rentPaymentCountedHow.length === 0) return 'Please select how payment will be counted under Topic 5.';
  }
  if (d.rentMode === 'lumpsum') {
    if (!d.lumpsumAmount.trim()) return 'Please enter Lumpsum / Project Based Amount (₹) under Topic 5.';
    if (!d.lumpsumPaymentDate.trim() || d.lumpsumPaymentDate.trim().length < 10) {
      return 'Please enter Payment Date (DD/MM/YYYY) under Topic 5.';
    }
    if (d.rentPaymentCountedHow.length === 0) return 'Please select how payment will be counted under Topic 5.';
  }
  if (!d.securityDepositType) return 'Please select a Security Deposit or Advance option under Topic 6.';
  if (d.securityDepositType === 'yes_taken') {
    if (!d.securityDepositAmount.trim()) return 'Please enter Security Deposit / Advance Amount (₹) under Topic 6.';
    if (!d.depositRefundPolicy) return 'Please select Return Policy / Refund Condition under Topic 6.';
    if (d.depositRefundPolicy === 'Custom return condition' && !d.depositRefundCustom.trim()) {
      return 'Please specify Custom return condition under Topic 6.';
    }
  }
  if (!d.maintenanceResponsibility) return 'Please select Maintenance, Repair and Running Cost option under Topic 7.';
  if (d.maintenanceResponsibility === 'Custom Arrangement' && !d.maintenanceCustomDetail.trim()) {
    return 'Please enter Custom Arrangement maintenance details under Topic 7.';
  }
  if (d.damageResponsibilities.length === 0) return 'Please select at least one Damage, Loss or Theft rule under Topic 8.';
  if (d.hasDamageExtraDetails && !d.damageExtraDetails.trim()) {
    return 'Please fill in Extra details under Topic 8 or uncheck Extra details.';
  }
  if (!d.subLeaseRule) return 'Please select Sub-Leasing or Transfer rule under Topic 9.';
  if (d.subLeaseRule === 'Allowed only with written consent of Owner' && !d.subLeasePermissionCondition.trim()) {
    return 'Please enter Permission Condition under Topic 9.';
  }
  if (!d.cancelNoticeNumber || !d.cancelNoticeUnit) return 'Please select Notice Period under Topic 10.';
  if (d.returnConditions.length === 0) return 'Please select at least one Return Condition under Topic 10.';
  if (!d.disputeMethod) return 'Please select how disputes should be handled under Topic 11.';
  if (d.writtenRulesChecks.length < 2) return 'Please tick both mandatory Written Rules confirmations under Topic 12.';
  if (d.noticeMethods.length === 0) return 'Please select at least one Official Notice method under Topic 12.';
  if (!isAgreementValidityValid(d.agreementValidity)) return 'Please select Agreement Validity under Topic 13.';
  if (!d.hasOwnRules) return 'Please select Yes or No for Your Extra Rules under Topic 15.';
  if (d.hasOwnRules === 'Yes' && getEffectiveEquipmentLeaseOwnRules(d).length === 0) {
    return 'Please add at least one rule under Your Extra Rules or select No.';
  }
  return null;
}

interface EquipmentLeasePage4Props {
  value: EquipmentLeaseDetails;
  onChange: (next: EquipmentLeaseDetails) => void;
}

export const EquipmentLeasePage4: React.FC<EquipmentLeasePage4Props> = ({ value, onChange }) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const cardExtra = readOnly ? 'cursor-default' : '';

  const safeChange = (next: EquipmentLeaseDetails) => {
    if (readOnly) return;
    onChange(next);
  };

  const toggleInArray = (arr: string[], item: string): string[] =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];

  return (
    <div className="space-y-6 text-slate-900">
      {/* Top Lease Period Selector (Max 11 Months) */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
        <TopicHeader
          title="Lease Period (Max 11 Months)"
          question="For how many months is this equipment or machinery being leased?"
          required
        />
        <WhiteSelect
          variant="compact"
          value={value.leasePeriod}
          placeholder="Select lease period (1 to 11 Months)"
          aria-label="Lease Period"
          options={EQUIPMENT_LEASE_PERIOD_OPTIONS.map((m) =>
            m === '11 Months' ? { value: '11 Months', label: '11 Months (Max)' } : m
          )}
          onChange={(val) => safeChange({ ...value, leasePeriod: val })}
        />
        <p className="text-[11px] text-slate-500">
          Maximum 11 months allowed for standard unregistered lease agreements.
        </p>
      </div>

      {/* Topic 1: Equipment or Machinery Details */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={1}
          title="Equipment or Machinery Details"
          question="What equipment or machinery is being leased and what work or function does it do?"
          required
        />

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Type <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.equipmentType}
              onChange={(e) => safeChange({ ...value, equipmentType: e.target.value })}
              placeholder={getPlaceholder('e.g. Diesel Generator 62.5 KVA / Excavator / CNC Machine')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Main Work / Function <span className="text-red-500">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.mainWorkFunction}
              onChange={(e) => safeChange({ ...value, mainWorkFunction: e.target.value })}
              placeholder={getPlaceholder('Describe the main work or function this equipment performs...')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-3`}>
          <p className="text-xs sm:text-sm font-bold text-slate-900">
            What are the identification numbers or details of this equipment or machinery?
          </p>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Vehicle / Registration / Serial / Model Number <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.serialModelNumber}
              onChange={(e) => safeChange({ ...value, serialModelNumber: e.target.value })}
              placeholder={getPlaceholder('e.g. Serial No. SN-2026-8842 / Model JCB-3DX / Reg. UP32AB1234')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Other Identification Marks / Accessories{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <AutoExpandTextarea
              minRows={1}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.otherMarksAccessories}
              onChange={(e) => safeChange({ ...value, otherMarksAccessories: e.target.value })}
              placeholder={getPlaceholder('Any chassis mark, engine number, cables, toolbox, or included accessories...')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Topic 2: Quantity and Condition at Handover */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={2}
          title="Quantity and Condition at Handover"
          question="How many units are given and what is their condition when handed over?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Number of Units / Quantity <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.quantityUnits}
            onChange={(e) => safeChange({ ...value, quantityUnits: e.target.value })}
            placeholder={getPlaceholder('e.g. 1 Unit / 2 Machines / 5 Sets')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2.5`}>
          <label className="block text-xs sm:text-sm font-bold text-slate-900">
            Condition at Handover <span className="text-red-500">*</span>
          </label>

          <div className="grid grid-cols-1 gap-2">
            {EQUIPMENT_CONDITION_OPTIONS.map((opt) => {
              const isSelected = value.conditionAtHandover === opt;
              return (
                <div key={opt} className="space-y-2">
                  <label className={optionCardClass(isSelected, cardExtra)}>
                    <input
                      type="radio"
                      name="equipmentConditionAtHandover"
                      disabled={readOnly}
                      checked={isSelected}
                      onChange={() => safeChange({ ...value, conditionAtHandover: opt })}
                      className="sr-only"
                    />
                    <CircleIndicator checked={isSelected} />
                    <span>{opt}</span>
                  </label>

                  {isSelected && opt === 'Used / Running Condition' && (
                    <div className="pl-2 sm:pl-4 animate-fadeIn">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Detailed Explain <span className="text-red-500">*</span>
                      </label>
                      <AutoExpandTextarea
                        minRows={2}
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        value={value.conditionUsedExplain}
                        onChange={(e) => safeChange({ ...value, conditionUsedExplain: e.target.value })}
                        placeholder={getPlaceholder('Explain current working condition, hour meter reading, scratches, or remarks...')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}

                  {isSelected && opt === 'Needs Repair / As Is' && (
                    <div className="pl-2 sm:pl-4 animate-fadeIn">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Present Conditions Explain <span className="text-red-500">*</span>
                      </label>
                      <AutoExpandTextarea
                        minRows={2}
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        value={value.conditionRepairExplain}
                        onChange={(e) => safeChange({ ...value, conditionRepairExplain: e.target.value })}
                        placeholder={getPlaceholder("Describe present faults, repairs required, or 'as-is' handover condition...")}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Topic 3: Purpose of Lease and Allowed Use */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Purpose of Lease and Allowed Use"
          question="For what purpose is this equipment leased, where can it be used, and which work is not allowed?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Purpose of Lease / Allowed Work <span className="text-red-500">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.allowedWorkPurpose}
            onChange={(e) => safeChange({ ...value, allowedWorkPurpose: e.target.value })}
            placeholder={getPlaceholder('Describe what work is allowed using this equipment or machinery...')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Which work is not allowed? <span className="text-red-500">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.disallowedWork}
            onChange={(e) => safeChange({ ...value, disallowedWork: e.target.value })}
            placeholder={getPlaceholder('e.g. Overloading beyond rated capacity, illegal work, hazardous mining, or shifting outside agreed site...')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* Topic 4: Start Date and Location of Use */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={4}
          title="Start Date and Location of Use"
          question="From when does the lease start and where will the equipment be kept or used?"
          required
        />

        <div>
          <SmartDatePicker
            label="Lease Start Date"
            value={value.leaseStartDate}
            onChange={(val) => safeChange({ ...value, leaseStartDate: val })}
            required
            placeholder="DD/MM/YYYY"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Location / Site Area <span className="text-red-500">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.locationSiteArea}
            onChange={(e) => safeChange({ ...value, locationSiteArea: e.target.value })}
            placeholder={getPlaceholder('Enter exact site, factory, warehouse, city, or project area where equipment will be kept and used...')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* Topic 5: Lease Rent and Payment Terms */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={5}
          title="Lease Rent and Payment Terms"
          question="How much is the lease charge/rent, when is it payable, and how is payment counted?"
          required
        />

        <div className="space-y-2.5">
          <div className="space-y-2">
            <label className={optionCardClass(value.rentMode === 'fixed_periodic', cardExtra)}>
              <input
                type="radio"
                name="equipmentRentMode"
                disabled={readOnly}
                checked={value.rentMode === 'fixed_periodic'}
                onChange={() => safeChange({ ...value, rentMode: 'fixed_periodic' })}
                className="sr-only"
              />
              <CircleIndicator checked={value.rentMode === 'fixed_periodic'} />
              <span>Fixed Amount per Day / Week / Month / Year</span>
            </label>

            {value.rentMode === 'fixed_periodic' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 animate-fadeIn">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Rent Amount (₹) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-xs sm:text-sm font-bold text-slate-600">₹</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        value={value.fixedRentAmount}
                        onChange={(e) =>
                          safeChange({ ...value, fixedRentAmount: e.target.value.replace(/[^0-9.,]/g, '') })
                        }
                        placeholder={getPlaceholder('e.g. 25,000')}
                        className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Payment Cycle <span className="text-red-500">*</span>
                    </label>
                    <WhiteSelect
                      variant="compact"
                      value={value.fixedRentPeriod}
                      aria-label="Payment Cycle"
                      options={['Daily', 'Weekly', 'Monthly', 'Yearly']}
                      onChange={(val) =>
                        safeChange({
                          ...value,
                          fixedRentPeriod: val as EquipmentLeaseDetails['fixedRentPeriod']
                        })
                      }
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/80 space-y-2">
                  <p className="text-xs font-bold text-slate-800">
                    How will payment be counted? <span className="text-red-500">*</span>
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {EQUIPMENT_RENT_COUNTED_OPTIONS.map((method) => {
                      const checked = value.rentPaymentCountedHow.includes(method);
                      return (
                        <label key={method} className={optionCardClass(checked, cardExtra)}>
                          <input
                            type="checkbox"
                            disabled={readOnly}
                            checked={checked}
                            onChange={() =>
                              safeChange({
                                ...value,
                                rentPaymentCountedHow: toggleInArray(value.rentPaymentCountedHow, method)
                              })
                            }
                            className="sr-only"
                          />
                          <CircleIndicator checked={checked} />
                          <span>{method}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className={optionCardClass(value.rentMode === 'lumpsum', cardExtra)}>
              <input
                type="radio"
                name="equipmentRentMode"
                disabled={readOnly}
                checked={value.rentMode === 'lumpsum'}
                onChange={() => safeChange({ ...value, rentMode: 'lumpsum' })}
                className="sr-only"
              />
              <CircleIndicator checked={value.rentMode === 'lumpsum'} />
              <span>Lumpsum / Project Based</span>
            </label>

            {value.rentMode === 'lumpsum' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 animate-fadeIn">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Total Amount (₹) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-xs sm:text-sm font-bold text-slate-600">₹</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        value={value.lumpsumAmount}
                        onChange={(e) =>
                          safeChange({ ...value, lumpsumAmount: e.target.value.replace(/[^0-9.,]/g, '') })
                        }
                        placeholder={getPlaceholder('e.g. 1,50,000')}
                        className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <SmartDatePicker
                      label="Payment Date"
                      value={value.lumpsumPaymentDate}
                      onChange={(val) => safeChange({ ...value, lumpsumPaymentDate: val })}
                      required
                      compact
                      placeholder="DD/MM/YYYY"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/80 space-y-2">
                  <p className="text-xs font-bold text-slate-800">
                    How will payment be counted? <span className="text-red-500">*</span>
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {EQUIPMENT_RENT_COUNTED_OPTIONS.map((method) => {
                      const checked = value.rentPaymentCountedHow.includes(method);
                      return (
                        <label key={method} className={optionCardClass(checked, cardExtra)}>
                          <input
                            type="checkbox"
                            disabled={readOnly}
                            checked={checked}
                            onChange={() =>
                              safeChange({
                                ...value,
                                rentPaymentCountedHow: toggleInArray(value.rentPaymentCountedHow, method)
                              })
                            }
                            className="sr-only"
                          />
                          <CircleIndicator checked={checked} />
                          <span>{method}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className={optionCardClass(value.rentMode === 'free', cardExtra)}>
              <input
                type="radio"
                name="equipmentRentMode"
                disabled={readOnly}
                checked={value.rentMode === 'free'}
                onChange={() => safeChange({ ...value, rentMode: 'free' })}
                className="sr-only"
              />
              <CircleIndicator checked={value.rentMode === 'free'} />
              <span>Free / No Rent</span>
            </label>

            {value.rentMode === 'free' && (
              <div className="pl-2 sm:pl-4 animate-fadeIn">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Type a Condition <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <AutoExpandTextarea
                  minRows={2}
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.freeRentCondition}
                  onChange={(e) => safeChange({ ...value, freeRentCondition: e.target.value })}
                  placeholder={getPlaceholder('Optional condition for rent-free use (e.g. trial period or partner support)...')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Topic 6: Security Deposit or Advance */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={6}
          title="Security Deposit or Advance"
          question="Is any security deposit or advance taken and when is it returned?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          <label className={optionCardClass(value.securityDepositType === 'none', cardExtra)}>
            <input
              type="radio"
              name="equipmentSecurityDepositType"
              disabled={readOnly}
              checked={value.securityDepositType === 'none'}
              onChange={() => safeChange({ ...value, securityDepositType: 'none' })}
              className="sr-only"
            />
            <CircleIndicator checked={value.securityDepositType === 'none'} />
            <span>No Security Deposit or Advance</span>
          </label>

          <label className={optionCardClass(value.securityDepositType === 'yes_taken', cardExtra)}>
            <input
              type="radio"
              name="equipmentSecurityDepositType"
              disabled={readOnly}
              checked={value.securityDepositType === 'yes_taken'}
              onChange={() => safeChange({ ...value, securityDepositType: 'yes_taken' })}
              className="sr-only"
            />
            <CircleIndicator checked={value.securityDepositType === 'yes_taken'} />
            <span>Yes, Amount Taken</span>
          </label>
        </div>

        {value.securityDepositType === 'yes_taken' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 animate-fadeIn">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Security Deposit / Advance Amount (₹) <span className="text-red-500">*</span>
              </label>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-xs sm:text-sm font-bold text-slate-600">₹</span>
                <input
                  type="text"
                  inputMode="numeric"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.securityDepositAmount}
                  onChange={(e) =>
                    safeChange({
                      ...value,
                      securityDepositAmount: e.target.value.replace(/[^0-9.,]/g, '')
                    })
                  }
                  placeholder={getPlaceholder('e.g. 50,000')}
                  className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-800">
                Return Policy / Refund Condition <span className="text-red-500">*</span>
              </p>
              {EQUIPMENT_DEPOSIT_REFUND_OPTIONS.map((policy) => {
                const isSelected = value.depositRefundPolicy === policy;
                return (
                  <div key={policy} className="space-y-2">
                    <label className={optionCardClass(isSelected, cardExtra)}>
                      <input
                        type="radio"
                        name="equipmentDepositRefundPolicy"
                        disabled={readOnly}
                        checked={isSelected}
                        onChange={() => safeChange({ ...value, depositRefundPolicy: policy })}
                        className="sr-only"
                      />
                      <CircleIndicator checked={isSelected} />
                      <span>{policy}</span>
                    </label>

                    {isSelected && policy === 'Custom return condition' && (
                      <AutoExpandTextarea
                        minRows={2}
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        value={value.depositRefundCustom}
                        onChange={(e) => safeChange({ ...value, depositRefundCustom: e.target.value })}
                        placeholder={getPlaceholder('Write when and how security deposit will be refunded...')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Topic 7: Maintenance, Repair and Running Cost */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={7}
          title="Maintenance, Repair and Running Cost"
          question="Who pays for routine maintenance, repair and running cost? (Fuel, Power, Operator)"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {EQUIPMENT_MAINTENANCE_OPTIONS.map((opt) => {
            const isSelected = value.maintenanceResponsibility === opt;
            return (
              <div key={opt} className="space-y-2">
                <label className={optionCardClass(isSelected, cardExtra)}>
                  <input
                    type="radio"
                    name="equipmentMaintenanceResponsibility"
                    disabled={readOnly}
                    checked={isSelected}
                    onChange={() => safeChange({ ...value, maintenanceResponsibility: opt })}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isSelected} />
                  <span>{opt}</span>
                </label>

                {isSelected &&
                  opt === 'Owner handles major maintenance/repairs and User handles daily use/running cost' && (
                    <div className="pl-2 sm:pl-4 animate-fadeIn">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Any Special Condition <span className="text-slate-400 font-normal">(Optional)</span>
                      </label>
                      <AutoExpandTextarea
                        minRows={1}
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        value={value.maintenanceSpecialCondition}
                        onChange={(e) =>
                          safeChange({ ...value, maintenanceSpecialCondition: e.target.value })
                        }
                        placeholder={getPlaceholder('e.g. Fuel and operator salary paid by User; engine overhaul covered by Owner...')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}

                {isSelected && opt === 'Custom Arrangement' && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 animate-fadeIn">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Who Pays? <span className="text-red-500">*</span>
                        </label>
                        <WhiteSelect
                          variant="compact"
                          value={value.maintenanceCustomParty}
                          aria-label="Maintenance Custom Responsibility Party"
                          options={['Owner', 'User', 'Shared 50-50%']}
                          onChange={(val) =>
                            safeChange({
                              ...value,
                              maintenanceCustomParty: val as EquipmentLeaseDetails['maintenanceCustomParty']
                            })
                          }
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Maintenance &amp; Running Cost Condition <span className="text-red-500">*</span>
                        </label>
                        <AutoExpandTextarea
                          minRows={2}
                          readOnly={readOnly}
                          tabIndex={readOnly ? -1 : undefined}
                          value={value.maintenanceCustomDetail}
                          onChange={(e) =>
                            safeChange({ ...value, maintenanceCustomDetail: e.target.value })
                          }
                          placeholder={getPlaceholder('Specify clearly who handles fuel, electricity, operator, servicing, and breakdown repairs...')}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Topic 8: Damage, Loss or Theft Responsibility */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={8}
          title="Damage, Loss or Theft Responsibility"
          question="Who is responsible if the equipment is damaged, lost, stolen, or breaks down?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {EQUIPMENT_DAMAGE_OPTIONS.map((opt) => {
            const checked = value.damageResponsibilities.includes(opt);
            return (
              <label key={opt} className={optionCardClass(checked, cardExtra)}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={checked}
                  onChange={() =>
                    safeChange({
                      ...value,
                      damageResponsibilities: toggleInArray(value.damageResponsibilities, opt)
                    })
                  }
                  className="sr-only"
                />
                <CircleIndicator checked={checked} />
                <span>{opt}</span>
              </label>
            );
          })}

          <label className={optionCardClass(value.hasDamageExtraDetails, cardExtra)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.hasDamageExtraDetails}
              onChange={(e) =>
                safeChange({ ...value, hasDamageExtraDetails: e.target.checked })
              }
              className="sr-only"
            />
            <CircleIndicator checked={value.hasDamageExtraDetails} />
            <span>
              Extra details <span className="text-slate-400 font-normal">(Optional)</span>
            </span>
          </label>

          {value.hasDamageExtraDetails && (
            <div className="pl-2 sm:pl-4 animate-fadeIn">
              <AutoExpandTextarea
                minRows={2}
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.damageExtraDetails}
                onChange={(e) => safeChange({ ...value, damageExtraDetails: e.target.value })}
                placeholder={getPlaceholder('Write any extra condition about repair compensation, insurance claim, or replacement value...')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}
        </div>
      </div>

      {/* Topic 9: No Sub-Leasing or Transfer to Others */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={9}
          title="No Sub-Leasing or Transfer to Others"
          question="Can the User sub-lease, lend, or hand over the equipment to someone else?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {EQUIPMENT_SUBLEASE_OPTIONS.map((opt) => {
            const isSelected = value.subLeaseRule === opt;
            return (
              <div key={opt} className="space-y-2">
                <label className={optionCardClass(isSelected, cardExtra)}>
                  <input
                    type="radio"
                    name="equipmentSubLeaseRule"
                    disabled={readOnly}
                    checked={isSelected}
                    onChange={() => safeChange({ ...value, subLeaseRule: opt })}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isSelected} />
                  <span>{opt}</span>
                </label>

                {isSelected && opt === 'Allowed only with written consent of Owner' && (
                  <div className="pl-2 sm:pl-4 animate-fadeIn">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Permission Condition <span className="text-red-500">*</span>
                    </label>
                    <AutoExpandTextarea
                      minRows={2}
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.subLeasePermissionCondition}
                      onChange={(e) =>
                        safeChange({ ...value, subLeasePermissionCondition: e.target.value })
                      }
                      placeholder={getPlaceholder("Specify permission condition (e.g. only to User's sister concern with Owner written approval)...")}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Topic 10: Return of Equipment, Cancellation and Notice */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={10}
          title="Return of Equipment, Cancellation and Notice"
          question="How much notice is needed to cancel/end the lease and how must the equipment be returned?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Notice Period <span className="text-red-500">*</span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <WhiteSelect
              variant="inline"
              value={value.cancelNoticeNumber}
              aria-label="Cancel notice number"
              options={NUMBERS_1_TO_31}
              onChange={(val) => safeChange({ ...value, cancelNoticeNumber: val })}
            />
            <WhiteSelect
              variant="inline"
              value={value.cancelNoticeUnit}
              aria-label="Cancel notice unit"
              options={['Day', 'Week', 'Month', 'Year']}
              onChange={(val) =>
                safeChange({
                  ...value,
                  cancelNoticeUnit: val as EquipmentLeaseDetails['cancelNoticeUnit']
                })
              }
            />
            <span className="text-xs text-slate-500 font-medium">advance written notice</span>
          </div>
        </div>

        <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2.5`}>
          <label className="block text-xs font-bold text-slate-700">
            Return Condition <span className="text-red-500">*</span>
          </label>

          <div className="grid grid-cols-1 gap-2">
            {EQUIPMENT_RETURN_CONDITION_OPTIONS.map((cond) => {
              const checked = value.returnConditions.includes(cond);
              return (
                <label key={cond} className={optionCardClass(checked, cardExtra)}>
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={checked}
                    onChange={() =>
                      safeChange({
                        ...value,
                        returnConditions: toggleInArray(value.returnConditions, cond)
                      })
                    }
                    className="sr-only"
                  />
                  <CircleIndicator checked={checked} />
                  <span>{cond}</span>
                </label>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Return Note <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <AutoExpandTextarea
              minRows={1}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.returnConditionNote}
              onChange={(e) => safeChange({ ...value, returnConditionNote: e.target.value })}
              placeholder={getPlaceholder('Optional note about return transport, loading/unloading charges, or return location...')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Topic 11: Handling a Dispute */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={11}
          title="Handling a Dispute"
          question="If a dispute happens under this lease, how should it be handled?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {EQUIPMENT_DISPUTE_OPTIONS.map((opt) => {
            const isSelected = value.disputeMethod === opt;
            return (
              <div key={opt} className="space-y-2">
                <label className={optionCardClass(isSelected, cardExtra)}>
                  <input
                    type="radio"
                    name="equipmentDisputeMethod"
                    disabled={readOnly}
                    checked={isSelected}
                    onChange={() => safeChange({ ...value, disputeMethod: opt })}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isSelected} />
                  <span>{opt}</span>
                </label>

                {isSelected &&
                  opt === 'As per courts / rules of the state or city where the agreement is made' && (
                    <div className="pl-2 sm:pl-4 animate-fadeIn">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        City / State Name <span className="text-slate-400 font-normal">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        readOnly={readOnly}
                        tabIndex={readOnly ? -1 : undefined}
                        value={value.disputeCityState}
                        onChange={(e) => safeChange({ ...value, disputeCityState: e.target.value })}
                        placeholder={getPlaceholder('e.g. Lucknow, Uttar Pradesh')}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Topic 12: Only Written Rules and Official Notice */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={12}
          title="Only Written Rules and Official Notice"
          question="Will only written rules here count, how are changes made, and how should notice be sent?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {EQUIPMENT_WRITTEN_RULES_OPTIONS.map((rule) => {
            const checked = value.writtenRulesChecks.includes(rule);
            return (
              <label key={rule} className={optionCardClass(checked, cardExtra)}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={checked}
                  onChange={() =>
                    safeChange({
                      ...value,
                      writtenRulesChecks: toggleInArray(value.writtenRulesChecks, rule)
                    })
                  }
                  className="sr-only"
                />
                <CircleIndicator checked={checked} />
                <span>{rule}</span>
              </label>
            );
          })}
        </div>

        <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2`}>
          <p className="text-xs font-bold text-slate-700">
            How to send official notice? <span className="text-red-500">*</span>
          </p>
          <div className="grid grid-cols-1 gap-2">
            {EQUIPMENT_NOTICE_METHOD_OPTIONS.map((method) => {
              const checked = value.noticeMethods.includes(method);
              return (
                <label key={method} className={optionCardClass(checked, cardExtra)}>
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={checked}
                    onChange={() =>
                      safeChange({
                        ...value,
                        noticeMethods: toggleInArray(value.noticeMethods, method)
                      })
                    }
                    className="sr-only"
                  />
                  <CircleIndicator checked={checked} />
                  <span>{method}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Topic 13: Agreement Validity */}
      <div className={TOPIC_DIVIDER_CLASS}>
        <AgreementValiditySection
          topicNumber={13}
          value={value.agreementValidity}
          onChange={(agreementValidity) => safeChange({ ...value, agreementValidity })}
        />
      </div>
    </div>
  );
};

interface EquipmentLeaseOwnRulesSectionProps {
  topicNumber?: number;
  value: EquipmentLeaseDetails;
  onChange: (next: EquipmentLeaseDetails) => void;
}

export const EquipmentLeaseOwnRulesSection: React.FC<EquipmentLeaseOwnRulesSectionProps> = ({
  topicNumber = 15,
  value,
  onChange
}) => {
  const { readOnly } = useW1Mode();
  const cardExtra = readOnly ? 'cursor-default' : '';
  const [savedNotice, setSavedNotice] = useState(false);

  const commitDraftRule = () => {
    if (readOnly) return;
    const clean = value.ownRuleDraft.trim();
    if (!clean) return;
    onChange({
      ...value,
      ownRules: [...value.ownRules, clean],
      ownRuleDraft: ''
    });
    setSavedNotice(false);
  };

  const handleSaveRules = () => {
    if (readOnly) return;
    const clean = value.ownRuleDraft.trim();
    if (clean) {
      onChange({
        ...value,
        ownRules: [...value.ownRules, clean],
        ownRuleDraft: ''
      });
    }
    setSavedNotice(true);
  };

  const removeRule = (index: number) => {
    if (readOnly) return;
    onChange({
      ...value,
      ownRules: value.ownRules.filter((_, idx) => idx !== index)
    });
    setSavedNotice(false);
  };

  const effectiveRules = getEffectiveEquipmentLeaseOwnRules(value);

  return (
    <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
      <TopicHeader
        number={topicNumber}
        title="Your Extra Rules"
        question="Do you want to add any other rules of your own?"
        required
      />

      <div className="grid grid-cols-2 gap-2.5">
        {(['Yes', 'No'] as const).map((opt) => {
          const isSelected = value.hasOwnRules === opt;
          return (
            <label key={opt} className={optionCardClass(isSelected, cardExtra)}>
              <input
                type="radio"
                name="equipmentLeaseHasOwnRules"
                disabled={readOnly}
                checked={isSelected}
                onChange={() => {
                  if (readOnly) return;
                  onChange({ ...value, hasOwnRules: opt });
                  setSavedNotice(false);
                }}
                className="sr-only"
              />
              <CircleIndicator checked={isSelected} />
              <span>{opt}</span>
            </label>
          );
        })}
      </div>

      {value.hasOwnRules === 'Yes' && (
        <div className="rounded-xl border border-slate-300 bg-white p-3.5 space-y-2.5 animate-fadeIn">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-900">Your own rules</span>
            {!readOnly && (
              <span className="text-[11px] font-medium text-slate-500">
                Press <span className="font-bold text-slate-700">Enter</span> after each rule to add a point
              </span>
            )}
          </div>

          {effectiveRules.length > 0 ? (
            <ul className="space-y-1.5">
              {effectiveRules.map((rule, idx) => (
                <li
                  key={`${idx}-${rule.slice(0, 12)}`}
                  className="flex items-start justify-between gap-2 bg-slate-50/80 border border-slate-200 rounded-lg px-3 py-2 text-xs sm:text-sm text-slate-900"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="font-bold text-blue-600 shrink-0">&bull;</span>
                    <span className="break-words">{rule}</span>
                  </div>
                  {!readOnly && idx < value.ownRules.length && (
                    <button
                      type="button"
                      onClick={() => removeRule(idx)}
                      className="p-0.5 text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                      aria-label="Remove rule"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : readOnly ? (
            <p className="text-xs text-slate-500 italic">No custom rules added.</p>
          ) : null}

          {!readOnly && (
            <>
              <div className="flex items-center gap-2 border border-slate-300 rounded-lg px-3 py-2 bg-white focus-within:ring-2 focus-within:ring-blue-600">
                <span className="font-bold text-blue-600 text-sm shrink-0">&bull;</span>
                <input
                  type="text"
                  enterKeyHint="done"
                  value={value.ownRuleDraft}
                  onChange={(e) => {
                    onChange({ ...value, ownRuleDraft: e.target.value });
                    setSavedNotice(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitDraftRule();
                    }
                  }}
                  placeholder="Write your rule and press Enter..."
                  className="flex-1 bg-transparent text-xs sm:text-sm text-slate-900 focus:outline-none"
                />
                {value.ownRuleDraft.trim() && (
                  <button
                    type="button"
                    onClick={commitDraftRule}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Point</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                {savedNotice ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <Check className="w-3.5 h-3.5" />
                    Saved {value.ownRules.length} {value.ownRules.length === 1 ? 'rule' : 'rules'}
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    {value.ownRules.length > 0
                      ? `${value.ownRules.length} ${value.ownRules.length === 1 ? 'point' : 'points'} added`
                      : 'Add at least one rule above'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleSaveRules}
                  disabled={value.ownRules.length === 0 && !value.ownRuleDraft.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
