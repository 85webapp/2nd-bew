import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus } from 'lucide-react';
import { OptionalWord, TopicHeader } from '../TopicHeader';
import { WhiteSelect, WhiteSelectOption } from '../WhiteSelect';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS
} from '../OptionControl';
import { useW1Mode } from '../w1Metadata';

export const USED_ELECTRONICS_GADGET_CATEGORIES = [
  'Mobile Phone',
  'Laptop',
  'Desktop PC / Monitor',
  'Tablet / iPad',
  'Gaming Console (PlayStation, Xbox, etc.)',
  'Camera / Lens',
  'Smartwatch / Audio Gear',
  'Other Electronics Gadget'
] as const;

export const USED_ELECTRONICS_BRANDS = [
  'Apple',
  'Samsung',
  'OnePlus',
  'Xiaomi',
  'Redmi',
  'Vivo',
  'Oppo',
  'Realme',
  'Google',
  'HP',
  'Dell',
  'Lenovo',
  'Asus',
  'Acer',
  'Sony',
  'Microsoft',
  'Canon',
  'Nikon',
  'Others'
] as const;

export interface ColorOptionDef {
  value: string;
  label: string;
  swatchColor?: string;
}

export const USED_ELECTRONICS_BASE_COLORS: ColorOptionDef[] = [
  { value: 'Black', label: 'Black', swatchColor: '#111827' },
  { value: 'White', label: 'White', swatchColor: '#F8FAFC' },
  { value: 'Silver', label: 'Silver', swatchColor: '#CBD5E1' },
  { value: 'Space Gray', label: 'Space Gray', swatchColor: '#4B5563' },
  { value: 'Green', label: 'Green', swatchColor: '#16A34A' },
  { value: 'Slatey', label: 'Slatey', swatchColor: '#64748B' },
  { value: 'Dark Gray', label: 'Dark Gray', swatchColor: '#374151' },
  { value: 'Brown', label: 'Brown', swatchColor: '#78350F' },
  { value: 'Sky Blue', label: 'Sky Blue', swatchColor: '#38BDF8' },
  { value: 'Red', label: 'Red', swatchColor: '#DC2626' },
  { value: 'Orange', label: 'Orange', swatchColor: '#EA580C' },
  { value: 'Navy Blue', label: 'Navy Blue', swatchColor: '#1E3A8A' },
  { value: 'Purple', label: 'Purple', swatchColor: '#7C3AED' },
  { value: 'Light Green', label: 'Light Green', swatchColor: '#86EFAC' }
];

const EXTRA_KNOWN_COLOR_HEX: Record<string, string> = {
  gold: '#D4AF37',
  golden: '#D4AF37',
  sunahra: '#D4AF37',
  'rose gold': '#B76E79',
  rosegold: '#B76E79',
  champagne: '#F7E7CE',
  titanium: '#878681',
  'natural titanium': '#A6A29A',
  'desert titanium': '#C6B098',
  'blue titanium': '#3A4A5E',
  'black titanium': '#232325',
  'white titanium': '#EAE8E3',
  graphite: '#383B3E',
  midnight: '#192231',
  'midnight blue': '#191970',
  'midnight green': '#004953',
  'midnight black': '#141619',
  starlight: '#F0ECE3',
  'sierra blue': '#698FA8',
  'pacific blue': '#2B4C59',
  'alpine green': '#4C6444',
  'emerald green': '#10B981',
  emerald: '#10B981',
  'mint green': '#86EFAC',
  mint: '#6EE7B7',
  'forest green': '#166534',
  'sage green': '#84A98C',
  sage: '#84A98C',
  'bottle green': '#064E3B',
  'olive green': '#556B2F',
  olive: '#65A30D',
  lime: '#84CC16',
  coral: '#FF7F50',
  lavender: '#C4B5FD',
  lilac: '#C8A2C8',
  plum: '#6D28D9',
  wine: '#722F37',
  burgundy: '#800020',
  maroon: '#7F1D1D',
  cherry: '#991B1B',
  ruby: '#B91C1C',
  crimson: '#B91C1C',
  teal: '#0D9488',
  cyan: '#06B6D4',
  aqua: '#00FFFF',
  turquoise: '#14B8A6',
  peacock: '#0E7490',
  pink: '#EC4899',
  gulabi: '#EC4899',
  'baby pink': '#FBCFE8',
  'hot pink': '#DB2777',
  blush: '#FDA4AF',
  rose: '#F43F5E',
  yellow: '#EAB308',
  peela: '#EAB308',
  pila: '#EAB308',
  mustard: '#CA8A04',
  amber: '#F59E0B',
  saffron: '#FF9933',
  cream: '#FFFDD0',
  ivory: '#FFFFF0',
  'off white': '#FAF9F6',
  offwhite: '#FAF9F6',
  beige: '#D6C7AE',
  sand: '#E2D4B7',
  khaki: '#C3B091',
  taupe: '#8B7D7B',
  bronze: '#CD7F32',
  copper: '#B87333',
  rust: '#B7410E',
  terracotta: '#E2725B',
  coffee: '#6F4E37',
  mocha: '#7B3F00',
  chocolate: '#5C3317',
  camel: '#C19A6B',
  tan: '#D2B48C',
  magenta: '#D946EF',
  fuchsia: '#E879F9',
  violet: '#8B5CF6',
  indigo: '#4F46E5',
  peach: '#FDBA74',
  charcoal: '#27272A',
  obsidian: '#18181B',
  'jet black': '#0A0A0A',
  'space black': '#171717',
  'matte black': '#18181B',
  'pearl white': '#F5F5F4',
  pearl: '#F5F5F4',
  'ice blue': '#BAE6FD',
  'baby blue': '#93C5FD',
  'powder blue': '#B0E0E6',
  'royal blue': '#2563EB',
  'cobalt blue': '#0047AB',
  cobalt: '#0047AB',
  'electric blue': '#2563EB',
  sapphire: '#0F52BA',
  'cosmic orange': '#F97316',
  blue: '#2563EB',
  neela: '#2563EB',
  nila: '#2563EB',
  sky: '#38BDF8',
  navy: '#1E3A8A',
  red: '#DC2626',
  lal: '#DC2626',
  laal: '#DC2626',
  green: '#16A34A',
  hara: '#16A34A',
  black: '#111827',
  kala: '#111827',
  kaala: '#111827',
  white: '#F8FAFC',
  safed: '#F8FAFC',
  silver: '#CBD5E1',
  chandi: '#CBD5E1',
  gray: '#6B7280',
  grey: '#6B7280',
  'dark grey': '#374151',
  'light gray': '#D1D5DB',
  'light grey': '#D1D5DB',
  'space grey': '#4B5563',
  slate: '#64748B',
  brown: '#78350F',
  bhura: '#78350F',
  orange: '#EA580C',
  narangi: '#EA580C',
  purple: '#7C3AED',
  jamuni: '#7C3AED',
  baingani: '#6D28D9'
};

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  const int = parseInt(m[1], 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function mixHexColor(baseHex: string, targetHex: string, weight: number): string {
  const base = hexToRgb(baseHex);
  const target = hexToRgb(targetHex);
  if (!base || !target) return baseHex;
  return rgbToHex(
    base[0] * (1 - weight) + target[0] * weight,
    base[1] * (1 - weight) + target[1] * weight,
    base[2] * (1 - weight) + target[2] * weight
  );
}

function resolveCssColorToHex(colorInput: string): string | null {
  if (typeof document === 'undefined') return null;
  try {
    if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && !CSS.supports('color', colorInput)) {
      return null;
    }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#010203';
    ctx.fillStyle = colorInput;
    const computed = ctx.fillStyle;
    if (typeof computed === 'string' && /^#[0-9a-fA-F]{6}$/.test(computed)) {
      return computed.toUpperCase();
    }
    const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(String(computed));
    if (rgbMatch) {
      return rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3]));
    }
  } catch {
    return null;
  }
  return null;
}

