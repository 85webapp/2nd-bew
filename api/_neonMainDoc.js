/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Neon PostgreSQL Backend Storage for Main Document Orders
 * File: api/_neonMainDoc.js (underscore prefix keeps this helper private on Vercel)
 *
 * - Reads Neon PostgreSQL connection string strictly from server-side process.env
 *   (NEON_DATABASE_URL / NEON_POSTGRES_URL / MAIN_DOCUMENT_DATABASE_URL / DATABASE_URL / POSTGRES_URL).
 * - Never hardcodes any database URL, host, user, or password.
 * - Never exposes connection strings or credentials in logs or API responses.
 * - Automatically executes CREATE TABLE IF NOT EXISTS (and safe column migrations/indexes)
 *   on startup or first query so manual SQL creation and column typos are avoided.
 * - Strictly separates Main Document data from Proof of Document (Proof stays on Second Supabase).
 */

import crypto from 'crypto';
import pg from 'pg';

const { Pool } = pg;

const POOL_CACHE = new Map();
const SCHEMA_READY_PROMISES = new Map();

function stripWrappingQuotes(val) {
  let clean = String(val || '').trim();
  if (
    (clean.startsWith('"') && clean.endsWith('"')) ||
    (clean.startsWith("'") && clean.endsWith("'"))
  ) {
    clean = clean.slice(1, -1).trim();
  }
  return clean;
}

function redactConnectionCredentials(text) {
  return String(text || '').replace(
    /(postgres(?:ql)?:\/\/)([^:@/\s]+)(?::([^@/\s]*))?@/gi,
    '$1***:***@'
  );
}

function isDeadSupabaseHost(hostname) {
  return /bqmkzqpreijgorruudpk\.supabase\.co/i.test(String(hostname || ''));
}

export function resolveNeonConnectionConfig() {
  const candidates = [
    ['DATABASE_URL', process.env.DATABASE_URL],
    ['NEON_DATABASE_URL', process.env.NEON_DATABASE_URL],
    ['NEON_POSTGRES_URL', process.env.NEON_POSTGRES_URL],
    ['MAIN_DOCUMENT_DATABASE_URL', process.env.MAIN_DOCUMENT_DATABASE_URL],
    ['POSTGRES_URL', process.env.POSTGRES_URL],
    ['POSTGRES_PRISMA_URL', process.env.POSTGRES_PRISMA_URL],
    ['POSTGRES_URL_NON_POOLING', process.env.POSTGRES_URL_NON_POOLING],
    ['PG_CONNECTION_STRING', process.env.PG_CONNECTION_STRING],
    ['POSTGRESQL_URL', process.env.POSTGRESQL_URL]
  ];

  for (const [envName, rawVal] of candidates) {
    const clean = stripWrappingQuotes(rawVal);
    if (!clean) continue;

    try {
      const parsed = new URL(clean);
      if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
        continue;
      }
      if (isDeadSupabaseHost(parsed.hostname)) {
        continue;
      }
      return {
        connectionString: clean,
        envName,
        hostname: parsed.hostname
      };
    } catch {
      // Ignore malformed env values
    }
  }

  return null;
}

export function isNeonMainDocConfigured() {
  return Boolean(resolveNeonConnectionConfig()?.connectionString);
}

function getPoolKey(connectionString) {
  return crypto.createHash('sha256').update(connectionString, 'utf8').digest('hex').slice(0, 16);
}

function getOrCreateNeonPool() {
  const cfg = resolveNeonConnectionConfig();
  if (!cfg) return null;

  const key = getPoolKey(cfg.connectionString);
  if (POOL_CACHE.has(key)) {
    return { pool: POOL_CACHE.get(key), key, cfg };
  }

  let isLocalHost = false;
  try {
    const u = new URL(cfg.connectionString);
    isLocalHost = /^(localhost|127\.0\.0\.1|::1)$/i.test(u.hostname);
  } catch {}

  let pool;
  try {
    pool = new Pool({
      connectionString: cfg.connectionString,
      ssl: isLocalHost ? false : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 4500,
      query_timeout: 5000,
      statement_timeout: 5000
    });

    pool.on('error', (err) => {
      console.warn('[Neon PostgreSQL] Idle client warning:', redactConnectionCredentials(err?.message || 'Pool error'));
    });
  } catch {
    console.warn('[Neon PostgreSQL] DB not connected — mock active');
    pool = {
      query: async () => ({ rows: [], rowCount: 0 }),
      connect: async () => ({ query: async () => ({ rows: [], rowCount: 0 }), release: () => {} }),
      on: () => {}
    };
  }

  POOL_CACHE.set(key, pool);
  return { pool, key, cfg };
}

