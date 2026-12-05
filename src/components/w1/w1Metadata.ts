import React, { createContext, useContext } from 'react';

export interface W1ModeContextValue {
  readOnly: boolean;
  showExampleDetails: boolean;
  getPlaceholder: (fallback?: string) => string;
}

export const W1ModeContext = createContext<W1ModeContextValue>({
  readOnly: false,
  showExampleDetails: true,
  getPlaceholder: (fallback = '') => fallback,
});

export function useW1Mode(): W1ModeContextValue {
  return useContext(W1ModeContext);
}

export function useExampleDetails() {
  const ctx = useContext(W1ModeContext);
  return {
    showExampleDetails: ctx.showExampleDetails,
    getPlaceholder: ctx.getPlaceholder,
  };
}

export interface CustomKeyValueTerm {
  id: string;
  title: string;
  description: string;
}

export interface UploadedDocumentPayload {
  fileName: string;
  documentLabel?: string;
  mimeType?: string;
  sizeBytes?: number;
  base64Content?: string;
  fileType?: string;
  fileSize?: number;
  dataUrl?: string;
  fieldLabel?: string;
  uploadedAt?: string;
}

export interface AddressData {
  country: string;
  state: string;
  pincode: string;
  city: string;
  areaOrSociety: string;
  landmark: string;
  flatBuilding: string;
  areaStreet: string;
  fullAddressString: string;
}