function resolveBaseOrModifierHex(lower: string): string | null {
  if (EXTRA_KNOWN_COLOR_HEX[lower]) return EXTRA_KNOWN_COLOR_HEX[lower];
  const baseDirect = USED_ELECTRONICS_BASE_COLORS.find(
    (c) => c.value.toLowerCase() === lower
  );
  if (baseDirect?.swatchColor) return baseDirect.swatchColor;

  const nativeHex = resolveCssColorToHex(lower);
  if (nativeHex) return nativeHex;
  const compactHex = resolveCssColorToHex(lower.replace(/\s+/g, ''));
  if (compactHex) return compactHex;

  const tokens = lower.split(/[\s-]+/).filter(Boolean);
  if (tokens.length >= 2) {
    const mod = tokens[0];
    const rest = tokens.slice(1).join(' ');
    const restHex =
      EXTRA_KNOWN_COLOR_HEX[rest] ||
      USED_ELECTRONICS_BASE_COLORS.find((c) => c.value.toLowerCase() === rest)?.swatchColor ||
      resolveCssColorToHex(rest) ||
      resolveCssColorToHex(rest.replace(/\s+/g, ''));

    if (restHex) {
      if (mod === 'light' || mod === 'pale' || mod === 'soft' || mod === 'pastel' || mod === 'baby' || mod === 'ice' || mod === 'icy') {
        return mixHexColor(restHex, '#FFFFFF', 0.45);
      }
      if (mod === 'dark' || mod === 'deep' || mod === 'midnight' || mod === 'burnt') {
        return mixHexColor(restHex, '#000000', 0.42);
      }
      if (mod === 'bright' || mod === 'vivid' || mod === 'neon' || mod === 'electric' || mod === 'hot') {
        return mixHexColor(restHex, '#FFFFFF', 0.12);
      }
      if (mod === 'matte' || mod === 'metallic' || mod === 'titanium' || mod === 'slate' || mod === 'dusty' || mod === 'satin') {
        return mixHexColor(restHex, '#64748B', 0.18);
      }
      return restHex;
    }

    const lastWord = tokens[tokens.length - 1];
    const lastHex =
      EXTRA_KNOWN_COLOR_HEX[lastWord] ||
      resolveCssColorToHex(lastWord);
    if (lastHex) return lastHex;
  }

  return null;
}

export function resolveCustomColorSpec(rawInput: string): {
  valid: boolean;
  label: string;
  swatchColor: string | null;
  hasResolvedSwatch: boolean;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, label: '', swatchColor: null, hasResolvedSwatch: false };
  }

  const bareHexMatch = trimmed.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (bareHexMatch) {
    let hex = bareHexMatch[1];
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((ch) => ch + ch)
        .join('');
    }
    const normalizedHex = `#${hex.toUpperCase()}`;
    return {
      valid: true,
      label: normalizedHex,
      swatchColor: normalizedHex,
      hasResolvedSwatch: true
    };
  }

  const lower = trimmed.toLowerCase();
  const formattedLabel = trimmed
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  const baseMatch = USED_ELECTRONICS_BASE_COLORS.find(
    (c) => c.value.toLowerCase() === lower
  );
  if (baseMatch) {
    return {
      valid: true,
      label: baseMatch.label,
      swatchColor: baseMatch.swatchColor || null,
      hasResolvedSwatch: Boolean(baseMatch.swatchColor)
    };
  }

  const exactSwatch = resolveBaseOrModifierHex(lower);
  if (exactSwatch) {
    return {
      valid: true,
      label: formattedLabel,
      swatchColor: exactSwatch,
      hasResolvedSwatch: true
    };
  }

  return {
    valid: true,
    label: formattedLabel,
    swatchColor: null,
    hasResolvedSwatch: false
  };
}

export const USED_ELECTRONICS_CONDITION_OPTIONS = [
  'Like New (No scratches, working 100% fine)',
  'Good (Minor usage marks, working 100% fine)',
  'Fair (Visible dent, scratches, working fine)',
  'Needs Repair / Has Known Defects',
  'Not Working',
  'Others'
] as const;

export const USED_ELECTRONICS_ORIGIN_OPTIONS = [
  'Bought brand new from a store/online',
  'Bought second-hand from someone else',
  'Received as a gift'
] as const;

export const USED_ELECTRONICS_INVOICE_STATUS_OPTIONS = [
  'Yes, original bill is being handed over to the buyer',
  'Yes, digital copy is shared with the buyer',
  'No, original bill is lost or not available'
] as const;

export const USED_ELECTRONICS_LOAN_STATUS_OPTIONS = [
  'No, the device is 100% paid off and debt-free',
  'Yes, EMI is still active'
] as const;

export const USED_ELECTRONICS_ACCOUNT_LOCK_OPTIONS = [
  'Yes, all accounts are logged out and device is factory reset.',
  'Will be removed at the time of handover.'
] as const;

export const USED_ELECTRONICS_PAYMENT_STATUS_OPTIONS = [
  'Full payment is completed',
  'Partial advance paid, balance pending'
] as const;

export const USED_ELECTRONICS_PAYMENT_METHODS = [
  'UPI (GPay, PhonePe, Paytm, FamPay, etc.)',
  'Bank Transfer (IMPS/NEFT/RTGS)',
  'Cash',
  'Part cash + Part online'
] as const;

export const USED_ELECTRONICS_WARRANTY_OPTIONS = [
  'Sold as is / where is (Buyer has checked the device — No return, no refund, no seller warranty.)',
  'Seller provides a personal testing warranty',
  'Covered under remaining official brand warranty'
] as const;

export const USED_ELECTRONICS_WARRANTY_UNITS = ['Days', 'Week', 'Month', 'Year'] as const;
export type UsedElectronicsWarrantyUnit = (typeof USED_ELECTRONICS_WARRANTY_UNITS)[number];

export const USED_ELECTRONICS_RESPONSIBILITY_FIXED_LABEL =
  'Second Party (Buyer) takes full responsibility for any future misuse, damage, or legal compliance from the moment of handover.';

export const USED_ELECTRONICS_DECLARATION_CHECKBOXES = {
  ownershipNonStolen:
    "Seller's Ownership & Non-Stolen Warranty: I (Seller) confirm that I am the rightful owner of this gadget, it is not stolen, lost, or obtained illegally, and all details provided about its history and IMEI/Serial number are 100% true.",
  buyerInspection:
    "Buyer's Inspection & Satisfaction: I (Buyer) confirm that I have physically inspected, tested, and verified the gadget, its accessories, and its IMEI/Serial number, and I am satisfied with its current condition.",
  dataPrivacyClearance:
    'Data & Privacy Clearance: Both parties agree that the Seller has wiped all personal data before handover, and the Buyer will not attempt to recover or misuse any old data, photos, or accounts from the device.',
  platformNeutrality:
    'Platform Neutrality Clause: Both parties acknowledge that this platform only provides a legal drafting template and is not responsible for device authenticity, defects, payment disputes, or any future misuse.'
} as const;

