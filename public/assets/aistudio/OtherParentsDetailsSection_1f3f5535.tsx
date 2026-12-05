import React from 'react';
import { TopicHeader } from './TopicHeader';
import { WhiteSelect } from './WhiteSelect';
import { SmartDatePicker } from './DateOfBirthPicker';
import { isValidDdMmYyyyDate } from './DobCorrectionAffidavitPage4';
import { useExampleDetails } from '../hooks/useExampleDetails';

export type ParentDeponentRelation = 'Fathers' | 'Mothers' | 'Others' | '';

export interface SingleParentDetail {
  fullName: string;
  dateOfBirth: string;
  relationWithChild: string;
  relationWithChildOther: string;
  relationWithDeponent: string;
  relationWithDeponentOther: string;
}

export interface OtherParentsDetails {
  mother: SingleParentDetail;
  father: SingleParentDetail;
}

export const DEFAULT_SINGLE_PARENT_DETAIL: SingleParentDetail = {
  fullName: '',
  dateOfBirth: '',
  relationWithChild: '',
  relationWithChildOther: '',
  relationWithDeponent: '',
  relationWithDeponentOther: ''
};

export const DEFAULT_OTHER_PARENTS_DETAILS: OtherParentsDetails = {
  mother: {
    ...DEFAULT_SINGLE_PARENT_DETAIL,
    relationWithChild: 'Mother',
    relationWithDeponent: 'Wife'
  },
  father: {
    ...DEFAULT_SINGLE_PARENT_DETAIL,
    relationWithChild: 'Father',
    relationWithDeponent: 'Husband'
  }
};

export function syncOtherParentsDefaultsForRelation(
  prev: OtherParentsDetails,
  deponentRelation: ParentDeponentRelation
): OtherParentsDetails {
  if (deponentRelation === 'Fathers') {
    return {
      ...prev,
      mother: {
        ...prev.mother,
        relationWithChild: prev.mother.relationWithChild || 'Mother',
        relationWithDeponent:
          !prev.mother.relationWithDeponent ||
          prev.mother.relationWithDeponent === 'Husband'
            ? 'Wife'
            : prev.mother.relationWithDeponent
      }
    };
  }
  if (deponentRelation === 'Mothers') {
    return {
      ...prev,
      father: {
        ...prev.father,
        relationWithChild: prev.father.relationWithChild || 'Father',
        relationWithDeponent:
          !prev.father.relationWithDeponent ||
          prev.father.relationWithDeponent === 'Wife'
            ? 'Husband'
            : prev.father.relationWithDeponent
      }
    };
  }
  if (deponentRelation === 'Others') {
    return {
      father: {
        ...prev.father,
        relationWithChild: prev.father.relationWithChild || 'Father',
        relationWithDeponent:
          prev.father.relationWithDeponent === 'Husband'
            ? ''
            : prev.father.relationWithDeponent
      },
      mother: {
        ...prev.mother,
        relationWithChild: prev.mother.relationWithChild || 'Mother',
        relationWithDeponent:
          prev.mother.relationWithDeponent === 'Wife'
            ? ''
            : prev.mother.relationWithDeponent
      }
    };
  }
  return prev;
}

export function getEffectiveSingleParentRelations(detail: SingleParentDetail) {
  const relationWithChild =
    detail.relationWithChild === 'Other'
      ? detail.relationWithChildOther.trim() || 'Other'
      : detail.relationWithChild;
  const relationWithDeponent =
    detail.relationWithDeponent === 'Other'
      ? detail.relationWithDeponentOther.trim() || 'Other'
      : detail.relationWithDeponent;
  return { relationWithChild, relationWithDeponent };
}

export function validateOtherParentsDetails(
  details: OtherParentsDetails,
  deponentRelation: ParentDeponentRelation,
  childNoun = 'child'
): string | null {
  const validateSingle = (
    parent: SingleParentDetail,
    parentLabel: "Mother's" | "Father's"
  ): string | null => {
    if (!parent.fullName.trim()) {
      return `Please enter ${parentLabel} Full Name.`;
    }
    if (!isValidDdMmYyyyDate(parent.dateOfBirth)) {
      return `Please enter a valid ${parentLabel} Date of Birth (DD/MM/YYYY).`;
    }
    if (!parent.relationWithChild.trim()) {
      return `Please select ${parentLabel} Relation with ${childNoun}.`;
    }
    if (
      parent.relationWithChild === 'Other' &&
      !parent.relationWithChildOther.trim()
    ) {
      return `Please specify ${parentLabel} Relation with ${childNoun}.`;
    }
    if (!parent.relationWithDeponent.trim()) {
      return `Please select ${parentLabel} Relation with Deponent.`;
    }
    if (
      parent.relationWithDeponent === 'Other' &&
      !parent.relationWithDeponentOther.trim()
    ) {
      return `Please specify ${parentLabel} Relation with Deponent.`;
    }
    return null;
  };

  if (deponentRelation === 'Fathers') {
    return validateSingle(details.mother, "Mother's");
  }
  if (deponentRelation === 'Mothers') {
    return validateSingle(details.father, "Father's");
  }
  const fatherErr = validateSingle(details.father, "Father's");
  if (fatherErr) return fatherErr;
  return validateSingle(details.mother, "Mother's");
}

interface OtherParentsDetailsSectionProps {
  topicNumber?: number;
  deponentRelation: ParentDeponentRelation;
  deponentOtherRelation?: string;
  childLabel?: string; // e.g. 'Child' or 'Girl Child'
  value: OtherParentsDetails;
  onChange: (next: OtherParentsDetails) => void;
}

