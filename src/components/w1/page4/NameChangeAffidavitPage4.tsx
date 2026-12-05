import React, { useRef, useState } from 'react';
import { UploadCloud, FileCheck2 } from 'lucide-react';
import { TopicHeader } from '../TopicHeader';
import { WhiteSelect } from '../WhiteSelect';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { INDIAN_28_STATES, INDIAN_8_UTS } from '../AddressFieldGroup';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS,
  SUBQUESTION_DIVIDER_CLASS
} from '../OptionControl';
import { UploadedDocumentPayload, useW1Mode } from '../w1Metadata';

async function readFileAsUploadPayload(
  file: File,
  documentLabel: string
): Promise<UploadedDocumentPayload | null> {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve({
          documentLabel,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          base64Content: base64
        });
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    } catch {
      resolve(null);
    }
  });
}

export const NAME_CHANGE_REASON_OPTIONS = [
  'Personal Preference / Spelling Correction',
  'After Marriage / Family Change',
  'Numerology / Belief / Astrological Reason',
  'Other Reason'
] as const;

export const NAME_CHANGE_PURPOSE_OPTIONS = [
  'Government Records / ID / Bank / Official Department',
  'Specific Purpose / Gazette / Publication / Other'
] as const;

export const NAME_CHANGE_NEWSPAPER_OPTIONS = [
  'Yes, I will publish it in a newspaper or official notice if required.',
  'No, I had declared only affidavit for now.'
] as const;

export const NAME_CHANGE_DECLARATION_POINTS = {
  goodFaith:
    'I confirm this name change is made in good faith, not to deceive anyone, avoid debts/legal duties, and there are no pending criminal proceedings or court restraint against me.',
  samePerson:
    'I confirm that my existing record and future documents under the new name belong to one and the same person.',
  renounceFormer:
    'I permanently renounce and abandon my former name and declare that I shall at all times hereafter use only my new adopted name.',
  trueAndAgree:
    'I declare that the above information is true and correct to my personal knowledge and belief, nothing material has been concealed therefrom, and I sign and agree to these terms.'
} as const;

export interface NameChangeDetails {
  newFirstName: string;
  newMiddleName: string;
  newLastName: string;
  reasonForChange: '' | (typeof NAME_CHANGE_REASON_OPTIONS)[number];
  reasonOtherDetail: string;
  proofDocumentName: string;
  existingIdTypeAndNumber: string;
  showProofDetails: boolean;
  proofDetails: string;
  showProofUpload: boolean;
  whereNameWillBeUpdated: string;
  purposeOfAffidavit: '' | (typeof NAME_CHANGE_PURPOSE_OPTIONS)[number];
  purposeSpecificDetail: string;
  newspaperNoticeChoice: '' | (typeof NAME_CHANGE_NEWSPAPER_OPTIONS)[number];
  newspaperNoticeDetail: string;
  confirmGoodFaithNoFraud: boolean;
  confirmSamePerson: boolean;
  confirmRenounceFormerName: boolean;
  confirmTrueAndAgreeTerms: boolean;
  verificationState: string;
  verificationCity: string;
}

export const DEFAULT_NAME_CHANGE_DETAILS: NameChangeDetails = {
  newFirstName: '',
  newMiddleName: '',
  newLastName: '',
  reasonForChange: '',
  reasonOtherDetail: '',
  proofDocumentName: '',
  existingIdTypeAndNumber: '',
  showProofDetails: false,
  proofDetails: '',
  showProofUpload: false,
  whereNameWillBeUpdated: '',
  purposeOfAffidavit: '',
  purposeSpecificDetail: '',
  newspaperNoticeChoice: '',
  newspaperNoticeDetail: '',
  confirmGoodFaithNoFraud: false,
  confirmSamePerson: false,
  confirmRenounceFormerName: false,
  confirmTrueAndAgreeTerms: false,
  verificationState: 'Uttar Pradesh',
  verificationCity: ''
};

export function formatAdoptedFullName(details: NameChangeDetails): string {
  return [
    details.newFirstName.trim(),
    details.newMiddleName.trim(),
    details.newLastName.trim()
  ]
    .filter(Boolean)
    .join(' ');
}