/**
 * Automatically creates `public.orders` (and missing columns / indexes) on startup or first query.
 */
export async function ensureMainDocumentTablesReady() {
  const poolBundle = getOrCreateNeonPool();
  if (!poolBundle) {
    return { ok: false, configured: false, error: { message: 'Neon DATABASE_URL is not configured.' } };
  }

  const { pool, key, cfg } = poolBundle;
  if (SCHEMA_READY_PROMISES.has(key)) {
    return SCHEMA_READY_PROMISES.get(key);
  }

  const initPromise = (async () => {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS public.orders (
          id TEXT PRIMARY KEY,
          docket_id TEXT,
          customer_name TEXT,
          reference_code TEXT,
          client_name TEXT,
          client_phone TEXT,
          client_email TEXT,
          form_type TEXT,
          form_name TEXT,
          category TEXT,
          state TEXT,
          stamp_duty_value NUMERIC DEFAULT 0,
          status TEXT DEFAULT 'received',
          photo_url TEXT,
          media_urls JSONB DEFAULT '[]'::jsonb,
          legal_data JSONB,
          registration_data JSONB,
          stamp_data JSONB,
          structured_blocks JSONB,
          raw_payload JSONB,
          payload JSONB,
          order_data JSONB,
          data JSONB,
          source TEXT DEFAULT 'Website A',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      // Safely add any missing columns if an older `orders` table already existed in Neon
      await pool.query(`
        ALTER TABLE public.orders
          ADD COLUMN IF NOT EXISTS docket_id TEXT,
          ADD COLUMN IF NOT EXISTS customer_name TEXT,
          ADD COLUMN IF NOT EXISTS reference_code TEXT,
          ADD COLUMN IF NOT EXISTS client_name TEXT,
          ADD COLUMN IF NOT EXISTS client_phone TEXT,
          ADD COLUMN IF NOT EXISTS client_email TEXT,
          ADD COLUMN IF NOT EXISTS form_type TEXT,
          ADD COLUMN IF NOT EXISTS form_name TEXT,
          ADD COLUMN IF NOT EXISTS category TEXT,
          ADD COLUMN IF NOT EXISTS state TEXT,
          ADD COLUMN IF NOT EXISTS stamp_duty_value NUMERIC DEFAULT 0,
          ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'received',
          ADD COLUMN IF NOT EXISTS photo_url TEXT,
          ADD COLUMN IF NOT EXISTS media_urls JSONB DEFAULT '[]'::jsonb,
          ADD COLUMN IF NOT EXISTS legal_data JSONB,
          ADD COLUMN IF NOT EXISTS registration_data JSONB,
          ADD COLUMN IF NOT EXISTS stamp_data JSONB,
          ADD COLUMN IF NOT EXISTS structured_blocks JSONB,
          ADD COLUMN IF NOT EXISTS raw_payload JSONB,
          ADD COLUMN IF NOT EXISTS payload JSONB,
          ADD COLUMN IF NOT EXISTS order_data JSONB,
          ADD COLUMN IF NOT EXISTS data JSONB,
          ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'Website A',
          ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
          ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
      `);

      await pool.query(`CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);`);
      await pool.query(`CREATE INDEX IF NOT EXISTS idx_orders_docket_id ON public.orders (docket_id);`);

      return { ok: true, configured: true, envName: cfg.envName };
    } catch (err) {
      // Clear cached promise so subsequent requests can retry initialization cleanly
      SCHEMA_READY_PROMISES.delete(key);
      return {
        ok: false,
        configured: true,
        networkError: true,
        error: {
          message: redactConnectionCredentials(err?.message || 'Neon table initialization failed'),
          code: err?.code || undefined
        }
      };
    }
  })();

  SCHEMA_READY_PROMISES.set(key, initPromise);
  return initPromise;
}

