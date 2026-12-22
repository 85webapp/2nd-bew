/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Neon PostgreSQL Backend Storage for Main Document Orders
 * File: api/_neonMainDoc.js (underscore prefix keeps this helper private on Vercel)
 *
 * - Reads Main Document Neon PostgreSQL connection string strictly from server-side process.env
 *   (DATABASE_URL / NEON_DATABASE_URL / NEON_POSTGRES_URL / MAIN_DOCUMENT_DATABASE_URL / POSTGRES_URL / ...).
 * - Supports multi-candidate failover if the primary env host fails DNS/connection/auth.
 * - Never hardcodes any database URL, host, user, or password.
 * - Never exposes connection strings or credentials in logs or API responses.
 * - Automatically executes CREATE TABLE IF NOT EXISTS (and safe column migrations/indexes)
 *   AND adapts seamlessly to pre-existing `public.orders` schemas (UUID/INT IDs, missing unique indexes, extra NOT NULL cols).
 * - Strictly separates Main Document data from Proof of Document (Proof stays on PROOF_DATABASE_URL).
 */

import crypto from 'crypto';
import pg from 'pg';
import { classifyOrderCategoryAndSubCategory, classifySubmissionKind } from './_orderClassification.js';

const { Pool } = pg;

const POOL_CACHE = new Map();
const SCHEMA_READY_PROMISES = new Map();
let LAST_WORKING_POOL_KEY = null;

