import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import type {
  RequestConfig,
  RequestState,
  Collection,
  HistoryEntry,
  Environment,
  KeyValuePair,
  AssertionResult,
  CollectionRunState,
  CollectionRunRequestResult,
} from '../types/request';
import {
  createDefaultRequest,
  createDefaultAuth,
  createKeyValuePair,
  buildVariableMap,
  generateId,
} from '../utils/helpers';
import { sendRequest } from '../engine/httpClient';
import { runResponseAssertions } from '../engine/testRunner';
import {
  loadWorkspace,
  saveWorkspace,
  getCollections,
  saveCollection,
  deleteCollection,
  getHistory,
  addHistoryEntry,
  deleteHistoryEntry,
  clearHistory,
  getEnvironments,
  saveEnvironment,
  deleteEnvironment,
} from '../storage/db';
import Sidebar from './Sidebar';
import RequestBuilder from './RequestBuilder';
import ResponseViewer from './ResponseViewer';
import EnvironmentModal from './EnvironmentModal';
import CollectionRunnerModal from './CollectionRunnerModal';
import DataTransferModal from './DataTransferModal';
import styles from './App.module.css';

// ============================================================
// Root application component
// ============================================================

export default function App() {
  const [requests, setRequests] = useState<RequestConfig[]>([
    createDefaultRequest({ name: 'New Request' }),
  ]);
  const [activeRequestId, setActiveRequestId] = useState<string>(requests[0]!.id);
  const [requestStates, setRequestStates] = useState<Record<string, RequestState>>({});
  const [collections, setCollections] = useState<Collection[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [activeEnvironmentId, setActiveEnvironmentId] = useState<string | null>(null);
  const [envModalOpen, setEnvModalOpen] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, AssertionResult[]>>({});
  const [collectionRun, setCollectionRun] = useState<CollectionRunState | null>(null);
  const [dataTransferOpen, setDataTransferOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const abortControllersRef = useRef<Record<string, AbortController>>({});
  const hydratedRef = useRef(false);

  const activeEnvironment = useMemo(
    () => environments.find((e) => e.id === activeEnvironmentId) ?? null,
    [environments, activeEnvironmentId]
  );

  // Hydrate workspace, collections, history, and environments from IndexedDB on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [ws, cols, hist, envs] = await Promise.all([
        loadWorkspace(),
        getCollections(),
        getHistory(),
        getEnvironments(),
      ]);
      if (!mounted) return;
      if (ws && ws.requests.length > 0) {
        // Ensure backward-compatible defaults for older stored requests
        const normalized = ws.requests.map((r) => ({
          ...r,
          auth: r.auth ?? createDefaultAuth(),
          tests: r.tests ?? '',
        }));
        setRequests(normalized);
        const validActive = normalized.some((r) => r.id === ws.activeRequestId)
          ? ws.activeRequestId
          : normalized[0]!.id;
        setActiveRequestId(validActive);
        if (ws.activeEnvironmentId && envs.some((e) => e.id === ws.activeEnvironmentId)) {
          setActiveEnvironmentId(ws.activeEnvironmentId);
        }
      }
      setCollections(cols);
      setHistory(hist);
      setEnvironments(envs);
      hydratedRef.current = true;
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Auto-persist open tabs & active environment to IndexedDB (debounced)
  useEffect(() => {
    if (!hydratedRef.current) return;
    const timer = setTimeout(() => {
      void saveWorkspace(requests, activeRequestId, activeEnvironmentId);
    }, 300);
    return () => clearTimeout(timer);
  }, [requests, activeRequestId, activeEnvironmentId]);

  const activeRequest = requests.find((r) => r.id === activeRequestId) ?? requests[0]!;
  const activeState: RequestState = requestStates[activeRequestId] ?? {
    status: 'idle',
    response: null,
    error: null,
  };

  // Update the active request config
  const updateRequest = useCallback((updates: Partial<RequestConfig>) => {
    setRequests((prev) =>
      prev.map((r) =>
        r.id === activeRequestId
          ? { ...r, ...updates, updatedAt: Date.now() }
          : r
      )
    );
    if (updates.tests !== undefined) {
      setTestResults((prev) => {
        const next = { ...prev };
        delete next[activeRequestId];
        return next;
      });
    }
  }, [activeRequestId]);

  // Send the HTTP request
  const handleSend = useCallback(async () => {
    if (!activeRequest.url.trim()) return;

    // Abort any existing in-flight request for this tab
    abortControllersRef.current[activeRequestId]?.abort();
    const controller = new AbortController();
    abortControllersRef.current[activeRequestId] = controller;

    // Set loading state
    setRequestStates((prev) => ({
      ...prev,
      [activeRequestId]: { status: 'loading', response: null, error: null },
    }));

    const envVars = buildVariableMap(activeEnvironment);
    const result = await sendRequest(activeRequest, controller.signal, envVars);
    setTestResults((prev) => ({
      ...prev,
      [activeRequestId]: result.response
        ? runResponseAssertions(activeRequest.tests ?? '', result.response)
        : [],
    }));

    // Clean up controller reference if it's still the active one
    if (abortControllersRef.current[activeRequestId] === controller) {
      delete abortControllersRef.current[activeRequestId];
    }

    setRequestStates((prev) => ({
      ...prev,
      [activeRequestId]: {
        status: result.error ? 'error' : 'success',
        response: result.response ?? null,
        error: result.error ?? null,
      },
    }));

    // Record in local history (skip user-cancelled requests? or record all; recording non-aborted is cleaner)
    if (result.error?.type !== 'aborted') {
      const entry: HistoryEntry = {
        id: generateId(),
        request: structuredClone(activeRequest),
        status: result.response?.status,
        statusText: result.response?.statusText,
        durationMs: result.response?.timing.durationMs,
        errorMessage: result.error?.message,
        timestamp: Date.now(),
      };
      setHistory((prev) => [entry, ...prev].slice(0, 100));
      void addHistoryEntry(entry);
    }
  }, [activeRequest, activeRequestId, activeEnvironment]);

  const handleRunCollection = useCallback(async (collection: Collection) => {
    const run: CollectionRunState = {
      collectionName: collection.name,
      status: 'running',
      results: [],
    };
    setCollectionRun(run);
    const results: CollectionRunRequestResult[] = [];
    const envVars = buildVariableMap(activeEnvironment);

    for (const request of collection.requests) {
      let itemResult: CollectionRunRequestResult;
      if (!request.url.trim()) {
        itemResult = {
          requestId: request.id,
          requestName: request.name,
          status: 'failed',
          assertions: [],
          error: 'Request URL is empty.',
        };
      } else {
        const result = await sendRequest(request, undefined, envVars);
        const assertions = result.response
          ? runResponseAssertions(request.tests ?? '', result.response)
          : [];
        const status = result.error || assertions.some((assertion) => !assertion.passed)
          ? 'failed'
          : assertions.length === 0
          ? 'skipped'
          : 'passed';
        itemResult = {
          requestId: request.id,
          requestName: request.name,
          status,
          assertions,
          ...(result.error ? { error: result.error.message } : {}),
        };
        setTestResults((prev) => ({ ...prev, [request.id]: assertions }));
      }

      results.push(itemResult);
      setCollectionRun({ ...run, results: [...results] });
    }

    setCollectionRun({ ...run, status: 'completed', results });
  }, [activeEnvironment]);

  const handleImportCollection = useCallback((collection: Collection) => {
    setCollections((prev) => [collection, ...prev]);
    void saveCollection(collection);
  }, []);

  const handleImportRequest = useCallback((request: RequestConfig) => {
    setRequests((prev) => [...prev, request]);
    setActiveRequestId(request.id);
  }, []);

  // Cancel the in-flight HTTP request for the active tab
  const handleCancel = useCallback(() => {
    abortControllersRef.current[activeRequestId]?.abort();
  }, [activeRequestId]);

  // Create a new request tab
  const handleNewRequest = useCallback(() => {
    const newReq = createDefaultRequest({ name: 'New Request' });
    setRequests((prev) => [...prev, newReq]);
    setActiveRequestId(newReq.id);
  }, []);

  // Close a request tab
  const handleCloseRequest = useCallback((id: string) => {
    abortControllersRef.current[id]?.abort();
    delete abortControllersRef.current[id];
    setRequests((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      if (remaining.length === 0) {
        const newReq = createDefaultRequest({ name: 'New Request' });
        setActiveRequestId(newReq.id);
        return [newReq];
      }
      if (id === activeRequestId) {
        const idx = prev.findIndex((r) => r.id === id);
        const nextReq = remaining[Math.max(0, idx - 1)]!;
        setActiveRequestId(nextReq.id);
      }
      return remaining;
    });
    setRequestStates((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, [activeRequestId]);

  // Duplicate a request
  const handleDuplicateRequest = useCallback((id: string) => {
    const src = requests.find((r) => r.id === id);
    if (!src) return;
    const dup = { ...src, id: generateId(), name: `${src.name} (copy)`, createdAt: Date.now(), updatedAt: Date.now() };
    setRequests((prev) => [...prev, dup]);
    setActiveRequestId(dup.id);
  }, [requests]);

  // ─── Collections & History Handlers ─────────────────────
  const handleCreateCollection = useCallback((name: string) => {
    const now = Date.now();
    const col: Collection = {
      id: generateId(),
      name,
      requests: [],
      createdAt: now,
      updatedAt: now,
    };
    setCollections((prev) => [col, ...prev]);
    void saveCollection(col);
  }, []);

  const handleDeleteCollection = useCallback((id: string) => {
    setCollections((prev) => prev.filter((c) => c.id !== id));
    void deleteCollection(id);
  }, []);

  const handleSaveToCollection = useCallback(
    (target: { collectionId?: string; newCollectionName?: string }, name: string) => {
      const now = Date.now();
      const snapshot: RequestConfig = {
        ...structuredClone(activeRequest),
        id: generateId(),
        name,
        updatedAt: now,
      };

      // Also update the active tab's name to match
      updateRequest({ name });

      if (target.newCollectionName) {
        const newCol: Collection = {
          id: generateId(),
          name: target.newCollectionName,
          requests: [snapshot],
          createdAt: now,
          updatedAt: now,
        };
        setCollections((prev) => [newCol, ...prev]);
        void saveCollection(newCol);
      } else if (target.collectionId) {
        setCollections((prev) =>
          prev.map((c) => {
            if (c.id !== target.collectionId) return c;
            const updated: Collection = {
              ...c,
              requests: [...c.requests, snapshot],
              updatedAt: now,
            };
            void saveCollection(updated);
            return updated;
          })
        );
      }
    },
    [activeRequest, updateRequest]
  );

  const handleOpenSavedRequest = useCallback((saved: RequestConfig) => {
    const cloned: RequestConfig = {
      ...structuredClone(saved),
      auth: saved.auth ?? createDefaultAuth(),
      id: generateId(),
      updatedAt: Date.now(),
    };
    setRequests((prev) => [...prev, cloned]);
    setActiveRequestId(cloned.id);
  }, []);

  const handleDeleteSavedRequest = useCallback((collectionId: string, requestId: string) => {
    setCollections((prev) =>
      prev.map((c) => {
        if (c.id !== collectionId) return c;
        const updated: Collection = {
          ...c,
          requests: c.requests.filter((r) => r.id !== requestId),
          updatedAt: Date.now(),
        };
        void saveCollection(updated);
        return updated;
      })
    );
  }, []);

  const handleDeleteHistoryEntry = useCallback((id: string) => {
    setHistory((prev) => prev.filter((h) => h.id !== id));
    void deleteHistoryEntry(id);
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    void clearHistory();
  }, []);

  // ─── Environment Handlers ───────────────────────────────
  const handleCreateEnvironment = useCallback((name: string): Environment => {
    const now = Date.now();
    const env: Environment = {
      id: generateId(),
      name,
      variables: [createKeyValuePair()],
      createdAt: now,
      updatedAt: now,
    };
    setEnvironments((prev) => [...prev, env].sort((a, b) => a.name.localeCompare(b.name)));
    void saveEnvironment(env);
    return env;
  }, []);

  const handleUpdateEnvironment = useCallback(
    (id: string, updates: { name?: string; variables?: KeyValuePair[] }) => {
      setEnvironments((prev) =>
        prev.map((e) => {
          if (e.id !== id) return e;
          const updated: Environment = { ...e, ...updates, updatedAt: Date.now() };
          void saveEnvironment(updated);
          return updated;
        })
      );
    },
    []
  );

  const handleDeleteEnvironment = useCallback(
    (id: string) => {
      setEnvironments((prev) => prev.filter((e) => e.id !== id));
      if (activeEnvironmentId === id) {
        setActiveEnvironmentId(null);
      }
      void deleteEnvironment(id);
    },
    [activeEnvironmentId]
  );

  return (
    <div className={styles.app}>
      {/* Titlebar */}
      <header className={styles.titlebar}>
        <div className={styles.titlebarLeft}>
          <button
            className={styles.sidebarToggle}
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            aria-label="Toggle sidebar"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <rect x="1" y="2" width="14" height="1.5" rx="0.75" />
              <rect x="1" y="7.25" width="14" height="1.5" rx="0.75" />
              <rect x="1" y="12.5" width="14" height="1.5" rx="0.75" />
            </svg>
          </button>
          <div className={styles.logo}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <circle cx="10" cy="10" r="9" stroke="var(--accent-blue)" strokeWidth="1.5" />
              <path d="M6 10h8M10 6l4 4-4 4" stroke="var(--accent-blue)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className={styles.logoText}>ToolNest API Lab</span>
          </div>
        </div>
        <div className={styles.titlebarRight}>
          <div className={styles.envControls}>
            <select
              className={styles.envSelect}
              value={activeEnvironmentId ?? ''}
              onChange={(e) => setActiveEnvironmentId(e.target.value || null)}
              aria-label="Active environment"
            >
              <option value="">No Environment</option>
              {environments.map((env) => (
                <option key={env.id} value={env.id}>
                  {env.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={styles.envManageBtn}
              onClick={() => setEnvModalOpen(true)}
              title="Manage environments"
            >
              Envs
            </button>
          </div>
          <span className={styles.phase}>Phase 5</span>
        </div>
      </header>

      <div className={styles.workspace}>
        {/* Sidebar */}
        {sidebarOpen && (
          <Sidebar
            requests={requests}
            activeRequestId={activeRequestId}
            requestStates={requestStates}
            collections={collections}
            history={history}
            onSelectRequest={setActiveRequestId}
            onNewRequest={handleNewRequest}
            onDuplicateRequest={handleDuplicateRequest}
            onCloseRequest={handleCloseRequest}
            onCreateCollection={handleCreateCollection}
            onDeleteCollection={handleDeleteCollection}
            onRunCollection={handleRunCollection}
            onOpenDataTransfer={() => setDataTransferOpen(true)}
            onOpenSavedRequest={handleOpenSavedRequest}
            onDeleteSavedRequest={handleDeleteSavedRequest}
            onDeleteHistoryEntry={handleDeleteHistoryEntry}
            onClearHistory={handleClearHistory}
          />
        )}

        {/* Main content */}
        <main className={styles.main}>
          {/* Tab bar */}
          <div className={styles.tabBar}>
            {requests.map((req) => {
              const state = requestStates[req.id];
              return (
                <RequestTab
                  key={req.id}
                  request={req}
                  state={state}
                  isActive={req.id === activeRequestId}
                  onClick={() => setActiveRequestId(req.id)}
                  onClose={() => handleCloseRequest(req.id)}
                />
              );
            })}
            <button className={styles.newTabBtn} onClick={handleNewRequest} title="New request">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {/* Request + Response split */}
          <div className={styles.content}>
            <RequestBuilder
              request={activeRequest}
              state={activeState}
              collections={collections}
              onChange={updateRequest}
              onSend={handleSend}
              onCancel={handleCancel}
              onSaveToCollection={handleSaveToCollection}
            />
            <ResponseViewer
              state={activeState}
              testResults={testResults[activeRequestId] ?? []}
              onCancel={handleCancel}
            />
          </div>
        </main>
      </div>

      {envModalOpen && (
        <EnvironmentModal
          environments={environments}
          activeEnvironmentId={activeEnvironmentId}
          onSelectEnvironment={setActiveEnvironmentId}
          onCreateEnvironment={handleCreateEnvironment}
          onUpdateEnvironment={handleUpdateEnvironment}
          onDeleteEnvironment={handleDeleteEnvironment}
          onClose={() => setEnvModalOpen(false)}
        />
      )}
      {collectionRun && (
        <CollectionRunnerModal
          run={collectionRun}
          onClose={() => setCollectionRun(null)}
        />
      )}
      {dataTransferOpen && (
        <DataTransferModal
          collections={collections}
          activeRequest={activeRequest}
          onImportCollection={handleImportCollection}
          onImportRequest={handleImportRequest}
          onClose={() => setDataTransferOpen(false)}
        />
      )}
    </div>
  );
}

// ─── Request Tab ───────────────────────────────────────────

interface RequestTabProps {
  request: RequestConfig;
  state: RequestState | undefined;
  isActive: boolean;
  onClick: () => void;
  onClose: () => void;
}

function RequestTab({ request, state, isActive, onClick, onClose }: RequestTabProps) {
  const methodColors: Record<string, string> = {
    GET: '#3fb950', POST: '#388bfd', PUT: '#d29922',
    PATCH: '#bc8cff', DELETE: '#f85149', HEAD: '#39d353', OPTIONS: '#8b949e',
  };
  const color = methodColors[request.method] ?? '#8b949e';

  return (
    <div
      className={`${styles.tab} ${isActive ? styles.tabActive : ''}`}
      onClick={onClick}
      role="tab"
      aria-selected={isActive}
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onClick()}
    >
      <span className={styles.tabMethod} style={{ color }}>
        {request.method}
      </span>
      <span className={styles.tabName}>
        {request.name || 'Untitled'}
      </span>
      {state?.status === 'loading' && (
        <span className={styles.tabSpinner} aria-label="Loading" />
      )}
      <button
        className={styles.tabClose}
        onClick={(e) => { e.stopPropagation(); onClose(); }}
        title="Close tab"
        aria-label="Close tab"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
          <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