export interface UsedElectronicsSalesDetails {
  gadgetCategory: string;
  exactGamingGadgetName: string;
  exactOtherProductName: string;
  brandName: string;
  customBrandName: string;
  modelNameAndVariant: string;
  deviceCheckpoints: string[];
  serialNumber: string;
  imeiNumber: string;
  serialOrImei1: string;
  secondaryImei: string;
  deviceColor: string;
  customColorText: string;
  customColorEntries: ColorOptionDef[];
  physicalCondition: string;
  conditionDefectDetails: string;
  accessoriesIncluded: string[];
  ownershipOrigin: string;
  invoiceStatus: string;
  loanEmiStatus: string;
  accountLockStatus: string;
  totalSaleAmount: string;
  paymentStatus: string;
  advanceAmountPaid: string;
  remainingBalanceDueDate: string;
  paymentMethod: string;
  transactionOrUtrId: string;
  handoverDate: string;
  handoverCity: string;
  warrantyPolicy: string;
  testingWarrantyCount: number;
  testingWarrantyUnit: UsedElectronicsWarrantyUnit;
  responsibilityAfterHandoverConfirmed: boolean;
  confirmOwnershipNonStolen: boolean;
  confirmBuyerInspection: boolean;
  confirmDataPrivacyClearance: boolean;
  confirmPlatformNeutrality: boolean;
}

export function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultUsedElectronicsSalesDetails(): UsedElectronicsSalesDetails {
  return {
    gadgetCategory: '',
    exactGamingGadgetName: '',
    exactOtherProductName: '',
    brandName: '',
    customBrandName: '',
    modelNameAndVariant: '',
    deviceCheckpoints: [],
    serialNumber: '',
    imeiNumber: '',
    serialOrImei1: '',
    secondaryImei: '',
    deviceColor: '',
    customColorText: '',
    customColorEntries: [],
    physicalCondition: '',
    conditionDefectDetails: '',
    accessoriesIncluded: [],
    ownershipOrigin: '',
    invoiceStatus: '',
    loanEmiStatus: '',
    accountLockStatus: '',
    totalSaleAmount: '',
    paymentStatus: '',
    advanceAmountPaid: '',
    remainingBalanceDueDate: '',
    paymentMethod: '',
    transactionOrUtrId: '',
    handoverDate: getTodayIsoLocal(),
    handoverCity: '',
    warrantyPolicy: '',
    testingWarrantyCount: 7,
    testingWarrantyUnit: 'Days',
    responsibilityAfterHandoverConfirmed: true,
    confirmOwnershipNonStolen: false,
    confirmBuyerInspection: false,
    confirmDataPrivacyClearance: false,
    confirmPlatformNeutrality: false
  };
}

export function isPhoneOrTabletCategory(category: string): boolean {
  return category === 'Mobile Phone' || category === 'Tablet / iPad';
}

export function needsTransactionReference(paymentMethod: string): boolean {
  return (
    paymentMethod === 'UPI (GPay, PhonePe, Paytm, FamPay, etc.)' ||
    paymentMethod === 'Bank Transfer (IMPS/NEFT/RTGS)' ||
    paymentMethod === 'Part cash + Part online'
  );
}

export function getAdaptiveDeviceChecks(category: string): string[] {
  switch (category) {
    case 'Mobile Phone':
    case 'Tablet / iPad':
      return [
        'Display & Touch Response Working Properly',
        'Cameras, Speaker & Microphone Checked',
        'Charging Port & Battery Health Checked',
        'Biometrics (Face ID / Fingerprint) Working',
        'Wi-Fi, Bluetooth & SIM/Network Signal OK'
      ];
    case 'Laptop':
    case 'Desktop PC / Monitor':
      return [
        'Display Panel Clean (No Dead Pixels / Flicker)',
        'Keyboard, Trackpad & USB/HDMI Ports OK',
        'Battery Backup & Power Adapter Checked',
        'Webcam, Speakers & Wi-Fi Working',
        'Cooling Fan, Hinges & Thermals Normal'
      ];
    case 'Gaming Console (PlayStation, Xbox, etc.)':
      return [
        'HDMI Video & Audio Output Working',
        'Internal Storage / Disc Drive Reading Cleanly',
        'Controller Buttons, Triggers & Joysticks OK',
        'No Console / PSN / Xbox Online Ban',
        'Power Supply & Cooling Fan Normal'
      ];
    case 'Camera / Lens':
      return [
        'Image Sensor & Viewfinder Clean',
        'Autofocus, Aperture & Shutter Working',
        'Lens Glass Free of Scratches or Fungus',
        'SD Card Slot, Screen & Ports Working',
        'Battery & Charger Checked'
      ];
    case 'Smartwatch / Audio Gear':
      return [
        'Bluetooth Pairing & Companion App Sync OK',
        'Battery Backup & Charging Case/Pins OK',
        'Speaker / Mic / Noise Cancellation Clear',
        'Touch Screen, Sensors & Buttons Working',
        'Strap / Ear Cushions Intact'
      ];
    default:
      return [
        'Powers On & Core Functions Verified',
        'Ports, Cables & Physical Controls Working',
        'Tested Physically in Buyer Presence'
      ];
  }
}

export function getAdaptiveAccessories(category: string): string[] {
  let categorySpecific = 'Carrying Pouch / Cover / Protective Case';
  if (category === 'Laptop' || category === 'Desktop PC / Monitor') {
    categorySpecific = 'Laptop Bag / Sleeve / Mouse / Power Brick';
  } else if (category === 'Gaming Console (PlayStation, Xbox, etc.)') {
    categorySpecific = 'Controller(s), HDMI Cable & Power Cord';
  } else if (category === 'Camera / Lens') {
    categorySpecific = 'Camera Bag, Extra Battery, Strap / Memory Card';
  } else if (category === 'Smartwatch / Audio Gear') {
    categorySpecific = 'Charging Dock / Case & Extra Strap / Ear Tips';
  } else if (category === 'Mobile Phone' || category === 'Tablet / iPad') {
    categorySpecific = 'Earphones / Stylus / Protective Case';
  }

  return [
    'Original Box',
    'Original Charger / Cable',
    'Original Purchase Bill (Invoice)',
    categorySpecific,
    'None (Only the main device)'
  ];
}

export function getAdaptiveLockHint(category: string): string {
  switch (category) {
    case 'Mobile Phone':
    case 'Tablet / iPad':
      return '(Apple ID / iCloud, Google FRP, Find My Device, Screen Lock)';
    case 'Laptop':
    case 'Desktop PC / Monitor':
      return '(Windows / Microsoft Account, Mac Activation Lock, BIOS / BitLocker Password)';
    case 'Gaming Console (PlayStation, Xbox, etc.)':
      return '(PSN / Xbox / Nintendo Account, Primary Console Link, Parental PIN)';
    case 'Camera / Lens':
      return '(Cloud / Companion App Account, Wi-Fi / Custom PIN Lock)';
    case 'Smartwatch / Audio Gear':
      return '(Activation Lock, Find My, Companion App Pairing)';
    default:
      return '(Owner Account, Cloud Lock, App Pairing, PIN / Password)';
  }
}

