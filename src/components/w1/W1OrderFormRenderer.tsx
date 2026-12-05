import React, { useMemo } from 'react';
import {
  Edit3,
  Eye,
} from 'lucide-react';
import {
  getDocumentConfig,
  getDocumentIdRule,
  isUnilateralDocument,
  W1ModeContext,
} from './w1Metadata';
import { calculateAgeInYears } from './DateOfBirthPicker';
import { W1FormState } from './orderFormTypes';
import { W1DocumentWizardForm } from './wizards/W1DocumentWizardForm';
import { W1RentLeaseForm } from './wizards/W1RentLeaseForm';
import { W1CommercialNocForm } from './wizards/W1CommercialNocForm';
import { W1GstNocForm } from './wizards/W1GstNocForm';
import {
  W1CallbackRequestForm,
  W1ServiceForm,
} from './wizards/W1ServiceAndCallbackForm';

interface W1OrderFormRendererProps {
  state: W1FormState;
  mode: 'view' | 'edit';
  onChange: (next: W1FormState) => void;
  orderId?: string;
}

function getFormHeading(state: W1FormState): string {
  switch (state.kind) {
    case 'document_wizard':
      return state.selectedDocTitle || 'Legal Document';
    case 'rent_lease':
      return state.docTitle || '11th Month Rent Agreement';
    case 'commercial_noc':
      return state.docTitle || 'Landlord NOC for Commercial & Business Setup';
    case 'gst_noc':
      return state.docTitle || 'Landlord NOC for GST Registration';
    case 'callback_request':
      return state.selectedItem || 'Quick Callback & Requirement Request';
    case 'service_form':
      return state.selectedTitle || state.categoryTitle || 'Registration & Filing Service';
  }
}

function getFormSubHeading(state: W1FormState): string {
  switch (state.kind) {
    case 'document_wizard':
      return state.selectedCategory || '';
    case 'rent_lease':
      return state.docCategory === 'commercial' ? 'Commercial Lease' : 'Rent & Lease';
    case 'commercial_noc':
      return 'Commercial No-Objection Certificate';
    case 'gst_noc':
      return 'GST Registration No-Objection Certificate';
    case 'callback_request':
      return state.categoryLabel || '';
    case 'service_form':
      return state.categoryTitle || '';
  }
}

interface JumpSection {
  id: string;
  label: string;
}