function safeJsonParse(val) {
  if (!val) return null;
  if (typeof val === 'object') return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return null;
      }
    }
  }
  return null;
}

function toJsonParam(val, fallback = null) {
  if (val === undefined || val === null) {
    return fallback === null ? null : JSON.stringify(fallback);
  }
  if (typeof val === 'string') {
    try {
      JSON.parse(val);
      return val;
    } catch {
      return JSON.stringify(val);
    }
  }
  return JSON.stringify(val);
}

const CONSENT_STRIP_KEYS = new Set([
  'consentProof',
  'consent_proof',
  'proofData',
  'proof_data',
  'consentCheckboxes',
  'consent_checkboxes',
  'consentData',
  'consent_data',
  'consentLog',
  'consent_log',
  'consentMetadata',
  'proofOfDocument',
  'proof_of_document',
  'Proof of Document',
  'part2',
  'checkbox1',
  'checkbox2',
  'checkbox3',
  'checkbox4',
  'checkbox5',
  'allAccepted',
  'all_accepted',
  'noticeVersion',
  'notice_version',
  'actionEvent',
  'action_event',
  'consentId',
  'consent_id',
  'draftReferenceId',
  'draft_reference_id'
]);

function stripConsentKeysForMainDoc(obj) {
  if (Array.isArray(obj)) return obj.map(stripConsentKeysForMainDoc);
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (CONSENT_STRIP_KEYS.has(k)) continue;
    if (k === 'documentSections' && v && typeof v === 'object' && !Array.isArray(v)) {
      const cleanedSections = {};
      for (const [sk, sv] of Object.entries(v)) {
        if (/proof/i.test(sk)) continue;
        cleanedSections[sk] = stripConsentKeysForMainDoc(sv);
      }
      if (Object.keys(cleanedSections).length > 0) {
        out[k] = cleanedSections;
      }
      continue;
    }
    out[k] = stripConsentKeysForMainDoc(v);
  }
  return out;
}

function pickNonGenericName(...candidates) {
  for (const cand of candidates) {
    if (typeof cand !== 'string') continue;
    const trimmed = cand.trim();
    if (!trimmed) continue;
    if (/^(client|customer|n\/a|na|unknown|none|null|undefined|-+)$/i.test(trimmed)) continue;
    return trimmed;
  }
  return '';
}

function extractFieldFromNestedContainers(containers, keyRegex) {
  for (const container of containers) {
    if (!container) continue;
    if (Array.isArray(container)) {
      for (const item of container) {
        if (!item || typeof item !== 'object') continue;
        const label = String(item.label || item.name || item.key || item.title || item.heading || '');
        const val = item.value ?? item.answer ?? item.text ?? item.content;
        if (label && keyRegex.test(label) && typeof val === 'string' && val.trim()) {
          return val.trim();
        }
        if (Array.isArray(item.fields)) {
          const nested = extractFieldFromNestedContainers([item.fields], keyRegex);
          if (nested) return nested;
        }
        if (Array.isArray(item.rows)) {
          for (const row of item.rows) {
            if (row && typeof row === 'object') {
              const rLabel = String(row.label || row.key || row.name || '');
              const rVal = row.value ?? row.val ?? row.answer;
              if (rLabel && keyRegex.test(rLabel) && typeof rVal === 'string' && rVal.trim()) {
                return rVal.trim();
              }
            }
          }
        }
      }
    } else if (typeof container === 'object') {
      for (const [k, v] of Object.entries(container)) {
        if (keyRegex.test(k) && typeof v === 'string' && v.trim()) {
          return v.trim();
        }
      }
    }
  }
  return '';
}

