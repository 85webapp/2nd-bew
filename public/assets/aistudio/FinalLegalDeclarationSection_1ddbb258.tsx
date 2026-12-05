import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { CircleIndicator, optionCardClass } from './OptionControl';
import {
  ConsentContextMetadata,
  ConsentProofPayload,
  buildConsentProof,
  fetchConsentNoticeConfig,
  getDefaultNoticeVersion
} from '../services/encryptionService';

export const DEFAULT_FINAL_LEGAL_DECLARATIONS: boolean[] = [
  false,
  false,
  false,
  false,
  false
];

export const FINAL_LEGAL_DECLARATION_CHECKBOXES: {
  id: number;
  key: 'checkbox1' | 'checkbox2' | 'checkbox3' | 'checkbox4' | 'checkbox5';
  title?: string;
  body: string;
  fullText: string;
}[] = [
  {
    id: 1,
    key: 'checkbox1',
    body: 'I have read, scrolled through, and fully agree to the Important Legal Notice & User Indemnity stated in the box above.',
    fullText:
      'I have read, scrolled through, and fully agree to the Important Legal Notice & User Indemnity stated in the box above.'
  },
  {
    id: 2,
    key: 'checkbox2',
    title: 'Free Will & True Data:',
    body: 'I confirm that all personal details (Name, Father/Husband Name, Age, Address, PAN, Contact), witness details, and terms entered by me are 100% true and correct, and I am executing this document out of my own free will without any pressure or fraud.',
    fullText:
      'Free Will & True Data: I confirm that all personal details (Name, Father/Husband Name, Age, Address, PAN, Contact), witness details, and terms entered by me are 100% true and correct, and I am executing this document out of my own free will without any pressure or fraud.'
  },
  {
    id: 3,
    key: 'checkbox3',
    title: 'Sole Responsibility for Stamp Duty & Legal Compliance:',
    body: 'I accept that paying the correct State Stamp Duty, notarization, e-Signing, and complying with applicable laws is strictly my own responsibility, and any stamp duty shown on this platform is only an estimate.',
    fullText:
      'Sole Responsibility for Stamp Duty & Legal Compliance: I accept that paying the correct State Stamp Duty, notarization, e-Signing, and complying with applicable laws is strictly my own responsibility, and any stamp duty shown on this platform is only an estimate.'
  },
  {
    id: 4,
    key: 'checkbox4',
    title: 'Cotrix Tax & Compliance Group Immunity:',
    body: 'I expressly agree that Cotrix Tax & Compliance Group acts strictly as an automated technical tool/intermediary under the IT Act, 2000, has not given any legal advice, and has zero role or liability regarding this document.',
    fullText:
      'Cotrix Tax & Compliance Group Immunity: I expressly agree that Cotrix Tax & Compliance Group acts strictly as an automated technical tool/intermediary under the IT Act, 2000, has not given any legal advice, and has zero role or liability regarding this document.'
  },
  {
    id: 5,
    key: 'checkbox5',
    title: 'Full Indemnity:',
    body: 'In case of any future dispute, financial loss, penalty, or police/court case arising from this document, Cotrix Tax & Compliance Group and its app/website shall not be involved or held liable, and I take 100% legal and financial responsibility.',
    fullText:
      'Full Indemnity: In case of any future dispute, financial loss, penalty, or police/court case arising from this document, Cotrix Tax & Compliance Group and its app/website shall not be involved or held liable, and I take 100% legal and financial responsibility.'
  }
];

interface FinalLegalDeclarationSectionProps {
  declarations?: boolean[];
  onChange?: (next: boolean[]) => void;
  noticeVersion?: string;
  context?: ConsentContextMetadata;
  errorMessage?: string | null;
  showSubmitButton?: boolean;
  onSubmitPayload?: (payload: ConsentProofPayload) => void | Promise<void>;
}