function getJumpSections(state: W1FormState): JumpSection[] {
  if (state.kind === 'document_wizard') {
    const title = state.selectedDocTitle || '';
    const lower = title.toLowerCase();
    const docConfig = getDocumentConfig(title);
    const docIdRule = getDocumentIdRule(title);
    const isUnilateral = isUnilateralDocument(title) || docConfig.isUnilateral;
    const isNameChange = lower.includes('name change affidavit');
    const isDobCorrection = lower.includes('date of birth correction');
    const isAntiRagging = lower.includes('anti-ragging');
    const age = calculateAgeInYears(state.firstPartyDobOrAge);
    const hasPopulatedGuardian = Boolean(
      state.minorGuardianDetails?.guardianDeclared ||
        state.minorGuardianDetails?.father?.name ||
        state.minorGuardianDetails?.mother?.name
    );
    const isMinorGuardian =
      (isNameChange || isDobCorrection) &&
      ((age !== null && age < 18) || hasPopulatedGuardian);
    const showSection3 = isMinorGuardian || isAntiRagging || !isUnilateral;

    const list: JumpSection[] = [
      { id: 'w1-section-1', label: '1. Document & Stamp' },
      { id: 'w1-section-2', label: '2. 1st Party Details' },
    ];
    if (showSection3) {
      list.push({
        id: 'w1-section-3',
        label: isMinorGuardian
          ? '3. Parent / Guardian'
          : isAntiRagging
          ? '3. Role & Guardian'
          : '3. 2nd Party Details',
      });
    }
    list.push({ id: 'w1-section-4', label: `${list.length + 1}. Core Terms & Scope` });
    list.push({
      id: 'w1-section-5',
      label: docIdRule.requireWitnesses
        ? `${list.length + 1}. Witnesses & Delivery`
        : `${list.length + 1}. Delivery & Pricing`,
    });
    return list;
  }

  if (state.kind === 'rent_lease') {
    return [
      { id: 'w1-section-1', label: '1. Jurisdiction & Stamp' },
      { id: 'w1-section-2', label: '2. 1st Party (Landlord)' },
      { id: 'w1-section-3', label: '3. 2nd Party (Tenant)' },
      { id: 'w1-section-4', label: '4. Property & Fixtures' },
      { id: 'w1-section-5', label: '5. Financials & Clauses' },
      { id: 'w1-section-6', label: '6. Witnesses & Delivery' },
    ];
  }

  if (state.kind === 'commercial_noc') {
    return [
      { id: 'w1-section-1', label: '1. Purposes & Stamp' },
      { id: 'w1-section-2', label: '2. 1st Party (Landlord)' },
      { id: 'w1-section-3', label: '3. Business & Premises' },
      { id: 'w1-section-4', label: '4. Clearances & Terms' },
      { id: 'w1-section-5', label: '5. Witnesses & Delivery' },
    ];
  }

  if (state.kind === 'gst_noc') {
    return [
      { id: 'w1-section-1', label: '1. Premises & Stamp' },
      { id: 'w1-section-2', label: '2. 1st Party (Owner)' },
      { id: 'w1-section-3', label: '3. GST Entity & Proof' },
      { id: 'w1-section-4', label: '4. Statutory Clauses' },
      { id: 'w1-section-5', label: '5. Delivery & Pricing' },
    ];
  }

  if (state.kind === 'callback_request') {
    return [{ id: 'w1-section-1', label: 'Callback Request Particulars' }];
  }

  return [{ id: 'w1-section-1', label: 'Service Application Particulars' }];
}

export const W1OrderFormRenderer: React.FC<W1OrderFormRendererProps> = ({
  state,
  mode,
  onChange,
  orderId,
}) => {
  const isView = mode === 'view';

  const modeContextValue = useMemo(
    () => ({
      readOnly: isView,
      showExampleDetails: !isView,
      getPlaceholder: (fallback = '') => (isView ? '' : fallback),
    }),
    [isView]
  );

  const heading = getFormHeading(state);
  const subHeading = getFormSubHeading(state);
  const jumpSections = useMemo(() => getJumpSections(state), [state]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <W1ModeContext.Provider value={modeContextValue}>
      <div className="w-full max-w-4xl mx-auto space-y-5">
        {/* Title Header matching Website 1 Wizard Header */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-black leading-tight">
                {heading}
              </h1>
              {subHeading && (
                <span className="text-xs sm:text-sm font-bold text-[#15803d] block mt-0.5">
                  {subHeading}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {orderId && (
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-mono font-bold text-slate-700">
                  {orderId}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                  isView
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-blue-50 border-blue-200 text-blue-800'
                }`}
              >
                {isView ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Submitted Application View</span>
                  </>
                ) : (
                  <>
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Interactive Edit Mode</span>
                  </>
                )}
              </span>
            </div>
          </div>

          {jumpSections.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
              {jumpSections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[11px] font-bold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                >
                  {sec.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Route Exact Website 1 Form UI */}
        {state.kind === 'document_wizard' && (
          <W1DocumentWizardForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {state.kind === 'rent_lease' && (
          <W1RentLeaseForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {state.kind === 'commercial_noc' && (
          <W1CommercialNocForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {state.kind === 'gst_noc' && (
          <W1GstNocForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {state.kind === 'callback_request' && (
          <W1CallbackRequestForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {state.kind === 'service_form' && (
          <W1ServiceForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}
      </div>
    </W1ModeContext.Provider>
  );
};
