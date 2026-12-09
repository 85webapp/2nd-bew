/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared Resilient Primary Supabase Helper for Vercel Serverless Functions.
 * Prefix `_` prevents Vercel from exposing this file as a public route.
 *
 * - Resolves all primary Supabase URL & key env var variants without colliding
 *   with Second Supabase (SECOND_SUPABASE_* / PROOF_SUPABASE_*).
 * - Safely parses both HTTPS project URLs and postgres/pooler connection strings.
 * - Wraps every fetch() in try/catch + timeout and falls back across valid
 *   candidates if one host returns ENOTFOUND / DNS failure.
 * - Never throws unhandled TypeError: fetch failed / ENOTFOUND errors.
 */

const DEAD_HOST_CACHE = new Map();
const DEAD_HOST_TTL_MS = 60_000;

export function isHostMarkedDead(cleanUrl) {
  const entry = DEAD_HOST_CACHE.get(cleanUrl);
  if (!entry) return null;
  if (Date.now() > entry.until) {
    DEAD_HOST_CACHE.delete(cleanUrl);
    return null;
  }
  return entry.network;
}

export function markHostDeadIfDns(cleanUrl, networkErr) {
  if (!cleanUrl || !networkErr) return;
  const sig = `${networkErr.code || ''} ${networkErr.message || ''}`;
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED/i.test(sig)) {
    DEAD_HOST_CACHE.set(cleanUrl, {
      until: Date.now() + DEAD_HOST_TTL_MS,
      network: networkErr
    });
  }
}

export function clearDeadHostCache() {
  DEAD_HOST_CACHE.clear();
}