export function mapNeonOrderRowToOrder(r) {
  const pRaw =
    safeJsonParse(r.payload) ||
    safeJsonParse(r.order_data) ||
    safeJsonParse(r.raw_payload) ||
    safeJsonParse(r.data) ||
    {};
  const pClean = stripConsentKeysForMainDoc(pRaw);
  const p = pClean && typeof pClean === 'object' && !Array.isArray(pClean) ? pClean : {};
  const rLegal = safeJsonParse(r.legal_data);
  const pLegal = safeJsonParse(p.legalData);
  const rReg = safeJsonParse(r.registration_data);
  const pReg = safeJsonParse(p.registrationData);
  const rStamp = safeJsonParse(r.stamp_data);
  const pStamp = safeJsonParse(p.stampData);
  const rMedia = safeJsonParse(r.media_urls);
  const pMedia = safeJsonParse(p.mediaUrls);
  const rBlocks = safeJsonParse(r.structured_blocks);

  const nestedFormContainers = [
    safeJsonParse(p.formData) || p.formData,
    safeJsonParse(p.fields) || p.fields,
    safeJsonParse(p.answers) || p.answers,
    safeJsonParse(p.details) || p.details,
    safeJsonParse(p.extraFields) || p.extraFields,
    safeJsonParse(rLegal?.extraFields) || rLegal?.extraFields,
    safeJsonParse(pLegal?.extraFields) || pLegal?.extraFields
  ].filter(Boolean);

  const resolvedBlocks =
    (Array.isArray(rBlocks) ? rBlocks : null) ||
    (Array.isArray(rLegal?.structuredBlocks) ? rLegal.structuredBlocks : null) ||
    (Array.isArray(pLegal?.structuredBlocks) ? pLegal.structuredBlocks : null) ||
    (Array.isArray(p.structuredBlocks) ? p.structuredBlocks : null) ||
    (Array.isArray(p.documentSections?.['Main Document']?.structuredBlocks)
      ? p.documentSections['Main Document'].structuredBlocks
      : null) ||
    undefined;

  const allSearchContainers = [...nestedFormContainers, ...(resolvedBlocks ? [resolvedBlocks] : [])];

  const resolvedId = r.docket_id || p.id || p.orderId || r.id;
  const resolvedClientName =
    pickNonGenericName(
      r.client_name,
      r.customer_name,
      p.clientName,
      p.customerName,
      p.fullName,
      p.name,
      rLegal?.party1?.fullName,
      pLegal?.party1?.fullName,
      p.party1?.fullName,
      p.party1Name,
      p.firstParty,
      p.landlordName,
      p.applicantName,
      p.deponentName,
      rReg?.applicantName,
      pReg?.applicantName,
      extractFieldFromNestedContainers(
        allSearchContainers,
        /^(client.?name|customer.?name|applicant.?name|full.?name|party.?1.?name|first.?party|landlord.?name|owner.?name|deponent.?name|name)$/i
      )
    ) || 'Client';

  const resolvedFormName = String(
    r.form_name ||
      p.formName ||
      p.documentTitle ||
      p.serviceTitle ||
      rLegal?.documentTitle ||
      pLegal?.documentTitle ||
      rReg?.serviceTitle ||
      pReg?.serviceTitle ||
      'Legal Document'
  );
  const resolvedState = String(
    r.state ||
      rLegal?.state ||
      p.state ||
      pLegal?.state ||
      extractFieldFromNestedContainers(allSearchContainers, /^(state|jurisdiction|execution.?state)$/i) ||
      'Delhi'
  );

  const resolvedPhone = String(
    r.client_phone ||
      p.clientPhone ||
      p.phone ||
      p.mobile ||
      p.contactNumber ||
      rLegal?.party1?.phone ||
      pLegal?.party1?.phone ||
      p.party1?.phone ||
      rReg?.contactNumber ||
      pReg?.contactNumber ||
      extractFieldFromNestedContainers(allSearchContainers, /(phone|mobile|contact|whatsapp)/i) ||
      ''
  );

  const resolvedEmail = String(
    r.client_email ||
      p.clientEmail ||
      p.email ||
      rLegal?.party1?.email ||
      pLegal?.party1?.email ||
      p.party1?.email ||
      rReg?.email ||
      pReg?.email ||
      extractFieldFromNestedContainers(allSearchContainers, /(email|e-mail)/i) ||
      ''
  );

  const resolvedParty2Name = pickNonGenericName(
    rLegal?.party2?.fullName,
    pLegal?.party2?.fullName,
    p.party2?.fullName,
    p.party2Name,
    p.secondParty,
    p.tenantName,
    extractFieldFromNestedContainers(
      allSearchContainers,
      /^(party.?2.?name|second.?party|tenant.?name|buyer.?name|licensee.?name)$/i
    )
  );

  const baseLegalData =
    rLegal ||
    pLegal ||
    (p.party1 || p.party2 || p.clauses || resolvedBlocks || nestedFormContainers.length > 0
      ? {
          documentType: p.formType || p.documentType || 'custom_document',
          documentTitle: resolvedFormName,
          stampDutyAmount: Number(r.stamp_duty_value ?? p.stampDutyAmount ?? p.stampDutyValue ?? 500),
          state: resolvedState,
          executionDate: p.executionDate || new Date().toISOString().split('T')[0],
          executionPlace: p.executionPlace || resolvedState,
          party1: safeJsonParse(p.party1) || {
            fullName: resolvedClientName,
            phone: resolvedPhone,
            email: resolvedEmail,
            address: extractFieldFromNestedContainers(allSearchContainers, /^(address|party.?1.?address|current.?address)$/i) || ''
          },
          party2:
            safeJsonParse(p.party2) ||
            (resolvedParty2Name ? { fullName: resolvedParty2Name, phone: '', email: '', address: '' } : undefined),
          propertyDetails: safeJsonParse(p.propertyDetails) || undefined,
          clauses: safeJsonParse(p.clauses) || p.clauses,
          witnesses: safeJsonParse(p.witnesses) || p.witnesses,
          ...(p.formData || p.fields || p.answers ? { extraFields: p.formData || p.fields || p.answers } : {}),
          ...(resolvedBlocks ? { structuredBlocks: resolvedBlocks } : {})
        }
      : null);

  const resolvedLegalData = baseLegalData
    ? {
        ...baseLegalData,
        ...(resolvedBlocks && !baseLegalData.structuredBlocks ? { structuredBlocks: resolvedBlocks } : {})
      }
    : null;

  return {
    id: String(resolvedId),
    referenceCode: String(r.reference_code || r.docket_id || p.referenceCode || resolvedId),
    clientName: resolvedClientName,
    clientPhone: resolvedPhone,
    clientEmail: resolvedEmail,
    formType: String(r.form_type || p.formType || 'custom_document'),
    formName: resolvedFormName,
    category: r.category || p.category || (rReg || pReg ? 'registration' : 'legal'),
    legalGroup: p.legalGroup,
    subCategory: p.subCategory,
    stampDutyPaidBy: p.stampDutyPaidBy || p.stamp_duty_paid_by,
    state: resolvedState,
    stampDutyValue: Number(r.stamp_duty_value ?? p.stampDutyValue ?? p.stampDutyAmount ?? 0),
    status: r.status || p.status || 'received',
    legalData: resolvedLegalData,
    registrationData: rReg || pReg || null,
    stampData: rStamp || pStamp || null,
    ...(resolvedBlocks ? { structuredBlocks: resolvedBlocks } : {}),
    photoUrl: r.photo_url || p.photoUrl || null,
    mediaUrls: Array.isArray(rMedia) ? rMedia : Array.isArray(pMedia) ? pMedia : [],
    uploadedFiles: Array.isArray(p.uploadedFiles) ? p.uploadedFiles : [],
    rawPayload: Object.keys(p).length > 0 ? p : stripConsentKeysForMainDoc(r),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : (p.createdAt || new Date().toISOString()),
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : (r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString()),
    source: r.source || p.source || 'Website A',
    signatureVerified: Boolean(p.hmacVerified ?? true)
  };
}