export function validateNameChangePage4(
  details: NameChangeDetails,
  proofFile?: UploadedDocumentPayload | null
): string | null {
  if (!details.newFirstName.trim()) {
    return 'Please enter First Name under New Name Being Adopted.';
  }
  if (!details.reasonForChange) {
    return 'Please select a Reason for Name Change.';
  }
  if (!details.proofDocumentName.trim()) {
    return 'Please enter Document Name under Existing ID and Record Details.';
  }
  if (!details.existingIdTypeAndNumber.trim()) {
    return 'Please enter ID / Document Type and Number under Existing ID and Record Details.';
  }
  if (!details.showProofDetails && !details.showProofUpload) {
    return 'Please select Document Details or Upload Document under Existing ID and Record Details.';
  }
  if (details.showProofDetails) {
    const cleaned = details.proofDetails.replace(/^[•\-\s]+/gm, '').trim();
    if (!cleaned) {
      return 'Please enter your details inside the Document Details box.';
    }
  }
  if (details.showProofUpload && !proofFile) {
    return 'Please choose and upload a file under Upload Document.';
  }
  if (!details.purposeOfAffidavit) {
    return 'Please select an option under Purpose of Affidavit.';
  }
  if (!details.newspaperNoticeChoice) {
    return 'Please select an option under Newspaper or Official Notice.';
  }
  if (
    !details.confirmGoodFaithNoFraud ||
    !details.confirmSamePerson ||
    !details.confirmRenounceFormerName ||
    !details.confirmTrueAndAgreeTerms
  ) {
    return 'Please tick all 4 declaration checkboxes before continuing.';
  }
  if (!details.verificationState.trim()) {
    return 'Please select State under Verification Place.';
  }
  if (!details.verificationCity.trim()) {
    return 'Please enter City / Place under Verification Place.';
  }
  return null;
}

interface NameChangeAffidavitPage4Props {
  value: NameChangeDetails;
  onChange: (next: NameChangeDetails) => void;
  proofFile?: UploadedDocumentPayload | null;
  onProofFileChange?: (file: UploadedDocumentPayload | null) => void;
  onVerificationStateManualEdit?: () => void;
  onVerificationCityManualEdit?: () => void;
}