export function getAdaptiveModelPlaceholder(category: string): string {
  switch (category) {
    case 'Mobile Phone':
      return 'e.g., iPhone 15 (128GB) or Samsung Galaxy S23 Ultra (256GB)';
    case 'Laptop':
      return 'e.g., MacBook Air M2 (8GB/256GB) or HP Pavilion i5 (16GB/512GB)';
    case 'Desktop PC / Monitor':
      return 'e.g., Custom Ryzen 5 PC (16GB/1TB) or LG UltraGear 27-inch';
    case 'Tablet / iPad':
      return 'e.g., iPad Air 5th Gen (64GB Wi-Fi) or Galaxy Tab S9';
    case 'Gaming Console (PlayStation, Xbox, etc.)':
      return 'e.g., PlayStation 5 Slim 1TB Disc Edition or Xbox Series X';
    case 'Camera / Lens':
      return 'e.g., Canon EOS R6 Mark II Body or Sony Alpha A7 IV + 28-70mm';
    case 'Smartwatch / Audio Gear':
      return 'e.g., Apple Watch Series 9 45mm or Sony WH-1000XM5';
    default:
      return 'Write exact model name, storage/RAM variant, or edition';
  }
}

export function getEffectiveGadgetName(d: UsedElectronicsSalesDetails): string {
  if (d.gadgetCategory === 'Gaming Console (PlayStation, Xbox, etc.)' && d.exactGamingGadgetName.trim()) {
    return `${d.gadgetCategory} — ${d.exactGamingGadgetName.trim()}`;
  }
  if (d.gadgetCategory === 'Other Electronics Gadget' && d.exactOtherProductName.trim()) {
    return d.exactOtherProductName.trim();
  }
  return d.gadgetCategory;
}

export function getEffectiveBrandName(d: UsedElectronicsSalesDetails): string {
  if (d.brandName === 'Others') {
    return d.customBrandName.trim() || 'Others';
  }
  return d.brandName;
}

export function getEffectiveDeviceColor(d: UsedElectronicsSalesDetails): string {
  if (d.deviceColor === 'Others') {
    const resolved = resolveCustomColorSpec(d.customColorText);
    return resolved.valid ? resolved.label : d.customColorText.trim();
  }
  return d.deviceColor;
}

export function formatUsedElectronicsWarrantyText(d: UsedElectronicsSalesDetails): string {
  if (d.warrantyPolicy === 'Seller provides a personal testing warranty') {
    return `Seller provides a personal testing warranty (${d.testingWarrantyCount} ${d.testingWarrantyUnit})`;
  }
  return d.warrantyPolicy;
}

export function computeRemainingBalanceAmount(d: UsedElectronicsSalesDetails): number | null {
  const total = Number(d.totalSaleAmount);
  const advance = Number(d.advanceAmountPaid);
  if (!Number.isFinite(total) || total <= 0) return null;
  if (!Number.isFinite(advance) || advance < 0) return null;
  return Math.max(0, total - advance);
}

export function formatUsedElectronicsPaymentSummary(d: UsedElectronicsSalesDetails): string {
  const total = Number(d.totalSaleAmount);
  const totalStr = Number.isFinite(total) && total > 0 ? `₹${total.toLocaleString('en-IN')}` : d.totalSaleAmount;
  if (d.paymentStatus === 'Partial advance paid, balance pending') {
    const adv = Number(d.advanceAmountPaid);
    const advStr = Number.isFinite(adv) ? `₹${adv.toLocaleString('en-IN')}` : d.advanceAmountPaid;
    const rem = computeRemainingBalanceAmount(d);
    const remStr = rem !== null ? `₹${rem.toLocaleString('en-IN')}` : 'Pending';
    return `${totalStr} total (${advStr} advance paid, ${remStr} due by ${d.remainingBalanceDueDate}) via ${d.paymentMethod}`;
  }
  return `${totalStr} (${d.paymentStatus}) via ${d.paymentMethod}`;
}

export function getUsedElectronicsSignatoryTopicNumber(d: UsedElectronicsSalesDetails): number {
  let num = 1;
  num += 1;
  num += 1;
  num += 1;
  if (isPhoneOrTabletCategory(d.gadgetCategory)) num += 1;
  num += 1;
  num += 1;
  num += 1;
  num += 1;
  num += 1;
  num += 1;
  num += 1;
  num += 1;
  num += 1;
  num += 1;
  if (needsTransactionReference(d.paymentMethod)) num += 1;
  num += 1;
  num += 1;
  num += 1;
  num += 1;
  num += 1;
  return num;
}

export function validateUsedElectronicsDeclarations(
  d: UsedElectronicsSalesDetails
): string | null {
  if (
    !d.confirmOwnershipNonStolen ||
    !d.confirmBuyerInspection ||
    !d.confirmDataPrivacyClearance ||
    !d.confirmPlatformNeutrality
  ) {
    return 'Please tick all 4 confirmation checkboxes at the bottom to proceed.';
  }
  return null;
}

export function validateUsedElectronicsPage4(
  d: UsedElectronicsSalesDetails,
  options?: { skipDeclarations?: boolean }
): string | null {
  if (!d.gadgetCategory) return 'Please select the Gadget Category.';
  if (
    d.gadgetCategory === 'Gaming Console (PlayStation, Xbox, etc.)' &&
    !d.exactGamingGadgetName.trim()
  ) {
    return 'Please enter the Name of the Exact Gaming Gadget.';
  }
  if (
    d.gadgetCategory === 'Other Electronics Gadget' &&
    !d.exactOtherProductName.trim()
  ) {
    return 'Please enter the Name of the Exact Product.';
  }
  if (!d.brandName) return 'Please select the Brand Name.';
  if (d.brandName === 'Others' && !d.customBrandName.trim()) return 'Please enter the Brand Name.';
  if (!d.modelNameAndVariant.trim()) return 'Please enter the Model Name and Variant.';
  if (isPhoneOrTabletCategory(d.gadgetCategory)) {
    if (!d.imeiNumber.trim() && !d.serialOrImei1.trim()) {
      return 'Please enter the Primary IMEI Number (IMEI 1).';
    }
  } else {
    if (!d.serialNumber.trim() && !d.serialOrImei1.trim()) {
      return 'Please enter the Serial Number / Service Tag.';
    }
  }
  if (!getEffectiveDeviceColor(d)) return 'Please select or enter the Device Color.';
  if (!d.physicalCondition) return 'Please select the Physical and Working Condition.';
  if (
    (d.physicalCondition === 'Needs Repair / Has Known Defects' ||
      d.physicalCondition === 'Not Working' ||
      d.physicalCondition === 'Others') &&
    !d.conditionDefectDetails.trim()
  ) {
    return 'Please describe the condition, known defects, or issues clearly.';
  }
  if (d.accessoriesIncluded.length === 0) {
    return 'Please select Accessories Included (or choose "None (Only the main device)").';
  }
  if (!d.ownershipOrigin) return 'Please select how the seller got this device.';
  if (!d.invoiceStatus) return 'Please select the Original Purchase Invoice Status.';
  if (!d.loanEmiStatus) return 'Please select the Active Loan / EMI / Finance Status.';
  if (!d.accountLockStatus) return 'Please select the Account and Lock Removal Status.';

  const totalAmount = Number(d.totalSaleAmount);
  if (!d.totalSaleAmount.trim() || !Number.isFinite(totalAmount) || totalAmount <= 0) {
    return 'Please enter a valid Total Sale Amount (in Rs.).';
  }
  if (!d.paymentStatus) return 'Please select the Payment Status.';
  if (d.paymentStatus === 'Partial advance paid, balance pending') {
    const advanceAmount = Number(d.advanceAmountPaid);
    if (!d.advanceAmountPaid.trim() || !Number.isFinite(advanceAmount) || advanceAmount <= 0) {
      return 'Please enter a valid Advance Amount Paid (in Rs.).';
    }
    if (advanceAmount >= totalAmount) {
      return 'Advance amount must be less than Total Sale Amount when balance is pending.';
    }
    if (!d.remainingBalanceDueDate) return 'Please select the Due Date of Remaining Balance.';
  }
  if (!d.paymentMethod) return 'Please select the Payment Method.';
  if (!d.handoverDate) return 'Please select the Handover and Agreement Date.';
  if (!d.handoverCity.trim()) return 'Please enter the Handover City / Location.';
  if (!d.warrantyPolicy) return 'Please select the Warranty and Return Policy.';
  if (!options?.skipDeclarations) {
    return validateUsedElectronicsDeclarations(d);
  }
  return null;
}