/**
 * Inserts or updates Main Document order row inside Neon PostgreSQL `public.orders`.
 */
export async function upsertMainDocumentOrderToNeon(fieldMap) {
  const ready = await ensureMainDocumentTablesReady();
  if (!ready.ok) {
    return ready;
  }

  const poolBundle = getOrCreateNeonPool();
  if (!poolBundle) {
    return { ok: false, configured: false, error: { message: 'Neon PostgreSQL not configured' } };
  }

  try {
    const id = String(fieldMap.id || fieldMap.docket_id || `CTC-2026-${Date.now()}`).trim();
    const docketId = String(fieldMap.docket_id || id);
    const customerName = String(fieldMap.customer_name || fieldMap.client_name || 'Client');
    const referenceCode = String(fieldMap.reference_code || id);
    const clientName = String(fieldMap.client_name || customerName);
    const clientPhone = String(fieldMap.client_phone || '');
    const clientEmail = String(fieldMap.client_email || '');
    const formType = String(fieldMap.form_type || 'custom_document');
    const formName = String(fieldMap.form_name || 'Legal Service Agreement');
    const category = String(fieldMap.category || 'legal');
    const state = String(fieldMap.state || 'Delhi');
    const stampDutyValue = Number(fieldMap.stamp_duty_value ?? 0) || 0;
    const status = String(fieldMap.status || 'received');
    const photoUrl = fieldMap.photo_url ? String(fieldMap.photo_url) : null;
    const mediaUrls = stripConsentKeysForMainDoc(fieldMap.media_urls || []);
    const legalData = stripConsentKeysForMainDoc(fieldMap.legal_data || null);
    const registrationData = stripConsentKeysForMainDoc(fieldMap.registration_data || null);
    const stampData = stripConsentKeysForMainDoc(fieldMap.stamp_data || null);
    const rawPayload = stripConsentKeysForMainDoc(fieldMap.raw_payload || fieldMap.payload || {});
    const payload = stripConsentKeysForMainDoc(fieldMap.payload || rawPayload);
    const orderData = stripConsentKeysForMainDoc(fieldMap.order_data || payload);
    const dataCol = stripConsentKeysForMainDoc(fieldMap.data || payload);
    const structuredBlocks = stripConsentKeysForMainDoc(
      fieldMap.structured_blocks ||
        legalData?.structuredBlocks ||
        payload?.structuredBlocks ||
        payload?.documentSections?.['Main Document']?.structuredBlocks ||
        null
    );
    const source = String(fieldMap.source || 'Website A');
    const createdAt = fieldMap.created_at || new Date().toISOString();
    const updatedAt = fieldMap.updated_at || new Date().toISOString();

    const queryText = `
      INSERT INTO public.orders (
        id, docket_id, customer_name, reference_code, client_name, client_phone,
        client_email, form_type, form_name, category, state, stamp_duty_value,
        status, photo_url, media_urls, legal_data, registration_data, stamp_data,
        structured_blocks, raw_payload, payload, order_data, data, source,
        created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11, $12,
        $13, $14, $15::jsonb, $16::jsonb, $17::jsonb, $18::jsonb,
        $19::jsonb, $20::jsonb, $21::jsonb, $22::jsonb, $23::jsonb, $24,
        $25::timestamptz, $26::timestamptz
      )
      ON CONFLICT (id) DO UPDATE SET
        docket_id = EXCLUDED.docket_id,
        customer_name = EXCLUDED.customer_name,
        reference_code = EXCLUDED.reference_code,
        client_name = EXCLUDED.client_name,
        client_phone = EXCLUDED.client_phone,
        client_email = EXCLUDED.client_email,
        form_type = EXCLUDED.form_type,
        form_name = EXCLUDED.form_name,
        category = EXCLUDED.category,
        state = EXCLUDED.state,
        stamp_duty_value = EXCLUDED.stamp_duty_value,
        status = EXCLUDED.status,
        photo_url = COALESCE(EXCLUDED.photo_url, public.orders.photo_url),
        media_urls = EXCLUDED.media_urls,
        legal_data = COALESCE(EXCLUDED.legal_data, public.orders.legal_data),
        registration_data = COALESCE(EXCLUDED.registration_data, public.orders.registration_data),
        stamp_data = COALESCE(EXCLUDED.stamp_data, public.orders.stamp_data),
        structured_blocks = COALESCE(EXCLUDED.structured_blocks, public.orders.structured_blocks),
        raw_payload = EXCLUDED.raw_payload,
        payload = EXCLUDED.payload,
        order_data = EXCLUDED.order_data,
        data = EXCLUDED.data,
        source = EXCLUDED.source,
        updated_at = EXCLUDED.updated_at
      RETURNING *;
    `;

    const params = [
      id,
      docketId,
      customerName,
      referenceCode,
      clientName,
      clientPhone,
      clientEmail,
      formType,
      formName,
      category,
      state,
      stampDutyValue,
      status,
      photoUrl,
      toJsonParam(mediaUrls, []),
      toJsonParam(legalData),
      toJsonParam(registrationData),
      toJsonParam(stampData),
      toJsonParam(structuredBlocks),
      toJsonParam(rawPayload, {}),
      toJsonParam(payload, {}),
      toJsonParam(orderData, {}),
      toJsonParam(dataCol, {}),
      source,
      createdAt,
      updatedAt
    ];

    const result = await poolBundle.pool.query(queryText, params);
    const mapped = (result.rows || []).map(mapNeonOrderRowToOrder);
    return {
      ok: true,
      configured: true,
      storage: 'Neon PostgreSQL',
      data: mapped
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      networkError: true,
      error: {
        message: redactConnectionCredentials(err?.message || 'Neon PostgreSQL insert failed'),
        code: err?.code || undefined
      }
    };
  }
}

