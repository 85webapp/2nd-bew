/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CTC SYSTEM — Admin Panel Legal Compliance
 * Central Transaction & Compliance Processing Panel
 * Production-Ready without Mock Data
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Order, AuditLog, TelegramNotification, ConsentProofRecord } from './types';
import { INITIAL_ORDERS, INITIAL_AUDIT_LOGS, INITIAL_NOTIFICATIONS } from './utils/mockData';
import { DEFAULT_MASTER_KEY, autoDecryptFromUrl, decryptPayload } from './utils/crypto';
import { formatTelegramOrderMessage } from './utils/telegramFormatter';
import {
  separateConsentProofFromDecryptedPayload,
  postConsentProofToServer
} from './utils/consentProofClient';
import { stripEncryptedGarbageClient } from './utils/qaPayloadUtils';
import { subscribePdfDownloadToast, PdfDownloadToastEvent } from './utils/pdfDownload';
import { classifyOrder } from './utils/orderClassification';
import {
  buildCanonicalAttachmentsAndEsign,
  buildFormatDocumentRequestFromOrder,
  clearCachedFormattedDocument,
  computeFormatPayloadHash,
  sanitizeOrderForStorage
} from './utils/formatDocumentTypes';

// Components
import { Header } from './components/Header';
import { BottomNav, TabType } from './components/BottomNav';
import { OrdersView } from './components/OrdersView';
import { EditView } from './components/EditView';
import { UploadView } from './components/UploadView';
import { FormatsView } from './components/FormatsView';
import { DocumentErrorBoundary } from './components/DocumentRenderer';
import { ViewDocumentScreen } from './components/ViewDocumentScreen';
import { CompleteAadhaarView } from './components/CompleteAadhaarView';
import { SettingsView, SettingsSectionPage } from './components/SettingsView';
import { ProfileDrawerModal, ProfileSection } from './components/ProfileDrawerModal';
import { InboundPayloadModal } from './components/InboundPayloadModal';