const NUMBERS_1_TO_31 = Array.from({ length: 31 }, (_, i) => String(i + 1));

interface CenteredSectionDividerProps {
  title: string;
}

const CenteredSectionDivider: React.FC<CenteredSectionDividerProps> = ({ title }) => (
  <div className="relative flex items-center justify-center py-2">
    <div className="absolute inset-0 flex items-center" aria-hidden="true">
      <div className="w-full border-t border-slate-300" />
    </div>
    <div className="relative bg-white px-3 sm:px-4">
      <span className="inline-block text-xs sm:text-sm font-extrabold tracking-wide text-slate-900 bg-slate-50 px-3.5 py-1 rounded-full border border-slate-300 shadow-2xs text-center">
        {title}
      </span>
    </div>
  </div>
);

interface UsedElectronicsSalesPage4Props {
  value: UsedElectronicsSalesDetails;
  onChange: (next: UsedElectronicsSalesDetails) => void;
  onHandoverCityManualEdit?: () => void;
  renderSignatorySection?: (topicNumber: number) => React.ReactNode;
}

export const UsedElectronicsSalesPage4: React.FC<UsedElectronicsSalesPage4Props> = ({
  value,
  onChange,
  onHandoverCityManualEdit,
  renderSignatorySection
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const cardExtra = readOnly ? 'cursor-default' : '';
  const [colorAddHint, setColorAddHint] = useState('');

  const update = <K extends keyof UsedElectronicsSalesDetails>(
    key: K,
    val: UsedElectronicsSalesDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const showSecondaryImei = isPhoneOrTabletCategory(value.gadgetCategory);
  const showTransactionRef = needsTransactionReference(value.paymentMethod);

  let topicSeq = 0;
  const nextTopic = () => {
    topicSeq += 1;
    return topicSeq;
  };

  const tGadgetCategory = nextTopic();
  const tBrandName = nextTopic();
  const tModelVariant = nextTopic();
  const tPrimarySerial = nextTopic();
  const tSecondaryImei = showSecondaryImei ? nextTopic() : 0;
  const tDeviceColor = nextTopic();
  const tPhysicalCondition = nextTopic();
  const tAccessories = nextTopic();
  const tOrigin = nextTopic();
  const tInvoiceStatus = nextTopic();
  const tLoanStatus = nextTopic();
  const tAccountLock = nextTopic();
  const tTotalAmount = nextTopic();
  const tPaymentStatus = nextTopic();
  const tPaymentMethod = nextTopic();
  const tTransactionId = showTransactionRef ? nextTopic() : 0;
  const tHandoverDate = nextTopic();
  const tHandoverCity = nextTopic();
  const tWarrantyPolicy = nextTopic();
  const tResponsibility = nextTopic();
  const tSignatory = nextTopic();

  const adaptiveChecks = useMemo(
    () => getAdaptiveDeviceChecks(value.gadgetCategory),
    [value.gadgetCategory]
  );

  const adaptiveAccessories = useMemo(
    () => getAdaptiveAccessories(value.gadgetCategory),
    [value.gadgetCategory]
  );

  const lockHint = useMemo(
    () => getAdaptiveLockHint(value.gadgetCategory),
    [value.gadgetCategory]
  );

  const colorDropdownOptions = useMemo<WhiteSelectOption[]>(() => {
    const merged: ColorOptionDef[] = [...USED_ELECTRONICS_BASE_COLORS];
    for (const custom of value.customColorEntries) {
      if (!merged.some((m) => m.value.toLowerCase() === custom.value.toLowerCase())) {
        merged.push(custom);
      }
    }
    if (
      value.deviceColor &&
      value.deviceColor !== 'Others' &&
      !merged.some((m) => m.value.toLowerCase() === value.deviceColor.toLowerCase())
    ) {
      const resolved = resolveCustomColorSpec(value.deviceColor);
      merged.push({
        value: value.deviceColor,
        label: value.deviceColor,
        ...(resolved.swatchColor ? { swatchColor: resolved.swatchColor } : {})
      });
    }
    const opts: WhiteSelectOption[] = merged.map((c) => ({
      value: c.value,
      label: c.label,
      swatchColor: c.swatchColor
    }));
    opts.push({ value: 'Others', label: 'Others' });
    return opts;
  }, [value.customColorEntries, value.deviceColor]);

  const liveResolvedCustomColor = useMemo(
    () => resolveCustomColorSpec(value.customColorText),
    [value.customColorText]
  );

  const handleApplyCustomColor = (selectAfter = true) => {
    if (readOnly) return;
    const resolved = resolveCustomColorSpec(value.customColorText);
    if (!resolved.valid) return;

    const existingBase = USED_ELECTRONICS_BASE_COLORS.find(
      (c) => c.value.toLowerCase() === resolved.label.toLowerCase()
    );
    if (existingBase) {
      onChange({
        ...value,
        deviceColor: selectAfter ? existingBase.value : value.deviceColor,
        customColorText: ''
      });
      setColorAddHint(`Selected built-in color "${existingBase.label}".`);
      return;
    }

    const existingCustom = value.customColorEntries.find(
      (c) => c.value.toLowerCase() === resolved.label.toLowerCase()
    );
    const nextCustomEntries = existingCustom
      ? value.customColorEntries.map((c) =>
          c.value.toLowerCase() === resolved.label.toLowerCase()
            ? {
                value: resolved.label,
                label: resolved.label,
                ...(resolved.swatchColor ? { swatchColor: resolved.swatchColor } : {})
              }
            : c
        )
      : [
          ...value.customColorEntries,
          {
            value: resolved.label,
            label: resolved.label,
            ...(resolved.swatchColor ? { swatchColor: resolved.swatchColor } : {})
          }
        ];

    onChange({
      ...value,
      customColorEntries: nextCustomEntries,
      deviceColor: selectAfter ? resolved.label : value.deviceColor
    });
    setColorAddHint(`Added "${resolved.label}" to color dropdown.`);
  };

  const handleToggleCheckpoint = (item: string) => {
    if (readOnly) return;
    const exists = value.deviceCheckpoints.includes(item);
    const next = exists
      ? value.deviceCheckpoints.filter((x) => x !== item)
      : [...value.deviceCheckpoints, item];
    update('deviceCheckpoints', next);
  };

  const handleToggleAccessory = (item: string) => {
    if (readOnly) return;
    const noneLabel = 'None (Only the main device)';
    if (item === noneLabel) {
      const hasNone = value.accessoriesIncluded.includes(noneLabel);
      update('accessoriesIncluded', hasNone ? [] : [noneLabel]);
      return;
    }
    const withoutNone = value.accessoriesIncluded.filter((x) => x !== noneLabel);
    const exists = withoutNone.includes(item);
    const next = exists
      ? withoutNone.filter((x) => x !== item)
      : [...withoutNone, item];
    update('accessoriesIncluded', next);
  };

  const remainingBalance = computeRemainingBalanceAmount(value);

  return (
    <div className="space-y-6">
      {/* 1. Gadget Category */}
      <div className="space-y-2.5">
        <TopicHeader
          number={tGadgetCategory}
          title="Gadget Category"
          question="What type of used electronic item or gadget is being sold?"
          required
        />

        <WhiteSelect
          value={value.gadgetCategory}
          placeholder="Select gadget category..."
          aria-label="Gadget Category"
          onChange={(nextCategory) => {
            if (readOnly) return;
            const nextChecks = getAdaptiveDeviceChecks(nextCategory);
            const filteredChecks = value.deviceCheckpoints.filter((c) =>
              nextChecks.includes(c)
            );
            const nextAccessoriesList = getAdaptiveAccessories(nextCategory);
            const filteredAccessories = value.accessoriesIncluded.filter((a) =>
              nextAccessoriesList.includes(a)
            );
            onChange({
              ...value,
              gadgetCategory: nextCategory,
              deviceCheckpoints: filteredChecks,
              accessoriesIncluded: filteredAccessories,
              secondaryImei: isPhoneOrTabletCategory(nextCategory)
                ? value.secondaryImei
                : ''
            });
          }}
          options={[...USED_ELECTRONICS_GADGET_CATEGORIES]}
        />

        {value.gadgetCategory === 'Gaming Console (PlayStation, Xbox, etc.)' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Name Exact Gaming Gadget <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.exactGamingGadgetName}
              onChange={(e) => update('exactGamingGadgetName', e.target.value)}
              placeholder={getPlaceholder('e.g., PlayStation 5 Disc Edition, Xbox Series X')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}

        {value.gadgetCategory === 'Other Electronics Gadget' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Name of Exact Product <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.exactOtherProductName}
              onChange={(e) => update('exactOtherProductName', e.target.value)}
              placeholder={getPlaceholder('e.g., Epson Home Projector, DJ Controller, Drone')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 2. Brand Name */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={tBrandName}
          title="Brand Name"
          question="Which company or brand manufactured this gadget?"
          required
        />

        <WhiteSelect
          value={value.brandName}
          placeholder="Select brand name..."
          aria-label="Brand Name"
          onChange={(val) => update('brandName', val)}
          options={[...USED_ELECTRONICS_BRANDS]}
        />

        {value.brandName === 'Others' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Enter Brand Name <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.customBrandName}
              onChange={(e) => update('customBrandName', e.target.value)}
              placeholder={getPlaceholder('e.g., Nothing, Motorola, MSI, Bose, JBL')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 3. Model Name and Variant */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={tModelVariant}
          title="Model Name and Variant"
          question="What is the exact model name, storage/RAM variant, and verified functional checks?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Model Name &amp; Variant <span className="text-red-500 font-bold">*</span>
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.modelNameAndVariant}
            onChange={(e) => update('modelNameAndVariant', e.target.value)}
            placeholder={getPlaceholder(getAdaptiveModelPlaceholder(value.gadgetCategory))}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-slate-700">
            Verified Functional Checkpoints{value.gadgetCategory ? ` (${value.gadgetCategory})` : ''} (Tick all checked &amp; working){' '}
            <OptionalWord highlight={true} />
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {adaptiveChecks.map((checkLabel) => {
              const checked = value.deviceCheckpoints.includes(checkLabel);
              return (
                <label key={checkLabel} className={optionCardClass(checked, cardExtra, true)}>
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={checked}
                    onChange={() => handleToggleCheckpoint(checkLabel)}
                    className="sr-only"
                  />
                  <CircleIndicator checked={checked} className="mt-0.5" />
                  <span className="leading-snug">{checkLabel}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. Serial Number & IMEI Number */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={tPrimarySerial}
          title="Serial Number & IMEI Number"
          question={
            showSecondaryImei
              ? 'Enter the Primary IMEI Number and official Serial Number in their separate boxes below.'
              : 'Enter the exact manufacturer Serial Number / Service Tag and IMEI Number (if applicable) separately.'
          }
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              {showSecondaryImei ? 'Serial Number' : 'Serial Number / Service Tag'}{' '}
              {!showSecondaryImei ? (
                <span className="text-red-500 font-bold">*</span>
              ) : (
                <OptionalWord highlight={true} />
              )}
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.serialNumber}
              onChange={(e) => {
                if (readOnly) return;
                const nextSerial = e.target.value.toUpperCase().replace(/[^A-Z0-9\-/]/g, '');
                const combined = [value.imeiNumber.trim(), nextSerial.trim()].filter(Boolean).join(' / ');
                onChange({
                  ...value,
                  serialNumber: nextSerial,
                  serialOrImei1: combined
                });
              }}
              placeholder={getPlaceholder(
                showSecondaryImei ? 'e.g., F2LXX123ABCD' : 'e.g., C02ZK123MD6R or SN-987654321'
              )}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              {showSecondaryImei ? 'IMEI Number (Primary IMEI 1)' : 'IMEI Number'}{' '}
              {showSecondaryImei ? (
                <span className="text-red-500 font-bold">*</span>
              ) : (
                <OptionalWord highlight={true} />
              )}
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.imeiNumber}
              onChange={(e) => {
                if (readOnly) return;
                const nextImei = e.target.value.toUpperCase().replace(/[^A-Z0-9\-/]/g, '');
                const combined = [nextImei.trim(), value.serialNumber.trim()].filter(Boolean).join(' / ');
                onChange({
                  ...value,
                  imeiNumber: nextImei,
                  serialOrImei1: combined
                });
              }}
              placeholder={getPlaceholder('e.g., 356789101234567')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Conditional 5. Secondary IMEI */}
      {showSecondaryImei && (
        <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5 animate-fadeIn`}>
          <TopicHeader
            number={tSecondaryImei}
            title="Secondary IMEI"
            question="If this phone or cellular tablet supports dual SIM / eSIM, enter IMEI 2."
            required={false}
            optionalTag={true}
            highlightOptionalWord={true}
          />

          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.secondaryImei}
            onChange={(e) =>
              update(
                'secondaryImei',
                e.target.value.toUpperCase().replace(/[^A-Z0-9\-/]/g, '')
              )
            }
            placeholder={getPlaceholder('e.g., 356789109876543')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      )}

      {/* Device Color */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={tDeviceColor}
          title="Device Color"
          question="What is the exact physical body color of the gadget?"
          required
        />

        <WhiteSelect
          value={value.deviceColor}
          placeholder="Select device color..."
          aria-label="Device Color"
          onChange={(val) => {
            if (readOnly) return;
            setColorAddHint('');
            update('deviceColor', val);
          }}
          options={colorDropdownOptions}
        />

        {value.deviceColor === 'Others' && (
          <div className="pt-1 space-y-2 animate-fadeIn bg-slate-50 border border-slate-200 rounded-xl p-3">
            <label className="block text-xs font-bold text-slate-800">
              Type Color Name or Hex Code <span className="text-red-500 font-bold">*</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
              <div className="relative flex-1 flex items-center">
                <span
                  className={`w-5 h-5 rounded-full absolute left-3 shrink-0 transition-colors ${
                    liveResolvedCustomColor.swatchColor
                      ? 'border border-slate-300 shadow-2xs'
                      : 'border border-dashed border-slate-300 bg-transparent'
                  }`}
                  style={
                    liveResolvedCustomColor.swatchColor
                      ? { backgroundColor: liveResolvedCustomColor.swatchColor }
                      : undefined
                  }
                  title={liveResolvedCustomColor.label || 'Type a color to preview'}
                />
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.customColorText}
                  onChange={(e) => {
                    if (readOnly) return;
                    setColorAddHint('');
                    update('customColorText', e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (readOnly) return;
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyCustomColor(true);
                    }
                  }}
                  onBlur={() => {
                    if (!readOnly && value.customColorText.trim()) {
                      handleApplyCustomColor(false);
                    }
                  }}
                  placeholder={getPlaceholder('e.g., Dark Blue, Baby Pink, Rose Gold, or #B76E79')}
                  className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {!readOnly && (
                <button
                  type="button"
                  disabled={!liveResolvedCustomColor.valid}
                  onClick={() => handleApplyCustomColor(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add to Color List</span>
                </button>
              )}
            </div>
            {colorAddHint && !readOnly && (
              <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>{colorAddHint}</span>
              </p>
            )}
          </div>
        )}
      </div>

      {/* Physical and Working Condition */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={tPhysicalCondition}
          title="Physical and Working Condition"
          question="What is the honest physical and functional condition of the device at handover?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {USED_ELECTRONICS_CONDITION_OPTIONS.map((option) => {
            const isSelected = value.physicalCondition === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="usedElectronicsPhysicalCondition"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('physicalCondition', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {(value.physicalCondition === 'Needs Repair / Has Known Defects' ||
          value.physicalCondition === 'Not Working' ||
          value.physicalCondition === 'Others') && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Describe Known Defects, Repair Needs, or Condition Details{' '}
              <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.conditionDefectDetails}
              onChange={(e) => update('conditionDefectDetails', e.target.value)}
              placeholder={getPlaceholder(
                'Clearly list any cracked glass, battery wear, port defect, dead pixels, or non-working part disclosed to the Buyer'
              )}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
          </div>
        )}
      </div>

      {/* Accessories Included */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={tAccessories}
          title="Accessories Included"
          question="Which original items and accessories are being handed over along with the main gadget?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {adaptiveAccessories.map((item) => {
            const checked = value.accessoriesIncluded.includes(item);
            return (
              <label key={item} className={optionCardClass(checked, cardExtra, true)}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={checked}
                  onChange={() => handleToggleAccessory(item)}
                  className="sr-only"
                />
                <CircleIndicator checked={checked} className="mt-0.5" />
                <span className="leading-snug">{item}</span>
              </label>
            );
          })}
        </div>
      </div>

      <CenteredSectionDivider title="Ownership, Bill, and Loans Clearance" />

      {/* Seller Ownership Origin */}
      <div className="space-y-2.5">
        <TopicHeader
          number={tOrigin}
          title="Device Ownership Origin"
          question="How did the seller get this device?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {USED_ELECTRONICS_ORIGIN_OPTIONS.map((option) => {
            const isSelected = value.ownershipOrigin === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="usedElectronicsOrigin"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('ownershipOrigin', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Original Purchase Invoice Status */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={tInvoiceStatus}
          title="Original Purchase Invoice Status"
          question="Is the original purchase bill / GST invoice available and shared with the buyer?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {USED_ELECTRONICS_INVOICE_STATUS_OPTIONS.map((option) => {
            const isSelected = value.invoiceStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="usedElectronicsInvoiceStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('invoiceStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Active Loan / EMI / Finance Status */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={tLoanStatus}
          title="Active Loan / EMI / Finance Status"
          question="Is there any pending EMI, consumer durable loan, or bank hypothecation on this device?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {USED_ELECTRONICS_LOAN_STATUS_OPTIONS.map((option) => {
            const isSelected = value.loanEmiStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="usedElectronicsLoanStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('loanEmiStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.loanEmiStatus === 'Yes, EMI is still active' && (
          <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-300 text-amber-950 rounded-xl p-3 text-xs font-semibold animate-fadeIn">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Selling a financed device without bank NOC may lead to device lock or legal dispute.
            </span>
          </div>
        )}
      </div>

      {/* Account and Lock Removal Status */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={tAccountLock}
          title="Account and Lock Removal Status"
          question={`Have all user accounts and security locks ${lockHint} been removed?`}
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {USED_ELECTRONICS_ACCOUNT_LOCK_OPTIONS.map((option) => {
            const isSelected = value.accountLockStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="usedElectronicsAccountLockStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('accountLockStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      </div>

      <CenteredSectionDivider title="Payment and Handover Details" />

      {/* Total Sale Amount (in Rs.) */}
      <div className="space-y-2.5">
        <TopicHeader
          number={tTotalAmount}
          title="Total Sale Amount (in Rs.)"
          question="What is the final agreed sale price for the gadget?"
          required
        />

        <div className="relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs sm:text-sm font-bold text-slate-500">
            ₹
          </span>
          <input
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.totalSaleAmount}
            onChange={(e) => update('totalSaleAmount', e.target.value)}
            placeholder={getPlaceholder('e.g., 42000')}
            className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* Payment Status */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={tPaymentStatus}
          title="Payment Status"
          question="Has the full agreed amount been paid, or is an advance paid with balance due?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {USED_ELECTRONICS_PAYMENT_STATUS_OPTIONS.map((option) => {
            const isSelected = value.paymentStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="usedElectronicsPaymentStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('paymentStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.paymentStatus === 'Partial advance paid, balance pending' && (
          <div className="pt-1 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3 animate-fadeIn">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Advance Amount Paid (₹) <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.advanceAmountPaid}
                onChange={(e) => update('advanceAmountPaid', e.target.value)}
                placeholder={getPlaceholder('e.g., 10000')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Due Date of Remaining Balance <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                type="date"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.remainingBalanceDueDate}
                onChange={(e) => update('remainingBalanceDueDate', e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Remaining Balance Due
              </label>
              <div className="w-full bg-blue-50/70 border border-blue-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-black text-blue-700">
                {remainingBalance !== null
                  ? `₹${remainingBalance.toLocaleString('en-IN')}`
                  : 'Enter total & advance'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Payment Method */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={tPaymentMethod}
          title="Payment Method"
          question="How is the purchase amount being paid to the seller?"
          required
        />

        <WhiteSelect
          value={value.paymentMethod}
          placeholder="Select payment method..."
          aria-label="Payment Method"
          onChange={(val) => update('paymentMethod', val)}
          options={[...USED_ELECTRONICS_PAYMENT_METHODS]}
        />
      </div>

      {/* Conditional Transaction ID / UTR Number */}
      {showTransactionRef && (
        <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5 animate-fadeIn`}>
          <TopicHeader
            number={tTransactionId}
            title="Transaction ID / UTR Number"
            question="Enter the UPI Reference ID, IMPS/NEFT UTR, or online payment reference if available."
            required={false}
            optionalTag={true}
            highlightOptionalWord={true}
          />

          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.transactionOrUtrId}
            onChange={(e) => update('transactionOrUtrId', e.target.value.toUpperCase())}
            placeholder={getPlaceholder('e.g., 432198765432 / UTR123456')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      )}

      {/* Handover Date + Handover City */}
      <div className={`${TOPIC_DIVIDER_CLASS} grid grid-cols-1 sm:grid-cols-2 gap-4`}>
        <div className="space-y-2">
          <TopicHeader
            number={tHandoverDate}
            title="Handover and Agreement Date"
            question="On which date is the gadget being handed over?"
            required
          />

          <input
            type="date"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.handoverDate}
            onChange={(e) => update('handoverDate', e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="space-y-2">
          <TopicHeader
            number={tHandoverCity}
            title="Handover City / Location"
            question="In which city is the device handed over and signed?"
            required
          />

          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.handoverCity}
            onChange={(e) => {
              if (readOnly) return;
              onHandoverCityManualEdit?.();
              update('handoverCity', e.target.value);
            }}
            placeholder={getPlaceholder('e.g., Lucknow, Noida, Bengaluru')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <span className="text-[11px] text-slate-500 block">
            Determines court jurisdiction in case any dispute arises later.
          </span>
        </div>
      </div>

      <CenteredSectionDivider title="Warranty, Return, Liability Rules" />

      {/* Warranty and Return Policy */}
      <div className="space-y-2.5">
        <TopicHeader
          number={tWarrantyPolicy}
          title="Warranty and Return Policy"
          question="What warranty or return terms apply after inspection and handover?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          <label
            className={optionCardClass(
              value.warrantyPolicy === USED_ELECTRONICS_WARRANTY_OPTIONS[0],
              cardExtra,
              true
            )}
          >
            <input
              type="radio"
              name="usedElectronicsWarrantyPolicy"
              disabled={readOnly}
              checked={value.warrantyPolicy === USED_ELECTRONICS_WARRANTY_OPTIONS[0]}
              onChange={() =>
                update('warrantyPolicy', USED_ELECTRONICS_WARRANTY_OPTIONS[0])
              }
              className="sr-only"
            />
            <CircleIndicator
              checked={value.warrantyPolicy === USED_ELECTRONICS_WARRANTY_OPTIONS[0]}
              className="mt-0.5"
            />
            <span className="leading-relaxed">{USED_ELECTRONICS_WARRANTY_OPTIONS[0]}</span>
          </label>

          <div
            role="radio"
            aria-checked={value.warrantyPolicy === USED_ELECTRONICS_WARRANTY_OPTIONS[1]}
            tabIndex={readOnly ? -1 : 0}
            onClick={() =>
              update('warrantyPolicy', USED_ELECTRONICS_WARRANTY_OPTIONS[1])
            }
            onKeyDown={(e) => {
              if (readOnly) return;
              if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                update('warrantyPolicy', USED_ELECTRONICS_WARRANTY_OPTIONS[1]);
              }
            }}
            className={optionCardClass(
              value.warrantyPolicy === USED_ELECTRONICS_WARRANTY_OPTIONS[1],
              cardExtra,
              true
            )}
          >
            <CircleIndicator
              checked={value.warrantyPolicy === USED_ELECTRONICS_WARRANTY_OPTIONS[1]}
              className="mt-0.5"
            />
            <span className="flex flex-wrap items-center gap-y-1">
              <span>Seller provides a personal testing warranty of</span>
              <WhiteSelect
                variant="inline"
                aria-label="Testing warranty count"
                value={String(value.testingWarrantyCount)}
                options={NUMBERS_1_TO_31}
                onTriggerClick={() =>
                  update('warrantyPolicy', USED_ELECTRONICS_WARRANTY_OPTIONS[1])
                }
                onChange={(val) =>
                  !readOnly &&
                  onChange({
                    ...value,
                    warrantyPolicy: USED_ELECTRONICS_WARRANTY_OPTIONS[1],
                    testingWarrantyCount: Number(val)
                  })
                }
              />
              <WhiteSelect
                variant="inline"
                aria-label="Testing warranty unit"
                value={value.testingWarrantyUnit}
                options={[...USED_ELECTRONICS_WARRANTY_UNITS]}
                onTriggerClick={() =>
                  update('warrantyPolicy', USED_ELECTRONICS_WARRANTY_OPTIONS[1])
                }
                onChange={(val) =>
                  !readOnly &&
                  onChange({
                    ...value,
                    warrantyPolicy: USED_ELECTRONICS_WARRANTY_OPTIONS[1],
                    testingWarrantyUnit: val as UsedElectronicsWarrantyUnit
                  })
                }
              />
            </span>
          </div>

          <label
            className={optionCardClass(
              value.warrantyPolicy === USED_ELECTRONICS_WARRANTY_OPTIONS[2],
              cardExtra,
              true
            )}
          >
            <input
              type="radio"
              name="usedElectronicsWarrantyPolicy"
              disabled={readOnly}
              checked={value.warrantyPolicy === USED_ELECTRONICS_WARRANTY_OPTIONS[2]}
              onChange={() =>
                update('warrantyPolicy', USED_ELECTRONICS_WARRANTY_OPTIONS[2])
              }
              className="sr-only"
            />
            <CircleIndicator
              checked={value.warrantyPolicy === USED_ELECTRONICS_WARRANTY_OPTIONS[2]}
              className="mt-0.5"
            />
            <span className="leading-relaxed">{USED_ELECTRONICS_WARRANTY_OPTIONS[2]}</span>
          </label>
        </div>
      </div>

      {/* Responsibility After Handover */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={tResponsibility}
          title="Responsibility After Handover"
          question="Who holds legal responsibility once physical handover is completed?"
          required
        />

        <div
          aria-readonly="true"
          className={optionCardClass(true, 'cursor-default', true)}
        >
          <CircleIndicator checked={true} className="mt-0.5" />
          <span className="leading-relaxed">
            {USED_ELECTRONICS_RESPONSIBILITY_FIXED_LABEL}
          </span>
        </div>
      </div>

      {/* Signatory / Confirmation Section */}
      {renderSignatorySection && (
        <div className={TOPIC_DIVIDER_CLASS}>{renderSignatorySection(tSignatory)}</div>
      )}

      {/* Direct Checkboxes */}
      <div className={`${TOPIC_DIVIDER_CLASS} grid grid-cols-1 gap-2`}>
        <label className={optionCardClass(value.confirmOwnershipNonStolen, cardExtra, true)}>
          <input
            type="checkbox"
            disabled={readOnly}
            checked={value.confirmOwnershipNonStolen}
            onChange={(e) => update('confirmOwnershipNonStolen', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.confirmOwnershipNonStolen} className="mt-0.5" />
          <span className="leading-relaxed">
            {USED_ELECTRONICS_DECLARATION_CHECKBOXES.ownershipNonStolen}
          </span>
        </label>

        <label className={optionCardClass(value.confirmBuyerInspection, cardExtra, true)}>
          <input
            type="checkbox"
            disabled={readOnly}
            checked={value.confirmBuyerInspection}
            onChange={(e) => update('confirmBuyerInspection', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.confirmBuyerInspection} className="mt-0.5" />
          <span className="leading-relaxed">
            {USED_ELECTRONICS_DECLARATION_CHECKBOXES.buyerInspection}
          </span>
        </label>

        <label className={optionCardClass(value.confirmDataPrivacyClearance, cardExtra, true)}>
          <input
            type="checkbox"
            disabled={readOnly}
            checked={value.confirmDataPrivacyClearance}
            onChange={(e) => update('confirmDataPrivacyClearance', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.confirmDataPrivacyClearance} className="mt-0.5" />
          <span className="leading-relaxed">
            {USED_ELECTRONICS_DECLARATION_CHECKBOXES.dataPrivacyClearance}
          </span>
        </label>

        <label className={optionCardClass(value.confirmPlatformNeutrality, cardExtra, true)}>
          <input
            type="checkbox"
            disabled={readOnly}
            checked={value.confirmPlatformNeutrality}
            onChange={(e) => update('confirmPlatformNeutrality', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.confirmPlatformNeutrality} className="mt-0.5" />
          <span className="leading-relaxed">
            {USED_ELECTRONICS_DECLARATION_CHECKBOXES.platformNeutrality}
          </span>
        </label>
      </div>
    </div>
  );
};