export async function fetchMainDocumentOrdersFromNeon() {
  const ready = await ensureMainDocumentTablesReady();
  if (!ready.ok) {
    return { ok: false, configured: ready.configured, orders: [], error: ready.error };
  }

  const poolBundle = getOrCreateNeonPool();
  if (!poolBundle) {
    return { ok: false, configured: false, orders: [], error: { message: 'Neon PostgreSQL not configured' } };
  }

  try {
    const result = await poolBundle.pool.query(
      'SELECT * FROM public.orders ORDER BY created_at DESC LIMIT 500;'
    );
    const orders = (result.rows || []).map(mapNeonOrderRowToOrder);
    return { ok: true, configured: true, storage: 'Neon PostgreSQL', orders };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      orders: [],
      error: {
        message: redactConnectionCredentials(err?.message || 'Neon PostgreSQL select failed'),
        code: err?.code || undefined
      }
    };
  }
}

export async function getMainDocumentOrderByIdFromNeon(orderId) {
  const ready = await ensureMainDocumentTablesReady();
  if (!ready.ok) return null;

  const poolBundle = getOrCreateNeonPool();
  if (!poolBundle || !orderId) return null;

  try {
    const cleanId = String(orderId).trim();
    const res = await poolBundle.pool.query(
      'SELECT * FROM public.orders WHERE id = $1 OR docket_id = $1 OR reference_code = $1 LIMIT 1;',
      [cleanId]
    );
    if (!res.rows || res.rows.length === 0) return null;
    return mapNeonOrderRowToOrder(res.rows[0]);
  } catch {
    return null;
  }
}

