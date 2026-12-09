/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Neon PostgreSQL Backend Storage for Proof of Document (Consent Proof Logs)
 * File: api/_neonProofDoc.js (underscore prefix keeps this helper private on Vercel)
 *
 * - Reads Neon PostgreSQL connection string strictly from server-side process.env.PROOF_DATABASE_URL
 *   (with optional PROOF_POSTGRES_URL / PROOF_NEON_DATABASE_URL / CONSENT_DATABASE_URL / SECOND_DATABASE_URL fallbacks).
 * - Never hardcodes any database URL, host, user, or password.
 * - Never exposes connection strings or credentials in logs or API responses.
 * - Automatically executes CREATE TABLE IF NOT EXISTS public.consent_proof_logs (and safe column migrations/indexes)
 *   on startup or first query so missing tables or manual SQL creation are never required.
 * - Strictly separates Proof of Document data from Main Document orders (`DATABASE_URL`).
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

export function resolveProofNeonConnectionConfig() {
  const candidates = [
    ['PROOF_DATABASE_URL', process.env.PROOF_DATABASE_URL],
    ['PROOF_POSTGRES_URL', process.env.PROOF_POSTGRES_URL],
    ['PROOF_NEON_DATABASE_URL', process.env.PROOF_NEON_DATABASE_URL],
    ['CONSENT_DATABASE_URL', process.env.CONSENT_DATABASE_URL],
    ['SECOND_DATABASE_URL', process.env.SECOND_DATABASE_URL]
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

export function isNeonProofConfigured() {
  return Boolean(resolveProofNeonConnectionConfig()?.connectionString);
}

function getPoolKey(connectionString) {
  return crypto.createHash('sha256').update(connectionString, 'utf8').digest('hex').slice(0, 16);
}

function getOrCreateProofPool() {
  const cfg = resolveProofNeonConnectionConfig();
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
      connectionTimeoutMillis: 5000,
      query_timeout: 6000,
      statement_timeout: 6000
    });

    pool.on('error', (err) => {
      console.warn('[Neon Proof PostgreSQL] Idle client warning:', redactConnectionCredentials(err?.message || 'Pool error'));
    });
  } catch {
    console.warn('[Neon Proof PostgreSQL] Pool creation failed — safe fallback active');
    return null;
  }

  POOL_CACHE.set(key, pool);
  return { pool, key, cfg };
}