export function isValidDdMmYyyyDate(val: string): boolean {
  if (!val) return false;
  const parts = val.trim().split('/');
  if (parts.length !== 3) return false;
  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const year = parseInt(parts[2], 10);
  if (isNaN(day) || isNaN(month) || isNaN(year) || parts[2].length !== 4) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return false;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

export const INDIAN_STATES_ALL = [
  'Uttar Pradesh',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi (NCT)',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

export interface StateCategoryEntry {
  name: string;
  label: string;
  category: 'online_download' | 'online_nodownload' | 'offline_only';
}

export const STATE_CATEGORIES: StateCategoryEntry[] = [
  { name: 'Uttar Pradesh', label: 'Uttar Pradesh', category: 'online_download' },
  { name: 'Delhi (NCT)', label: 'Delhi (NCT)', category: 'online_download' },
  { name: 'Maharashtra', label: 'Maharashtra', category: 'online_download' },
  { name: 'Karnataka', label: 'Karnataka', category: 'online_download' },
  { name: 'Gujarat', label: 'Gujarat', category: 'online_download' },
  { name: 'Haryana', label: 'Haryana', category: 'online_download' },
  { name: 'Tamil Nadu', label: 'Tamil Nadu', category: 'online_download' },
  { name: 'Rajasthan', label: 'Rajasthan', category: 'online_download' },
  { name: 'Madhya Pradesh', label: 'Madhya Pradesh', category: 'online_download' },
  { name: 'West Bengal', label: 'West Bengal', category: 'online_download' },
  { name: 'Telangana', label: 'Telangana', category: 'online_download' },
  { name: 'Bihar', label: 'Bihar', category: 'online_download' },
  { name: 'Punjab', label: 'Punjab', category: 'online_download' },
  { name: 'Uttarakhand', label: 'Uttarakhand', category: 'online_download' },
  { name: 'Chandigarh', label: 'Chandigarh', category: 'online_download' },
  { name: 'Puducherry', label: 'Puducherry', category: 'online_download' },
  { name: 'Assam', label: 'Assam', category: 'online_download' },
  { name: 'Jharkhand', label: 'Jharkhand', category: 'online_download' },
  { name: 'Chhattisgarh', label: 'Chhattisgarh', category: 'online_download' },
  { name: 'Himachal Pradesh', label: 'Himachal Pradesh', category: 'online_download' },
  { name: 'Jammu and Kashmir', label: 'Jammu and Kashmir', category: 'online_download' },
  { name: 'Ladakh', label: 'Ladakh', category: 'online_download' },
  { name: 'Tripura', label: 'Tripura', category: 'online_download' },
  { name: 'Andaman and Nicobar Islands', label: 'Andaman and Nicobar Islands', category: 'online_download' },
  { name: 'Dadra and Nagar Haveli and Daman and Diu', label: 'Dadra and Nagar Haveli and Daman and Diu', category: 'online_download' },
  { name: '🔵 Andhra Pradesh', label: '🔵 Andhra Pradesh', category: 'online_nodownload' },
  { name: '🔵 Kerala', label: '🔵 Kerala', category: 'online_nodownload' },
  { name: '🔵 Odisha', label: '🔵 Odisha', category: 'online_nodownload' },
  { name: '⭐ Goa', label: '⭐ Goa', category: 'offline_only' },
  { name: '⭐ Arunachal Pradesh', label: '⭐ Arunachal Pradesh', category: 'offline_only' },
  { name: '⭐ Manipur', label: '⭐ Manipur', category: 'offline_only' },
  { name: '⭐ Meghalaya', label: '⭐ Meghalaya', category: 'offline_only' },
  { name: '⭐ Mizoram', label: '⭐ Mizoram', category: 'offline_only' },
  { name: '⭐ Nagaland', label: '⭐ Nagaland', category: 'offline_only' },
  { name: '⭐ Sikkim', label: '⭐ Sikkim', category: 'offline_only' },
  { name: '⭐ Lakshadweep', label: '⭐ Lakshadweep', category: 'offline_only' },
];

export function normalizeIndianStateName(raw: string): string {
  const cleaned = String(raw || '').replace(/[🔵⭐]/g, '').trim();
  if (!cleaned) return 'Uttar Pradesh';
  const lower = cleaned.toLowerCase();
  if (lower === 'delhi' || lower === 'new delhi' || lower.includes('nct of delhi')) {
    return 'Delhi (NCT)';
  }
  const exact = INDIAN_STATES_ALL.find((s) => s.toLowerCase() === lower);
  if (exact) return exact;
  const partial = INDIAN_STATES_ALL.find((s) => s.toLowerCase().includes(lower) || lower.includes(s.toLowerCase()));
  return partial || cleaned;
}

export function normalizeStateForSelect(raw: string): string {
  const cleaned = String(raw || '').replace(/[🔵⭐]/g, '').trim();
  if (!cleaned) return 'Uttar Pradesh';
  const norm = normalizeIndianStateName(cleaned);
  const found = STATE_CATEGORIES.find(
    (s) => s.name.replace(/[🔵⭐]/g, '').trim().toLowerCase() === norm.toLowerCase()
  );
  return found ? found.name : cleaned;
}

export function parseFlatAddressToAddressData(
  flatAddress: string,
  defaultState = 'Uttar Pradesh'
): AddressData {
  const clean = String(flatAddress || '').trim();
  const baseState = normalizeIndianStateName(defaultState || 'Uttar Pradesh');
  if (!clean) {
    return {
      country: 'India',
      state: baseState,
      pincode: '',
      city: '',
      areaOrSociety: '',
      landmark: '',
      flatBuilding: '',
      areaStreet: '',
      fullAddressString: '',
    };
  }

  let pincode = '';
  let state = baseState;
  let city = '';
  let landmark = '';
  let areaOrSociety = '';
  let flatBuilding = '';
  let areaStreet = '';

  const pinMatch = clean.match(/\b(\d{6})\b/);
  if (pinMatch) {
    pincode = pinMatch[1];
  }

  const rawParts = clean
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((p) => !/^PIN\s*[:\-]?\s*\d{6}$/i.test(p))
    .map((p) => p.replace(/\s*-?\s*\b\d{6}\b\s*$/i, '').trim())
    .filter(Boolean);

  const remaining: string[] = [];
  for (const part of rawParts) {
    if (/^near\s+/i.test(part) && !landmark) {
      landmark = part.replace(/^near\s+/i, '').trim();
      continue;
    }
    const matchedState = INDIAN_STATES_ALL.find(
      (st) => st.toLowerCase() === part.toLowerCase() || (part.toLowerCase() === 'delhi' && st === 'Delhi (NCT)')
    );
    if (matchedState) {
      state = matchedState;
      continue;
    }
    remaining.push(part);
  }

  if (remaining.length >= 4) {
    flatBuilding = remaining[0];
    areaStreet = remaining[1];
    areaOrSociety = remaining.slice(2, remaining.length - 1).join(', ');
    city = remaining[remaining.length - 1];
  } else if (remaining.length === 3) {
    flatBuilding = remaining[0];
    areaStreet = remaining[1];
    city = remaining[2];
  } else if (remaining.length === 2) {
    flatBuilding = remaining[0];
    city = remaining[1];
  } else if (remaining.length === 1) {
    flatBuilding = remaining[0];
  }

  return {
    country: 'India',
    state,
    pincode,
    city,
    areaOrSociety,
    landmark,
    flatBuilding,
    areaStreet,
    fullAddressString: clean,
  };
}

export function formatAddressDataToString(
  d: AddressData,
  variant: 'standard' | 'property' = 'standard'
): string {
  const parts =
    variant === 'property'
      ? [
          d.flatBuilding.trim(),
          d.areaStreet.trim(),
          d.areaOrSociety.trim(),
          d.city.trim(),
          d.state.trim(),
          d.pincode.trim() ? `PIN: ${d.pincode.trim()}` : '',
        ]
      : [
          d.flatBuilding.trim(),
          d.areaStreet.trim(),
          d.areaOrSociety.trim(),
          d.landmark.trim() ? `Near ${d.landmark.trim()}` : '',
          d.city.trim(),
          d.state.trim(),
          d.pincode.trim() ? `PIN: ${d.pincode.trim()}` : '',
        ];
  return parts.filter(Boolean).join(', ');
}

export function lookupPincodeSync(pin: string): { state?: string; city?: string } | null {
  const clean = (pin || '').replace(/\D/g, '');
  if (clean.length !== 6) return null;
  const prefix2 = parseInt(clean.slice(0, 2), 10);
  if (prefix2 === 11) return { state: 'Delhi (NCT)', city: 'New Delhi' };
  if (prefix2 >= 12 && prefix2 <= 13) return { state: 'Haryana' };
  if (prefix2 >= 14 && prefix2 <= 16) return { state: 'Punjab' };
  if (prefix2 === 17) return { state: 'Himachal Pradesh' };
  if (prefix2 >= 18 && prefix2 <= 19) return { state: 'Jammu and Kashmir' };
  if (prefix2 >= 20 && prefix2 <= 28) return { state: 'Uttar Pradesh' };
  if (prefix2 >= 30 && prefix2 <= 34) return { state: 'Rajasthan' };
  if (prefix2 >= 36 && prefix2 <= 39) return { state: 'Gujarat' };
  if (prefix2 >= 40 && prefix2 <= 44) return { state: 'Maharashtra' };
  if (prefix2 >= 45 && prefix2 <= 48) return { state: 'Madhya Pradesh' };
  if (prefix2 === 49) return { state: 'Chhattisgarh' };
  if (prefix2 >= 50 && prefix2 <= 50) return { state: 'Telangana' };
  if (prefix2 >= 51 && prefix2 <= 53) return { state: 'Andhra Pradesh' };
  if (prefix2 >= 56 && prefix2 <= 59) return { state: 'Karnataka' };
  if (prefix2 >= 60 && prefix2 <= 64) return { state: 'Tamil Nadu' };
  if (prefix2 >= 67 && prefix2 <= 69) return { state: 'Kerala' };
  if (prefix2 >= 70 && prefix2 <= 74) return { state: 'West Bengal' };
  if (prefix2 >= 75 && prefix2 <= 77) return { state: 'Odisha' };
  if (prefix2 === 78) return { state: 'Assam' };
  if (prefix2 >= 80 && prefix2 <= 85) return { state: 'Bihar' };
  return null;
}

export async function lookupPincodeAsync(
  pin: string
): Promise<{ state?: string; city?: string } | null> {
  const clean = (pin || '').replace(/\D/g, '');
  if (clean.length !== 6) return null;
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`);
    if (!res.ok) return lookupPincodeSync(clean);
    const data = await res.json();
    const postOffice = data?.[0]?.PostOffice?.[0];
    if (!postOffice) return lookupPincodeSync(clean);
    return {
      state: normalizeIndianStateName(postOffice.State || ''),
      city: postOffice.District || postOffice.Block || '',
    };
  } catch {
    return lookupPincodeSync(clean);
  }
}

export interface W1FrontDocument {
  id: string;
  title: string;
  category: string;
  description: string;
  standardHours: number;
  basePrice: number;
  requiredFields: string[];
  stampDutyRecommended: string;
}

export const INITIAL_FRONT_DOCUMENTS: W1FrontDocument[] = [
  { id: 'used-electronics', title: 'Used Electronics/Gadget Sales and Purchase Agreement', category: 'Sales & Commercial', description: 'Agreement for sale and purchase of used electronics and gadgets.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'old-vehicle', title: 'Old Vehicle Sales and Purchase Declaration', category: 'Sales & Commercial', description: 'Declaration for sale and purchase of pre-owned vehicles.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'residential-rent', title: '11th Month Rent Agreement', category: 'Property & Rental', description: 'Residential 11-month rent and lease agreement.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'commercial-rent', title: 'Commercial Lease Agreement', category: 'Property & Rental', description: 'Commercial shop/office lease agreement.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹500' },
  { id: 'commercial-noc', title: 'Landlord NOC for Commercial & Business Setup', category: 'NOC & Business Setup', description: 'Landlord No Objection Certificate for commercial setup.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'gst-noc', title: 'Landlord NOC for GST Registration', category: 'NOC & Business Setup', description: 'Landlord NOC for GST portal registration.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'creator-sponsorship', title: 'Brand Sponsorship & Promotion Agreement', category: 'Creator & Media', description: 'Creator brand sponsorship agreement.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'influencer-collab', title: 'Influencer Collaboration Agreement', category: 'Creator & Media', description: 'Influencer collaboration agreement.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'content-rights', title: 'Content Rights Agreement', category: 'Creator & Media', description: 'Licensing and content rights agreement.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'copyright-transfer', title: 'Copyright Transfer Agreement', category: 'Creator & Media', description: 'Assignment and transfer of copyright.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'freelancer-contract', title: 'Freelancer & Client Service Contract', category: 'Creator & Media', description: 'Freelancer and client service contract.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'nda', title: 'Non-Disclosure Agreement (NDA)', category: 'Business & Startup', description: 'Mutual or unilateral confidentiality NDA.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'video-audio-release', title: 'Video/Audio Release Form', category: 'Creator & Media', description: 'Media talent release and consent agreement.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'proprietorship-deed', title: 'Proprietorship Declaration Deed', category: 'Business & Startup', description: 'Sole proprietorship declaration deed.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'founder-agreement', title: 'Founder and Co-Founder Agreement', category: 'Business & Startup', description: 'Startup equity, roles, and vesting agreement.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'equipment-lease', title: 'Equipment & Machinery Lease Agreement', category: 'Business & Startup', description: 'Equipment and machinery hiring agreement.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'name-change', title: 'Name Change Affidavit', category: 'Personal Affidavits', description: 'Sworn affidavit for formal name change.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'address-proof', title: 'Address Proof Correction Affidavit', category: 'Personal Affidavits', description: 'Sworn affidavit for address proof verification/correction.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'dob-correction', title: 'Date of Birth Correction Affidavit', category: 'Personal Affidavits', description: 'Sworn affidavit for date of birth correction.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'loss-of-document', title: 'Loss of Document Affidavit', category: 'Personal Affidavits', description: 'Sworn affidavit for lost document/marksheet/RC.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'anti-ragging', title: 'Anti-Ragging Affidavit', category: 'Student & Admission Affidavits', description: 'UGC anti-ragging undertaking affidavit.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'gap-year', title: 'Gap Year Affidavit', category: 'Student & Admission Affidavits', description: 'Education gap justification affidavit.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'income-affidavit', title: 'Income Affidavit', category: 'Personal & Welfare Affidavits', description: 'Family income declaration affidavit.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'unemployment-affidavit', title: 'Unemployment Affidavit', category: 'Personal & Welfare Affidavits', description: 'Unemployment status affidavit.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'first-child', title: 'First Child Affidavit', category: 'School Admission Affidavits', description: 'First child school admission affidavit.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'single-girl-child', title: 'Single Girl Child Affidavit', category: 'School Admission Affidavits', description: 'Single girl child admission/scholarship affidavit.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'general-consent', title: 'General Consent Agreement', category: 'General Declarations & Agreements', description: 'General consent agreement.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
  { id: 'declaration-letter', title: 'Declaration Letter', category: 'General Declarations & Agreements', description: 'Formal legal declaration letter.', standardHours: 24, basePrice: 299, requiredFields: [], stampDutyRecommended: '₹100' },
];

export const MASTER_CATEGORIES = [
  {
    id: 'property-rental',
    name: 'Property & Rental Agreements',
    items: ['11th Month Rent Agreement', 'Commercial Lease Agreement', 'Landlord NOC for Commercial & Business Setup', 'Landlord NOC for GST Registration'],
  },
  {
    id: 'creator-media',
    name: 'Creator, Media & Freelance',
    items: ['Brand Sponsorship & Promotion Agreement', 'Influencer Collaboration Agreement', 'Content Rights Agreement', 'Copyright Transfer Agreement', 'Freelancer & Client Service Contract', 'Video/Audio Release Form'],
  },
  {
    id: 'business-startup',
    name: 'Business & Startup',
    items: ['Founder and Co-Founder Agreement', 'Proprietorship Declaration Deed', 'Non-Disclosure Agreement (NDA)', 'Equipment & Machinery Lease Agreement'],
  },
  {
    id: 'personal-affidavits',
    name: 'Personal & Identity Affidavits',
    items: ['Name Change Affidavit', 'Address Proof Correction Affidavit', 'Date of Birth Correction Affidavit', 'Loss of Document Affidavit', 'Income Affidavit', 'Unemployment Affidavit'],
  },
  {
    id: 'student-school',
    name: 'Student & Admission Affidavits',
    items: ['Anti-Ragging Affidavit', 'Gap Year Affidavit', 'First Child Affidavit', 'Single Girl Child Affidavit'],
  },
  {
    id: 'sales-general',
    name: 'Sales, Vehicles & Declarations',
    items: ['Used Electronics/Gadget Sales and Purchase Agreement', 'Old Vehicle Sales and Purchase Declaration', 'General Consent Agreement', 'Declaration Letter'],
  },
];

export interface ServiceCategory {
  id: string;
  title: string;
  services: string[];
}

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  {
    id: 'registrations',
    title: 'Registrations',
    services: [
      'GST Registration',
      'MSME Udyam Registration',
      'Private Limited Company Registration',
      'Limited Liability Partnership (LLP) Registration',
      'Trademark Certificate',
      'FSSAI Food License',
    ],
  },
  {
    id: 'insurance',
    title: 'Insurance',
    services: [
      'Two-Wheeler Insurance',
      'Four-Wheeler Car Insurance',
      'Commercial Vehicle Insurance',
      'Other Insurance',
    ],
  },
  {
    id: 'filings',
    title: 'Tax & Compliance Filings',
    services: [
      'GST Filing (Monthly / Quarterly)',
      'Income Tax Return (ITR) Filing',
      'Other Filing',
    ],
  },
  {
    id: 'notices',
    title: 'Legal & Tax Notices',
    services: ['GST Notice Reply', 'Income Tax Notice Reply', 'Legal Notice Drafting'],
  },
  {
    id: 'website',
    title: 'Website & Digital Branding',
    services: ['Business Website Development', 'E-Commerce Store Setup'],
  },
  {
    id: 'bank-loans',
    title: 'Bank Loans & Finance',
    services: ['Mudra / MSME Business Loan File', 'CMA Data & Project Report'],
  },
];

export const STATE_CITIES_MAP: Record<string, string[]> = {
  'Uttar Pradesh': ['Lucknow', 'Noida', 'Greater Noida', 'Kanpur', 'Agra', 'Mainpuri', 'Varanasi', 'Prayagraj', 'Ghaziabad', 'Meerut', 'Bareilly', 'Aligarh', 'Moradabad', 'Gorakhpur'],
  'Delhi (NCT)': ['New Delhi', 'Central Delhi', 'South Delhi', 'North Delhi', 'East Delhi', 'West Delhi', 'Dwarka', 'Rohini'],
  'Maharashtra': ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Thane', 'Aurangabad', 'Kolhapur'],
  'Karnataka': ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi-Dharwad', 'Belagavi'],
  'Gujarat': ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Gandhinagar'],
  'Haryana': ['Gurugram', 'Faridabad', 'Panipat', 'Ambala', 'Hisar', 'Rohtak'],
  'Rajasthan': ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Ajmer', 'Bikaner'],
  'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem'],
  'Madhya Pradesh': ['Indore', 'Bhopal', 'Gwalior', 'Jabalpur', 'Ujjain'],
  'West Bengal': ['Kolkata', 'Howrah', 'Siliguri', 'Durgapur', 'Asansol'],
  'Bihar': ['Patna', 'Gaya', 'Muzaffarpur', 'Bhagalpur', 'Darbhanga'],
  'Punjab': ['Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Mohali'],
  'Telangana': ['Hyderabad', 'Warangal', 'Nizamabad', 'Khammam'],
  'Uttarakhand': ['Dehradun', 'Haridwar', 'Haldwani', 'Roorkee', 'Rishikesh'],
  'Chandigarh': ['Chandigarh'],
  'Kerala': ['Kochi', 'Thiruvananthapuram', 'Kozhikode', 'Thrissur'],
  'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada', 'Guntur', 'Tirupati'],
  'Odisha': ['Bhubaneswar', 'Cuttack', 'Rourkela', 'Puri'],
  'Assam': ['Guwahati', 'Silchar', 'Dibrugarh'],
  'Jharkhand': ['Ranchi', 'Jamshedpur', 'Dhanbad'],
  'Chhattisgarh': ['Raipur', 'Bhilai', 'Bilaspur'],
  'Himachal Pradesh': ['Shimla', 'Dharamshala', 'Solan'],
  'Goa': ['Panaji', 'Margao', 'Vasco da Gama'],
};

export const ALL_SUGGESTED_INDIAN_CITIES: string[] = Array.from(
  new Set(Object.values(STATE_CITIES_MAP).flat())
);

export function findStateByCity(cityInput: string): string | null {
  const clean = (cityInput || '').trim().toLowerCase();
  if (!clean) return null;
  for (const [stateName, cities] of Object.entries(STATE_CITIES_MAP)) {
    if (cities.some((c) => c.toLowerCase() === clean)) {
      return stateName;
    }
  }
  return null;
}

export function getSafeStampDuty(docTitle: string, stateName: string): number {
  const doc = (docTitle || '').toLowerCase();
  const st = normalizeIndianStateName(stateName).toLowerCase();
  if (doc.includes('commercial lease') || doc.includes('partnership')) {
    if (st.includes('maharashtra') || st.includes('karnataka')) return 500;
    if (st.includes('delhi')) return 500;
    return 500;
  }
  if (doc.includes('rent')) {
    if (st.includes('maharashtra')) return 500;
    if (st.includes('karnataka')) return 200;
    return 100;
  }
  if (doc.includes('founder') && st.includes('uttar pradesh')) return 100;
  if (doc.includes('noc')) return 100;
  if (doc.includes('affidavit') || doc.includes('declaration') || doc.includes('consent')) return 100;
  if (st.includes('maharashtra') || st.includes('karnataka')) return 500;
  return 100;
}

export function isUnilateralDocument(docTitle: string): boolean {
  const t = (docTitle || '').toLowerCase();
  return (
    t.includes('affidavit') ||
    t.includes('proprietorship declaration') ||
    t.includes('declaration letter') ||
    t.includes('landlord noc') ||
    t.includes('power of attorney') ||
    t.includes('authorization') ||
    t.includes('will') ||
    t.includes('gift deed')
  );
}

export interface DocumentFormConfig {
  firstPartyRole: string;
  secondPartyRole: string;
  isUnilateral: boolean;
  subjectLabel?: string;
}

export function getDocumentConfig(docTitle: string): DocumentFormConfig {
  const t = (docTitle || '').toLowerCase();
  if (t.includes('used electronic') || t.includes('gadget')) {
    return { firstPartyRole: 'Seller', secondPartyRole: 'Buyer', isUnilateral: false };
  }
  if (t.includes('old vehicle') || t.includes('vehicle sales')) {
    return { firstPartyRole: 'Seller / Transferor', secondPartyRole: 'Buyer / Transferee', isUnilateral: false };
  }
  if (t.includes('equipment') || t.includes('machinery lease')) {
    return { firstPartyRole: 'Equipment Owner / Lessor', secondPartyRole: 'Lessee / Hirer', isUnilateral: false };
  }
  if (t.includes('freelancer')) {
    return { firstPartyRole: 'Freelancer / Service Provider', secondPartyRole: 'Client', isUnilateral: false };
  }
  if (t.includes('brand sponsorship') || t.includes('influencer')) {
    return { firstPartyRole: 'Creator / Influencer', secondPartyRole: 'Brand / Sponsor', isUnilateral: false };
  }
  if (t.includes('content rights') || t.includes('copyright transfer')) {
    return { firstPartyRole: 'Creator / Assignor', secondPartyRole: 'Buyer / Assignee', isUnilateral: false };
  }
  if (t.includes('video/audio release')) {
    return { firstPartyRole: 'Talent / Participant', secondPartyRole: 'Producer / Studio', isUnilateral: false };
  }
  if (t.includes('founder')) {
    return { firstPartyRole: 'Founder (First Party)', secondPartyRole: 'Co-Founder (Second Party)', isUnilateral: false };
  }
  if (t.includes('nda') || t.includes('non-disclosure')) {
    return { firstPartyRole: 'Disclosing Party', secondPartyRole: 'Receiving Party', isUnilateral: false };
  }
  if (t.includes('general consent')) {
    return { firstPartyRole: 'Consenting Party', secondPartyRole: 'Receiving Party', isUnilateral: false };
  }
  if (t.includes('declaration letter')) {
    return { firstPartyRole: 'Declarant', secondPartyRole: 'Authority / Recipient', isUnilateral: true };
  }
  if (t.includes('proprietorship')) {
    return { firstPartyRole: 'Sole Proprietor', secondPartyRole: 'Not Applicable', isUnilateral: true };
  }
  if (t.includes('anti-ragging')) {
    return { firstPartyRole: 'Student / Deponent', secondPartyRole: 'Parent / Guardian', isUnilateral: true };
  }
  if (t.includes('first child') || t.includes('single girl child')) {
    return { firstPartyRole: 'Parent / Deponent', secondPartyRole: 'School / Authority', isUnilateral: true };
  }
  if (t.includes('affidavit')) {
    return { firstPartyRole: 'Deponent', secondPartyRole: 'Authority', isUnilateral: true };
  }
  if (t.includes('noc')) {
    return { firstPartyRole: 'Property Owner / Landlord', secondPartyRole: 'Applicant / Tenant', isUnilateral: true };
  }
  if (t.includes('rent') || t.includes('lease')) {
    return { firstPartyRole: 'Landlord / Lessor', secondPartyRole: 'Tenant / Lessee', isUnilateral: false };
  }
  return { firstPartyRole: 'First Party', secondPartyRole: 'Second Party', isUnilateral: isUnilateralDocument(docTitle) };
}

export interface DocumentIdRule {
  pan: 'mandatory' | 'optional' | 'not_applicable';
  secondPartyPan?: 'mandatory' | 'optional' | 'not_applicable';
  panMandatoryMinAge?: number;
  requireWitnesses: boolean;
}

export function getDocumentIdRule(docTitle: string): DocumentIdRule {
  const t = (docTitle || '').toLowerCase();
  if (t.includes('anti-ragging') || t.includes('gap year') || t.includes('first child') || t.includes('single girl child')) {
    return { pan: 'optional', secondPartyPan: 'optional', requireWitnesses: false };
  }
  if (t.includes('name change') || t.includes('address proof') || t.includes('date of birth')) {
    return { pan: 'optional', panMandatoryMinAge: 18, secondPartyPan: 'optional', requireWitnesses: false };
  }
  if (t.includes('affidavit') || t.includes('declaration letter') || t.includes('proprietorship')) {
    return { pan: 'optional', secondPartyPan: 'optional', requireWitnesses: false };
  }
  if (t.includes('used electronic') || t.includes('old vehicle')) {
    return { pan: 'optional', secondPartyPan: 'optional', requireWitnesses: true };
  }
  return { pan: 'mandatory', secondPartyPan: 'mandatory', requireWitnesses: true };
}

export interface W1PricingBreakdown {
  stamp: number;
  eSign: number;
  govtPurchasing: number;
  platformFee: number;
  courierFee: number;
  totalPayable: number;
}

export function calculateW1Pricing(
  stampValue: number,
  deliveryPreference: 'digital' | 'physical' | 'hybrid',
  isUnilateral: boolean,
  savedPricing?: Partial<W1PricingBreakdown & { effectiveStamp?: number }> | null
): W1PricingBreakdown {
  const stamp = Math.max(0, Math.round(Number(stampValue) || 0));
  const eSign = isUnilateral ? 35 : 70;
  const govtPurchasing = isUnilateral ? 20 : 40;
  const platformFee = 49;
  const courierFee = deliveryPreference === 'digital' ? 0 : 50;

  if (
    savedPricing &&
    typeof savedPricing.totalPayable === 'number' &&
    savedPricing.totalPayable > 0
  ) {
    const savedStamp = Number(savedPricing.stamp ?? savedPricing.effectiveStamp ?? stamp);
    const savedCourier = Number(savedPricing.courierFee ?? courierFee);
    if (savedStamp === stamp && savedCourier === courierFee) {
      return {
        stamp,
        eSign: Number(savedPricing.eSign ?? eSign),
        govtPurchasing: Number(savedPricing.govtPurchasing ?? govtPurchasing),
        platformFee: Number(savedPricing.platformFee ?? platformFee),
        courierFee,
        totalPayable: Number(savedPricing.totalPayable),
      };
    }
  }

  const rawTotal = stamp + eSign + govtPurchasing + platformFee + courierFee;
  const rem = rawTotal % 10;
  const totalPayable = rem === 9 ? rawTotal : rawTotal + ((9 - rem + 10) % 10);

  return {
    stamp,
    eSign,
    govtPurchasing,
    platformFee,
    courierFee,
    totalPayable,
  };
}