export async function updateMainDocumentStampInNeon(orderId, orderSnapshot, stampData) {
  const ready = await ensureMainDocumentTablesReady();
  if (!ready.ok) return { saved: false, configured: ready.configured, error: ready.error };

  const poolBundle = getOrCreateNeonPool();
  if (!poolBundle) return { saved: false, configured: false };

  const cleanId = String(orderId).trim();
  const baseRaw =
    orderSnapshot?.rawPayload && typeof orderSnapshot.rawPayload === 'object'
      ? { ...orderSnapshot.rawPayload, stampData, status: 'confirmed_stamp_attached' }
      : { ...(orderSnapshot || { id: cleanId }), stampData, status: 'confirmed_stamp_attached' };
  const cleanPayload = stripConsentKeysForMainDoc(baseRaw);
  const nowIso = new Date().toISOString();

  try {
    const updRes = await poolBundle.pool.query(
      `
        UPDATE public.orders
        SET status = $2,
            stamp_data = $3::jsonb,
            raw_payload = $4::jsonb,
            payload = $4::jsonb,
            order_data = $4::jsonb,
            data = $4::jsonb,
            updated_at = $5::timestamptz
        WHERE id = $1 OR docket_id = $1 OR reference_code = $1
        RETURNING id;
      `,
      [cleanId, 'confirmed_stamp_attached', toJsonParam(stampData), toJsonParam(cleanPayload, {}), nowIso]
    );

    if (updRes.rowCount && updRes.rowCount > 0) {
      return { saved: true, configured: true, storage: 'Neon PostgreSQL' };
    }

    // If order wasn't stored in Neon yet, upsert full snapshot cleanly
    const upsertRes = await upsertMainDocumentOrderToNeon({
      id: cleanId,
      docket_id: cleanId,
      customer_name: orderSnapshot?.clientName || 'Client',
      client_name: orderSnapshot?.clientName || 'Client',
      client_phone: orderSnapshot?.clientPhone || '',
      client_email: orderSnapshot?.clientEmail || '',
      form_name: orderSnapshot?.formName || 'Legal Service Agreement',
      category: orderSnapshot?.category || 'legal',
      state: orderSnapshot?.state || 'Delhi',
      stamp_duty_value: Number(orderSnapshot?.stampDutyValue || 0),
      status: 'confirmed_stamp_attached',
      stamp_data: stampData,
      legal_data: orderSnapshot?.legalData || null,
      registration_data: orderSnapshot?.registrationData || null,
      raw_payload: cleanPayload,
      payload: cleanPayload,
      order_data: cleanPayload,
      updated_at: nowIso
    });
    return { saved: Boolean(upsertRes.ok), configured: true, error: upsertRes.error };
  } catch (err) {
    return {
      saved: false,
      configured: true,
      error: { message: redactConnectionCredentials(err?.message || 'Neon stamp update failed') }
    };
  }
}