export const OtherParentsDetailsSection: React.FC<OtherParentsDetailsSectionProps> = ({
  topicNumber = 1,
  deponentRelation,
  deponentOtherRelation,
  childLabel = 'Child',
  value,
  onChange
}) => {
  const { getPlaceholder } = useExampleDetails();

  const updateParent = (
    role: 'mother' | 'father',
    patch: Partial<SingleParentDetail>
  ) => {
    onChange({
      ...value,
      [role]: {
        ...value[role],
        ...patch
      }
    });
  };

  const title =
    deponentRelation === 'Fathers'
      ? `${childLabel}'s Mother's Details`
      : deponentRelation === 'Mothers'
      ? `${childLabel}'s Father's Details`
      : `Both Father's and Mother's Names & Details`;

  const question =
    deponentRelation === 'Fathers'
      ? `Please enter the mother's full name, date of birth, and relationship details with the ${childLabel.toLowerCase()} and you.`
      : deponentRelation === 'Mothers'
      ? `Please enter the father's full name, date of birth, and relationship details with the ${childLabel.toLowerCase()} and you.`
      : `Since you selected Others (${deponentOtherRelation?.trim() || 'Guardian / Relative'}), please enter both Father's and Mother's details and their relationship with you.`;

  const renderParentCard = (
    role: 'mother' | 'father',
    showCardHeader: boolean
  ) => {
    const isMother = role === 'mother';
    const parentLabel = isMother ? "Mother's" : "Father's";
    const parentData = value[role];

    const childRelationOptions = isMother
      ? ['Mother', 'Step-Mother', 'Adoptive Mother', 'Other']
      : ['Father', 'Step-Father', 'Adoptive Father', 'Other'];

    const deponentRelationOptions =
      deponentRelation === 'Others'
        ? isMother
          ? [
              'Daughter',
              'Daughter-in-Law',
              'Sister',
              'Sister-in-Law',
              'Niece',
              'Relative',
              'Ward / Applicant',
              'Other'
            ]
          : [
              'Son',
              'Son-in-Law',
              'Brother',
              'Brother-in-Law',
              'Nephew',
              'Relative',
              'Ward / Applicant',
              'Other'
            ]
        : isMother
        ? ['Wife', 'Spouse / Partner', 'Other']
        : ['Husband', 'Spouse / Partner', 'Other'];

    const effectiveChildRel =
      parentData.relationWithChild || (isMother ? 'Mother' : 'Father');

    const effectiveDeponentRel =
      parentData.relationWithDeponent ||
      (deponentRelation === 'Fathers' && isMother
        ? 'Wife'
        : deponentRelation === 'Mothers' && !isMother
        ? 'Husband'
        : '');

    return (
      <div
        className={
          showCardHeader
            ? 'rounded-2xl bg-slate-50/90 border border-slate-200 p-3.5 sm:p-4 space-y-3'
            : 'space-y-3'
        }
      >
        {showCardHeader && (
          <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
            <span className="text-xs sm:text-sm font-extrabold text-slate-900 uppercase tracking-wide">
              {isMother ? "Mother's Details" : "Father's Details"}
            </span>
            <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
              Required
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              {parentLabel} Full Name <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={parentData.fullName}
              onChange={(e) => updateParent(role, { fullName: e.target.value })}
              placeholder={getPlaceholder(
                isMother ? 'e.g. Sunita Devi Sharma' : 'e.g. Rajesh Kumar Sharma'
              )}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <SmartDatePicker
              label={`${parentLabel} Date of Birth`}
              value={parentData.dateOfBirth}
              onChange={(val) => updateParent(role, { dateOfBirth: val })}
              required
              compact
              placeholder="DD/MM/YYYY"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Relation with {childLabel} <span className="text-red-500 font-bold">*</span>
            </label>
            <WhiteSelect
              variant="compact"
              value={effectiveChildRel}
              onChange={(val) => updateParent(role, { relationWithChild: val })}
              options={childRelationOptions}
              aria-label={`${parentLabel} Relation with ${childLabel}`}
            />
            {effectiveChildRel === 'Other' && (
              <input
                type="text"
                value={parentData.relationWithChildOther}
                onChange={(e) =>
                  updateParent(role, { relationWithChildOther: e.target.value })
                }
                placeholder={getPlaceholder(`Specify relation with ${childLabel.toLowerCase()}`)}
                className="mt-2 w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Relation with You (Affidavit Signer) <span className="text-red-500 font-bold">*</span>
            </label>
            <WhiteSelect
              variant="compact"
              value={effectiveDeponentRel}
              placeholder="Select relation"
              onChange={(val) => updateParent(role, { relationWithDeponent: val })}
              options={deponentRelationOptions}
              aria-label={`${parentLabel} Relation with Deponent`}
            />
            {effectiveDeponentRel === 'Other' && (
              <input
                type="text"
                value={parentData.relationWithDeponentOther}
                onChange={(e) =>
                  updateParent(role, { relationWithDeponentOther: e.target.value })
                }
                placeholder={getPlaceholder('Specify relation with you')}
                className="mt-2 w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      <TopicHeader
        number={topicNumber}
        title={title}
        question={question}
        required
      />

      {deponentRelation === 'Fathers' && renderParentCard('mother', false)}
      {deponentRelation === 'Mothers' && renderParentCard('father', false)}
      {(deponentRelation === 'Others' || !deponentRelation) && (
        <div className="space-y-3.5">
          {renderParentCard('father', true)}
          {renderParentCard('mother', true)}
        </div>
      )}
    </div>
  );
};
