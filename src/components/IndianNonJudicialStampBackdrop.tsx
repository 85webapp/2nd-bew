/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Authentic Indian Non-Judicial e-Stamp Paper Backdrop (A4 Page 1: 794px x 1123px)
 * - Matches standard SHCIL India Non-Judicial e-Stamp layout:
 *   ornamental floral border on all four sides, Ashoka Lion Emblem + Satyameva Jayate,
 *   INDIA NON JUDICIAL header, circular seal watermark, aligned certificate particulars,
 *   QR verification matrix, "Please write or type below this line" divider,
 *   and bottom Statutory Alert notice inside the border.
 */

import React, { useMemo } from 'react';
import { isMissingPlaceholderValue } from '../utils/legalDocumentHelpers';

interface IndianNonJudicialStampBackdropProps {
  certificateNo: string;
  issuedDate: string;
  accountReference: string;
  uniqueDocReference: string;
  purchasedBy: string;
  description: string;
  propertyDescription: string;
  considerationPrice: string;
  firstParty: string;
  secondParty: string;
  stampDutyPaidBy: string;
  stampDutyAmount: number;
  stateName: string;
}

function numberToIndianWords(num: number): string {
  const n = Math.floor(Math.max(0, Number(num) || 0));
  if (n === 0) return 'Zero';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (x: number): string => {
    if (x < 20) return ones[x];
    const t = Math.floor(x / 10);
    const r = x % 10;
    return r > 0 ? `${tens[t]} ${ones[r]}` : tens[t];
  };

  const parts: string[] = [];
  let rem = n;

  if (rem >= 10000000) {
    const cr = Math.floor(rem / 10000000);
    parts.push(`${numberToIndianWords(cr)} Crore`);
    rem %= 10000000;
  }
  if (rem >= 100000) {
    const lk = Math.floor(rem / 100000);
    parts.push(`${twoDigits(lk)} Lakh`);
    rem %= 100000;
  }
  if (rem >= 1000) {
    const th = Math.floor(rem / 1000);
    parts.push(`${twoDigits(th)} Thousand`);
    rem %= 1000;
  }
  if (rem >= 100) {
    const hd = Math.floor(rem / 100);
    parts.push(`${ones[hd]} Hundred`);
    rem %= 100;
  }
  if (rem > 0) {
    parts.push(twoDigits(rem));
  }

  return parts.join(' ').trim();
}

function buildQrMatrix(seedStr: string, size = 21): boolean[][] {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const nextBit = () => {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    return (hash & 1) === 1;
  };

  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTL = r < 8 && c < 8;
      const inTR = r < 8 && c >= size - 8;
      const inBL = r >= size - 8 && c < 8;
      if (inTL || inTR || inBL) continue;
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
        continue;
      }
      grid[r][c] = nextBit();
    }
  }

  return grid;
}

const CornerRosette: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={`translate(${x}, ${y})`}>
    <rect x="0" y="0" width="38" height="38" fill="#f5f3ec" stroke="#6d6a62" strokeWidth="1.2" />
    <rect x="3" y="3" width="32" height="32" fill="none" stroke="#858178" strokeWidth="0.7" />
    <circle cx="19" cy="19" r="11" fill="none" stroke="#6d6a62" strokeWidth="0.9" />
    <circle cx="19" cy="19" r="5" fill="none" stroke="#6d6a62" strokeWidth="0.8" />
    <circle cx="19" cy="19" r="2" fill="#6d6a62" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
      <ellipse
        key={deg}
        cx="19"
        cy="10"
        rx="2.3"
        ry="4.2"
        fill="none"
        stroke="#6d6a62"
        strokeWidth="0.8"
        transform={`rotate(${deg} 19 19)`}
      />
    ))}
  </g>
);

