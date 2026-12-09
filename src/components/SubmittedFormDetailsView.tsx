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
import { extractOrderQaDocument } from '../utils/qaPayloadUtils';
import { FileText, Layers } from 'lucide-react';

interface SubmittedFormDetailsViewProps {
  order: Order;
}

export const SubmittedFormDetailsView: React.FC<SubmittedFormDetailsViewProps> = ({
  order,
}) => {
  const qaDoc = useMemo(() => extractOrderQaDocument(order), [order]);

  const totalQuestions = qaDoc.sections.reduce((acc, s) => acc + s.items.length, 0);

  return (
    <div className="no-print space-y-5 w-full">
      {/* Document Title Header */}
      <div className="bg-gradient-to-r from-white via-white to-indigo-50/50 rounded-2xl border border-indigo-100 p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600/80">
              Document / Form Type
            </p>
            <h2 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight leading-snug">
              {qaDoc.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-800 bg-indigo-50/80 px-3 py-1.5 rounded-lg border border-indigo-200/80">
          <Layers className="w-3.5 h-3.5 text-indigo-600" />
          <span>
            {qaDoc.sections.length} {qaDoc.sections.length === 1 ? 'Part' : 'Parts'} • {totalQuestions}{' '}
            {totalQuestions === 1 ? 'Detail' : 'Details'}
          </span>
        </div>
      </div>

      {/* Part-by-Part Question & Answer Sections */}
      {qaDoc.sections.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No submitted responses found for this order.
        </div>
      ) : (
        qaDoc.sections.map((section) => (
          <section
            key={section.id}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
          >
            {/* Exact Section Header As Received */}
            <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-50/85 via-slate-50 to-white border-b border-indigo-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-1.5 h-5 rounded-full bg-indigo-600 shrink-0" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900 break-words">
                  {section.title}
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-indigo-700 bg-white border border-indigo-200/80 px-2.5 py-0.5 rounded-md shrink-0">
                {section.items.length} {section.items.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {/* Question -> Answer Rows */}
            <div className="divide-y divide-slate-100/90">
              {section.items.map((item) => (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-4 items-stretch hover:bg-slate-50/40 transition-colors"
                >
                  <div className="sm:col-span-5 bg-indigo-50/55 border border-indigo-100/90 rounded-xl px-3.5 py-2.5 flex items-start gap-2.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-indigo-100 text-indigo-700 font-black text-[10px] shrink-0 mt-0.5 select-none">
                      Q
                    </span>
                    <span className="text-xs sm:text-[13px] font-semibold text-indigo-950 leading-relaxed break-words">
                      {item.question}
                    </span>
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