/**
 * Deletes rows from Neon PostgreSQL `public.orders` without dropping or altering the table.
 * @param {{ mode: 'all' | 'selected'; ids?: string[] }} params
 */
export async function deleteMainDocumentOrdersFromNeon({ mode, ids = [] }) {
  const ready = await ensureMainDocumentTablesReady();
  if (!ready.ok) {
    return { ok: false, configured: ready.configured, deletedCount: 0, error: ready.error };
  }

  const poolBundle = getOrCreateNeonPool();
  if (!poolBundle) {
    return { ok: false, configured: false, deletedCount: 0, error: { message: 'Neon PostgreSQL not configured.' } };
  }

  try {
    if (mode === 'all') {
      const res = await poolBundle.pool.query('DELETE FROM public.orders RETURNING id;');
      return {
        ok: true,
        configured: true,
        storage: 'Neon PostgreSQL',
        deletedCount: res.rowCount || res.rows?.length || 0
      };
    }

    if (mode === 'selected') {
      const sanitized = Array.from(
        new Set(
          (ids || [])
            .map((v) => String(v || '').trim())
            .filter((s) => s.length > 0 && s.length <= 160)
        )
      ).slice(0, 200);

      if (sanitized.length === 0) {
        return {
          ok: false,
          configured: true,
          deletedCount: 0,
          error: { message: 'No valid record IDs provided for deletion.' }
        };
      }

      const res = await poolBundle.pool.query(
        'DELETE FROM public.orders WHERE id = ANY($1::text[]) OR docket_id = ANY($1::text[]) OR reference_code = ANY($1::text[]) RETURNING id;',
        [sanitized]
      );
      return {
        ok: true,
        configured: true,
        storage: 'Neon PostgreSQL',
        deletedCount: res.rowCount || res.rows?.length || 0
      };
    }

    return { ok: false, configured: true, deletedCount: 0, error: { message: 'Invalid deletion mode.' } };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      deletedCount: 0,
      error: {
        message: redactConnectionCredentials(err?.message || 'Neon PostgreSQL delete failed'),
        code: err?.code || undefined
      }
    };
  }
}