function stripWrappingQuotes(val) {
  let clean = String(val || '').trim();
  if (!clean) return '';

  // Handle pasted env assignments like DATABASE_URL="postgresql://..."
  const assignMatch = clean.match(/^[A-Z0-9_]+\s*=\s*(.+)$/i);
  if (assignMatch && !/^postgres(?:ql)?:\/\//i.test(clean)) {
    clean = assignMatch[1].trim();
  }

  // Handle pasted Neon CLI strings like `psql 'postgresql://...'`
  const psqlMatch = clean.match(/^psql\s+(['"]?)(postgres(?:ql)?:\/\/.+?)\1\s*$/i);
  if (psqlMatch) {
    clean = psqlMatch[2].trim();
  }

  if (
    (clean.startsWith('"') && clean.endsWith('"')) ||
    (clean.startsWith("'") && clean.endsWith("'"))
  ) {
    clean = clean.slice(1, -1).trim();
  }

  // Extract first postgres(ql):// URL if extra trailing flags were included
  const urlMatch = clean.match(/postgres(?:ql)?:\/\/[^\s'"]+/i);
  if (urlMatch) {
    clean = urlMatch[0].trim();
  }

  return clean;
}

function redactConnectionCredentials(text) {
  return String(text || '').replace(
    /(postgres(?:ql)?:\/\/)([^:@/\s]+)(?::([^@/\s]*))?@/gi,
    '$1***:***@'
  );
}

function isRetiredHost(hostname) {
  return /^bqmkzqpreijgorruudpk\./i.test(String(hostname || ''));
}

export function resolveAllNeonConnectionConfigs() {
  const candidates = [
    ['DATABASE_URL', process.env.DATABASE_URL],
    ['NEON_DATABASE_URL', process.env.NEON_DATABASE_URL],
    ['NEON_POSTGRES_URL', process.env.NEON_POSTGRES_URL],
    ['MAIN_DOCUMENT_DATABASE_URL', process.env.MAIN_DOCUMENT_DATABASE_URL],
    ['MAIN_DATABASE_URL', process.env.MAIN_DATABASE_URL],
    ['MAIN_DB_URL', process.env.MAIN_DB_URL],
    ['MAIN_NEON_DATABASE_URL', process.env.MAIN_NEON_DATABASE_URL],
    ['FIRST_DATABASE_URL', process.env.FIRST_DATABASE_URL],
    ['ORDERS_DATABASE_URL', process.env.ORDERS_DATABASE_URL],
    ['NEON_DB_URL', process.env.NEON_DB_URL],
    ['NEON_URL', process.env.NEON_URL],
    ['POSTGRES_URL', process.env.POSTGRES_URL],
    ['POSTGRES_PRISMA_URL', process.env.POSTGRES_PRISMA_URL],
    ['POSTGRES_URL_NON_POOLING', process.env.POSTGRES_URL_NON_POOLING],
    ['PG_CONNECTION_STRING', process.env.PG_CONNECTION_STRING],
    ['POSTGRESQL_URL', process.env.POSTGRESQL_URL]
  ];

  const resolved = [];
  const seenUrls = new Set();

  for (const [envName, rawVal] of candidates) {
    if (/proof|consent|second/i.test(envName)) continue;
    const clean = stripWrappingQuotes(rawVal);
    if (!clean || seenUrls.has(clean)) continue;

    try {
      const parsed = new URL(clean);
      if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
        continue;
      }
      if (isRetiredHost(parsed.hostname)) {
        continue;
      }
      seenUrls.add(clean);
      resolved.push({
        connectionString: clean,
        envName,
        hostname: parsed.hostname
      });
    } catch {
      // Ignore malformed env values
    }
  }

  return resolved;
}

export function resolveNeonConnectionConfig() {
  const all = resolveAllNeonConnectionConfigs();
  if (all.length === 0) return null;
  if (LAST_WORKING_POOL_KEY) {
    const preferred = all.find((c) => getPoolKey(c.connectionString) === LAST_WORKING_POOL_KEY);
    if (preferred) return preferred;
  }
  return all[0];
}

export function isNeonMainDocConfigured() {
  return resolveAllNeonConnectionConfigs().length > 0;
}

function getPoolKey(connectionString) {
  return crypto.createHash('sha256').update(connectionString, 'utf8').digest('hex').slice(0, 16);
}

function getOrCreatePoolForConfig(cfg) {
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

  try {
    const pool = new Pool({
      connectionString: cfg.connectionString,
      ssl: isLocalHost ? false : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      query_timeout: 12000,
      statement_timeout: 12000
    });

    pool.on('error', (err) => {
      console.warn('[Neon PostgreSQL] Idle client warning:', redactConnectionCredentials(err?.message || 'Pool error'));
    });

    POOL_CACHE.set(key, pool);
    return { pool, key, cfg };
  } catch (err) {
    console.warn(
      `[Neon PostgreSQL] Pool creation failed (${cfg.envName}):`,
      redactConnectionCredentials(err?.message || 'Pool init error')
    );
    return null;
  }
}

function isRetriableConnectionError(err) {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  if (
    ['ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'EHOSTUNREACH', 'EAI_AGAIN', 'ECONNRESET', '57P01', '57P03', '28P01', '28000', '3D000'].includes(code)
  ) {
    return true;
  }
  return (
    msg.includes('timeout') ||
    msg.includes('enotfound') ||
    msg.includes('econnrefused') ||
    msg.includes('connection terminated') ||
    msg.includes('password authentication failed') ||
    msg.includes('does not exist')
  );
}

const DESIRED_ORDER_COLUMNS = [
  ['id', 'TEXT PRIMARY KEY'],
  ['docket_id', 'TEXT'],
  ['customer_name', 'TEXT'],
  ['reference_code', 'TEXT'],
  ['client_name', 'TEXT'],
  ['client_phone', 'TEXT'],
  ['client_email', 'TEXT'],
  ['form_type', 'TEXT'],
  ['form_name', 'TEXT'],
  ['category', 'TEXT'],
  ['state', 'TEXT'],
  ['stamp_duty_value', 'NUMERIC DEFAULT 0'],
  ['status', "TEXT DEFAULT 'received'"],
  ['photo_url', 'TEXT'],
  ['media_urls', "JSONB DEFAULT '[]'::jsonb"],
  ['legal_data', 'JSONB'],
  ['registration_data', 'JSONB'],
  ['stamp_data', 'JSONB'],
  ['structured_blocks', 'JSONB'],
  ['data_hash', 'TEXT'],
  ['format_status', 'TEXT'],
  ['format_error', 'TEXT'],
  ['format_attempts', 'INTEGER DEFAULT 0'],
  ['format_next_retry_at', 'TIMESTAMPTZ'],
  ['formatted_doc', 'JSONB'],
  ['canonical_attachments', 'JSONB'],
  ['canonical_esign', 'JSONB'],
  ['raw_payload', 'JSONB'],
  ['payload', 'JSONB'],
  ['order_data', 'JSONB'],
  ['data', 'JSONB'],
  ['source', "TEXT DEFAULT 'Website A'"],
  ['created_at', 'TIMESTAMPTZ DEFAULT NOW()'],
  ['updated_at', 'TIMESTAMPTZ DEFAULT NOW()']
];

const SAFE_IDENTIFIER_RE = /^[a-z_][a-z0-9_]*$/i;

async function inspectOrdersTableSchema(pool) {
  const colRes = await pool.query(`
    SELECT column_name, data_type, udt_name, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders'
    ORDER BY ordinal_position;
  `);

  const columnsMap = new Map();
  for (const row of colRes.rows || []) {
    if (row.column_name && SAFE_IDENTIFIER_RE.test(row.column_name)) {
      columnsMap.set(row.column_name, {
        columnName: row.column_name,
        dataType: String(row.data_type || '').toLowerCase(),
        udtName: String(row.udt_name || '').toLowerCase(),
        isNullable: String(row.is_nullable || 'YES').toUpperCase() === 'YES',
        hasDefault: row.column_default !== null && row.column_default !== undefined
      });
    }
  }

  const idxRes = await pool.query(`
    SELECT a.attname AS col_name
    FROM pg_index i
    JOIN pg_class c ON c.oid = i.indrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = i.indkey[0]
    WHERE n.nspname = 'public'
      AND c.relname = 'orders'
      AND (i.indisprimary OR i.indisunique)
      AND i.indnatts = 1;
  `);

  const uniqueCols = new Set();
  for (const row of idxRes.rows || []) {
    if (row.col_name) uniqueCols.add(String(row.col_name));
  }

  return { columnsMap, uniqueCols };
}

async function ensureMainDocumentSchemaForBundle(poolBundle) {
  const { pool, key, cfg } = poolBundle;
  if (SCHEMA_READY_PROMISES.has(key)) {
    const cached = await SCHEMA_READY_PROMISES.get(key);
    if (cached?.ok) return cached;
    SCHEMA_READY_PROMISES.delete(key);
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

      let schemaInfo = await inspectOrdersTableSchema(pool);

      const missingAlters = [];
      for (const [colName, colDef] of DESIRED_ORDER_COLUMNS) {
        if (!schemaInfo.columnsMap.has(colName)) {
          const safeDef = colName === 'id' ? 'TEXT' : colDef;
          missingAlters.push(`ADD COLUMN IF NOT EXISTS ${colName} ${safeDef}`);
        }
      }

      if (missingAlters.length > 0) {
        try {
          await pool.query(`ALTER TABLE public.orders ${missingAlters.join(', ')};`);
        } catch {
          // Run individually so one column quirk never blocks other columns
          for (const clause of missingAlters) {
            try {
              await pool.query(`ALTER TABLE public.orders ${clause};`);
            } catch {}
          }
        }
        schemaInfo = await inspectOrdersTableSchema(pool);
      }

      const idCol = schemaInfo.columnsMap.get('id');
      const idIsText = idCol && (idCol.dataType === 'text' || idCol.dataType.includes('char'));
      if (idIsText && !schemaInfo.uniqueCols.has('id')) {
        try {
          await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_id_unique ON public.orders (id);`);
          schemaInfo.uniqueCols.add('id');
        } catch {
          // If pre-existing duplicates prevent unique index, upsert falls back to SELECT -> UPDATE / INSERT
        }
      }

      if (schemaInfo.columnsMap.has('created_at')) {
        try {
          await pool.query(`CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);`);
        } catch {}
      }
      if (schemaInfo.columnsMap.has('docket_id')) {
        try {
          await pool.query(`CREATE INDEX IF NOT EXISTS idx_orders_docket_id ON public.orders (docket_id);`);
        } catch {}
      }

      LAST_WORKING_POOL_KEY = key;
      return { ok: true, configured: true, envName: cfg.envName, poolBundle, schemaInfo };
    } catch (err) {
      SCHEMA_READY_PROMISES.delete(key);
      return {
        ok: false,
        configured: true,
        networkError: isRetriableConnectionError(err),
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

/**
 * Automatically creates/verifies `public.orders` across candidate Neon env configs.
 */
export async function ensureMainDocumentTablesReady() {
  const configs = resolveAllNeonConnectionConfigs();
  if (configs.length === 0) {
    return { ok: false, configured: false, error: { message: 'Neon DATABASE_URL is not configured.' } };
  }

  // Try last working config first
  const ordered = [...configs];
  if (LAST_WORKING_POOL_KEY) {
    ordered.sort((a, b) => {
      const ka = getPoolKey(a.connectionString) === LAST_WORKING_POOL_KEY ? 0 : 1;
      const kb = getPoolKey(b.connectionString) === LAST_WORKING_POOL_KEY ? 0 : 1;
      return ka - kb;
    });
  }

  let lastFailure = null;
  for (const cfg of ordered) {
    const bundle = getOrCreatePoolForConfig(cfg);
    if (!bundle) {
      lastFailure = {
        ok: false,
        configured: true,
        networkError: true,
        error: { message: `Unable to initialize PostgreSQL pool from ${cfg.envName}.` }
      };
      continue;
    }

    const res = await ensureMainDocumentSchemaForBundle(bundle);
    if (res.ok) {
      return res;
    }
    lastFailure = res;
    if (!res.networkError) {
      return res;
    }
    console.warn(`[Neon PostgreSQL] Candidate ${cfg.envName} failed (${res.error?.message}); checking next candidate if any.`);
  }

  return lastFailure || {
    ok: false,
    configured: true,
    networkError: true,
    error: { message: 'Unable to connect to Neon PostgreSQL.' }
  };
}

export function resetNeonMainDocCachesForTest() {
  POOL_CACHE.clear();
  SCHEMA_READY_PROMISES.clear();
  LAST_WORKING_POOL_KEY = null;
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

function safeToIso(val, fallback) {
  if (val) {
    try {
      const d = val instanceof Date ? val : new Date(val);
      if (!Number.isNaN(d.getTime())) {
        return d.toISOString();
      }
    } catch {}
  }
  if (fallback) {
    try {
      const d2 = fallback instanceof Date ? fallback : new Date(fallback);
      if (!Number.isNaN(d2.getTime())) {
        return d2.toISOString();
      }
    } catch {}
  }
  return new Date().toISOString();
}

const CONSENT_STRIP_KEYS = new Set(
  [
    'consentproof',
    'consent_proof',
    'proofdata',
    'proof_data',
    'consentcheckboxes',
    'consent_checkboxes',
    'consentdata',
    'consent_data',
    'consentlog',
    'consent_log',
    'consentmetadata',
    'proofofdocument',
    'proof_of_document',
    'proofsummary',
    'proof_summary',
    'part2',
    'allaccepted',
    'all_accepted',
    'noticeversion',
    'notice_version',
    'actionevent',
    'action_event',
    'consentid',
    'consent_id',
    'draftreferenceid',
    'draft_reference_id'
  ].map((k) => k.replace(/[^a-z0-9]/gi, '').toLowerCase())
);

const ROOT_CONSENT_CHECKBOX_KEYS = new Set(['checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5']);

function normMainKey(k) {
  return String(k || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
}

const ENCRYPTED_GARBAGE_KEY_RE = /^(encrypted_?payload|encrypted_?data|cipher_?text|cipher|enc_?key|raw_?input|hmac_?signature|signature)$/i;

function isEncryptedCipherStr(val) {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  if (!s) return false;
  if (/^U2FsdGVk[A-Za-z0-9+/=_-]{12,}$/.test(s)) return true;
  if (/^[0-9a-fA-F]{24,}:[0-9a-fA-F]{16,}(:[0-9a-fA-F]{16,})?$/.test(s)) return true;
  if (s.startsWith('b64:') && s.length > 40) return true;
  return false;
}

function stripEncryptedGarbageForDb(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    return isEncryptedCipherStr(obj) ? undefined : obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(stripEncryptedGarbageForDb).filter((item) => item !== undefined);
  }
  if (typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (ENCRYPTED_GARBAGE_KEY_RE.test(k)) continue;
      if (typeof v === 'string' && isEncryptedCipherStr(v)) continue;
      const cleaned = stripEncryptedGarbageForDb(v);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
    return out;
  }
  return obj;
}

function stripConsentKeysForMainDoc(obj) {
  return stripEncryptedGarbageForDb(obj);
}

const RAW_PAYLOAD_INTERNAL_META_KEYS = new Set([
  'formatted_doc',
  'formattedDoc',
  'data_hash',
  'dataHash',
  'format_status',
  'formatStatus',
  'format_error',
  'formatError',
  'format_attempts',
  'formatAttempts',
  'format_next_retry_at',
  'formatNextRetryAt',
  'canonical_attachments',
  'canonicalAttachments',
  'canonical_esign',
  'canonicalEsign',
  'editHistory',
  'edit_history',
  'proofreadMeta',
  'remainingMistakes',
  'autoCorrectedItems'
]);

function stripInternalMetaFromRawPayload(obj) {
  const cleaned = stripConsentKeysForMainDoc(obj);
  if (!cleaned || typeof cleaned !== 'object' || Array.isArray(cleaned)) return cleaned;
  const out = {};
  for (const [k, v] of Object.entries(cleaned)) {
    if (RAW_PAYLOAD_INTERNAL_META_KEYS.has(k)) continue;
    out[k] = v;
  }
  return out;
}

function pickNonGenericName(...candidates) {
  for (const cand of candidates) {
    if (typeof cand !== 'string') continue;
    const trimmed = cand.trim();
    if (!trimmed) continue;
    if (/^(client|customer|n\/a|na|unknown|none|null|undefined|not provided|not filled|-+|_+)$/i.test(trimmed)) continue;
    return trimmed;
  }
  return '';
}

function isPlaceholderWitnessVal(val) {
  const s = String(val ?? '').trim();
  if (!s) return true;
  return /^(_+|-+|witness\s*\d*\s*:?\s*_+|address\s*:?\s*_+|none|no|na|n\/a|not provided|not applicable|nil|null|undefined)$/i.test(s);
}

function collectNestedScopes(root) {
  const scopes = [];
  if (!root || typeof root !== 'object') return scopes;
  const queue = [root];
  const seen = new Set();
  while (queue.length > 0 && scopes.length < 40) {
    const cur = queue.shift();
    if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
    seen.add(cur);
    if (Array.isArray(cur)) {
      for (const item of cur) {
        if (item && typeof item === 'object') {
          const t = String(item.title || item.name || item.section || '');
          if (t && /proof/i.test(t)) continue;
          if (Array.isArray(item.fields)) {
            const obj = {};
            for (const f of item.fields) {
              if (f && typeof f === 'object') {
                const fk = f.key || f.name || f.label;
                const fv = f.value ?? f.answer ?? f.text;
                if (fk && fv !== undefined && fv !== null && String(fv).trim() !== '') {
                  obj[String(fk)] = fv;
                }
              }
            }
            if (Object.keys(obj).length > 0) scopes.push(obj);
          }
          if (Array.isArray(item.rows)) {
            const obj = {};
            for (const row of item.rows) {
              if (row && typeof row === 'object') {
                const rk = row.label || row.key || row.name;
                const rv = row.value ?? row.val ?? row.answer;
                if (rk && rv !== undefined && rv !== null && String(rv).trim() !== '') {
                  obj[String(rk)] = rv;
                }
              }
            }
            if (Object.keys(obj).length > 0) scopes.push(obj);
          }
          queue.push(item);
        }
      }
      continue;
    }

    scopes.push(cur);
    for (const [k, v] of Object.entries(cur)) {
      if (!v || typeof v !== 'object') continue;
      if (/proof|availableoptions|consent/i.test(k)) continue;
      if (
        /^(blocks|sections|steps|structuredblocks|formdata|fields|answers|details|extrafields|maindocument|documentsections)$/i.test(
          k.replace(/[^a-z0-9]/gi, '')
        ) ||
        /^block\d+_/i.test(k)
      ) {
        queue.push(v);
      }
    }
  }
  return scopes;
}

function extractFieldFromNestedContainers(containers, keyRegex) {
  for (const container of containers) {
    if (!container) continue;
    if (Array.isArray(container)) {
      for (const item of container) {
        if (!item || typeof item !== 'object') continue;
        const label = String(item.label || item.name || item.key || item.title || item.heading || '');
        const val = item.value ?? item.answer ?? item.text ?? item.content;
        if (label && keyRegex.test(label) && val !== undefined && val !== null && String(val).trim()) {
          return String(val).trim();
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
              if (rLabel && keyRegex.test(rLabel) && rVal !== undefined && rVal !== null && String(rVal).trim()) {
                return String(rVal).trim();
              }
            }
          }
        }
      }
    } else if (typeof container === 'object') {
      for (const [k, v] of Object.entries(container)) {
        if (keyRegex.test(k) && (typeof v === 'string' || typeof v === 'number') && String(v).trim()) {
          return String(v).trim();
        }
      }
    }
  }
  return '';
}

export function mapNeonOrderRowToOrder(r) {
  const payloadCandidates = [
    safeJsonParse(r.payload),
    safeJsonParse(r.order_data),
    safeJsonParse(r.raw_payload),
    safeJsonParse(r.data)
  ].filter((obj) => obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).length > 0);

  const pRaw =
    payloadCandidates.find((obj) => obj.qaDocument && Array.isArray(obj.qaDocument.sections)) ||
    payloadCandidates.find((obj) => obj.originalReceivedPayload && typeof obj.originalReceivedPayload === 'object') ||
    payloadCandidates[0] ||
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

  const blocksMap =
    (p.Blocks && typeof p.Blocks === 'object' && !Array.isArray(p.Blocks) ? p.Blocks : null) ||
    (p.blocks && typeof p.blocks === 'object' && !Array.isArray(p.blocks) ? p.blocks : null) ||
    (p.documentSections?.['Main Document']?.Blocks && typeof p.documentSections['Main Document'].Blocks === 'object'
      ? p.documentSections['Main Document'].Blocks
      : null) ||
    {};
  const b1 = blocksMap.block1_document_and_stamp_setup || {};
  const b2 = blocksMap.block2_first_party_details || {};
  const b3 = blocksMap.block3_second_party_details || {};
  const b4 = blocksMap.block4_terms_authority_and_inputs || {};
  const b5 = blocksMap.block5_witness_verification_and_meta || {};

  const nestedFormContainers = [
    b2,
    b1,
    b4,
    b5,
    b3,
    ...collectNestedScopes(p),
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

  const resolvedId = r.docket_id || p.id || p.orderId || r.reference_code || r.id;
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
      b2.fullLegalName,
      b2.fullName,
      b2.name,
      b2.firstPartyName,
      b2.deponentName,
      b2.applicantName,
      p.party1Name,
      p.firstParty,
      p.landlordName,
      p.applicantName,
      p.deponentName,
      rReg?.applicantName,
      pReg?.applicantName,
      extractFieldFromNestedContainers(
        allSearchContainers,
        /^(client.?name|customer.?name|applicant.?name|full.?legal.?name|full.?name|party.?1.?name|first.?party|landlord.?name|owner.?name|deponent.?name|executant.?name|name)$/i
      )
    ) || 'Client';

  const resolvedFormName = String(
    r.form_name ||
      r.doc_type ||
      p.formName ||
      p.docType ||
      p.documentTitle ||
      p.serviceTitle ||
      p.serviceName ||
      p.documentName ||
      p.title ||
      b1.documentType ||
      b1.formName ||
      b1.serviceName ||
      rLegal?.documentTitle ||
      pLegal?.documentTitle ||
      rReg?.serviceTitle ||
      pReg?.serviceTitle ||
      'Legal Document'
  );
  const resolvedState =
    pickNonGenericName(
      r.state,
      rLegal?.state,
      p.state,
      pLegal?.state,
      b1.state,
      b1.stateOrUt,
      b1.jurisdiction,
      extractFieldFromNestedContainers(allSearchContainers, /^(state|state.?ut|state.?or.?ut|jurisdiction|execution.?state)$/i)
    ) || 'Delhi';

  const resolvedPhone =
    pickNonGenericName(
      r.client_phone,
      p.clientPhone,
      p.phone,
      p.mobile,
      p.contactNumber,
      rLegal?.party1?.phone,
      pLegal?.party1?.phone,
      p.party1?.phone,
      b2.phone,
      b2.mobile,
      b2.contactNumber,
      rReg?.contactNumber,
      pReg?.contactNumber,
      extractFieldFromNestedContainers(allSearchContainers, /(phone|mobile|contact|whatsapp)/i)
    ) || '';

  const resolvedEmail =
    pickNonGenericName(
      r.client_email,
      p.clientEmail,
      p.email,
      rLegal?.party1?.email,
      pLegal?.party1?.email,
      p.party1?.email,
      b2.email,
      b2.emailAddress,
      rReg?.email,
      pReg?.email,
      extractFieldFromNestedContainers(allSearchContainers, /(email|e-mail)/i)
    ) || '';

  const resolvedStampDutyPaidBy =
    pickNonGenericName(
      p.stampDutyPaidBy,
      p.stamp_duty_paid_by,
      b1.stampDutyPaidBy,
      b1.paidBy,
      extractFieldFromNestedContainers(allSearchContainers, /^(stamp.?duty.?paid.?by|stamp.?paid.?by|cost.?paid.?by|paid.?by)$/i)
    ) || undefined;

  const dutyCandidates = [
    r.stamp_duty_value,
    p.stampDutyValue,
    p.stampDutyAmount,
    p.stampPaperValue,
    p.stampValue,
    p.stampDuty,
    pLegal?.stampDutyAmount,
    pLegal?.stampDutyValue,
    b1.stampDutyValue,
    b1.stampDutyAmount,
    b1.stampPaperValue,
    b1.stampValue,
    b1.stampDuty,
    extractFieldFromNestedContainers(allSearchContainers, /^(stamp.?duty.?value|stamp.?duty.?amount|stamp.?paper.?value|stamp.?value|stamp.?duty)$/i)
  ];
  let parsedDuty = 0;
  for (const cand of dutyCandidates) {
    if (cand === undefined || cand === null || cand === '') continue;
    const n = Number(String(cand).replace(/[^0-9.]/g, ''));
    if (Number.isFinite(n) && n > 0) {
      parsedDuty = n;
      break;
    }
  }

  const p1Address = pickNonGenericName(
    rLegal?.party1?.address,
    pLegal?.party1?.address,
    p.party1?.address,
    b2.fullAddress,
    b2.address,
    b2.residentialAddress,
    extractFieldFromNestedContainers(allSearchContainers, /^(full.?address|address|residential.?address|party.?1.?address|current.?address)$/i)
  );
  const p1Rel = pickNonGenericName(
    rLegal?.party1?.relativeName,
    pLegal?.party1?.relativeName,
    p.party1?.relativeName,
    b2.fatherOrHusbandName,
    b2.fatherHusbandName,
    b2.fatherName,
    b2.relativeName,
    extractFieldFromNestedContainers(allSearchContainers, /^(father.?husband.?name|father.?or.?husband.?name|father.?name|husband.?name|relative.?name)$/i)
  );
  const p1Age = pickNonGenericName(
    rLegal?.party1?.age,
    pLegal?.party1?.age,
    p.party1?.age,
    b2.ageOrDob,
    b2.age,
    b2.dob,
    extractFieldFromNestedContainers(allSearchContainers, /^(age.?or.?dob|age|dob|date.?of.?birth)$/i)
  );
  const p1Pan = pickNonGenericName(
    rLegal?.party1?.pan,
    pLegal?.party1?.pan,
    p.party1?.pan,
    b2.pan,
    b2.panNumber,
    extractFieldFromNestedContainers(allSearchContainers, /^(pan|pan.?number|income.?tax.?pan)$/i)
  );
  const p1EntityType = pickNonGenericName(
    rLegal?.party1?.entityType,
    pLegal?.party1?.entityType,
    p.party1?.entityType,
    b2.entityType,
    extractFieldFromNestedContainers(allSearchContainers, /^(entity.?type|party.?1.?entity.?type)$/i)
  );

  const resolvedParty2Name = pickNonGenericName(
    rLegal?.party2?.fullName,
    pLegal?.party2?.fullName,
    p.party2?.fullName,
    b3.fullLegalName,
    b3.fullName,
    b3.name,
    p.party2Name,
    p.secondParty,
    p.tenantName,
    extractFieldFromNestedContainers(allSearchContainers, /^(party.?2.?name|second.?party|tenant.?name|buyer.?name|licensee.?name)$/i)
  );

  const rawWits =
    safeJsonParse(rLegal?.witnesses) ||
    rLegal?.witnesses ||
    safeJsonParse(pLegal?.witnesses) ||
    pLegal?.witnesses ||
    safeJsonParse(p.witnesses) ||
    p.witnesses ||
    b5.witnesses;
  const cleanedWitnesses = Array.isArray(rawWits)
    ? rawWits.filter((w) => {
        if (typeof w === 'string') return !isPlaceholderWitnessVal(w);
        if (w && typeof w === 'object') {
          return !isPlaceholderWitnessVal(w.name || w.fullName) || !isPlaceholderWitnessVal(w.address);
        }
        return false;
      })
    : undefined;

  const existingBaseLegal = rLegal || pLegal;
  const hydratedParty1 = {
    ...(existingBaseLegal?.party1 || safeJsonParse(p.party1) || {}),
    fullName: resolvedClientName,
    phone: resolvedPhone,
    email: resolvedEmail,
    ...(p1Address ? { address: p1Address } : {}),
    ...(p1Rel ? { relativeName: p1Rel } : {}),
    ...(p1Age ? { age: p1Age } : {}),
    ...(p1Pan ? { pan: p1Pan } : {}),
    ...(p1EntityType ? { entityType: p1EntityType } : {})
  };

  const rawParty2 =
    existingBaseLegal?.party2 ||
    safeJsonParse(p.party2) ||
    (resolvedParty2Name ? { fullName: resolvedParty2Name, phone: '', email: '', address: '' } : undefined);
  const hasRealParty2 = Boolean(
    rawParty2 &&
      typeof rawParty2 === 'object' &&
      Object.values(rawParty2).some(
        (v) => typeof v === 'string' && v.trim() && !/^(second party|none|na|n\/a|not provided)$/i.test(v.trim())
      )
  );

  const baseLegalData =
    existingBaseLegal ||
    (p.party1 || p.party2 || p.clauses || resolvedBlocks || nestedFormContainers.length > 0
      ? {
          documentType: p.formType || p.documentType || 'custom_document',
          documentTitle: resolvedFormName,
          stampDutyAmount: parsedDuty,
          state: resolvedState,
          executionDate: p.executionDate || b5.verificationDate || b5.executionDate || new Date().toISOString().split('T')[0],
          executionPlace: p.executionPlace || b5.verificationPlace || b5.executionPlace || resolvedState,
          party1: hydratedParty1,
          ...(hasRealParty2 ? { party2: rawParty2 } : {}),
          propertyDetails: safeJsonParse(p.propertyDetails) || undefined,
          clauses: safeJsonParse(p.clauses) || p.clauses,
          ...(cleanedWitnesses && cleanedWitnesses.length > 0 ? { witnesses: cleanedWitnesses } : {}),
          ...(p.formData || p.fields || p.answers ? { extraFields: p.formData || p.fields || p.answers } : {}),
          ...(resolvedBlocks ? { structuredBlocks: resolvedBlocks } : {})
        }
      : null);

  const resolvedLegalData = baseLegalData
    ? {
        ...baseLegalData,
        state: baseLegalData.state || resolvedState,
        party1: hydratedParty1,
        ...(hasRealParty2 ? { party2: rawParty2 } : { party2: undefined }),
        ...(cleanedWitnesses && cleanedWitnesses.length > 0 ? { witnesses: cleanedWitnesses } : { witnesses: undefined }),
        ...(resolvedBlocks && !baseLegalData.structuredBlocks ? { structuredBlocks: resolvedBlocks } : {})
      }
    : null;

  const createdAtIso = safeToIso(r.created_at, p.createdAt);
  const updatedAtIso = safeToIso(r.updated_at || r.created_at, p.updatedAt || createdAtIso);

  const rawCategoryHint = r.category || p.category || (rReg || pReg ? 'registration' : undefined);
  const { category: classifiedCategory, subCategory: classifiedSubCategory } = classifyOrderCategoryAndSubCategory({
    category: rawCategoryHint,
    subCategory: p.subCategory,
    formName: resolvedFormName,
    formType: r.form_type || p.formType,
    legalData: resolvedLegalData,
    registrationData: rReg || pReg || null,
    rawPayload: p
  });

  const resolvedFormattedDoc = safeJsonParse(r.formatted_doc) ?? safeJsonParse(p.formattedDoc) ?? null;
  const resolvedCanonicalAttachments = safeJsonParse(r.canonical_attachments) ?? safeJsonParse(p.canonicalAttachments) ?? undefined;
  const resolvedCanonicalEsign = safeJsonParse(r.canonical_esign) ?? safeJsonParse(p.canonicalEsign) ?? undefined;
  const resolvedDataHash = r.data_hash || p.dataHash || undefined;
  const resolvedFormatStatus = r.format_status || p.formatStatus || undefined;
  const resolvedFormatError = r.format_error !== undefined && r.format_error !== null ? String(r.format_error) : (p.formatError ?? null);
  const resolvedFormatAttempts =
    r.format_attempts !== undefined && r.format_attempts !== null
      ? Number(r.format_attempts) || 0
      : (p.formatAttempts !== undefined ? Number(p.formatAttempts) || 0 : undefined);
  const resolvedFormatNextRetryAt = r.format_next_retry_at
    ? safeToIso(r.format_next_retry_at, null)
    : (p.formatNextRetryAt ?? null);

  const preliminaryOrder = {
    id: String(resolvedId),
    referenceCode: String(r.reference_code || r.docket_id || p.referenceCode || resolvedId),
    clientName: resolvedClientName,
    clientPhone: resolvedPhone,
    clientEmail: resolvedEmail,
    formType: String(r.form_type || p.formType || 'custom_document'),
    formName: resolvedFormName,
    category: classifiedCategory,
    legalGroup: p.legalGroup,
    subCategory: classifiedSubCategory || p.subCategory,
    stampDutyPaidBy: resolvedStampDutyPaidBy,
    state: resolvedState,
    stampDutyValue: parsedDuty,
    status: r.status || p.status || 'received',
    legalData: resolvedLegalData,
    registrationData: rReg || pReg || null,
    stampData: rStamp || pStamp || null,
    esignStatus: p.esignStatus || undefined,
    ...(resolvedDataHash ? { dataHash: String(resolvedDataHash) } : {}),
    ...(resolvedFormatStatus ? { formatStatus: String(resolvedFormatStatus) } : {}),
    ...(resolvedFormatError !== null ? { formatError: resolvedFormatError } : { formatError: null }),
    ...(resolvedFormatAttempts !== undefined ? { formatAttempts: resolvedFormatAttempts } : {}),
    ...(resolvedFormatNextRetryAt !== null ? { formatNextRetryAt: resolvedFormatNextRetryAt } : { formatNextRetryAt: null }),
    ...(resolvedFormattedDoc ? { formattedDoc: resolvedFormattedDoc } : { formattedDoc: null }),
    ...(resolvedCanonicalAttachments ? { canonicalAttachments: resolvedCanonicalAttachments } : {}),
    ...(resolvedCanonicalEsign ? { canonicalEsign: resolvedCanonicalEsign } : {}),
    ...(resolvedBlocks ? { structuredBlocks: resolvedBlocks } : {}),
    ...(Array.isArray(p.editHistory)
      ? { editHistory: p.editHistory }
      : Array.isArray(r.edit_history)
      ? { editHistory: r.edit_history }
      : {}),
    photoUrl: r.photo_url || p.photoUrl || null,
    mediaUrls: Array.isArray(rMedia) ? rMedia : Array.isArray(pMedia) ? pMedia : [],
    uploadedFiles: Array.isArray(p.uploadedFiles) ? p.uploadedFiles : [],
    rawPayload: stripInternalMetaFromRawPayload(Object.keys(p).length > 0 ? p : r),
    createdAt: createdAtIso,
    updatedAt: updatedAtIso,
    source: r.source || p.source || 'Website A',
    signatureVerified: Boolean(p.hmacVerified ?? true)
  };

  preliminaryOrder.submissionKind = classifySubmissionKind({
    ...preliminaryOrder,
    submissionKind: p.submissionKind
  });
  return preliminaryOrder;
}

function adaptValueForPgColumn(rawVal, colMeta, contextValues) {
  const { dataType, udtName } = colMeta;
  const isJson = dataType === 'json' || dataType === 'jsonb' || udtName === 'jsonb' || udtName === 'json';
  const isArray = dataType === 'array' || udtName.startsWith('_');
  const isNumeric = dataType === 'numeric' || dataType === 'double precision' || dataType === 'real';
  const isInt = dataType === 'integer' || dataType === 'bigint' || dataType === 'smallint';
  const isBool = dataType === 'boolean';
  const isTs = dataType.includes('timestamp');

  if (isJson) {
    return { value: toJsonParam(rawVal, null), cast: udtName === 'json' ? '::json' : '::jsonb' };
  }
  if (isArray) {
    if (Array.isArray(rawVal)) {
      return { value: rawVal.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))), cast: '' };
    }
    if (typeof rawVal === 'string') {
      const parsed = safeJsonParse(rawVal);
      if (Array.isArray(parsed)) {
        return { value: parsed.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))), cast: '' };
      }
      return { value: rawVal ? [rawVal] : [], cast: '' };
    }
    return { value: [], cast: '' };
  }
  if (isInt) {
    return { value: Math.round(Number(rawVal) || 0), cast: '' };
  }
  if (isNumeric) {
    return { value: Number(rawVal) || 0, cast: '' };
  }
  if (isBool) {
    return { value: Boolean(rawVal), cast: '' };
  }
  if (isTs) {
    if (rawVal === null || rawVal === undefined || rawVal === '') {
      return { value: colMeta.isNullable ? null : contextValues.nowIso, cast: '::timestamptz' };
    }
    return { value: safeToIso(rawVal, contextValues.nowIso), cast: '::timestamptz' };
  }
  if (rawVal === null || rawVal === undefined) {
    return { value: null, cast: '' };
  }
  return { value: typeof rawVal === 'object' ? JSON.stringify(rawVal) : String(rawVal), cast: '' };
}

function inferDefaultForExtraNotNullColumn(colMeta, contextValues) {
  const name = colMeta.columnName.toLowerCase();
  const { dataType, udtName } = colMeta;

  if (dataType === 'uuid' || udtName === 'uuid') {
    return { value: crypto.randomUUID(), cast: '::uuid' };
  }
  if (dataType === 'integer' || dataType === 'bigint' || dataType === 'smallint') {
    return { value: /amount|duty|price|total/i.test(name) ? Math.round(contextValues.stampDutyValue) : 0, cast: '' };
  }
  if (dataType === 'numeric' || dataType === 'double precision' || dataType === 'real') {
    return { value: /amount|duty|price|total/i.test(name) ? contextValues.stampDutyValue : 0, cast: '' };
  }
  if (dataType === 'boolean') {
    return { value: false, cast: '' };
  }
  if (dataType === 'json' || dataType === 'jsonb') {
    return { value: JSON.stringify(contextValues.payload || {}), cast: udtName === 'json' ? '::json' : '::jsonb' };
  }
  if (dataType === 'array' || udtName.startsWith('_')) {
    return { value: [], cast: '' };
  }
  if (dataType.includes('timestamp')) {
    return { value: contextValues.nowIso, cast: '::timestamptz' };
  }
  if (/order_?id|docket|ref/i.test(name)) return { value: contextValues.docketId, cast: '' };
  if (/title|form|doc|service/i.test(name)) return { value: contextValues.formName, cast: '' };
  if (/client|customer|applicant|name/i.test(name)) return { value: contextValues.clientName, cast: '' };
  if (/phone|mobile/i.test(name)) return { value: contextValues.clientPhone, cast: '' };
  if (/email/i.test(name)) return { value: contextValues.clientEmail, cast: '' };
  if (/status/i.test(name)) return { value: contextValues.status, cast: '' };
  return { value: '', cast: '' };
}

/**
 * Inserts or updates Main Document order row inside Neon PostgreSQL `public.orders`.
 * Adapts automatically to pre-existing schemas (missing unique index, UUID/INT `id`, extra NOT NULL columns).
 */
export async function upsertMainDocumentOrderToNeon(fieldMap) {
  const ready = await ensureMainDocumentTablesReady();
  if (!ready.ok) {
    return ready;
  }

  const { poolBundle, schemaInfo } = ready;
  if (!poolBundle || !schemaInfo) {
    return { ok: false, configured: false, error: { message: 'Neon PostgreSQL not configured' } };
  }

  const nowIso = new Date().toISOString();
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
  const createdAt = safeToIso(fieldMap.created_at, nowIso);
  const updatedAt = safeToIso(fieldMap.updated_at, nowIso);

  const canonicalValues = {
    id,
    docket_id: docketId,
    customer_name: customerName,
    reference_code: referenceCode,
    client_name: clientName,
    client_phone: clientPhone,
    client_email: clientEmail,
    form_type: formType,
    form_name: formName,
    category,
    state,
    stamp_duty_value: stampDutyValue,
    status,
    photo_url: photoUrl,
    media_urls: mediaUrls,
    legal_data: legalData,
    registration_data: registrationData,
    stamp_data: stampData,
    structured_blocks: structuredBlocks,
    data_hash: fieldMap.data_hash !== undefined ? (fieldMap.data_hash ? String(fieldMap.data_hash) : null) : (payload?.dataHash || null),
    format_status: fieldMap.format_status !== undefined ? (fieldMap.format_status ? String(fieldMap.format_status) : null) : (payload?.formatStatus || null),
    format_error: fieldMap.format_error !== undefined ? (fieldMap.format_error ? String(fieldMap.format_error) : null) : (payload?.formatError ?? null),
    format_attempts: fieldMap.format_attempts !== undefined ? (Number(fieldMap.format_attempts) || 0) : (Number(payload?.formatAttempts) || 0),
    format_next_retry_at: fieldMap.format_next_retry_at !== undefined ? (fieldMap.format_next_retry_at || null) : (payload?.formatNextRetryAt || null),
    formatted_doc: fieldMap.formatted_doc !== undefined ? (fieldMap.formatted_doc || null) : (payload?.formattedDoc || null),
    canonical_attachments: fieldMap.canonical_attachments !== undefined ? (fieldMap.canonical_attachments || null) : (payload?.canonicalAttachments || null),
    canonical_esign: fieldMap.canonical_esign !== undefined ? (fieldMap.canonical_esign || null) : (payload?.canonicalEsign || null),
    raw_payload: rawPayload,
    payload,
    order_data: orderData,
    data: dataCol,
    source,
    created_at: createdAt,
    updated_at: updatedAt
  };

  const contextValues = {
    id,
    docketId,
    customerName,
    clientName,
    clientPhone,
    clientEmail,
    formName,
    stampDutyValue,
    status,
    payload,
    nowIso
  };

  const buildColumnsAndParams = (options = { includeId: true }) => {
    const entries = [];
    for (const [colName, colMeta] of schemaInfo.columnsMap.entries()) {
      if (colName === 'id' && !options.includeId) continue;

      if (colName in canonicalValues) {
        if (colName === 'id') {
          const idType = colMeta.dataType;
          if (idType === 'uuid' || colMeta.udtName === 'uuid') {
            if (colMeta.hasDefault) continue;
            entries.push({ colName, value: crypto.randomUUID(), cast: '::uuid' });
            continue;
          }
          if (idType === 'integer' || idType === 'bigint' || idType === 'smallint') {
            if (colMeta.hasDefault) continue;
            entries.push({ colName, value: Math.floor(Date.now() % 1000000000), cast: '' });
            continue;
          }
        }
        const adapted = adaptValueForPgColumn(canonicalValues[colName], colMeta, contextValues);
        entries.push({ colName, ...adapted });
      } else if (!colMeta.isNullable && !colMeta.hasDefault) {
        const fallback = inferDefaultForExtraNotNullColumn(colMeta, contextValues);
        entries.push({ colName, ...fallback });
      }
    }
    return entries;
  };

  const idColMeta = schemaInfo.columnsMap.get('id');
  const idIsText = !idColMeta || idColMeta.dataType === 'text' || idColMeta.dataType.includes('char');
  const canUseOnConflictId = idIsText && schemaInfo.uniqueCols.has('id');

  const runAdaptiveSelectUpdateOrInsert = async () => {
    // 1. Check if a row already exists matching id / docket_id / reference_code
    const whereClauses = [];
    if (schemaInfo.columnsMap.has('id')) whereClauses.push('id::text = $1');
    if (schemaInfo.columnsMap.has('docket_id')) whereClauses.push('docket_id = $1');
    if (schemaInfo.columnsMap.has('reference_code')) whereClauses.push('reference_code = $1');

    let existingRowId = null;
    if (whereClauses.length > 0) {
      const lookupRes = await poolBundle.pool.query(
        `SELECT id FROM public.orders WHERE ${whereClauses.join(' OR ')} LIMIT 1;`,
        [id]
      );
      if (lookupRes.rows && lookupRes.rows.length > 0) {
        existingRowId = lookupRes.rows[0].id;
      }
    }

    if (existingRowId !== null && existingRowId !== undefined) {
      const updateEntries = buildColumnsAndParams({ includeId: false }).filter(
        (e) => e.colName !== 'created_at'
      );
      const setParts = [];
      const params = [existingRowId];
      for (const entry of updateEntries) {
        params.push(entry.value);
        const idx = params.length;
        if (['photo_url', 'legal_data', 'registration_data', 'stamp_data', 'structured_blocks', 'canonical_attachments', 'canonical_esign'].includes(entry.colName)) {
          setParts.push(`${entry.colName} = COALESCE($${idx}${entry.cast}, public.orders.${entry.colName})`);
        } else {
          // NOTE: formatted_doc, format_status, format_error, format_next_retry_at, data_hash are intentionally NOT coalesced
          // so Edit+Save can explicitly clear stale formatted_doc / format_error to NULL.
          setParts.push(`${entry.colName} = $${idx}${entry.cast}`);
        }
      }
      const updSql = `UPDATE public.orders SET ${setParts.join(', ')} WHERE id = $1 RETURNING *;`;
      const updRes = await poolBundle.pool.query(updSql, params);
      const mapped = (updRes.rows || []).map(mapNeonOrderRowToOrder);
      return { ok: true, configured: true, storage: 'Neon PostgreSQL', data: mapped };
    }

    // 2. Otherwise INSERT a fresh row with schema-compatible ID & columns
    const insertEntries = buildColumnsAndParams({ includeId: true });
    const colsSql = insertEntries.map((e) => e.colName).join(', ');
    const valsSql = insertEntries.map((e, i) => `$${i + 1}${e.cast}`).join(', ');
    const params = insertEntries.map((e) => e.value);
    const insSql = `INSERT INTO public.orders (${colsSql}) VALUES (${valsSql}) RETURNING *;`;
    const insRes = await poolBundle.pool.query(insSql, params);
    const mapped = (insRes.rows || []).map(mapNeonOrderRowToOrder);
    return { ok: true, configured: true, storage: 'Neon PostgreSQL', data: mapped };
  };

  try {
    if (canUseOnConflictId) {
      const entries = buildColumnsAndParams({ includeId: true });
      const colsSql = entries.map((e) => e.colName).join(', ');
      const valsSql = entries.map((e, i) => `$${i + 1}${e.cast}`).join(', ');
      const params = entries.map((e) => e.value);
      const updateClauses = entries
        .filter((e) => e.colName !== 'id' && e.colName !== 'created_at')
        .map((e) => {
          if (['photo_url', 'legal_data', 'registration_data', 'stamp_data', 'structured_blocks', 'canonical_attachments', 'canonical_esign'].includes(e.colName)) {
            return `${e.colName} = COALESCE(EXCLUDED.${e.colName}, public.orders.${e.colName})`;
          }
          return `${e.colName} = EXCLUDED.${e.colName}`;
        });

      const queryText = `
        INSERT INTO public.orders (${colsSql})
        VALUES (${valsSql})
        ON CONFLICT (id) DO UPDATE SET
          ${updateClauses.join(',\n          ')}
        RETURNING *;
      `;

      try {
        const result = await poolBundle.pool.query(queryText, params);
        const mapped = (result.rows || []).map(mapNeonOrderRowToOrder);
        return {
          ok: true,
          configured: true,
          storage: 'Neon PostgreSQL',
          data: mapped
        };
      } catch (conflictErr) {
        const code = String(conflictErr?.code || '');
        if (['42P10', '22P02', '23502', '42703', '42804'].includes(code)) {
          // Schema changed or pre-existing table lacks unique constraint on id -> fall back safely
          SCHEMA_READY_PROMISES.delete(poolBundle.key);
          return await runAdaptiveSelectUpdateOrInsert();
        }
        throw conflictErr;
      }
    }

    return await runAdaptiveSelectUpdateOrInsert();
  } catch (err) {
    return {
      ok: false,
      configured: true,
      networkError: isRetriableConnectionError(err),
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

  const { poolBundle, schemaInfo } = ready;
  if (!poolBundle) {
    return { ok: false, configured: false, orders: [], error: { message: 'Neon PostgreSQL not configured' } };
  }

  try {
    const orderBySql = schemaInfo?.columnsMap?.has('created_at')
      ? 'ORDER BY created_at DESC NULLS LAST'
      : schemaInfo?.columnsMap?.has('updated_at')
        ? 'ORDER BY updated_at DESC NULLS LAST'
        : '';

    const result = await poolBundle.pool.query(
      `SELECT * FROM public.orders ${orderBySql} LIMIT 500;`
    );

    const orders = [];
    for (const row of result.rows || []) {
      try {
        orders.push(mapNeonOrderRowToOrder(row));
      } catch (rowErr) {
        console.warn('[Neon PostgreSQL] Skipping malformed order row:', rowErr?.message || rowErr);
      }
    }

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
  if (!ready.ok || !orderId) return null;

  const { poolBundle, schemaInfo } = ready;
  if (!poolBundle) return null;

  try {
    const cleanId = String(orderId).trim();
    const whereClauses = [];
    if (!schemaInfo || schemaInfo.columnsMap.has('id')) whereClauses.push('id::text = $1');
    if (!schemaInfo || schemaInfo.columnsMap.has('docket_id')) whereClauses.push('docket_id = $1');
    if (!schemaInfo || schemaInfo.columnsMap.has('reference_code')) whereClauses.push('reference_code = $1');
    if (whereClauses.length === 0) return null;

    const res = await poolBundle.pool.query(
      `SELECT * FROM public.orders WHERE ${whereClauses.join(' OR ')} LIMIT 1;`,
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

  const { poolBundle, schemaInfo } = ready;
  if (!poolBundle) return { saved: false, configured: false };

  const cleanId = String(orderId).trim();
  const stampUrl =
    (typeof stampData?.eStampPaperUrl === 'string' && /^https?:\/\//i.test(stampData.eStampPaperUrl.trim())
      ? stampData.eStampPaperUrl.trim()
      : '') ||
    (typeof stampData?.scanUrl === 'string' && /^https?:\/\//i.test(stampData.scanUrl.trim())
      ? stampData.scanUrl.trim()
      : '');
  const existingCanonical =
    (orderSnapshot?.canonicalAttachments && typeof orderSnapshot.canonicalAttachments === 'object'
      ? orderSnapshot.canonicalAttachments
      : null) ||
    (orderSnapshot?.rawPayload?.canonicalAttachments && typeof orderSnapshot.rawPayload.canonicalAttachments === 'object'
      ? orderSnapshot.rawPayload.canonicalAttachments
      : {});
  const nextCanonicalAttachments = {
    ...existingCanonical,
    ...(stampUrl ? { estampUrl: stampUrl } : {}),
    ...(typeof stampData?.pdfUrl === 'string' && /^https?:\/\//i.test(stampData.pdfUrl.trim())
      ? { stampedPdfUrl: stampData.pdfUrl.trim() }
      : {})
  };
  const baseRaw =
    orderSnapshot?.rawPayload && typeof orderSnapshot.rawPayload === 'object'
      ? {
          ...orderSnapshot.rawPayload,
          stampData,
          status: 'confirmed_stamp_attached'
        }
      : {
          ...(orderSnapshot || { id: cleanId }),
          stampData,
          status: 'confirmed_stamp_attached'
        };
  const cleanPayload = stripInternalMetaFromRawPayload(baseRaw);
  const nowIso = new Date().toISOString();

  try {
    const setClauses = [];
    const params = [cleanId];

    const addSet = (colName, val, cast = '') => {
      if (schemaInfo?.columnsMap?.has(colName)) {
        params.push(val);
        setClauses.push(`${colName} = $${params.length}${cast}`);
      }
    };

    addSet('status', 'confirmed_stamp_attached');
    addSet('stamp_data', toJsonParam(stampData), '::jsonb');
    addSet('canonical_attachments', toJsonParam(nextCanonicalAttachments), '::jsonb');
    addSet('raw_payload', toJsonParam(cleanPayload, {}), '::jsonb');
    addSet('payload', toJsonParam(cleanPayload, {}), '::jsonb');
    addSet('order_data', toJsonParam(cleanPayload, {}), '::jsonb');
    addSet('data', toJsonParam(cleanPayload, {}), '::jsonb');
    addSet('updated_at', nowIso, '::timestamptz');

    const whereClauses = [];
    if (!schemaInfo || schemaInfo.columnsMap.has('id')) whereClauses.push('id::text = $1');
    if (!schemaInfo || schemaInfo.columnsMap.has('docket_id')) whereClauses.push('docket_id = $1');
    if (!schemaInfo || schemaInfo.columnsMap.has('reference_code')) whereClauses.push('reference_code = $1');

    if (setClauses.length > 0 && whereClauses.length > 0) {
      const updRes = await poolBundle.pool.query(
        `UPDATE public.orders SET ${setClauses.join(', ')} WHERE ${whereClauses.join(' OR ')} RETURNING id;`,
        params
      );
      if (updRes.rowCount && updRes.rowCount > 0) {
        return { saved: true, configured: true, storage: 'Neon PostgreSQL', canonicalAttachments: nextCanonicalAttachments };
      }
    }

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
      canonical_attachments: nextCanonicalAttachments,
      legal_data: orderSnapshot?.legalData || null,
      registration_data: orderSnapshot?.registrationData || null,
      data_hash: orderSnapshot?.dataHash ?? null,
      format_status: orderSnapshot?.formatStatus ?? null,
      format_error: orderSnapshot?.formatError ?? null,
      format_attempts: orderSnapshot?.formatAttempts ?? 0,
      format_next_retry_at: orderSnapshot?.formatNextRetryAt ?? null,
      formatted_doc: orderSnapshot?.formattedDoc ?? null,
      raw_payload: cleanPayload,
      payload: cleanPayload,
      order_data: cleanPayload,
      updated_at: nowIso
    });
    return { saved: Boolean(upsertRes.ok), configured: true, canonicalAttachments: nextCanonicalAttachments, error: upsertRes.error };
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
 * Checks all reachable Neon main DB pools and matches both top-level columns and JSONB ID fields.
 * @param {{ mode: 'all' | 'selected'; ids?: string[] }} params
 */
export async function deleteMainDocumentOrdersFromNeon({ mode, ids = [] }) {
  const configs = resolveAllNeonConnectionConfigs();
  if (configs.length === 0) {
    return { ok: false, configured: false, deletedCount: 0, error: { message: 'Neon PostgreSQL not configured.' } };
  }

  const sanitized = Array.from(
    new Set(
      (ids || [])
        .map((v) => String(v || '').trim())
        .filter((s) => s.length > 0 && s.length <= 200)
    )
  ).slice(0, 400);

  if (mode === 'selected' && sanitized.length === 0) {
    return {
      ok: false,
      configured: true,
      deletedCount: 0,
      error: { message: 'No valid record IDs provided for deletion.' }
    };
  }
  if (mode !== 'all' && mode !== 'selected') {
    return { ok: false, configured: true, deletedCount: 0, error: { message: 'Invalid deletion mode.' } };
  }

  let totalDeleted = 0;
  let anySucceeded = false;
  let lastError = null;
  const testedPoolKeys = new Set();

  for (const cfg of configs) {
    const poolBundle = getOrCreatePoolForConfig(cfg);
    if (!poolBundle || testedPoolKeys.has(poolBundle.key)) continue;
    testedPoolKeys.add(poolBundle.key);

    const schemaRes = await ensureMainDocumentSchemaForBundle(poolBundle);
    if (!schemaRes.ok) {
      lastError = schemaRes.error;
      continue;
    }

    const { schemaInfo } = schemaRes;

    try {
      if (mode === 'all') {
        const res = await poolBundle.pool.query('DELETE FROM public.orders RETURNING id;');
        let deletedHere = res.rowCount || res.rows?.length || 0;
        const verifyRes = await poolBundle.pool.query('SELECT COUNT(*)::int AS remaining FROM public.orders;');
        const remaining = Number(verifyRes.rows?.[0]?.remaining || 0);
        if (remaining > 0) {
          lastError = {
            message: `PostgreSQL delete left ${remaining} remaining row(s) in public.orders.`
          };
          continue;
        }
        anySucceeded = true;
        totalDeleted += deletedHere;
      } else {
        const whereClauses = [];
        if (!schemaInfo || schemaInfo.columnsMap.has('id')) {
          whereClauses.push("TRIM(COALESCE(id::text, '')) = ANY($1::text[])");
        }
        if (!schemaInfo || schemaInfo.columnsMap.has('docket_id')) {
          whereClauses.push("TRIM(COALESCE(docket_id::text, '')) = ANY($1::text[])");
        }
        if (!schemaInfo || schemaInfo.columnsMap.has('reference_code')) {
          whereClauses.push("TRIM(COALESCE(reference_code::text, '')) = ANY($1::text[])");
        }

        const jsonCols = ['payload', 'raw_payload', 'order_data', 'data'];
        for (const jcol of jsonCols) {
          const colMeta = schemaInfo?.columnsMap?.get(jcol);
          if (colMeta && (colMeta.dataType === 'jsonb' || colMeta.dataType === 'json')) {
            whereClauses.push(`TRIM(COALESCE(${jcol}->>'id', '')) = ANY($1::text[])`);
            whereClauses.push(`TRIM(COALESCE(${jcol}->>'orderId', '')) = ANY($1::text[])`);
            whereClauses.push(`TRIM(COALESCE(${jcol}->>'referenceCode', '')) = ANY($1::text[])`);
            whereClauses.push(`TRIM(COALESCE(${jcol}->>'draftReferenceId', '')) = ANY($1::text[])`);
          }
        }

        if (whereClauses.length === 0) {
          lastError = { message: 'No matchable ID column in orders table.' };
          continue;
        }

        const res = await poolBundle.pool.query(
          `DELETE FROM public.orders WHERE ${whereClauses.join(' OR ')} RETURNING id;`,
          [sanitized]
        );
        anySucceeded = true;
        totalDeleted += res.rowCount || res.rows?.length || 0;
      }
    } catch (err) {
      lastError = {
        message: redactConnectionCredentials(err?.message || 'Neon PostgreSQL delete failed'),
        code: err?.code || undefined
      };
    }
  }

  if (anySucceeded) {
    return {
      ok: true,
      configured: true,
      storage: 'Neon PostgreSQL',
      deletedCount: totalDeleted
    };
  }

  return {
    ok: false,
    configured: true,
    deletedCount: 0,
    error: lastError || { message: 'Neon PostgreSQL delete failed across configured hosts.' }
  };
}

/**
 * Fetches a bounded batch of orders whose background Gemini formatting is due for retry.
 * Used by /api/format-sweep so tab closes/refreshes do not strand pending_retry orders.
 */
export async function fetchPendingRetryOrdersFromNeon(limit = 5) {
  const ready = await ensureMainDocumentTablesReady();
  if (!ready.ok) {
    return { ok: false, configured: ready.configured, orders: [], error: ready.error };
  }
  const { poolBundle, schemaInfo } = ready;
  if (!poolBundle || !schemaInfo?.columnsMap?.has('format_status')) {
    return { ok: true, configured: Boolean(poolBundle), orders: [] };
  }

  const safeLimit = Math.max(1, Math.min(10, Number(limit) || 5));
  try {
    const res = await poolBundle.pool.query(
      `SELECT *
       FROM public.orders
       WHERE format_status = 'pending_retry'
         AND (format_next_retry_at IS NULL OR format_next_retry_at <= NOW())
       ORDER BY format_next_retry_at ASC NULLS FIRST, updated_at ASC
       LIMIT $1;`,
      [safeLimit]
    );
    const orders = (res.rows || []).map((row) => {
      try {
        return mapNeonOrderRowToOrder(row);
      } catch {
        return null;
      }
    }).filter(Boolean);
    return { ok: true, configured: true, orders };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      orders: [],
      error: { message: redactConnectionCredentials(err?.message || 'Pending retry query failed') }
    };
  }
}

/**
 * Updates only the formatting state columns + payload mirror without overwriting e-Stamp, e-Sign, or order content.
 */
export async function updateOrderFormatStateInNeon(orderId, patch) {
  const ready = await ensureMainDocumentTablesReady();
  if (!ready.ok) return { ok: false, configured: ready.configured, error: ready.error };
  const { poolBundle, schemaInfo } = ready;
  if (!poolBundle) return { ok: false, configured: false };

  const cleanId = String(orderId || '').trim();
  if (!cleanId) return { ok: false, configured: true, error: { message: 'orderId required' } };

  const nowIso = new Date().toISOString();
  const payloadPatch = {
    ...(patch.dataHash !== undefined ? { dataHash: patch.dataHash } : {}),
    ...(patch.formatStatus !== undefined ? { formatStatus: patch.formatStatus } : {}),
    ...(patch.formatError !== undefined ? { formatError: patch.formatError } : {}),
    ...(patch.formatAttempts !== undefined ? { formatAttempts: patch.formatAttempts } : {}),
    ...(patch.formatNextRetryAt !== undefined ? { formatNextRetryAt: patch.formatNextRetryAt } : {}),
    ...(patch.formattedDoc !== undefined ? { formattedDoc: patch.formattedDoc } : {})
  };

  try {
    const params = [cleanId];
    const setClauses = [];
    const addCol = (col, val, cast = '') => {
      if (schemaInfo?.columnsMap?.has(col)) {
        params.push(val);
        setClauses.push(`${col} = $${params.length}${cast}`);
      }
    };
    if (patch.dataHash !== undefined) addCol('data_hash', patch.dataHash || null);
    if (patch.formatStatus !== undefined) addCol('format_status', patch.formatStatus || null);
    if (patch.formatError !== undefined) addCol('format_error', patch.formatError || null);
    if (patch.formatAttempts !== undefined) addCol('format_attempts', Math.max(0, Number(patch.formatAttempts) || 0));
    if (patch.formatNextRetryAt !== undefined) addCol('format_next_retry_at', patch.formatNextRetryAt || null, '::timestamptz');
    if (patch.formattedDoc !== undefined) addCol('formatted_doc', toJsonParam(patch.formattedDoc, null), '::jsonb');
    addCol('updated_at', nowIso, '::timestamptz');

    if (Object.keys(payloadPatch).length > 0 && schemaInfo?.columnsMap?.has('payload')) {
      params.push(JSON.stringify(payloadPatch));
      const idx = params.length;
      setClauses.push(`payload = COALESCE(payload, '{}'::jsonb) || $${idx}::jsonb`);
    }

    const whereClauses = [];
    if (!schemaInfo || schemaInfo.columnsMap.has('id')) whereClauses.push('id::text = $1');
    if (!schemaInfo || schemaInfo.columnsMap.has('docket_id')) whereClauses.push('docket_id = $1');
    if (!schemaInfo || schemaInfo.columnsMap.has('reference_code')) whereClauses.push('reference_code = $1');

    if (setClauses.length === 0 || whereClauses.length === 0) {
      return { ok: false, configured: true, error: { message: 'No updatable columns found on public.orders' } };
    }

    await poolBundle.pool.query(
      `UPDATE public.orders SET ${setClauses.join(', ')} WHERE ${whereClauses.join(' OR ')};`,
      params
    );
    return { ok: true, configured: true };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      error: { message: redactConnectionCredentials(err?.message || 'Format state update failed') }
    };
  }
}