import { ShieldCheck, X, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

const STORAGE_ORDERS_KEY = 'ctc_orders_prod_v4';
const STORAGE_LOGS_KEY = 'ctc_audit_logs_prod_v4';
const STORAGE_TG_KEY = 'ctc_notifications_prod_v4';

export default function App() {
  // Application State: Genuine persistent data only
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      // Clean legacy mock orders if any
      const legacy = localStorage.getItem('ctc_orders_v3');
      if (legacy && legacy.includes('WA-DL-2001')) {
        localStorage.removeItem('ctc_orders_v3');
      }
      const saved = localStorage.getItem(STORAGE_ORDERS_KEY);
      if (!saved) return INITIAL_ORDERS;
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed)
        ? parsed.map((o: any) =>
            o && o.status !== 'pending_decryption' ? stripEncryptedGarbageClient(o) : o
          )
        : INITIAL_ORDERS;
    } catch {
      return INITIAL_ORDERS;
    }
  });

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LOGS_KEY);
      return saved ? JSON.parse(saved) : INITIAL_AUDIT_LOGS;
    } catch {
      return INITIAL_AUDIT_LOGS;
    }
  });

  const [notifications, setNotifications] = useState<TelegramNotification[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TG_KEY);
      return saved ? JSON.parse(saved) : INITIAL_NOTIFICATIONS;
    } catch {
      return INITIAL_NOTIFICATIONS;
    }
  });

  // Master Key & Configuration
  const [masterKey, setMasterKey] = useState<string>(() => {
    return localStorage.getItem('ctc_master_key_v4') || DEFAULT_MASTER_KEY;
  });

  const [telegramToken, setTelegramToken] = useState<string>(() => {
    return localStorage.getItem('ctc_tg_token_v4') || '';
  });

  const [telegramChatId, setTelegramChatId] = useState<string>(() => {
    return localStorage.getItem('ctc_tg_chat_id_v4') || '@Quadtrix_Ops_Alerts';
  });

  // Navigation (4 Tabs: orders, edit, upload, formats)
  const [activeTab, setActiveTab] = useState<TabType>('orders');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(orders[0] || null);

  // Dedicated Full-Page View Screen Order
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [completingAadhaarOrder, setCompletingAadhaarOrder] = useState<Order | null>(null);

  // Modals & dedicated full-page states
  const [isSettingsPageOpen, setIsSettingsPageOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionPage>('hub');
  const [settingsMatchedOrder, setSettingsMatchedOrder] = useState<Order | null>(null);
  const [settingsSelectedProof, setSettingsSelectedProof] = useState<ConsentProofRecord | null>(null);
  const [settingsNavTick, setSettingsNavTick] = useState(0);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [profileSection, setProfileSection] = useState<ProfileSection>('hub');
  const [profileNavTick, setProfileNavTick] = useState(0);
  const [formatsEsignTab, setFormatsEsignTab] = useState<'send' | 'status'>('send');
  const [formatsStatusSubTab, setFormatsStatusSubTab] = useState<'link' | 'status'>('link');
  const [isUnlockerOpen, setIsUnlockerOpen] = useState(false);
  const [autoDecryptNotice, setAutoDecryptNotice] = useState<string | null>(null);
  const [ordersSyncWarning, setOrdersSyncWarning] = useState<string | null>(null);
  const [isSyncingOrders, setIsSyncingOrders] = useState(false);
  const [pdfToast, setPdfToast] = useState<PdfDownloadToastEvent | null>(null);
  const [exitToastVisible, setExitToastVisible] = useState(false);
  const viewReturnTargetRef = useRef<'profile' | 'settings' | null>(null);
  const lastBackHomePressRef = useRef<number>(0);

  const deletedTrackerRef = useRef<{ allClearedAt: number; ids: Map<string, number> }>({
    allClearedAt: 0,
    ids: new Map()
  });

  // Subscribe to PDF download toast feedback events
  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribePdfDownloadToast((evt) => {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      setPdfToast(evt);
      if (evt.phase === 'success') {
        hideTimer = setTimeout(() => setPdfToast(null), 3200);
      } else if (evt.phase === 'error') {
        hideTimer = setTimeout(() => setPdfToast(null), 6000);
      }
    });
    return () => {
      if (hideTimer) clearTimeout(hideTimer);
      unsub();
    };
  }, []);

  const filterOutRecentlyDeleted = (list: Order[], fetchStartedAt: number): Order[] => {
    const tracker = deletedTrackerRef.current;
    if (tracker.allClearedAt > fetchStartedAt) {
      return [];
    }
    const now = Date.now();
    return list.filter((o) => {
      if (!o?.id) return false;
      const deletedAt = tracker.ids.get(o.id);
      if (deletedAt && (deletedAt > fetchStartedAt || now - deletedAt < 60_000)) {
        return false;
      }
      return true;
    });
  };

  // Helper to generate next sequential CTC-2026-XXXX ID
  const getNextSequentialId = (currentOrders: Order[]) => {
    const maxNum = currentOrders.reduce((max, o) => {
      const match = o.id.match(/CTC-2026-(\d+)/);
      if (match) {
        return Math.max(max, parseInt(match[1], 10));
      }
      return max;
    }, 2000);
    return `CTC-2026-${maxNum + 1}`;
  };

  // Save to localStorage (debounced + sanitize raw base64 blobs & ciphertext properly)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const compactOrders = orders.map((o) => sanitizeOrderForStorage(o));
        localStorage.setItem(STORAGE_ORDERS_KEY, JSON.stringify(compactOrders));
      } catch (e) {
        console.warn('localStorage quota skipped for oversized payload:', e);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [orders]);

  // Step-by-step Phone / Browser Back Button navigation + Double-Back on Orders Home to exit
  const stepBackRef = useRef<() => boolean>(() => false);
  stepBackRef.current = () => {
    if (isUnlockerOpen) {
      setIsUnlockerOpen(false);
      return true;
    }
    if (completingAadhaarOrder) {
      setCompletingAadhaarOrder(null);
      return true;
    }
    if (viewingOrder) {
      setViewingOrder(null);
      if (viewReturnTargetRef.current === 'profile') {
        viewReturnTargetRef.current = null;
        setIsProfileOpen(true);
      } else if (viewReturnTargetRef.current === 'settings') {
        viewReturnTargetRef.current = null;
        setIsSettingsPageOpen(true);
      }
      return true;
    }
    if (isProfileOpen) {
      if (profileSection !== 'hub') {
        setProfileSection('hub');
        return true;
      }
      setIsProfileOpen(false);
      return true;
    }
    if (isSettingsPageOpen) {
      if (settingsSection === 'final_documents' && settingsMatchedOrder) {
        setSettingsMatchedOrder(null);
        return true;
      }
      if (settingsSection === 'proof' && settingsSelectedProof) {
        setSettingsSelectedProof(null);
        return true;
      }
      if (settingsSection !== 'hub') {
        setSettingsSection('hub');
        return true;
      }
      setIsSettingsPageOpen(false);
      return true;
    }
    if (activeTab === 'formats') {
      if (formatsEsignTab === 'status') {
        if (formatsStatusSubTab === 'status') {
          setFormatsStatusSubTab('link');
          return true;
        }
        setFormatsEsignTab('send');
        return true;
      }
      setActiveTab('orders');
      return true;
    }
    if (activeTab !== 'orders') {
      setActiveTab('orders');
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.history) return;
    let exitToastTimer: ReturnType<typeof setTimeout> | null = null;
    let allowingExit = false;

    const ensureGuardHistory = () => {
      try {
        if (!window.history.state?.ctcGuard) {
          const url = window.location.pathname + window.location.search + window.location.hash;
          window.history.replaceState({ ctcGuard: 'exit' }, document.title, url);
          window.history.pushState({ ctcGuard: 'app' }, document.title, url);
        }
      } catch {
        // Ignore restricted history API environments
      }
    };

    ensureGuardHistory();

    const handlePopState = () => {
      if (allowingExit) return;

      const steppedBack = stepBackRef.current();
      if (steppedBack) {
        setExitToastVisible(false);
        try {
          const url = window.location.pathname + window.location.search + window.location.hash;
          window.history.pushState({ ctcGuard: 'app' }, document.title, url);
        } catch {}
        return;
      }

      const now = Date.now();
      if (now - lastBackHomePressRef.current < 2200) {
        allowingExit = true;
        setExitToastVisible(false);
        try {
          window.history.back();
        } catch {}
        return;
      }

      lastBackHomePressRef.current = now;
      setExitToastVisible(true);
      if (exitToastTimer) clearTimeout(exitToastTimer);
      exitToastTimer = setTimeout(() => {
        setExitToastVisible(false);
      }, 2200);

      try {
        const url = window.location.pathname + window.location.search + window.location.hash;
        window.history.pushState({ ctcGuard: 'app' }, document.title, url);
      } catch {}
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (exitToastTimer) clearTimeout(exitToastTimer);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LOGS_KEY, JSON.stringify(auditLogs));
      localStorage.setItem(STORAGE_TG_KEY, JSON.stringify(notifications));
      localStorage.setItem('ctc_master_key_v4', masterKey);
      localStorage.setItem('ctc_tg_token_v4', telegramToken);
      localStorage.setItem('ctc_tg_chat_id_v4', telegramChatId);
    } catch (e) {
      console.error('Failed to sync state', e);
    }
  }, [auditLogs, notifications, masterKey, telegramToken, telegramChatId]);

  // Synchronize masterKey with backend server for automated server-side decryption
  useEffect(() => {
    if (masterKey) {
      fetch('/api/config/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: masterKey })
      }).catch(() => {});
    }
  }, [masterKey]);

  // Real-Time Server-Sent Events (SSE) Listener for instant inbound orders from Website A
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/orders/stream');
      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'NEW_ORDER' && data.order) {
            const newOrder: Order = data.order;
            setOrders(prev => {
              const exists = prev.some(o => o.id === newOrder.id);
              if (exists) {
                return prev.map(o => o.id === newOrder.id ? newOrder : o);
              }
              return [newOrder, ...prev];
            });
            setSelectedOrder(newOrder);
            setActiveTab('orders');
            setAutoDecryptNotice(`⚡ नया ऑर्डर आ चुका है: ${newOrder.id} (${newOrder.clientName})`);
            setTimeout(() => setAutoDecryptNotice(null), 8000);
          } else if (data.type === 'ORDER_UPDATED' && data.order) {
            const updatedOrder: Order = data.order;
            setOrders(prev => {
              const exists = prev.some(o => o.id === updatedOrder.id);
              if (exists) {
                return prev.map(o => o.id === updatedOrder.id ? updatedOrder : o);
              }
              return [updatedOrder, ...prev];
            });
            setSelectedOrder(prev => (prev?.id === updatedOrder.id ? updatedOrder : prev));
            setViewingOrder(prev => (prev?.id === updatedOrder.id ? updatedOrder : prev));
          }
        } catch {}
      };
    } catch {}

    return () => {
      if (es) es.close();
    };
  }, []);

  // Keep selectedOrder initialized and synchronized with the latest order snapshot
  useEffect(() => {
    if (orders.length === 0) return;
    if (!selectedOrder) {
      setSelectedOrder(orders[0]);
      return;
    }
    const latest = orders.find((o) => o.id === selectedOrder.id);
    if (latest && latest !== selectedOrder) {
      setSelectedOrder(latest);
    }
  }, [orders, selectedOrder]);

  // Persist order edits/creation to backend Neon PostgreSQL (/api/orders)
  const persistOrderToBackend = (order: Order) => {
    const clean = sanitizeOrderForStorage(order);
    fetch(`/api/orders?id=${encodeURIComponent(clean.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clean)
    }).catch(() => {});
  };

  // Bounded non-blocking background auto-format runner (per order_id, zero infinite loops)
  const formatRetryTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const formatInFlightHashRef = useRef<Map<string, string>>(new Map());
  const latestOrdersRef = useRef<Order[]>(orders);
  latestOrdersRef.current = orders;

  const cancelBackgroundFormat = useCallback((orderId: string) => {
    const existingTimer = formatRetryTimersRef.current.get(orderId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      formatRetryTimersRef.current.delete(orderId);
    }
    formatInFlightHashRef.current.delete(orderId);
  }, []);

  useEffect(() => {
    return () => {
      formatRetryTimersRef.current.forEach((t) => clearTimeout(t));
      formatRetryTimersRef.current.clear();
    };
  }, []);

  const isEligibleLegalForm = (order: Order): boolean => {
    const meta = classifyOrder(order);
    return meta.category === 'legal' && meta.submissionKind !== 'request';
  };

  const patchOrderStateAndPersist = useCallback((orderId: string, patchFn: (curr: Order) => Order | null) => {
    let updated: Order | null = null;
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const next = patchFn(o);
        if (!next) return o;
        updated = next;
        return next;
      })
    );
    if (updated) {
      const finalized = updated as Order;
      setSelectedOrder((curr) => (curr?.id === orderId ? finalized : curr));
      setViewingOrder((curr) => (curr?.id === orderId ? finalized : curr));
      persistOrderToBackend(finalized);
    }
  }, []);

  // Manual Proofread Architecture:
  // Auto-AI formatting on order ingest/decrypt/edit is intentionally disabled.
  // Orders render an instant deterministic A4 draft (zero AI). Users click "Send to AI" manually.
  const enqueueAutoFormatIfNeeded = useCallback(
    async (order: Order, forceInvalidate = false) => {
      if (!order?.id || !isEligibleLegalForm(order)) return;
      const reqPayload = buildFormatDocumentRequestFromOrder(order);
      const hash = await computeFormatPayloadHash(reqPayload);
      if (!forceInvalidate && order.dataHash === hash) {
        return;
      }
      cancelBackgroundFormat(order.id);
      if (forceInvalidate || (order.formattedDoc?.forHash && order.formattedDoc.forHash !== hash)) {
        clearCachedFormattedDocument(order.id);
      }
      patchOrderStateAndPersist(order.id, (curr) => {
        const shouldClear = forceInvalidate || (curr.formattedDoc?.forHash && curr.formattedDoc.forHash !== hash);
        return {
          ...curr,
          dataHash: hash,
          formattedDoc: shouldClear ? null : curr.formattedDoc,
          formatStatus: shouldClear ? 'ready_raw' : (curr.formattedDoc ? curr.formatStatus : 'ready_raw'),
          formatError: undefined,
          formatNextRetryAt: undefined
        };
      });
    },
    [cancelBackgroundFormat, patchOrderStateAndPersist]
  );

  // Helper to merge remote orders into state only when actual changes exist & never clobber newer local edits
  const mergeRemoteOrders = (prev: Order[], incoming: Order[]): Order[] => {
    if (!Array.isArray(incoming) || incoming.length === 0) return prev;
    const prevMap = new Map<string, Order>(prev.map((o) => [o.id, o]));
    const orderMap = new Map<string, Order>();
    let changed = false;

    for (const srv of incoming) {
      const loc = prevMap.get(srv.id);
      if (loc) {
        const locTime = Date.parse(loc.updatedAt || loc.createdAt || '0') || 0;
        const srvTime = Date.parse(srv.updatedAt || srv.createdAt || '0') || 0;
        // Keep local copy if it is strictly newer, already has verified e-Stamp overlay, OR has a newer Gemini formattedDoc for the same hash
        const keepLocal =
          locTime > srvTime ||
          (Boolean(loc.stampData?.verified) && !srv.stampData?.verified) ||
          (loc.formatStatus === 'ready' && srv.formatStatus !== 'ready' && loc.dataHash === srv.dataHash);
        const chosen = keepLocal ? loc : srv;
        if (
          chosen === loc ||
          (loc.updatedAt === srv.updatedAt &&
            loc.status === srv.status &&
            loc.dataHash === srv.dataHash &&
            loc.formatStatus === srv.formatStatus &&
            loc.formatNextRetryAt === srv.formatNextRetryAt &&
            loc.formattedDoc?.forHash === srv.formattedDoc?.forHash &&
            loc.clientName === srv.clientName &&
            loc.clientPhone === srv.clientPhone &&
            loc.clientEmail === srv.clientEmail &&
            loc.formName === srv.formName &&
            loc.stampDutyValue === srv.stampDutyValue &&
            Boolean(loc.legalData) === Boolean(srv.legalData) &&
            Boolean(loc.registrationData) === Boolean(srv.registrationData) &&
            (loc.uploadedFiles?.length || 0) === (srv.uploadedFiles?.length || 0) &&
            (loc.legalData?.structuredBlocks?.length || 0) === (srv.legalData?.structuredBlocks?.length || 0) &&
            Boolean(loc.legalData?.aiFormatted) === Boolean(srv.legalData?.aiFormatted) &&
            loc.legalData?.aiFormattedAt === srv.legalData?.aiFormattedAt &&
            Boolean(loc.stampData?.verified) === Boolean(srv.stampData?.verified) &&
            loc.stampData?.scanUrl === srv.stampData?.scanUrl &&
            loc.stampData?.pdfUrl === srv.stampData?.pdfUrl &&
            loc.stampData?.blankStartPercent === srv.stampData?.blankStartPercent &&
            loc.stampData?.blankEndPercent === srv.stampData?.blankEndPercent &&
            loc.stampData?.leftPaddingPercent === srv.stampData?.leftPaddingPercent &&
            loc.stampData?.rightPaddingPercent === srv.stampData?.rightPaddingPercent &&
            JSON.stringify(loc.rawPayload?.qaDocument || null) === JSON.stringify(srv.rawPayload?.qaDocument || null) &&
            JSON.stringify(loc.canonicalEsign || null) === JSON.stringify(srv.canonicalEsign || null) &&
            JSON.stringify(loc.esignStatus || null) === JSON.stringify(srv.esignStatus || null))
        ) {
          orderMap.set(srv.id, loc);
        } else {
          changed = true;
          orderMap.set(srv.id, chosen);
        }
      } else {
        changed = true;
        orderMap.set(srv.id, srv);
      }
    }

    for (const loc of prev) {
      if (!orderMap.has(loc.id)) {
        orderMap.set(loc.id, loc);
      }
    }

    if (!changed && orderMap.size === prev.length) {
      return prev;
    }
    return Array.from(orderMap.values()).sort(
      (a, b) => (Date.parse(b.createdAt || '0') || 0) - (Date.parse(a.createdAt || '0') || 0)
    );
  };

  // Helper to replace orders when backend DB is authoritative (still preserves brand-new unsent local orders <15s old)
  const syncAuthoritativeRemoteOrders = (prev: Order[], incoming: Order[], fetchStartedAt: number): Order[] => {
    const filteredIncoming = filterOutRecentlyDeleted(incoming, fetchStartedAt);
    const prevMap = new Map<string, Order>(prev.map((o) => [o.id, o]));
    const orderMap = new Map<string, Order>();

    for (const srv of filteredIncoming) {
      const loc = prevMap.get(srv.id);
      if (loc) {
        const locTime = Date.parse(loc.updatedAt || loc.createdAt || '0') || 0;
        const srvTime = Date.parse(srv.updatedAt || srv.createdAt || '0') || 0;
        const keepLocal =
          locTime > srvTime ||
          (Boolean(loc.stampData?.verified) && !srv.stampData?.verified);
        orderMap.set(srv.id, keepLocal ? loc : srv);
      } else {
        orderMap.set(srv.id, srv);
      }
    }

    const now = Date.now();
    for (const loc of prev) {
      if (!orderMap.has(loc.id)) {
        const deletedAt = deletedTrackerRef.current.ids.get(loc.id);
        const wasClearedAll = deletedTrackerRef.current.allClearedAt > 0;
        const createdMs = Date.parse(loc.createdAt || '0') || 0;
        if (!deletedAt && !wasClearedAll && now - createdMs < 15_000) {
          orderMap.set(loc.id, loc);
        }
      }
    }

    const nextList = Array.from(orderMap.values()).sort(
      (a, b) => (Date.parse(b.createdAt || '0') || 0) - (Date.parse(a.createdAt || '0') || 0)
    );
    if (
      nextList.length === prev.length &&
      nextList.every((item, idx) => item === prev[idx])
    ) {
      return prev;
    }
    return nextList;
  };

  const refreshOrders = useCallback(async (force = false) => {
    if (!force && typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    if (force) setIsSyncingOrders(true);
    const fetchStartedAt = Date.now();
    try {
      const serverRes = await fetch('/api/orders', {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (serverRes.ok) {
        const serverData = await serverRes.json();
        if (serverData.warning) {
          setOrdersSyncWarning(String(serverData.warning));
        } else if (serverData.success) {
          setOrdersSyncWarning(null);
        }
        if (serverData.success && Array.isArray(serverData.orders)) {
          if (serverData.configured) {
            setOrders((prev) => syncAuthoritativeRemoteOrders(prev, serverData.orders, fetchStartedAt));
            return;
          }
          const filtered = filterOutRecentlyDeleted(serverData.orders, fetchStartedAt);
          if (filtered.length > 0) {
            setOrders((prev) => mergeRemoteOrders(prev, filtered));
          }
          return;
        }
      } else {
        setOrdersSyncWarning(`Orders endpoint returned HTTP ${serverRes.status}`);
      }
    } catch {
      // server fetch fallback
    } finally {
      if (force) setIsSyncingOrders(false);
    }
  }, []);

  // Sync with Backend Server (Neon PostgreSQL) on startup, focus, and background interval (every 15s when visible)
  useEffect(() => {
    refreshOrders(false);
    const interval = setInterval(() => refreshOrders(false), 15000);
    const handleFocus = () => refreshOrders(false);
    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [refreshOrders]);

  // Auto-decrypt only when pending orders actually exist
  const pendingDecryptionIds = orders
    .filter((o) => o.status === 'pending_decryption' && Boolean(o.encryptedPayload))
    .map((o) => o.id)
    .join(',');

  useEffect(() => {
    if (!masterKey || !pendingDecryptionIds) return;
    orders.forEach(async (order) => {
      if (order.status === 'pending_decryption' && order.encryptedPayload) {
        const res = await decryptPayload(order.encryptedPayload, masterKey);
        if (res.success && res.data) {
          const cleanResData = stripEncryptedGarbageClient(res.data);
          const untouchedDecrypted = JSON.parse(JSON.stringify(cleanResData));
          const { sanitizedData: decryptedData, extractedConsentPayload } = separateConsentProofFromDecryptedPayload(cleanResData);
          if (extractedConsentPayload) {
            postConsentProofToServer({
              ...extractedConsentPayload,
              documentId: extractedConsentPayload.documentId || order.id,
              customerName: extractedConsentPayload.customerName || decryptedData.clientName || order.clientName
            });
          }
          let updatedTarget: Order | null = null;
          setOrders((prev) =>
            prev.map((o) => {
              if (o.id === order.id) {
                const { encryptedPayload: _dropCipher, ...restOrder } = o;
                updatedTarget = {
                  ...restOrder,
                  status: 'decrypted',
                  clientName: decryptedData.clientName || decryptedData.party1?.fullName || o.clientName,
                  formName: decryptedData.formName || decryptedData.documentTitle || o.formName,
                  clientPhone: decryptedData.clientPhone || decryptedData.party1?.phone || o.clientPhone,
                  clientEmail: decryptedData.clientEmail || decryptedData.party1?.email || o.clientEmail,
                  stampDutyValue: Number(decryptedData.stampDutyValue || decryptedData.stampDutyAmount || o.stampDutyValue),
                  legalData: decryptedData.legalData || (decryptedData.party1 ? decryptedData : o.legalData),
                  registrationData: decryptedData.registrationData || o.registrationData,
                  rawPayload: {
                    ...decryptedData
                  },
                  updatedAt: new Date().toISOString()
                };
                return updatedTarget;
              }
              return o;
            })
          );
          if (updatedTarget) {
            const finalized = sanitizeOrderForStorage(updatedTarget);
            persistOrderToBackend(finalized);
            void enqueueAutoFormatIfNeeded(finalized, false);
          }
        }
      }
    });
  }, [pendingDecryptionIds, masterKey]);

  // AUTO-DECRYPTION ON APP LOAD (?payload=... or ?data=...)
  useEffect(() => {
    const checkUrlPayload = async () => {
      if (!window.location.search) return;

      const result = await autoDecryptFromUrl(window.location.search, masterKey);
      if (result.detected && result.result) {
        const cleanResult = stripEncryptedGarbageClient(result.result);
        const untouchedDecrypted = JSON.parse(JSON.stringify(cleanResult));
        const { sanitizedData, extractedConsentPayload } = separateConsentProofFromDecryptedPayload(cleanResult);
        const unlockedOrder = sanitizedData as Order;
        delete unlockedOrder.encryptedPayload;
        
        // Assign sequential CTC-2026-XXXX format ID
        if (!unlockedOrder.id || !unlockedOrder.id.startsWith('CTC-2026-')) {
          unlockedOrder.id = getNextSequentialId(orders);
        }
        unlockedOrder.source = 'Website A';
        unlockedOrder.status = 'decrypted';
        unlockedOrder.rawPayload = {
          ...(unlockedOrder.rawPayload || {}),
          ...sanitizedData
        };

        if (extractedConsentPayload) {
          postConsentProofToServer({
            ...extractedConsentPayload,
            documentId: extractedConsentPayload.documentId || unlockedOrder.id,
            customerName: extractedConsentPayload.customerName || unlockedOrder.clientName || 'Client'
          });
        }

        const cleanUnlocked = sanitizeOrderForStorage(unlockedOrder);
        setOrders(prev => {
          const exists = prev.some(o => o.id === cleanUnlocked.id);
          return exists ? prev.map(o => o.id === cleanUnlocked.id ? cleanUnlocked : o) : [cleanUnlocked, ...prev];
        });

        setSelectedOrder(cleanUnlocked);
        setAutoDecryptNotice(`Order ${cleanUnlocked.id} successfully unlocked and decrypted from Website A!`);
        setTimeout(() => setAutoDecryptNotice(null), 6000);

        addAuditLog({
          type: 'payload_decrypted',
          orderId: cleanUnlocked.id,
          message: `Inbound order ${cleanUnlocked.id} auto-decrypted using AES-256 Master Key from Website A.`,
          status: 'success'
        });

        // Persist to Neon PostgreSQL via backend API & kick off non-blocking background Gemini format
        persistOrderToBackend(cleanUnlocked);
        void enqueueAutoFormatIfNeeded(cleanUnlocked, false);

        // Broadcast formatted message to Telegram
        const telegramFormattedMsg = formatTelegramOrderMessage(cleanUnlocked);
        sendTelegramNotification(telegramFormattedMsg);

        window.history.replaceState({}, document.title, window.location.pathname);
      }
    };

    checkUrlPayload();
  }, [masterKey]);

  // Helper to append audit log
  const addAuditLog = (entry: Omit<AuditLog, 'id' | 'timestamp'>) => {
    const newLog: AuditLog = {
      ...entry,
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString()
    };
    setAuditLogs(prev => [newLog, ...prev]);
  };

  // Helper to send Telegram notification
  const sendTelegramNotification = async (messageText: string, channel: string = telegramChatId) => {
    const newNotification: TelegramNotification = {
      id: `tg-${Date.now()}`,
      timestamp: new Date().toISOString(),
      orderId: selectedOrder?.id || 'SYSTEM',
      clientName: selectedOrder?.clientName || 'Client',
      serviceName: selectedOrder?.formName || 'CTC Compliance Stream',
      category: selectedOrder?.category || 'legal',
      channel,
      status: telegramToken ? 'Delivered' : 'Simulated',
      messageText
    };

    setNotifications(prev => [newNotification, ...prev]);

    // Dispatch to server /api/notify
    try {
      await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: selectedOrder?.id,
          clientName: selectedOrder?.clientName,
          serviceName: selectedOrder?.formName,
          category: selectedOrder?.category,
          message: messageText,
          channel
        })
      });
    } catch {
      // Offline fallback
    }
  };

  // Ingest newly unlocked order from InboundPayloadModal
  const handleIngestOrder = (newOrder: Order) => {
    const cleanNew = sanitizeOrderForStorage(newOrder);
    cancelBackgroundFormat(cleanNew.id);
    clearCachedFormattedDocument(cleanNew.id);
    setOrders(prev => {
      const exists = prev.some(o => o.id === cleanNew.id);
      return exists ? prev.map(o => o.id === cleanNew.id ? cleanNew : o) : [cleanNew, ...prev];
    });
    setSelectedOrder(cleanNew);

    addAuditLog({
      type: 'payload_decrypted',
      orderId: cleanNew.id,
      message: `Inbound order ${cleanNew.id} successfully decrypted with Secret Key.`,
      status: 'success'
    });

    // Persist immediately without blocking UI, then calculate dataHash & auto-format in background
    persistOrderToBackend(cleanNew);
    void enqueueAutoFormatIfNeeded(cleanNew, false);
  };

  // Update order in state (isolates Upload/e-Sign/format-status updates from dataHash edits)
  const handleSaveOrder = (updatedOrder: Order) => {
    const prevOrder = latestOrdersRef.current.find((o) => o.id === updatedOrder.id);
    const { canonicalAttachments, canonicalEsign } = buildCanonicalAttachmentsAndEsign(updatedOrder);

    // Build Edit Report / Change History entry for Settings -> Data Folder (never shown in legal doc)
    const editChanges: Array<{ field: string; before: string; after: string }> = [];
    if (prevOrder) {
      const compareVal = (field: string, beforeVal: unknown, afterVal: unknown) => {
        const b = String(beforeVal ?? '').trim();
        const a = String(afterVal ?? '').trim();
        if (b !== a) {
          editChanges.push({ field, before: b.slice(0, 180), after: a.slice(0, 180) });
        }
      };
      compareVal('Client Name', prevOrder.clientName, updatedOrder.clientName);
      compareVal('Client Phone', prevOrder.clientPhone, updatedOrder.clientPhone);
      compareVal('Client Email', prevOrder.clientEmail, updatedOrder.clientEmail);
      compareVal('Form Name', prevOrder.formName, updatedOrder.formName);
      compareVal('State', prevOrder.state, updatedOrder.state);
      compareVal('Stamp Duty', prevOrder.stampDutyValue, updatedOrder.stampDutyValue);
      compareVal('Stamp Duty Paid By', prevOrder.stampDutyPaidBy, updatedOrder.stampDutyPaidBy);
      compareVal('Status', prevOrder.status, updatedOrder.status);
      compareVal('Execution Date', prevOrder.legalData?.executionDate, updatedOrder.legalData?.executionDate);
      compareVal('Execution Place', prevOrder.legalData?.executionPlace, updatedOrder.legalData?.executionPlace);
      compareVal('First Party Name', prevOrder.legalData?.party1?.fullName, updatedOrder.legalData?.party1?.fullName);
      compareVal('First Party Father/Husband', prevOrder.legalData?.party1?.relativeName, updatedOrder.legalData?.party1?.relativeName);
      compareVal('First Party Address', prevOrder.legalData?.party1?.address, updatedOrder.legalData?.party1?.address);
      compareVal('First Party Mobile', prevOrder.legalData?.party1?.phone, updatedOrder.legalData?.party1?.phone);
      compareVal('First Party Email', prevOrder.legalData?.party1?.email, updatedOrder.legalData?.party1?.email);
      compareVal('First Party PAN', prevOrder.legalData?.party1?.pan, updatedOrder.legalData?.party1?.pan);
      compareVal('First Party Aadhaar', prevOrder.legalData?.party1?.aadhaar || prevOrder.legalData?.party1?.aadhaarLast4, updatedOrder.legalData?.party1?.aadhaar || updatedOrder.legalData?.party1?.aadhaarLast4);
      compareVal('Second Party Name', prevOrder.legalData?.party2?.fullName, updatedOrder.legalData?.party2?.fullName);
      compareVal('Second Party Aadhaar', prevOrder.legalData?.party2?.aadhaar || prevOrder.legalData?.party2?.aadhaarLast4, updatedOrder.legalData?.party2?.aadhaar || updatedOrder.legalData?.party2?.aadhaarLast4);
      compareVal('e-Stamp UIN', prevOrder.stampData?.uin, updatedOrder.stampData?.uin);
      compareVal('AI Model', prevOrder.formattedDoc?.model, updatedOrder.formattedDoc?.model);
      compareVal('AI Formatted At', prevOrder.formattedDoc?.formattedAt, updatedOrder.formattedDoc?.formattedAt);
    }

    const existingHistory = Array.isArray(updatedOrder.editHistory)
      ? updatedOrder.editHistory
      : Array.isArray(prevOrder?.editHistory)
      ? prevOrder!.editHistory!
      : [];

    const nextHistory =
      editChanges.length > 0
        ? [
            {
              id: `edit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              timestamp: new Date().toISOString(),
              source:
                updatedOrder.formattedDoc?.formattedAt !== prevOrder?.formattedDoc?.formattedAt &&
                Boolean(updatedOrder.formattedDoc)
                  ? ('ai_proofread' as const)
                  : updatedOrder.stampData?.uin !== prevOrder?.stampData?.uin
                  ? ('stamp_upload' as const)
                  : updatedOrder.status !== prevOrder?.status && editChanges.length === 1
                  ? ('status_change' as const)
                  : ('edit_save' as const),
              summary:
                updatedOrder.formattedDoc?.formattedAt !== prevOrder?.formattedDoc?.formattedAt &&
                Boolean(updatedOrder.formattedDoc)
                  ? `AI proofread applied (${updatedOrder.formattedDoc?.model || updatedOrder.formattedDoc?.source})`
                  : updatedOrder.stampData?.uin !== prevOrder?.stampData?.uin
                  ? `e-Stamp updated (${updatedOrder.stampData?.uin || 'removed'})`
                  : `Order updated (${editChanges.length} ${editChanges.length === 1 ? 'change' : 'changes'})`,
              changes: editChanges.slice(0, 20)
            },
            ...existingHistory
          ].slice(0, 30)
        : existingHistory;

    const mergedClean: Order = {
      ...sanitizeOrderForStorage(updatedOrder),
      canonicalAttachments,
      ...(canonicalEsign ? { canonicalEsign } : {}),
      ...(nextHistory.length > 0 ? { editHistory: nextHistory } : {})
    };

    setOrders(prev => prev.map(o => o.id === mergedClean.id ? mergedClean : o));
    if (selectedOrder?.id === mergedClean.id) {
      setSelectedOrder(mergedClean);
    }
    if (viewingOrder?.id === mergedClean.id) {
      setViewingOrder(mergedClean);
    }
    addAuditLog({
      type: 'field_modified',
      orderId: mergedClean.id,
      message: `Order ${mergedClean.id} updated and saved.`,
      status: 'success'
    });

    // Persist edits immediately
    persistOrderToBackend(mergedClean);

    // Only invalidate formattedDoc & re-queue Gemini if actual form dataHash changed!
    // Upload e-Stamp / e-Sign updates / format-status writes keep dataHash & formattedDoc untouched.
    void (async () => {
      if (!isEligibleLegalForm(mergedClean)) return;
      const nextHash = await computeFormatPayloadHash(buildFormatDocumentRequestFromOrder(mergedClean));
      const prevHash =
        prevOrder?.dataHash ||
        (prevOrder ? await computeFormatPayloadHash(buildFormatDocumentRequestFromOrder(prevOrder)) : '');

      if (prevHash && prevHash === nextHash) {
        // Non-data update (e.g. e-Stamp upload, e-Sign status, or ViewDocumentScreen caching formattedDoc)
        if (!mergedClean.dataHash) {
          patchOrderStateAndPersist(mergedClean.id, (curr) => ({ ...curr, dataHash: nextHash }));
        }
        return;
      }

      // Data actually changed -> invalidate stale formattedDoc & localStorage cache, then queue background format
      await enqueueAutoFormatIfNeeded({ ...mergedClean, dataHash: nextHash }, true);
    })();
  };

  // Confirm order
  const handleConfirmOrder = (orderId: string) => {
    let targetOrd: Order | undefined;
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        targetOrd = {
          ...o,
          status: 'confirmed',
          updatedAt: new Date().toISOString()
        };
        return targetOrd;
      }
      return o;
    }));

    if (targetOrd) {
      persistOrderToBackend(targetOrd);
    }

    addAuditLog({
      type: 'system_event',
      orderId,
      message: `Order ${orderId} confirmed with verified e-Stamp.`,
      status: 'success'
    });

    const ord = orders.find(o => o.id === orderId);
    if (ord) {
      sendTelegramNotification(
        `✅ *CTC ORDER CONFIRMED*\n• Reference: ${orderId}\n• Client: ${ord.clientName}\n• e-Stamp: ${ord.stampData?.uin || 'Attached'}`
      );
    }
  };

  // Cancel order
  const handleCancelOrder = (orderId: string, reason?: string) => {
    let targetOrd: Order | undefined;
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        targetOrd = {
          ...o,
          status: 'cancelled',
          updatedAt: new Date().toISOString()
        };
        return targetOrd;
      }
      return o;
    }));

    if (targetOrd) {
      persistOrderToBackend(targetOrd);
    }

    addAuditLog({
      type: 'system_event',
      orderId,
      message: `Order ${orderId} cancelled. Reason: ${reason || 'Admin cancelled from desk'}`,
      status: 'failed'
    });

    const ord = orders.find(o => o.id === orderId);
    if (ord) {
      sendTelegramNotification(
        `❌ *CTC ORDER CANCELLED*\n• Reference: ${orderId}\n• Client: ${ord.clientName}\n• Reason: ${reason || 'Cancelled'}`
      );
    }
  };

  // Clear all data for fresh production reset
  const handleClearAllData = () => {
    formatRetryTimersRef.current.forEach((t) => clearTimeout(t));
    formatRetryTimersRef.current.clear();
    formatInFlightHashRef.current.clear();
    deletedTrackerRef.current.allClearedAt = Date.now();
    deletedTrackerRef.current.ids.clear();
    setOrders([]);
    setAuditLogs([]);
    setNotifications([]);
    setSelectedOrder(null);
    setViewingOrder(null);
    try {
      localStorage.setItem(STORAGE_ORDERS_KEY, '[]');
      localStorage.removeItem(STORAGE_LOGS_KEY);
      localStorage.removeItem(STORAGE_TG_KEY);
    } catch {}
    addAuditLog({
      type: 'system_event',
      message: 'All database and local storage records permanently erased.',
      status: 'success'
    });
  };

  // Handle permanent deletion from DeleteDataView (updates state + localStorage)
  const handleDbDeletionComplete = (mode: 'all' | 'selected', deletedIds: string[]) => {
    if (mode === 'all') {
      handleClearAllData();
      return;
    }
    const now = Date.now();
    for (const id of deletedIds) {
      if (id) {
        cancelBackgroundFormat(id);
        clearCachedFormattedDocument(id);
        deletedTrackerRef.current.ids.set(id, now);
      }
    }
    const idSet = new Set(deletedIds);
    setOrders((prev) => {
      const remaining = prev.filter((o) => !idSet.has(o.id));
      try {
        localStorage.setItem(STORAGE_ORDERS_KEY, JSON.stringify(remaining));
      } catch {}
      return remaining;
    });
    if (selectedOrder && idSet.has(selectedOrder.id)) {
      setSelectedOrder(null);
    }
    if (viewingOrder && idSet.has(viewingOrder.id)) {
      setViewingOrder(null);
    }
    addAuditLog({
      type: 'system_event',
      message: `Permanently deleted ${deletedIds.length} record(s) across database and local cache.`,
      status: 'success'
    });
  };

  const pendingStampsCount = orders.filter(
    o => o.category === 'legal' && !o.stampData?.verified
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-900">
      
      {/* 1. Header (Centered CTC + Left Profile Icon + Right Inbound Unlock & Settings) */}
      <Header
        onOpenSettings={() => {
          viewReturnTargetRef.current = null;
          setViewingOrder(null);
          setIsProfileOpen(false);
          setSettingsSection('hub');
          setSettingsMatchedOrder(null);
          setSettingsSelectedProof(null);
          setIsSettingsPageOpen(true);
          setSettingsNavTick((t) => t + 1);
        }}
        onOpenProfile={() => {
          viewReturnTargetRef.current = null;
          setViewingOrder(null);
          setIsSettingsPageOpen(false);
          setProfileSection('hub');
          setIsProfileOpen(true);
          setProfileNavTick((t) => t + 1);
        }}
        onOpenUnlocker={() => setIsUnlockerOpen(true)}
        masterKeyConfigured={Boolean(masterKey)}
        totalOrdersCount={orders.length}
      />

      {/* Auto Decryption Notification Banner */}
      {autoDecryptNotice && (
        <div className="bg-emerald-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{autoDecryptNotice}</span>
          </div>
          <button 
            onClick={() => setAutoDecryptNotice(null)}
            className="p-1 hover:bg-emerald-700 rounded transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5">
        <DocumentErrorBoundary onBack={() => { viewReturnTargetRef.current = null; setViewingOrder(null); setIsSettingsPageOpen(false); setIsProfileOpen(false); setActiveTab('orders'); }} backLabel="Return to Orders">
          {/* DEDICATED FULL-PAGE SETTINGS SCREEN (Hub -> Final Documents / Final PDF Document / Proof / Delete) */}
          {isSettingsPageOpen ? (
            <SettingsView
              orders={orders}
              navTick={settingsNavTick}
              activeSection={settingsSection}
              onSectionChange={(sec) => {
                setSettingsSection(sec);
                if (sec !== 'final_documents') setSettingsMatchedOrder(null);
                if (sec !== 'proof') setSettingsSelectedProof(null);
              }}
              matchedOrder={settingsMatchedOrder}
              onMatchedOrderChange={setSettingsMatchedOrder}
              selectedProof={settingsSelectedProof}
              onSelectProof={setSettingsSelectedProof}
              onUpdateOrder={handleSaveOrder}
              onSelectOrderForView={(order) => {
                viewReturnTargetRef.current = 'settings';
                setIsSettingsPageOpen(false);
                setSelectedOrder(order);
                setViewingOrder(order);
              }}
              onBack={() => setIsSettingsPageOpen(false)}
              onClearAllOrders={handleClearAllData}
              onDeletionComplete={handleDbDeletionComplete}
            />
          ) : isProfileOpen ? (
            <ProfileDrawerModal
              isOpen={isProfileOpen}
              navTick={profileNavTick}
              activeSection={profileSection}
              onSectionChange={setProfileSection}
              onClose={() => setIsProfileOpen(false)}
              orders={orders}
              onConfirmOrder={handleConfirmOrder}
              onCancelOrder={handleCancelOrder}
              onUpdateOrder={handleSaveOrder}
              onSelectOrderForView={(order) => {
                viewReturnTargetRef.current = 'profile';
                setIsProfileOpen(false);
                setSelectedOrder(order);
                setViewingOrder(order);
              }}
            />
          ) : viewingOrder ? (
            <ViewDocumentScreen
              order={orders.find(o => o.id === viewingOrder.id) || viewingOrder}
              onBack={() => {
                setViewingOrder(null);
                if (viewReturnTargetRef.current === 'profile') {
                  viewReturnTargetRef.current = null;
                  setIsProfileOpen(true);
                } else if (viewReturnTargetRef.current === 'settings') {
                  viewReturnTargetRef.current = null;
                  setIsSettingsPageOpen(true);
                }
              }}
              onUpdateOrder={handleSaveOrder}
              onSendNotification={sendTelegramNotification}
              onOpenAiMistakes={() => {
                setViewingOrder(null);
                setIsSettingsPageOpen(false);
                setProfileSection('ai_mistakes');
                setProfileNavTick((t) => t + 1);
                setIsProfileOpen(true);
              }}
            />
          ) : completingAadhaarOrder ? (
            <CompleteAadhaarView
              order={orders.find(o => o.id === completingAadhaarOrder.id) || completingAadhaarOrder}
              onBack={() => setCompletingAadhaarOrder(null)}
              onCompleteSubmit={(updatedOrder) => {
                handleSaveOrder(updatedOrder);
                setCompletingAadhaarOrder(null);
                setAutoDecryptNotice(`Aadhaar card number completed and saved for ${updatedOrder.id}.`);
                setTimeout(() => setAutoDecryptNotice((prev) => (prev?.includes(updatedOrder.id) ? null : prev)), 4500);
              }}
            />
          ) : (
            <>
              {/* TAB 1: ORDERS */}
              {activeTab === 'orders' && (
                <OrdersView
                  orders={orders}
                  onSelectOrderForView={(order) => {
                    viewReturnTargetRef.current = null;
                    setSelectedOrder(order);
                    setViewingOrder(order);
                  }}
                  onCompleteAadhaar={(order) => {
                    setSelectedOrder(order);
                    setCompletingAadhaarOrder(order);
                  }}
                  onOpenUnlocker={() => setIsUnlockerOpen(true)}
                  onRefreshOrders={() => refreshOrders(true)}
                  isRefreshing={isSyncingOrders}
                  syncWarning={ordersSyncWarning}
                />
              )}

              {/* TAB 2: EDIT */}
              {activeTab === 'edit' && (
                <EditView
                  orders={orders}
                  currentOrder={selectedOrder}
                  onSelectOrder={setSelectedOrder}
                  onSaveOrder={handleSaveOrder}
                  onSendNotification={sendTelegramNotification}
                />
              )}

              {/* TAB 3: UPLOAD */}
              {activeTab === 'upload' && (
                <UploadView
                  orders={orders}
                  currentOrder={selectedOrder}
                  onSelectOrder={setSelectedOrder}
                  onSaveOrder={handleSaveOrder}
                  onSendNotification={sendTelegramNotification}
                />
              )}

              {/* TAB 4: FORMATS */}
              {activeTab === 'formats' && (
                <FormatsView
                  orders={orders}
                  onUpdateOrder={handleSaveOrder}
                  activeEsignTab={formatsEsignTab}
                  onEsignTabChange={setFormatsEsignTab}
                  activeStatusSubTab={formatsStatusSubTab}
                  onStatusSubTabChange={setFormatsStatusSubTab}
                  onSelectOrderForView={(order) => {
                    viewReturnTargetRef.current = null;
                    setSelectedOrder(order);
                    setViewingOrder(order);
                  }}
                />
              )}
            </>
          )}
        </DocumentErrorBoundary>
      </main>

      {/* 3. Bottom Navigation: Exactly 4 Fixed Tabs (Orders, Edit, Upload, Formats) */}
      {!viewingOrder && !completingAadhaarOrder && !isSettingsPageOpen && !isProfileOpen && (
        <BottomNav
          activeTab={activeTab}
          onTabChange={setActiveTab}
          ordersCount={orders.length}
          pendingStampsCount={pendingStampsCount}
        />
      )}

      {/* Inbound Payload Unlocker Modal (Website A integration) */}
      <InboundPayloadModal
        isOpen={isUnlockerOpen}
        onClose={() => setIsUnlockerOpen(false)}
        masterKey={masterKey}
        onUpdateMasterKey={(newKey) => {
          setMasterKey(newKey);
          addAuditLog({
            type: 'system_event',
            message: 'Secret Master Key updated.',
            status: 'success'
          });
        }}
        onIngestOrder={handleIngestOrder}
        onSendNotification={sendTelegramNotification}
      />

      {/* Global PDF Download Toast Feedback */}
      {pdfToast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-md pointer-events-auto">
          <div
            className={`rounded-xl px-4 py-3 shadow-lg border flex items-center gap-2.5 text-xs font-bold ${
              pdfToast.phase === 'error'
                ? 'bg-red-950 text-red-50 border-red-700'
                : pdfToast.phase === 'success'
                  ? 'bg-emerald-950 text-emerald-50 border-emerald-700'
                  : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            {pdfToast.phase === 'downloading' ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-300 shrink-0" />
            ) : pdfToast.phase === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span className="flex-1 min-w-0 break-words">{pdfToast.message}</span>
            <button
              type="button"
              onClick={() => setPdfToast(null)}
              className="p-1 rounded hover:bg-white/10 shrink-0 cursor-pointer"
              aria-label="Close notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Double-Back to Exit Toast on Orders Home */}
      {exitToastVisible && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
          <div className="bg-slate-900/95 text-white text-xs font-semibold px-4 py-2.5 rounded-full shadow-lg border border-slate-700 whitespace-nowrap">
            Press Back again to exit
          </div>
        </div>
      )}

    </div>
  );
}