export const IndianNonJudicialStampBackdrop: React.FC<IndianNonJudicialStampBackdropProps> = ({
  certificateNo,
  issuedDate,
  accountReference,
  uniqueDocReference,
  purchasedBy,
  description,
  propertyDescription,
  considerationPrice,
  firstParty,
  secondParty,
  stampDutyPaidBy,
  stampDutyAmount,
  stateName
}) => {
  const qrGrid = useMemo(() => buildQrMatrix(certificateNo || 'IN-DL-STAMP'), [certificateNo]);
  const cleanState = (stateName || 'Delhi').trim();
  const govtTitle = /^delhi$/i.test(cleanState) || /national capital territory/i.test(cleanState)
    ? `Government of National Capital Territory of ${/^national/i.test(cleanState) ? cleanState.replace(/^government of national capital territory of\s*/i, '') : 'Delhi'}`
    : `Government of ${cleanState}`;

  const effectiveDuty = Number(stampDutyAmount) > 0 ? Math.round(Number(stampDutyAmount)) : 100;
  const dutyText = `${effectiveDuty} (${numberToIndianWords(effectiveDuty)} Only)`;

  return (
    <div
      className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden font-sans text-slate-900"
      style={{ backgroundColor: '#f8f6ef' }}
    >
      {/* Full A4 Ornamental Indian Non-Judicial Stamp Frame */}
      <svg
        width="794"
        height="1123"
        viewBox="0 0 794 1123"
        className="absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <pattern id="inj-floral-v" width="38" height="44" patternUnits="userSpaceOnUse">
            <rect width="38" height="44" fill="#f5f3ec" />
            <line x1="2" y1="0" x2="2" y2="44" stroke="#6d6a62" strokeWidth="1" />
            <line x1="36" y1="0" x2="36" y2="44" stroke="#6d6a62" strokeWidth="1" />
            <path
              d="M19 0 C27 7, 29 15, 19 22 C9 29, 11 37, 19 44"
              fill="none"
              stroke="#6d6a62"
              strokeWidth="1.05"
            />
            <path
              d="M19 0 C11 7, 9 15, 19 22 C29 29, 27 37, 19 44"
              fill="none"
              stroke="#8b877e"
              strokeWidth="0.75"
            />
            <circle cx="19" cy="11" r="3" fill="none" stroke="#6d6a62" strokeWidth="0.8" />
            <circle cx="19" cy="33" r="3" fill="none" stroke="#6d6a62" strokeWidth="0.8" />
            <ellipse cx="11" cy="22" rx="3.5" ry="2" fill="none" stroke="#6d6a62" strokeWidth="0.75" />
            <ellipse cx="27" cy="22" rx="3.5" ry="2" fill="none" stroke="#6d6a62" strokeWidth="0.75" />
          </pattern>

          <pattern id="inj-floral-h" width="44" height="38" patternUnits="userSpaceOnUse">
            <rect width="44" height="38" fill="#f5f3ec" />
            <line x1="0" y1="2" x2="44" y2="2" stroke="#6d6a62" strokeWidth="1" />
            <line x1="0" y1="36" x2="44" y2="36" stroke="#6d6a62" strokeWidth="1" />
            <path
              d="M0 19 C7 11, 15 9, 22 19 C29 29, 37 27, 44 19"
              fill="none"
              stroke="#6d6a62"
              strokeWidth="1.05"
            />
            <circle cx="11" cy="19" r="3" fill="none" stroke="#6d6a62" strokeWidth="0.8" />
            <circle cx="33" cy="19" r="3" fill="none" stroke="#6d6a62" strokeWidth="0.8" />
          </pattern>
        </defs>

        {/* Outer Sheet Frame Borders */}
        <rect x="20" y="20" width="754" height="1083" fill="#fcfbf7" stroke="#6d6a62" strokeWidth="1.2" />

        {/* Ornamental Strips: Left, Right, Top, Bottom */}
        <rect x="20" y="58" width="38" height="1007" fill="url(#inj-floral-v)" stroke="#6d6a62" strokeWidth="1" />
        <rect x="736" y="58" width="38" height="1007" fill="url(#inj-floral-v)" stroke="#6d6a62" strokeWidth="1" />
        <rect x="58" y="20" width="678" height="38" fill="url(#inj-floral-h)" stroke="#6d6a62" strokeWidth="1" />
        <rect x="58" y="1065" width="678" height="38" fill="url(#inj-floral-h)" stroke="#6d6a62" strokeWidth="1" />

        {/* Corner Floral Rosettes */}
        <CornerRosette x={20} y={20} />
        <CornerRosette x={736} y={20} />
        <CornerRosette x={20} y={1065} />
        <CornerRosette x={736} y={1065} />

        {/* Faint Circular Seal Watermark behind Certificate Particulars */}
        <g transform="translate(397, 295)" opacity="0.085">
          <circle cx="0" cy="0" r="118" fill="none" stroke="#475569" strokeWidth="10" strokeDasharray="4 3" />
          <circle cx="0" cy="0" r="98" fill="none" stroke="#475569" strokeWidth="2.5" />
          <circle cx="0" cy="0" r="68" fill="none" stroke="#475569" strokeWidth="1.5" />
          <text
            x="0"
            y="-6"
            textAnchor="middle"
            fontSize="16"
            fontWeight="800"
            letterSpacing="3"
            fill="#475569"
          >
            INDIA NON JUDICIAL
          </text>
          <text
            x="0"
            y="18"
            textAnchor="middle"
            fontSize="13"
            fontWeight="700"
            letterSpacing="2"
            fill="#475569"
          >
            e-STAMP CERTIFICATE
          </text>
        </g>
      </svg>

      {/* Top Official Emblem & Title Zone */}
      <div className="relative z-10 px-[78px] pt-[68px]">
        <div className="flex items-start gap-4">
          {/* Ashoka Lion Capital Emblem Silhouette */}
          <div className="w-[74px] shrink-0 flex flex-col items-center pt-0.5">
            <svg width="48" height="58" viewBox="0 0 64 78" className="text-slate-800" aria-hidden="true">
              {/* Top Lions Crown */}
              <path
                d="M22 18 C22 10, 26 5, 32 5 C38 5, 42 10, 42 18 C46 18, 49 23, 47 30 L45 35 L19 35 L17 30 C15 23, 18 18, 22 18 Z"
                fill="currentColor"
                opacity="0.88"
              />
              <circle cx="23" cy="19" r="5" fill="currentColor" />
              <circle cx="32" cy="14" r="5.5" fill="currentColor" />
              <circle cx="41" cy="19" r="5" fill="currentColor" />
              {/* Abacus Collar */}
              <rect x="16" y="36" width="32" height="5" rx="1.5" fill="currentColor" />
              <rect x="14" y="42" width="36" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
              {/* Ashoka Chakra in Center */}
              <circle cx="32" cy="46.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="32" cy="46.5" r="1" fill="currentColor" />
              {/* Inverted Lotus Base */}
              <path
                d="M15 52 C18 60, 24 63, 32 63 C40 63, 46 60, 49 52 Z"
                fill="currentColor"
                opacity="0.82"
              />
              <line x1="12" y1="66" x2="52" y2="66" stroke="currentColor" strokeWidth="2" />
            </svg>
            <div className="text-[10.5px] font-bold text-slate-900 tracking-tight -mt-1">
              सत्यमेव जयते
            </div>
          </div>

          {/* Right Header Titles */}
          <div className="flex-1 text-center pr-6 pt-1">
            <div className="text-[17px] font-extrabold tracking-wide text-slate-950 uppercase">
              INDIA NON JUDICIAL
            </div>
            <div className="mt-2 pb-1 border-b border-slate-700 inline-block px-3 text-[13.5px] font-semibold text-slate-900">
              {govtTitle}
            </div>
            <div className="mt-1 text-[14.5px] font-extrabold text-slate-950 tracking-wide">
              e-Stamp
            </div>
          </div>
        </div>

        {/* Aligned Certificate Details Grid (omits empty/placeholder rows cleanly) */}
        <div className="mt-3 text-[11px] leading-[1.38] text-slate-900">
          {[
            { label: 'Certificate No.', value: certificateNo, bold: true, mono: true, required: true },
            { label: 'Certificate Issued Date', value: issuedDate, bold: false, required: true },
            { label: 'Account Reference', value: accountReference, bold: false, required: true },
            { label: 'Unique Doc. Reference', value: uniqueDocReference, bold: false, mono: true, required: true },
            { label: 'Purchased by', value: purchasedBy, bold: true, required: true },
            { label: 'Description of Document', value: description, bold: true, required: true },
            { label: 'Property Description', value: propertyDescription, bold: false, required: false },
            { label: 'Consideration Price (Rs.)', value: considerationPrice, bold: false, required: false },
            { label: 'First Party', value: firstParty, bold: true, required: true },
            { label: 'Second Party', value: secondParty, bold: true, required: false },
            { label: 'Stamp Duty Paid By', value: stampDutyPaidBy, bold: false, required: false },
            { label: 'Stamp Duty Amount(Rs.)', value: dutyText, bold: true, required: true }
          ]
            .filter((row) => {
              const v = String(row.value || '').trim();
              if (!v || isMissingPlaceholderValue(v) || /^0\s*\(zero\)$/i.test(v)) {
                return Boolean(row.required && v);
              }
              return true;
            })
            .map((row, idx) => (
              <div key={idx} className="grid grid-cols-[172px_12px_minmax(0,1fr)] items-baseline py-[1.5px]">
                <span className="font-semibold text-slate-800">{row.label}</span>
                <span className="text-slate-700 font-semibold">:</span>
                <span
                  className={`min-w-0 break-words whitespace-normal ${row.bold ? 'font-bold text-slate-950' : 'font-medium text-slate-900'} ${
                    row.mono ? 'font-mono text-[10.5px]' : ''
                  }`}
                >
                  {row.value}
                </span>
              </div>
            ))}
        </div>

        {/* QR Code + Security Strip Row */}
        <div className="mt-3 flex items-center gap-6">
          <div className="p-1 bg-white border border-slate-300 shadow-2xs shrink-0">
            <svg width="78" height="78" viewBox={`0 0 ${qrGrid.length} ${qrGrid.length}`} aria-label="e-Stamp QR Code">
              <rect width={qrGrid.length} height={qrGrid.length} fill="#ffffff" />
              {qrGrid.map((row, rIdx) =>
                row.map((on, cIdx) =>
                  on ? <rect key={`${rIdx}-${cIdx}`} x={cIdx} y={rIdx} width="1" height="1" fill="#0f172a" /> : null
                )
              )}
            </svg>
          </div>
          <div className="flex-1 h-9 border-y border-slate-300/60 bg-slate-200/35 flex items-center justify-around px-4 text-[13px] font-black tracking-[0.35em] text-slate-400/55 uppercase">
            <span>ORIGINAL</span>
            <span>e-STAMP</span>
            <span>VERIFIED</span>
          </div>
        </div>

        {/* Dotted Divider Line */}
        <div className="mt-3 flex items-center gap-2 text-[9.5px] font-bold text-slate-600">
          <div className="flex-1 border-b border-dotted border-slate-600" />
          <span className="shrink-0 tracking-wide">Please write or type below this line</span>
          <div className="flex-1 border-b border-dotted border-slate-600" />
        </div>
      </div>

      {/* Bottom Statutory Alert Inside Lower Border */}
      <div className="absolute bottom-[64px] left-[76px] right-[76px] z-10 text-[8.2px] leading-[1.3] text-slate-700 border-t border-slate-300/80 pt-1.5">
        <div className="font-bold text-slate-900 mb-0.5">Statutory Alert:</div>
        <div>
          1. The authenticity of this Stamp Certificate should be verified at www.shcilestamp.com or using e-Stamp Mobile App. Any discrepancy in the details on this Certificate and as available on the website / Mobile App renders it invalid.
        </div>
        <div>
          2. The onus of checking the legitimacy is on the users of the certificate.
        </div>
        <div>
          3. In case of any discrepancy please inform the Competent Authority.
        </div>
      </div>
    </div>
  );
};