export const NameChangeAffidavitPage4: React.FC<NameChangeAffidavitPage4Props> = ({
  value,
  onChange,
  proofFile = null,
  onProofFileChange,
  onVerificationStateManualEdit,
  onVerificationCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const [isReadingProofFile, setIsReadingProofFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const update = <K extends keyof NameChangeDetails>(
    key: K,
    val: NameChangeDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const handleDetailsChange = (nextRaw: string) => {
    if (readOnly) return;
    if (!value.proofDetails && nextRaw && !nextRaw.startsWith('•')) {
      update('proofDetails', `• ${nextRaw}`);
      return;
    }
    update('proofDetails', nextRaw);
  };

  const handleDetailsKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly) return;
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart ?? value.proofDetails.length;
    const end = el.selectionEnd ?? value.proofDetails.length;
    const before = value.proofDetails.slice(0, start);
    const after = value.proofDetails.slice(end);
    const prefix = before.length === 0 ? '• ' : `${before}\n• `;
    const nextValue = `${prefix}${after}`;
    update('proofDetails', nextValue);
    const nextCaret = prefix.length;
    requestAnimationFrame(() => {
      try {
        el.selectionStart = nextCaret;
        el.selectionEnd = nextCaret;
      } catch {
        // ignore
      }
    });
  };

  const handleProofFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsReadingProofFile(true);
    try {
      const label = value.proofDocumentName.trim()
        ? `Existing Name Proof (${value.proofDocumentName.trim()})`
        : 'Existing Name Proof Document';
      const payload = await readFileAsUploadPayload(file, label);
      if (payload) {
        onProofFileChange?.(payload);
      }
    } finally {
      setIsReadingProofFile(false);
    }
  };

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-6">
      {/* 1. New Name Being Adopted */}
      <div className="space-y-3">
        <TopicHeader
          number={1}
          title="New Name Being Adopted"
          question="What is the new full name you want to adopt?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              First Name <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.newFirstName}
              onChange={(e) => update('newFirstName', e.target.value)}
              placeholder={getPlaceholder('e.g. Aarav')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Middle Name <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.newMiddleName}
              onChange={(e) => update('newMiddleName', e.target.value)}
              placeholder={getPlaceholder('e.g. Kumar')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Surname or Last Name
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.newLastName}
              onChange={(e) => update('newLastName', e.target.value)}
              placeholder={getPlaceholder('e.g. Sharma')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* 2. Reason for Name Change */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={2}
          title="Reason for Name Change"
          question="Why do you want to change your name?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {NAME_CHANGE_REASON_OPTIONS.map((option) => {
            const isSelected = value.reasonForChange === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="nameChangeReason"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('reasonForChange', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.reasonForChange === 'Other Reason' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Specify Other Reason{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.reasonOtherDetail}
              onChange={(e) => update('reasonOtherDetail', e.target.value)}
              placeholder={getPlaceholder('Briefly mention the reason for changing your name...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 3. Existing ID and Record Details */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Existing ID and Record Details"
          question="Which existing ID, document, or record currently carries your existing name?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Document Name <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.proofDocumentName}
              onChange={(e) => update('proofDocumentName', e.target.value)}
              placeholder={getPlaceholder('e.g. 10th Marksheet, Passport, PAN Card, Voter ID')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ID / Document Type and Number <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.existingIdTypeAndNumber}
              onChange={(e) => update('existingIdTypeAndNumber', e.target.value)}
              placeholder={getPlaceholder('e.g. Roll No. 1234567 / Passport No. Z1234567')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {/* Two Proof Options: Document Details | Upload Document */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">
              Provide Supporting Details or Document <span className="text-red-500 font-bold">*</span>
            </span>
            <span className="text-[11px] text-slate-500 font-medium">
              Select either or both
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className={optionCardClass(value.showProofDetails, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.showProofDetails}
                onChange={(e) => {
                  if (readOnly) return;
                  const checked = e.target.checked;
                  onChange({
                    ...value,
                    showProofDetails: checked,
                    proofDetails: checked && !value.proofDetails ? '• ' : value.proofDetails
                  });
                }}
                className="sr-only"
              />
              <CircleIndicator checked={value.showProofDetails} />
              <span>Document Details</span>
            </label>

            <label className={optionCardClass(value.showProofUpload, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.showProofUpload}
                onChange={(e) => update('showProofUpload', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.showProofUpload} />
              <span>Upload Document</span>
            </label>
          </div>

          {value.showProofDetails && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 animate-fadeIn">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="block text-xs font-bold text-slate-800">
                  Document Details <span className="text-red-500 font-bold">*</span>
                </label>
                {!readOnly && (
                  <span className="text-[11px] text-blue-700 font-semibold">
                    Press Enter for next bullet point (•)
                  </span>
                )}
              </div>
              <AutoExpandTextarea
                minRows={3}
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.proofDetails}
                onFocus={() => {
                  if (!readOnly && !value.proofDetails.trim()) {
                    update('proofDetails', '• ');
                  }
                }}
                onChange={(e) => handleDetailsChange(e.target.value)}
                onKeyDown={handleDetailsKeyDown}
                placeholder={getPlaceholder(
                  "• 10th Roll Number: 1234567\n• Father's Name: Ramesh Kumar\n• Board / Issuing Authority: CBSE (2018)"
                )}
                className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs sm:text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {value.showProofUpload && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
              <div className="min-w-0">
                <span className="block text-xs font-bold text-slate-800">
                  {proofFile ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700">
                      <FileCheck2 className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {proofFile.fileName} ({Math.max(1, Math.round((proofFile.sizeBytes || 1024) / 1024))} KB)
                      </span>
                    </span>
                  ) : (
                    <>
                      Upload Proof Document <span className="text-red-500 font-bold">*</span>
                    </>
                  )}
                </span>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  {readOnly
                    ? proofFile
                      ? 'Proof document attached with submission'
                      : 'No proof document file attached'
                    : 'Attach photo or PDF copy (Max 1.8 MB — forwarded securely with your form)'}
                </span>
              </div>

              {!readOnly && (
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleProofFileSelect}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    disabled={isReadingProofFile}
                    onClick={() => fileInputRef.current?.click()}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                      proofFile
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100'
                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                    }`}
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>
                      {isReadingProofFile
                        ? 'Reading...'
                        : proofFile
                        ? 'Change File'
                        : 'Choose File'}
                    </span>
                  </button>
                  {proofFile && (
                    <button
                      type="button"
                      onClick={() => onProofFileChange?.(null)}
                      className="px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-600 hover:text-rose-600 text-xs font-semibold cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Where Name Will Be Updated{' '}
            <span className="text-slate-400 font-normal">(Optional)</span>
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.whereNameWillBeUpdated}
            onChange={(e) => update('whereNameWillBeUpdated', e.target.value)}
            placeholder={getPlaceholder('e.g. Passport, Bank Account, School Marksheet')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 4. Purpose of Affidavit */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={4}
          title="Purpose of Affidavit"
          question="For what purpose or authority will this name change affidavit be used?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {NAME_CHANGE_PURPOSE_OPTIONS.map((option) => {
            const isSelected = value.purposeOfAffidavit === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="nameChangePurpose"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('purposeOfAffidavit', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.purposeOfAffidavit === 'Specific Purpose / Gazette / Publication / Other' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Specific Purpose / Authority Details{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.purposeSpecificDetail}
              onChange={(e) => update('purposeSpecificDetail', e.target.value)}
              placeholder={getPlaceholder('e.g. Central Gazette of India / University Records')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 5. Newspaper or Official Notice (Placed ABOVE the 4 mandatory checkboxes) */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={5}
          title="Newspaper or Official Notice"
          question="Will you publish this name change in a newspaper or official government notice if required?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {NAME_CHANGE_NEWSPAPER_OPTIONS.map((option) => {
            const isSelected = value.newspaperNoticeChoice === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="nameChangeNewspaperNotice"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('newspaperNoticeChoice', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.newspaperNoticeChoice ===
          'Yes, I will publish it in a newspaper or official notice if required.' && (
          <div className={`${SUBQUESTION_DIVIDER_CLASS} pt-3 animate-fadeIn`}>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Newspaper/Notice Detail{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.newspaperNoticeDetail}
              onChange={(e) => update('newspaperNoticeDetail', e.target.value)}
              placeholder={getPlaceholder('e.g. Newspaper name, publication date, or Gazette reference...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 6. 4 Direct-Text Declaration Checkboxes */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            Mandatory Confirmations &amp; Declarations <span className="text-red-500 font-bold">*</span>
          </span>
          <span className="text-[11px] text-slate-500 font-medium shrink-0">
            All 4 required
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          <label className={optionCardClass(value.confirmGoodFaithNoFraud, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmGoodFaithNoFraud}
              onChange={(e) => update('confirmGoodFaithNoFraud', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmGoodFaithNoFraud} className="mt-0.5" />
            <span className="leading-relaxed">{NAME_CHANGE_DECLARATION_POINTS.goodFaith}</span>
          </label>

          <label className={optionCardClass(value.confirmSamePerson, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmSamePerson}
              onChange={(e) => update('confirmSamePerson', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmSamePerson} className="mt-0.5" />
            <span className="leading-relaxed">{NAME_CHANGE_DECLARATION_POINTS.samePerson}</span>
          </label>

          <label className={optionCardClass(value.confirmRenounceFormerName, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmRenounceFormerName}
              onChange={(e) => update('confirmRenounceFormerName', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmRenounceFormerName} className="mt-0.5" />
            <span className="leading-relaxed">
              {NAME_CHANGE_DECLARATION_POINTS.renounceFormer}
            </span>
          </label>

          <label className={optionCardClass(value.confirmTrueAndAgreeTerms, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmTrueAndAgreeTerms}
              onChange={(e) => update('confirmTrueAndAgreeTerms', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmTrueAndAgreeTerms} className="mt-0.5" />
            <span className="leading-relaxed">{NAME_CHANGE_DECLARATION_POINTS.trueAndAgree}</span>
          </label>
        </div>
      </div>

      {/* 7. Verification Place (Placed BELOW the 4 checkboxes) */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={6}
          title="Verification Place"
          question="In which city or place is the affidavit being verified or executed?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              State / Union Territory <span className="text-red-500 font-bold">*</span>
            </label>
            <WhiteSelect
              variant="compact"
              value={value.verificationState}
              onChange={(val) => {
                if (readOnly) return;
                onVerificationStateManualEdit?.();
                update('verificationState', val);
              }}
              options={[
                ...INDIAN_28_STATES.map((s) => ({
                  value: s,
                  label: s,
                  group: '28 Indian States'
                })),
                ...INDIAN_8_UTS.map((ut) => ({
                  value: ut,
                  label: ut,
                  group: '8 Union Territories'
                }))
              ]}
              aria-label="Verification State or Union Territory"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              City / Place <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.verificationCity}
              onChange={(e) => {
                if (readOnly) return;
                onVerificationCityManualEdit?.();
                update('verificationCity', e.target.value);
              }}
              placeholder={getPlaceholder('Enter City / Place')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
