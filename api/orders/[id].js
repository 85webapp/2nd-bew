/**
 * Vercel Serverless Function: /api/orders/[id]
 * Delegates dynamic order ID routes (PUT /api/orders/:id, GET /api/orders/:id)
 * directly to /api/orders handler with req.query.id populated.
 */

import ordersHandler from '../orders.js';

export default async function handler(req, res) {
  const rawId = req.query?.id || req.url?.split('?')[0]?.split('/').filter(Boolean).pop();
  if (rawId && !req.query?.id) {
    req.query = { ...(req.query || {}), id: decodeURIComponent(String(rawId)) };
  }
  return ordersHandler(req, res);
}
