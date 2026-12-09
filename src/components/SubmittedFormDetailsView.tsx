/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Order View — Clean Part-by-Part Question & Answer Renderer
 * - Displays the document/form title clearly at the top.
 * - Renders every submitted part/step in order (3, 4, 5, 6+ parts as submitted).
 * - Shows exact Question -> Answer pairs with zero duplicates, zero raw JSON,
 *   and zero artificial "(Optional)" or "Not Filled" labels.
 */

import React, { useMemo } from 'react';
import { Order } from '../types';
import { extractOrderQaDocument, QaDocument, QaSection } from '../utils/qaPayloadUtils';
import { FileText, Layers } from 'lucide-react';

const VIEW_ORDER_DETAILS_REMOVE_KEYS = new Set([
  'orderid',
  'id',
  'docketid',
  'formname',
  'documenttitle',
  'servicetitle',
  'servicename',
  'sectionname',
  'sectiontitle',
  'sectionnumber',
  'partname'
]);

function normViewKey(val: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function mapViewSectionTitle(rawTitle: string): string {
  const clean = String(rawTitle || '').trim();
  const nk = normViewKey(clean);
  if (
    nk === 'documentcategorystateandstampsection' ||
    nk === 'documentcategorystatestampsection' ||
    nk === 'documentcategoryandstampsection' ||
    nk === 'documentcategorystampsection' ||
    (nk.startsWith('documentcategory') && (nk.includes('stamp') || nk.includes('state')))
  ) {
    return 'Document Category';
  }
  if (
    nk !== 'submissionoverview' &&
    (nk === 'termsandconditions' ||
      nk === 'termsconditions' ||
      nk === 'termsinputs' ||
      nk === 'termsandinputs' ||
      nk === 'documenttermsandconditions' ||
      nk === 'generaltermsandconditions' ||
      nk === 'leaseterms' ||
      nk === 'leasetermsandconditions' ||
      nk === 'commercialleaseterms' ||
      nk === 'commercialterms' ||
      nk === 'commercialtermsandconditions' ||
      nk === 'rentalterms' ||
      nk === 'rentaltermsandconditions' ||
      (nk.includes('terms') && !nk.includes('paymentterms') && !nk.includes('overview')))
  ) {
    return 'Lease Terms & Conditions';
  }
  return clean;
}

export function buildViewQaDocument(order: Order): QaDocument {
  const base = extractOrderQaDocument(order);
  const sections: QaSection[] = [];

  for (const sec of base.sections) {
    const mappedTitle = mapViewSectionTitle(sec.title);
    const titleNorm = normViewKey(mappedTitle);
    const isOrderDetails =
      titleNorm === 'orderformdetails' ||
      titleNorm === 'orderandformdetails' ||
      titleNorm === 'orderdetails' ||
      titleNorm === 'submissionoverview';
    const filteredItems = isOrderDetails
      ? sec.items.filter((item) => {
          const kNorm = normViewKey(item.key || '');
          const qNorm = normViewKey(item.question || '');
          return (
            !VIEW_ORDER_DETAILS_REMOVE_KEYS.has(kNorm) &&
            !VIEW_ORDER_DETAILS_REMOVE_KEYS.has(qNorm) &&
            !/^sectionname\d*$/.test(kNorm) &&
            !/^sectionname\d*$/.test(qNorm)
          );
        })
      : sec.items;

    if (filteredItems.length > 0) {
      sections.push({
        ...sec,
        title: mappedTitle,
        items: filteredItems
      });
    }
  }

  return {
    ...base,
    sections
  };
}

interface SubmittedFormDetailsViewProps {
  order: Order;
  selectedSectionId?: string | null;
}

export const SubmittedFormDetailsView: React.FC<SubmittedFormDetailsViewProps> = ({
  order,
  selectedSectionId,
}) => {
  const qaDoc = useMemo(() => buildViewQaDocument(order), [order]);

  const visibleSections = useMemo(() => {
    if (!selectedSectionId) return qaDoc.sections;
    return qaDoc.sections.filter((s) => s.id === selectedSectionId);
  }, [qaDoc.sections, selectedSectionId]);

  const totalQuestions = visibleSections.reduce((acc, s) => acc + s.items.length, 0);

  return (
    <div className="no-print space-y-5 w-full">
      {/* Document Title Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Document / Form Type
            </p>
            <h2 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight leading-snug">
              {qaDoc.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
          <Layers className="w-3.5 h-3.5 text-slate-500" />
          <span>
            {visibleSections.length} {visibleSections.length === 1 ? 'Part' : 'Parts'} • {totalQuestions}{' '}
            {totalQuestions === 1 ? 'Detail' : 'Details'}
          </span>
        </div>
      </div>

      {/* Part-by-Part Question & Answer Sections */}
      {visibleSections.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No submitted responses found for this section.
        </div>
      ) : (
        visibleSections.map((section) => (
          <section
            key={section.id}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
          >
            {/* Exact Section Header */}
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 break-words">
                {section.title}
              </h3>
              <span className="text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 px-2.5 py-0.5 rounded-md shrink-0">
                {section.items.length} {section.items.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {/* Question (Black Bold) -> Answer (Green Background + A Badge) Rows */}
            <div className="divide-y divide-slate-100">
              {section.items.map((item) => (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-4 items-center hover:bg-slate-50/40 transition-colors"
                >
                  <div className="sm:col-span-5 text-xs sm:text-[13px] font-bold text-slate-950 leading-relaxed break-words">
                    {item.question}
                  </div>
                  <div className="sm:col-span-7 bg-emerald-50/45 border border-emerald-200/75 rounded-xl px-3.5 py-2.5 flex items-start gap-2.5 min-h-[2.5rem]">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-100 text-emerald-700 font-black text-[10px] shrink-0 mt-0.5 select-none">
                      A
                    </span>
                    <div className="text-sm font-bold text-slate-900 leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] flex-1">
                      {item.answer ? (
                        item.answer
                      ) : (
                        <span className="text-slate-400 font-normal">—</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
};