export function extractSupabaseRestUrl(rawValue) {
  let cleanUrl = String(rawValue || '').trim();
  if (!cleanUrl) return '';

  // Remove wrapping quotes if accidentally pasted in Vercel env UI
  if (
    (cleanUrl.startsWith('"') && cleanUrl.endsWith('"')) ||
    (cleanUrl.startsWith("'") && cleanUrl.endsWith("'"))
  ) {
    cleanUrl = cleanUrl.slice(1, -1).trim();
  }

  // Handle postgres:// or postgresql:// connection strings
  if (/^postgres(ql)?:\/\//i.test(cleanUrl) || !cleanUrl.startsWith('http')) {
    const dbMatch = cleanUrl.match(/db\.([a-z0-9-]+)\.supabase\.co/i);
    if (dbMatch && dbMatch[1]) {
      return `https://${dbMatch[1]}.supabase.co`;
    }
    // Pooler format: postgres://postgres.<projectRef>:password@aws-0-xx.pooler.supabase.com:6543/postgres
    const poolerUserMatch = cleanUrl.match(/postgres\.([a-z0-9]{12,32})[:@]/i);
    if (poolerUserMatch && poolerUserMatch[1]) {
      return `https://${poolerUserMatch[1]}.supabase.co`;
    }
    // Bare project ref or domain without protocol
    if (/^[a-z0-9-]+\.supabase\.co/i.test(cleanUrl)) {
      cleanUrl = `https://${cleanUrl}`;
    } else if (/^[a-z0-9]{16,28}$/i.test(cleanUrl)) {
      cleanUrl = `https://${cleanUrl}.supabase.co`;
    }
  }

  try {
    const parsed = new URL(cleanUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function formatNetworkError(err) {
  const cause = err?.cause || {};
  const code = cause?.code || err?.code || '';
  const hostname = cause?.hostname || err?.hostname || '';
  const baseMsg = err?.message || 'Network request failed';
  const detail = [baseMsg, code ? `code=${code}` : '', hostname ? `host=${hostname}` : '']
    .filter(Boolean)
    .join(' ');
  const isDnsOrNetwork =
    /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ECONNRESET|UND_ERR|fetch failed|TimeoutError|AbortError/i.test(
      `${baseMsg} ${code}`
    );
  return {
    message: detail,
    code: code || undefined,
    hostname: hostname || undefined,
    isNetworkError: isDnsOrNetwork
  };
}

export function resolvePrimarySupabaseCandidates() {
  const rawUrls = [
    process.env.SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_PROJECT_URL,
    process.env.SUPABASE_REST_URL,
    process.env.SUPABASE_CONNECTION_STRING
  ];

  const rawKeys = [
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.SUPABASE_SERVICE_KEY,
    process.env.SUPABASE_ANON_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    process.env.VITE_SUPABASE_ANON_KEY
  ];

  const key =
    rawKeys
      .map((k) => String(k || '').trim())
      .find((k) => k.length > 0) || '';

  const seenUrls = new Set();
  const candidates = [];

  for (const raw of rawUrls) {
    const cleanUrl = extractSupabaseRestUrl(raw);
    if (!cleanUrl || !key) continue;
    if (seenUrls.has(cleanUrl)) continue;
    seenUrls.add(cleanUrl);
    candidates.push({ cleanUrl, key });
  }

  return {
    candidates,
    primary: candidates[0] || { cleanUrl: '', key }
  };
}

export async function safeSupabaseFetch(url, options = {}, timeoutMs = 3200) {
  let origin = '';
  try {
    origin = new URL(url).origin;
    const cachedDead = isHostMarkedDead(origin);
    if (cachedDead) {
      return { ok: false, network: cachedDead, cached: true };
    }
  } catch {}

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    return { ok: true, response: resp };
  } catch (err) {
    const network = formatNetworkError(err);
    if (origin) markHostDeadIfDns(origin, network);
    return { ok: false, network };
  } finally {
    clearTimeout(timer);
  }
}

export async function getOrdersTableColumnsSafe(cleanUrl, supabaseKey) {
  const resWrap = await safeSupabaseFetch(
    `${cleanUrl}/rest/v1/`,
    {
      method: 'GET',
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Accept: 'application/openapi+json'
      }
    },
    2200
  );
  if (!resWrap.ok) {
    return { columns: null, networkError: resWrap.network };
  }
  try {
    if (!resWrap.response.ok) return { columns: null };
    const spec = await resWrap.response.json();
    const props = spec?.definitions?.orders?.properties || spec?.components?.schemas?.orders?.properties;
    if (props && typeof props === 'object') {
      return { columns: new Set(Object.keys(props)) };
    }
  } catch {}
  return { columns: null };
}

export async function insertIntoPrimarySupabaseOrders(fullFieldMap, fallbackFlexibleMap) {
  const { candidates } = resolvePrimarySupabaseCandidates();
  if (candidates.length === 0) {
    return {
      ok: false,
      configured: false,
      networkError: false,
      error: {
        message: 'Supabase environment variables (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY) are missing.'
      }
    };
  }

  let lastFailure = null;

  for (const { cleanUrl, key } of candidates) {
    const introspect = await getOrdersTableColumnsSafe(cleanUrl, key);
    if (introspect.networkError) {
      lastFailure = {
        ok: false,
        configured: true,
        networkError: true,
        host: cleanUrl,
        error: introspect.networkError
      };
      console.warn(`[Supabase] Host ${cleanUrl} unreachable during schema check (${introspect.networkError.message}); trying next candidate if available.`);
      continue;
    }

    const existingCols = introspect.columns;
    let recordToInsert;
    let conflictTarget = null;

    if (existingCols && existingCols.size > 0) {
      recordToInsert = {};
      for (const [col, val] of Object.entries(fullFieldMap)) {
        if (existingCols.has(col) && val !== undefined) {
          recordToInsert[col] = val;
        }
      }
      const fullPayloadObj = fullFieldMap.payload || fullFieldMap.raw_payload;
      for (const jsonCol of ['payload', 'order_data', 'raw_payload', 'data']) {
        if (existingCols.has(jsonCol) && !recordToInsert[jsonCol]) {
          recordToInsert[jsonCol] = fullPayloadObj;
        }
      }
      if (Object.keys(recordToInsert).length === 0) {
        return {
          ok: false,
          configured: true,
          networkError: false,
          status: 500,
          error: {
            message: `Supabase "orders" table exists at ${cleanUrl} but none of the expected columns matched.`,
            availableColumns: Array.from(existingCols)
          }
        };
      }
      if (existingCols.has('id') && recordToInsert.id) {
        conflictTarget = 'id';
      }
    } else {
      recordToInsert = { ...fallbackFlexibleMap };
      if (recordToInsert.id) conflictTarget = 'id';
    }

    const loopDeadline = Date.now() + 4500;
    let hostNetworkFailed = false;
    for (let attempt = 0; attempt < 15; attempt++) {
      if (Date.now() > loopDeadline) {
        return {
          ok: false,
          configured: true,
          networkError: true,
          host: cleanUrl,
          error: { message: 'Supabase insert deadline exceeded (4.5s)' }
        };
      }
      const endpoint = conflictTarget
        ? `${cleanUrl}/rest/v1/orders?on_conflict=${encodeURIComponent(conflictTarget)}`
        : `${cleanUrl}/rest/v1/orders`;

      const fetchRes = await safeSupabaseFetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: conflictTarget ? 'resolution=merge-duplicates,return=representation' : 'return=representation'
        },
        body: JSON.stringify(recordToInsert)
      });

      if (!fetchRes.ok) {
        hostNetworkFailed = true;
        lastFailure = {
          ok: false,
          configured: true,
          networkError: true,
          host: cleanUrl,
          error: fetchRes.network
        };
        break;
      }

      const resp = fetchRes.response;
      if (resp.ok) {
        const inserted = await resp.json().catch(() => null);
        return { ok: true, configured: true, host: cleanUrl, data: inserted };
      }

      const rawText = await resp.text().catch(() => '');
      let parsedErr;
      try {
        parsedErr = JSON.parse(rawText);
      } catch {
        parsedErr = { message: rawText, status: resp.status };
      }

      const msg = parsedErr?.message || rawText;
      const colMatch =
        msg.match(/Could not find the '([^']+)' column/i) ||
        msg.match(/column "([^"]+)" of relation "orders" does not exist/i);

      if (colMatch && colMatch[1] && colMatch[1] in recordToInsert) {
        const missingCol = colMatch[1];
        const nextPayload = { ...recordToInsert };
        delete nextPayload[missingCol];
        recordToInsert = nextPayload;
        if (missingCol === conflictTarget) conflictTarget = null;
        if (Object.keys(recordToInsert).length === 0) {
          return { ok: false, configured: true, networkError: false, status: resp.status, error: parsedErr };
        }
        continue;
      }

      if ((parsedErr?.code === '22P02' || /invalid input syntax/i.test(msg)) && 'id' in recordToInsert) {
        const nextPayload = { ...recordToInsert };
        delete nextPayload.id;
        recordToInsert = nextPayload;
        conflictTarget = null;
        continue;
      }

      return { ok: false, configured: true, networkError: false, status: resp.status, error: parsedErr };
    }

    if (hostNetworkFailed) {
      continue;
    }
  }

  return (
    lastFailure || {
      ok: false,
      configured: true,
      networkError: true,
      error: { message: 'Primary Supabase insert failed across all configured hosts.' }
    }
  );
}