export function computeProofRecordHash(proof) {
  const cb = proof?.checkboxes || {};
  const canonical = JSON.stringify({
    consentId: proof?.consentId || '',
    draftReferenceId: proof?.draftReferenceId || '',
    documentId: proof?.documentId || '',
    documentType: proof?.documentType || '',
    orderId: proof?.orderId || '',
    customerName: proof?.customerName || '',
    checkbox1: Boolean(cb.checkbox1),
    checkbox2: Boolean(cb.checkbox2),
    checkbox3: Boolean(cb.checkbox3),
    checkbox4: Boolean(cb.checkbox4),
    checkbox5: Boolean(cb.checkbox5),
    allAccepted: Boolean(cb.allAccepted),
    noticeVersion: proof?.noticeVersion || '',
    actionEvent: proof?.actionEvent || '',
    clientTimestamp: proof?.clientTimestamp || '',
    serverTimestampUTC: proof?.serverTimestampUTC || '',
    receivedTimestampUTC: proof?.receivedTimestampUTC || '',
    ipAddress: proof?.ipAddress || '',
    userAgent: proof?.userAgent || ''
  });
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Automatically creates `public.consent_proof_logs` (and missing columns / indexes) on startup or first query.
 */
export async function ensureProofTablesReady() {
  const poolBundle = getOrCreateProofPool();
  if (!poolBundle) {
    return {
      ok: false,
      configured: false,
      error: { message: 'PROOF_DATABASE_URL (Neon PostgreSQL) is not configured.' }
    };
  }

  const { pool, key, cfg } = poolBundle;
  if (SCHEMA_READY_PROMISES.has(key)) {
    return SCHEMA_READY_PROMISES.get(key);
  }

  const initPromise = (async () => {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS public.consent_proof_logs (
          id TEXT PRIMARY KEY,
          consent_id TEXT NOT NULL,
          draft_reference_id TEXT,
          document_id TEXT,
          document_type TEXT,
          order_id TEXT,
          customer_name TEXT,
          checkbox_1 BOOLEAN DEFAULT FALSE,
          checkbox_2 BOOLEAN DEFAULT FALSE,
          checkbox_3 BOOLEAN DEFAULT FALSE,
          checkbox_4 BOOLEAN DEFAULT FALSE,
          checkbox_5 BOOLEAN DEFAULT FALSE,
          all_accepted BOOLEAN DEFAULT FALSE,
          notice_version TEXT,
          action_event TEXT,
          client_timestamp TEXT,
          server_timestamp_utc TEXT,
          server_timestamp_ist TEXT,
          received_timestamp_utc TEXT,
          received_timestamp_ist TEXT,
          user_agent TEXT,
          ip_address TEXT,
          record_hash TEXT,
          checkbox_labels JSONB,
          raw_proof JSONB,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      await pool.query(`
        ALTER TABLE public.consent_proof_logs
          ADD COLUMN IF NOT EXISTS consent_id TEXT,
          ADD COLUMN IF NOT EXISTS draft_reference_id TEXT,
          ADD COLUMN IF NOT EXISTS document_id TEXT,
          ADD COLUMN IF NOT EXISTS document_type TEXT,
          ADD COLUMN IF NOT EXISTS order_id TEXT,
          ADD COLUMN IF NOT EXISTS customer_name TEXT,
          ADD COLUMN IF NOT EXISTS checkbox_1 BOOLEAN DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS checkbox_2 BOOLEAN DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS checkbox_3 BOOLEAN DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS checkbox_4 BOOLEAN DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS checkbox_5 BOOLEAN DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS all_accepted BOOLEAN DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS notice_version TEXT,
          ADD COLUMN IF NOT EXISTS action_event TEXT,
          ADD COLUMN IF NOT EXISTS client_timestamp TEXT,
          ADD COLUMN IF NOT EXISTS server_timestamp_utc TEXT,
          ADD COLUMN IF NOT EXISTS server_timestamp_ist TEXT,
          ADD COLUMN IF NOT EXISTS received_timestamp_utc TEXT,
          ADD COLUMN IF NOT EXISTS received_timestamp_ist TEXT,
          ADD COLUMN IF NOT EXISTS user_agent TEXT,
          ADD COLUMN IF NOT EXISTS ip_address TEXT,
          ADD COLUMN IF NOT EXISTS record_hash TEXT,
          ADD COLUMN IF NOT EXISTS checkbox_labels JSONB,
          ADD COLUMN IF NOT EXISTS raw_proof JSONB,
          ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
      `);

      await pool.query(`CREATE INDEX IF NOT EXISTS idx_consent_proof_created_at ON public.consent_proof_logs (created_at DESC);`);
      await pool.query(`CREATE INDEX IF NOT EXISTS idx_consent_proof_consent_id ON public.consent_proof_logs (consent_id);`);
      await pool.query(`CREATE INDEX IF NOT EXISTS idx_consent_proof_order_id ON public.consent_proof_logs (order_id);`);
      await pool.query(`CREATE INDEX IF NOT EXISTS idx_consent_proof_document_id ON public.consent_proof_logs (document_id);`);
      await pool.query(`CREATE INDEX IF NOT EXISTS idx_consent_proof_draft_ref ON public.consent_proof_logs (draft_reference_id);`);

      return { ok: true, configured: true, envName: cfg.envName };
    } catch (err) {
      SCHEMA_READY_PROMISES.delete(key);
      return {
        ok: false,
        configured: true,
        networkError: true,
        error: {
          message: redactConnectionCredentials(err?.message || 'Neon proof table initialization failed'),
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

export function mapNeonProofRowToRecord(row) {
  const rawProof = safeJsonParse(row.raw_proof) || {};
  const labels = safeJsonParse(row.checkbox_labels) || rawProof?.checkboxes?.labels || undefined;
  const c1 = Boolean(row.checkbox_1);
  const c2 = Boolean(row.checkbox_2);
  const c3 = Boolean(row.checkbox_3);
  const c4 = Boolean(row.checkbox_4);
  const c5 = Boolean(row.checkbox_5);
  const allAccepted = Boolean(row.all_accepted ?? (c1 && c2 && c3 && c4 && c5));

  const record = {
    id: String(row.id || row.consent_id),
    consentId: String(row.consent_id || row.id),
    draftReferenceId: String(row.draft_reference_id || row.order_id || row.document_id || ''),
    documentId: String(row.document_id || row.order_id || ''),
    documentType: String(row.document_type || 'Legal Service Agreement'),
    orderId: String(row.order_id || row.document_id || row.draft_reference_id || ''),
    customerName: String(row.customer_name || 'Customer'),
    checkboxes: {
      checkbox1: c1,
      checkbox2: c2,
      checkbox3: c3,
      checkbox4: c4,
      checkbox5: c5,
      allAccepted,
      ...(labels ? { labels } : {})
    },
    noticeVersion: String(row.notice_version || 'v2.1'),
    actionEvent: String(row.action_event || 'Document Submitted'),
    clientTimestamp: String(row.client_timestamp || ''),
    serverTimestampUTC: String(row.server_timestamp_utc || ''),
    serverTimestampIST: String(row.server_timestamp_ist || ''),
    receivedTimestampUTC: String(row.received_timestamp_utc || ''),
    receivedTimestampIST: String(row.received_timestamp_ist || ''),
    userAgent: String(row.user_agent || 'Server-Recorded'),
    ipAddress: String(row.ip_address || 'Unknown'),
    recordHash: String(row.record_hash || rawProof?.recordHash || ''),
    rawProof,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    storageProvider: 'Neon PostgreSQL (PROOF_DATABASE_URL)'
  };

  if (!record.recordHash) {
    record.recordHash = computeProofRecordHash(record);
  }
  return record;
}

/**
 * Append-only insert into Neon PostgreSQL `public.consent_proof_logs`.
 * Duplicate proof IDs are safely ignored via ON CONFLICT DO NOTHING (immutable audit trail).
 */
export async function insertConsentProofToNeon(proof) {
  const ready = await ensureProofTablesReady();
  if (!ready.ok) {
    return {
      saved: false,
      configured: ready.configured,
      error: ready.error?.message || 'PROOF_DATABASE_URL not configured',
      code: ready.error?.code
    };
  }

  const poolBundle = getOrCreateProofPool();
  if (!poolBundle) {
    return { saved: false, configured: false, error: 'PROOF_DATABASE_URL not configured' };
  }

  try {
    const id = String(proof.id || proof.consentId || `PROOF-${Date.now()}`).trim();
    const consentId = String(proof.consentId || id).trim();
    const recordHash = proof.recordHash || computeProofRecordHash(proof);
    const createdAt = proof.createdAt || new Date().toISOString();
    const cb = proof.checkboxes || {};
    const c1 = Boolean(cb.checkbox1);
    const c2 = Boolean(cb.checkbox2);
    const c3 = Boolean(cb.checkbox3);
    const c4 = Boolean(cb.checkbox4);
    const c5 = Boolean(cb.checkbox5);
    const allAccepted = Boolean(cb.allAccepted ?? (c1 && c2 && c3 && c4 && c5));

    const queryText = `
      INSERT INTO public.consent_proof_logs (
        id, consent_id, draft_reference_id, document_id, document_type, order_id,
        customer_name, checkbox_1, checkbox_2, checkbox_3, checkbox_4, checkbox_5,
        all_accepted, notice_version, action_event, client_timestamp,
        server_timestamp_utc, server_timestamp_ist, received_timestamp_utc,
        received_timestamp_ist, user_agent, ip_address, record_hash,
        checkbox_labels, raw_proof, created_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11, $12,
        $13, $14, $15, $16,
        $17, $18, $19,
        $20, $21, $22, $23,
        $24::jsonb, $25::jsonb, $26::timestamptz
      )
      ON CONFLICT (id) DO NOTHING
      RETURNING *;
    `;

    const rawProofPayload = {
      ...(proof.rawProof && typeof proof.rawProof === 'object' ? proof.rawProof : {}),
      recordHash
    };

    const params = [
      id,
      consentId,
      String(proof.draftReferenceId || proof.orderId || proof.documentId || ''),
      String(proof.documentId || proof.orderId || ''),
      String(proof.documentType || 'Legal Service Agreement'),
      String(proof.orderId || proof.documentId || proof.draftReferenceId || ''),
      String(proof.customerName || 'Customer'),
      c1,
      c2,
      c3,
      c4,
      c5,
      allAccepted,
      String(proof.noticeVersion || 'v2.1'),
      String(proof.actionEvent || 'Document Submitted'),
      String(proof.clientTimestamp || ''),
      String(proof.serverTimestampUTC || ''),
      String(proof.serverTimestampIST || ''),
      String(proof.receivedTimestampUTC || ''),
      String(proof.receivedTimestampIST || ''),
      String(proof.userAgent || 'Server-Recorded'),
      String(proof.ipAddress || 'Unknown'),
      recordHash,
      toJsonParam(cb.labels || null),
      toJsonParam(rawProofPayload, {}),
      createdAt
    ];

    const res = await poolBundle.pool.query(queryText, params);
    const inserted = res.rows?.[0] ? mapNeonProofRowToRecord(res.rows[0]) : { ...proof, recordHash };
    return {
      saved: true,
      configured: true,
      storage: 'Neon PostgreSQL (PROOF_DATABASE_URL)',
      recordHash,
      record: inserted
    };
  } catch (err) {
    return {
      saved: false,
      configured: true,
      error: redactConnectionCredentials(err?.message || 'Neon proof insert failed'),
      code: err?.code || undefined
    };
  }
}

export async function fetchConsentProofsFromNeon() {
  const ready = await ensureProofTablesReady();
  if (!ready.ok) {
    return {
      ok: false,
      configured: ready.configured,
      proofs: [],
      error: ready.error?.message || 'PROOF_DATABASE_URL not configured',
      code: ready.error?.code
    };
  }

  const poolBundle = getOrCreateProofPool();
  if (!poolBundle) {
    return { ok: false, configured: false, proofs: [], error: 'PROOF_DATABASE_URL not configured' };
  }

  try {
    const result = await poolBundle.pool.query(
      'SELECT * FROM public.consent_proof_logs ORDER BY created_at DESC LIMIT 500;'
    );
    const proofs = (result.rows || []).map(mapNeonProofRowToRecord);
    return {
      ok: true,
      configured: true,
      storage: 'Neon PostgreSQL (PROOF_DATABASE_URL)',
      proofs
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      proofs: [],
      error: redactConnectionCredentials(err?.message || 'Neon proof select failed'),
      code: err?.code || undefined
    };
  }
}

/**
 * Deletes rows from Neon PostgreSQL `public.consent_proof_logs` without dropping or altering the table.
 * @param {{ mode: 'all' | 'selected'; ids?: string[] }} params
 */
export async function deleteProofsFromNeon({ mode, ids = [] }) {
  const ready = await ensureProofTablesReady();
  if (!ready.ok) {
    return { ok: false, configured: ready.configured, deletedCount: 0, error: ready.error };
  }

  const poolBundle = getOrCreateProofPool();
  if (!poolBundle) {
    return { ok: false, configured: false, deletedCount: 0, error: { message: 'PROOF_DATABASE_URL not configured.' } };
  }

  try {
    if (mode === 'all') {
      const res = await poolBundle.pool.query('DELETE FROM public.consent_proof_logs RETURNING id;');
      const verifyRes = await poolBundle.pool.query('SELECT COUNT(*)::int AS remaining FROM public.consent_proof_logs;');
      const remaining = Number(verifyRes.rows?.[0]?.remaining || 0);
      if (remaining > 0) {
        return {
          ok: false,
          configured: true,
          deletedCount: res.rowCount || res.rows?.length || 0,
          error: { message: `Proof DB delete left ${remaining} remaining row(s).` }
        };
      }
      return {
        ok: true,
        configured: true,
        storage: 'Neon PostgreSQL (PROOF_DATABASE_URL)',
        deletedCount: res.rowCount || res.rows?.length || 0
      };
    }

    if (mode === 'selected') {
      const sanitized = Array.from(
        new Set(
          (ids || [])
            .map((v) => String(v || '').trim())
            .filter((s) => s.length > 0 && s.length <= 200)
        )
      ).slice(0, 400);

      if (sanitized.length === 0) {
        return {
          ok: false,
          configured: true,
          deletedCount: 0,
          error: { message: 'No valid proof/order IDs provided for deletion.' }
        };
      }

      const res = await poolBundle.pool.query(
        `DELETE FROM public.consent_proof_logs
         WHERE TRIM(COALESCE(id::text, '')) = ANY($1::text[])
            OR TRIM(COALESCE(consent_id::text, '')) = ANY($1::text[])
            OR TRIM(COALESCE(draft_reference_id::text, '')) = ANY($1::text[])
            OR TRIM(COALESCE(document_id::text, '')) = ANY($1::text[])
            OR TRIM(COALESCE(order_id::text, '')) = ANY($1::text[])
            OR TRIM(COALESCE(raw_proof->>'id', '')) = ANY($1::text[])
            OR TRIM(COALESCE(raw_proof->>'consentId', '')) = ANY($1::text[])
            OR TRIM(COALESCE(raw_proof->>'draftReferenceId', '')) = ANY($1::text[])
            OR TRIM(COALESCE(raw_proof->>'documentId', '')) = ANY($1::text[])
            OR TRIM(COALESCE(raw_proof->>'orderId', '')) = ANY($1::text[])
         RETURNING id;`,
        [sanitized]
      );
      return {
        ok: true,
        configured: true,
        storage: 'Neon PostgreSQL (PROOF_DATABASE_URL)',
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
        message: redactConnectionCredentials(err?.message || 'Neon proof delete failed'),
        code: err?.code || undefined
      }
    };
  }
}