export const FinalLegalDeclarationSection: React.FC<FinalLegalDeclarationSectionProps> = ({
  declarations: controlledDeclarations,
  onChange: controlledOnChange,
  noticeVersion: propNoticeVersion,
  context,
  errorMessage: externalError,
  showSubmitButton = false,
  onSubmitPayload
}) => {
  const [internalDeclarations, setInternalDeclarations] = useState<boolean[]>(() => [
    ...DEFAULT_FINAL_LEGAL_DECLARATIONS
  ]);
  const [resolvedNoticeVersion, setResolvedNoticeVersion] = useState<string>(
    propNoticeVersion || getDefaultNoticeVersion()
  );
  const [isStandaloneSubmitting, setIsStandaloneSubmitting] = useState(false);
  const [internalError, setInternalError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    if (propNoticeVersion) {
      setResolvedNoticeVersion(propNoticeVersion);
      return;
    }
    fetchConsentNoticeConfig().then((cfg) => {
      if (mounted && cfg?.noticeVersion) {
        setResolvedNoticeVersion(cfg.noticeVersion);
      }
    });
    return () => {
      mounted = false;
    };
  }, [propNoticeVersion]);

  const activeDeclarations = controlledDeclarations ?? internalDeclarations;
  const setActiveDeclarations = controlledOnChange ?? setInternalDeclarations;
  const allChecked = FINAL_LEGAL_DECLARATION_CHECKBOXES.every((_, idx) =>
    Boolean(activeDeclarations[idx])
  );

  const handleToggleOne = (idx: number, checked: boolean) => {
    setInternalError(null);
    const next = FINAL_LEGAL_DECLARATION_CHECKBOXES.map((_, i) =>
      i === idx ? checked : Boolean(activeDeclarations[i])
    );
    setActiveDeclarations(next);
  };

  const handleStandaloneSubmit = async () => {
    if (!allChecked || isStandaloneSubmitting) return;
    setInternalError(null);
    setIsStandaloneSubmitting(true);
    try {
      const cfg = await fetchConsentNoticeConfig();
      const consentProof = buildConsentProof(
        activeDeclarations,
        cfg.noticeVersion || resolvedNoticeVersion,
        context,
        {
          serverTimestampUTC: cfg.serverTimestampUTC,
          serverTimestampIST: cfg.serverTimestampIST,
          ipAddress: cfg.ipAddress
        }
      );
      if (onSubmitPayload) {
        await onSubmitPayload(consentProof);
      }
    } catch {
      setInternalError('Submission failed. Please try again.');
    } finally {
      setIsStandaloneSubmitting(false);
    }
  };

  const displayError = externalError || internalError;

  const checkbox1 = FINAL_LEGAL_DECLARATION_CHECKBOXES[0];
  const standaloneCheckboxes = FINAL_LEGAL_DECLARATION_CHECKBOXES.slice(1);

  return (
    <section
      aria-labelledby="final-legal-declaration-heading"
      className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-2.5"
    >
      {/* Header Title + Dynamic NOTICE_VERSION Badge */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
          <h3
            id="final-legal-declaration-heading"
            className="text-xs sm:text-sm font-bold text-slate-900"
          >
            Final Legal Declaration &amp; Platform Disclaimer{' '}
            <span className="text-red-500">*</span>
          </h3>
        </div>
        <span className="text-[10px] font-mono font-semibold text-slate-500 shrink-0">
          {resolvedNoticeVersion}
        </span>
      </div>

      {/* Section 1: Fixed-Height Scrollable Box (160px) + Checkbox #1 (Required) */}
      <div className="space-y-2">
        <div
          tabIndex={0}
          aria-label="Important Legal Notice and User Indemnity"
          style={{ height: '160px' }}
          className="overflow-y-auto overscroll-contain border border-slate-300 bg-slate-50 rounded-lg p-3 text-[11px] leading-relaxed text-slate-700 space-y-1.5 focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <p className="font-bold text-slate-900 uppercase tracking-wide">
            IMPORTANT LEGAL NOTICE &amp; USER INDEMNITY
          </p>
          <p>
            Cotrix Tax &amp; Compliance Group (operating this website/application) acts strictly as an automated self-service document drafting software and technology intermediary under Section 79 of the Information Technology Act, 2000.
          </p>
          <p>
            <strong>1. No Legal Advice or Verification:</strong> Cotrix Tax &amp; Compliance Group is not a law firm, advocate, notary, or government authority. We do not verify the identity of parties, authenticity of facts, property ownership, or legal validity of any transaction. All templates are provided strictly &quot;as-is&quot; for user convenience.
          </p>
          <p>
            <strong>2. User-Entered Data Only:</strong> Every name, address, PAN, amount, clause, and declaration in this document has been voluntarily typed and selected by the User. Cotrix Tax &amp; Compliance Group has zero role in altering or approving these facts.
          </p>
          <p>
            <strong>3. Stamp Duty, E-Sign &amp; Registration Responsibility:</strong> Calculating, purchasing, and paying the exact applicable Stamp Duty (as per the respective State Stamp Act), along with e-Signing, notarization, or registration, is the sole legal responsibility of the User. Any recommendation or calculator shown on this platform is merely indicative. Cotrix Tax &amp; Compliance Group shall not be liable for any under-stamped, unstamped, or defective document.
          </p>
          <p>
            <strong>4. Complete Indemnity (Zero Company Liability):</strong> If any dispute, fraud, forgery, tax penalty, police complaint, or court litigation arises out of this document, the User shall be solely responsible. The User agrees to fully indemnify and hold harmless Cotrix Tax &amp; Compliance Group, its owners, employees, and app/website from all legal claims, losses, or liabilities.
          </p>
          <p>
            <strong>5. Electronic Consent &amp; Audit Proof (IT Act, 2000):</strong> Ticking all declarations and submitting constitutes a legally valid electronic acceptance record (including notice version, timestamp, browser agent, and network IP) retained solely as tamper-evident compliance proof.
          </p>
          <p>
            <strong>6. Governing Law &amp; Jurisdiction:</strong> All disputes, proceedings, or claims relating to use of this platform shall be governed by Indian law and subject to the exclusive jurisdiction of competent courts in India.
          </p>
        </div>

        {/* Checkbox #1 immediately below the scrollable box */}
        <label className={optionCardClass(Boolean(activeDeclarations[0]), 'py-2 px-3 text-[11px] sm:text-xs', true)}>
          <input
            type="checkbox"
            name={checkbox1.key}
            required
            checked={Boolean(activeDeclarations[0])}
            onChange={(e) => handleToggleOne(0, e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={Boolean(activeDeclarations[0])} className="mt-0.5" />
          <span className="leading-snug text-slate-800">{checkbox1.body}</span>
        </label>
      </div>

      {/* Section 2: 4 Standalone Required Checkboxes (#2 to #5) */}
      <div className="space-y-1.5">
        {standaloneCheckboxes.map((item, idx) => {
          const checkIdx = idx + 1;
          const isChecked = Boolean(activeDeclarations[checkIdx]);
          return (
            <label
              key={item.id}
              className={optionCardClass(isChecked, 'py-2 px-3 text-[11px] sm:text-xs', true)}
            >
              <input
                type="checkbox"
                name={item.key}
                required
                checked={isChecked}
                onChange={(e) => handleToggleOne(checkIdx, e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={isChecked} className="mt-0.5" />
              <span className="leading-snug text-slate-800">
                {item.title && <strong className="text-slate-900">{item.title} </strong>}
                {item.body}
              </span>
            </label>
          );
        })}
      </div>

      {/* Inline Error Banner when validation or submission fails */}
      {displayError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{displayError}</span>
        </div>
      )}

      {/* Optional Standalone Action Button */}
      {showSubmitButton && (
        <div className="pt-2 flex justify-end">
          <button
            type="button"
            disabled={!allChecked || isStandaloneSubmitting}
            onClick={handleStandaloneSubmit}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs sm:text-sm shadow-md disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer transition-all"
          >
            {isStandaloneSubmitting ? (
              <span>Submitting...</span>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>I Agree &amp; Submit</span>
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
};