function sanitizePostgrestInValues(ids) {
  const cleaned = [];
  for (const raw of ids) {
    const s = String(raw || '').trim();
    if (!s || s.length > 200) continue;
    cleaned.push(`"${s.replace(/["\\]/g, '')}"`);
  }
  return Array.from(new Set(cleaned)).slice(0, 400);
}

/**
 * Permanently deletes stored rows from Primary Supabase `orders` table WITHOUT dropping or modifying the table.
 * Also checks JSONB ID fields and verifies whether rows actually disappeared (detects RLS silent blocks).
 * mode: 'all' | 'selected'
 */
export async function deleteOrdersFromPrimarySupabase({ mode, ids = [] }) {
  const { candidates } = resolvePrimarySupabaseCandidates();
  if (candidates.length === 0) {
    return {
      ok: false,
      configured: false,
      deletedCount: 0,
      error: { message: 'Primary Supabase credentials not configured.' }
    };
  }

  let lastFailure = null;
  let totalDeletedAcrossHosts = 0;
  let anyHostSucceeded = false;

  for (const { cleanUrl, key } of candidates) {
    if (mode === 'all') {
      const filters = ['id=not.is.null', 'created_at=not.is.null', 'created_at=gte.1900-01-01T00:00:00Z'];
      let deletedCount = 0;
      let succeeded = false;
      let permissionDenied = false;

      for (const filter of filters) {
        const resWrap = await safeSupabaseFetch(
          `${cleanUrl}/rest/v1/orders?${filter}`,
          {
            method: 'DELETE',
            headers: {
              apikey: key,
              Authorization: `Bearer ${key}`,
              Prefer: 'return=representation'
            }
          },
          6000
        );

        if (!resWrap.ok) {
          lastFailure = { ok: false, configured: true, networkError: true, host: cleanUrl, error: resWrap.network };
          break;
        }

        const resp = resWrap.response;
        if (resp.ok) {
          const rows = await resp.json().catch(() => []);
          deletedCount = Array.isArray(rows) ? rows.length : 0;

          // Verify no rows were silently preserved by Supabase RLS
          const checkWrap = await safeSupabaseFetch(
            `${cleanUrl}/rest/v1/orders?select=id&limit=1`,
            {
              method: 'GET',
              headers: { apikey: key, Authorization: `Bearer ${key}` }
            },
            4000
          );
          if (checkWrap.ok && checkWrap.response.ok) {
            const remainingRows = await checkWrap.response.json().catch(() => []);
            if (Array.isArray(remainingRows) && remainingRows.length > 0) {
              lastFailure = {
                ok: false,
                configured: true,
                host: cleanUrl,
                error: {
                  message:
                    'Supabase RLS policy prevented permanent DELETE (rows still exist). Enable DELETE policy or configure SUPABASE_SERVICE_ROLE_KEY.'
                }
              };
              permissionDenied = true;
              break;
            }
          }

          succeeded = true;
          break;
        }

        const errText = await resp.text().catch(() => '');
        let parsedErr;
        try { parsedErr = JSON.parse(errText); } catch { parsedErr = { message: errText, status: resp.status }; }
        lastFailure = { ok: false, configured: true, networkError: false, host: cleanUrl, error: parsedErr };
        if (parsedErr?.code === '42501' || resp.status === 401 || resp.status === 403) {
          permissionDenied = true;
          break;
        }
      }

      if (succeeded) {
        anyHostSucceeded = true;
        totalDeletedAcrossHosts += deletedCount;
        continue;
      }
      if (permissionDenied) return lastFailure;
      continue;
    }

    if (mode === 'selected') {
      const quoted = sanitizePostgrestInValues(ids);
      if (quoted.length === 0) {
        return { ok: false, configured: true, deletedCount: 0, error: { message: 'No valid record IDs provided for deletion.' } };
      }
      const inList = `(${quoted.join(',')})`;
      const columnsToTry = [
        'id',
        'docket_id',
        'reference_code',
        'payload->>id',
        'payload->>orderId',
        'payload->>referenceCode',
        'raw_payload->>id',
        'raw_payload->>orderId',
        'order_data->>id',
        'order_data->>orderId',
        'data->>id'
      ];
      let totalDeleted = 0;
      let anySucceeded = false;
      let hostNetworkFailed = false;

      for (const col of columnsToTry) {
        const resWrap = await safeSupabaseFetch(
          `${cleanUrl}/rest/v1/orders?${col}=in.${encodeURIComponent(inList)}`,
          {
            method: 'DELETE',
            headers: {
              apikey: key,
              Authorization: `Bearer ${key}`,
              Prefer: 'return=representation'
            }
          },
          6000
        );

        if (!resWrap.ok) {
          hostNetworkFailed = true;
          lastFailure = { ok: false, configured: true, networkError: true, host: cleanUrl, error: resWrap.network };
          break;
        }

        const resp = resWrap.response;
        if (resp.ok) {
          anySucceeded = true;
          const rows = await resp.json().catch(() => []);
          if (Array.isArray(rows)) totalDeleted += rows.length;
        } else {
          const errText = await resp.text().catch(() => '');
          let parsedErr;
          try { parsedErr = JSON.parse(errText); } catch { parsedErr = { message: errText, status: resp.status }; }
          if (parsedErr?.code === '42501' || resp.status === 401 || resp.status === 403) {
            return { ok: false, configured: true, networkError: false, host: cleanUrl, error: parsedErr };
          }
          const isHarmlessTypeOrColErr =
            resp.status === 400 &&
            /invalid input syntax|does not exist|PGRST204|42703|22P02/i.test(
              `${parsedErr?.code || ''} ${parsedErr?.message || ''} ${errText}`
            );
          if (!isHarmlessTypeOrColErr) {
            lastFailure = { ok: false, configured: true, networkError: false, host: cleanUrl, error: parsedErr };
          }
        }
      }

      if (hostNetworkFailed) continue;
      if (anySucceeded) {
        anyHostSucceeded = true;
        totalDeletedAcrossHosts += totalDeleted;
      }
    }
  }

  if (anyHostSucceeded) {
    return { ok: true, configured: true, deletedCount: totalDeletedAcrossHosts };
  }

  return (
    lastFailure || {
      ok: false,
      configured: true,
      deletedCount: 0,
      error: { message: 'Primary Supabase delete failed across all configured hosts.' }
    }
  );
}


