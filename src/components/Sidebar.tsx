import React, { useState } from 'react';
import type {
  RequestConfig,
  RequestState,
  Collection,
  HistoryEntry,
  SidebarSection,
} from '../types/request';
import {
  getMethodColor,
  getStatusColor,
  formatDuration,
  formatRelativeTime,
} from '../utils/helpers';
import styles from './Sidebar.module.css';

// ============================================================
// Sidebar — Tabs, Collections, and History panels (Phase 3)
// ============================================================

interface SidebarProps {
  requests: RequestConfig[];
  activeRequestId: string;
  requestStates: Record<string, RequestState>;
  collections: Collection[];
  history: HistoryEntry[];
  onSelectRequest: (id: string) => void;
  onNewRequest: () => void;
  onDuplicateRequest: (id: string) => void;
  onCloseRequest: (id: string) => void;
  onCreateCollection: (name: string) => void;
  onDeleteCollection: (id: string) => void;
  onRunCollection: (collection: Collection) => void;
  onOpenDataTransfer: () => void;
  onOpenSavedRequest: (req: RequestConfig) => void;
  onDeleteSavedRequest: (collectionId: string, requestId: string) => void;
  onDeleteHistoryEntry: (id: string) => void;
  onClearHistory: () => void;
}

export default function Sidebar({
  requests,
  activeRequestId,
  requestStates,
  collections,
  history,
  onSelectRequest,
  onNewRequest,
  onDuplicateRequest,
  onCloseRequest,
  onCreateCollection,
  onDeleteCollection,
  onRunCollection,
  onOpenDataTransfer,
  onOpenSavedRequest,
  onDeleteSavedRequest,
  onDeleteHistoryEntry,
  onClearHistory,
}: SidebarProps) {
  const [section, setSection] = useState<SidebarSection>('tabs');
  const [contextMenu, setContextMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [expandedCols, setExpandedCols] = useState<Record<string, boolean>>({});
  const [creatingCol, setCreatingCol] = useState(false);
  const [newColName, setNewColName] = useState('');

  const handleContextMenu = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setContextMenu({ id, x: e.clientX, y: e.clientY });
  };

  const closeContextMenu = () => setContextMenu(null);

  const toggleCollection = (id: string) => {
    setExpandedCols((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const handleCreateCollectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (!trimmed) return;
    onCreateCollection(trimmed);
    setNewColName('');
    setCreatingCol(false);
  };

  return (
    <aside className={styles.sidebar} onClick={closeContextMenu}>
      {/* Section Switcher */}
      <div className={styles.sectionTabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'tabs'}
          className={`${styles.sectionTab} ${section === 'tabs' ? styles.sectionTabActive : ''}`}
          onClick={() => setSection('tabs')}
        >
          Tabs
          <span className={styles.sectionCount}>{requests.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'collections'}
          className={`${styles.sectionTab} ${section === 'collections' ? styles.sectionTabActive : ''}`}
          onClick={() => setSection('collections')}
        >
          Collections
          {collections.length > 0 && (
            <span className={styles.sectionCount}>{collections.length}</span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'history'}
          className={`${styles.sectionTab} ${section === 'history' ? styles.sectionTabActive : ''}`}
          onClick={() => setSection('history')}
        >
          History
          {history.length > 0 && (
            <span className={styles.sectionCount}>{history.length}</span>
          )}
        </button>
      </div>

      {/* ─── TABS SECTION ─────────────────────────────────── */}
      {section === 'tabs' && (
        <>
          <div className={styles.sidebarHeader}>
            <span className={styles.sidebarTitle}>Open Requests</span>
            <button
              className={styles.newBtn}
              onClick={onNewRequest}
              title="New request"
            >
              <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
                <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              New
            </button>
          </div>

          <div className={styles.requestList}>
            {requests.map((req) => {
              const state = requestStates[req.id];
              const isActive = req.id === activeRequestId;
              const statusCode = state?.response?.status;

              return (
                <div
                  key={req.id}
                  className={`${styles.requestItem} ${isActive ? styles.requestItemActive : ''}`}
                  onClick={() => onSelectRequest(req.id)}
                  onContextMenu={(e) => handleContextMenu(e, req.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && onSelectRequest(req.id)}
                >
                  <span
                    className={styles.method}
                    style={{ color: getMethodColor(req.method) }}
                  >
                    {req.method}
                  </span>
                  <div className={styles.requestInfo}>
                    <span className={styles.requestName}>{req.name || 'Untitled'}</span>
                    <span className={styles.requestUrl}>
                      {req.url || <em className={styles.placeholder}>No URL</em>}
                    </span>
                  </div>
                  {statusCode !== undefined && (
                    <span
                      className={styles.statusBadge}
                      style={{ color: getStatusColor(statusCode) }}
                    >
                      {statusCode}
                    </span>
                  )}
                  {state?.status === 'loading' && (
                    <span className={styles.loadingDot} />
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ─── COLLECTIONS SECTION ──────────────────────────── */}
      {section === 'collections' && (
        <>
          <div className={styles.sidebarHeader}>
            <span className={styles.sidebarTitle}>Collections</span>
            <div className={styles.collectionActions}>
              <button
                type="button"
                className={styles.transferBtn}
                onClick={onOpenDataTransfer}
                title="Import or export collections and requests"
              >
                Transfer
              </button>
              <button
                className={styles.newBtn}
                onClick={() => setCreatingCol((v) => !v)}
                title="New collection"
              >
                <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
                  <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                New
              </button>
            </div>
          </div>

          {creatingCol && (
            <form className={styles.inlineForm} onSubmit={handleCreateCollectionSubmit}>
              <input
                type="text"
                className={styles.inlineInput}
                placeholder="Collection name…"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                autoFocus
              />
              <button type="submit" className={styles.inlineSubmit}>
                Add
              </button>
            </form>
          )}

          <div className={styles.requestList}>
            {collections.length === 0 ? (
              <div className={styles.emptySection}>
                <span>No collections yet.</span>
                <span className={styles.emptyHint}>
                  Create one above or click <strong>Save</strong> in the request bar.
                </span>
              </div>
            ) : (
              collections.map((col) => {
                const isExpanded = expandedCols[col.id] ?? true;
                return (
                  <div key={col.id} className={styles.collectionGroup}>
                    <div className={styles.collectionHeader}>
                      <button
                        type="button"
                        className={styles.collectionToggle}
                        onClick={() => toggleCollection(col.id)}
                      >
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 10 10"
                          fill="none"
                          style={{
                            transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                            transition: 'transform 0.12s ease',
                          }}
                        >
                          <path d="M3 2l4 3-4 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span className={styles.collectionName}>{col.name}</span>
                        <span className={styles.collectionCount}>{col.requests.length}</span>
                      </button>
                      <button
                        type="button"
                        className={styles.runCollectionBtn}
                        onClick={() => onRunCollection(col)}
                        title={`Run ${col.name}`}
                        aria-label={`Run collection ${col.name}`}
                      >
                        Run
                      </button>
                      <button
                        type="button"
                        className={styles.iconDeleteBtn}
                        onClick={() => onDeleteCollection(col.id)}
                        title="Delete collection"
                        aria-label={`Delete ${col.name}`}
                      >
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                          <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>

                    {isExpanded && (
                      <div className={styles.collectionItems}>
                        {col.requests.length === 0 ? (
                          <div className={styles.emptyCollection}>Empty collection</div>
                        ) : (
                          col.requests.map((req) => (
                            <div
                              key={req.id}
                              className={styles.savedItem}
                              onClick={() => onOpenSavedRequest(req)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => e.key === 'Enter' && onOpenSavedRequest(req)}
                            >
                              <span
                                className={styles.method}
                                style={{ color: getMethodColor(req.method) }}
                              >
                                {req.method}
                              </span>
                              <div className={styles.requestInfo}>
                                <span className={styles.requestName}>{req.name || 'Untitled'}</span>
                                <span className={styles.requestUrl}>
                                  {req.url || <em className={styles.placeholder}>No URL</em>}
                                </span>
                              </div>
                              <button
                                type="button"
                                className={styles.iconDeleteBtn}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteSavedRequest(col.id, req.id);
                                }}
                                title="Remove from collection"
                                aria-label="Remove saved request"
                              >
                                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                                  <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                                </svg>
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* ─── HISTORY SECTION ──────────────────────────────── */}
      {section === 'history' && (
        <>
          <div className={styles.sidebarHeader}>
            <span className={styles.sidebarTitle}>History</span>
            {history.length > 0 && (
              <button
                className={styles.clearBtn}
                onClick={onClearHistory}
                title="Clear all history"
              >
                Clear
              </button>
            )}
          </div>

          <div className={styles.requestList}>
            {history.length === 0 ? (
              <div className={styles.emptySection}>
                <span>No history yet.</span>
                <span className={styles.emptyHint}>
                  Sent requests are saved locally in IndexedDB.
                </span>
              </div>
            ) : (
              history.map((entry) => (
                <div
                  key={entry.id}
                  className={styles.historyItem}
                  onClick={() => onOpenSavedRequest(entry.request)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && onOpenSavedRequest(entry.request)}
                >
                  <span
                    className={styles.method}
                    style={{ color: getMethodColor(entry.request.method) }}
                  >
                    {entry.request.method}
                  </span>
                  <div className={styles.requestInfo}>
                    <span className={styles.requestName}>
                      {entry.request.url || entry.request.name || 'Untitled'}
                    </span>
                    <div className={styles.historyMeta}>
                      {entry.status !== undefined ? (
                        <span style={{ color: getStatusColor(entry.status), fontWeight: 600 }}>
                          {entry.status}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--accent-red)' }}>ERR</span>
                      )}
                      {entry.durationMs !== undefined && (
                        <span>{formatDuration(entry.durationMs)}</span>
                      )}
                      <span>{formatRelativeTime(entry.timestamp)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={styles.iconDeleteBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteHistoryEntry(entry.id);
                    }}
                    title="Delete history entry"
                    aria-label="Delete history entry"
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                      <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {/* Footer */}
      <div className={styles.sidebarFooter}>
        <div className={styles.footerInfo}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1" fill="none" />
            <path d="M6 5.5v3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="6" cy="4" r="0.6" fill="currentColor" />
          </svg>
          <span>Phase 5 — Response Testing</span>
        </div>
      </div>

      {/* Context menu (Tabs) */}
      {contextMenu && (
        <ContextMenu
          onDuplicate={() => { onDuplicateRequest(contextMenu.id); closeContextMenu(); }}
          onClose={() => { onCloseRequest(contextMenu.id); closeContextMenu(); }}
          onDismiss={closeContextMenu}
          x={contextMenu.x}
          y={contextMenu.y}
        />
      )}
    </aside>
  );
}

// ─── Context Menu ──────────────────────────────────────────

interface ContextMenuProps {
  x: number;
  y: number;
  onDuplicate: () => void;
  onClose: () => void;
  onDismiss: () => void;
}

function ContextMenu({ x, y, onDuplicate, onClose, onDismiss }: ContextMenuProps) {
  return (
    <>
      <div className={styles.contextOverlay} onClick={onDismiss} />
      <div className={styles.contextMenu} style={{ top: y, left: x }}>
        <button className={styles.contextItem} onClick={onDuplicate}>
          <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
            <rect x="3" y="3" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.2" />
            <path d="M2 2h7v1H2V2zm0 0V9H1V2h1z" fill="currentColor" />
          </svg>
          Duplicate
        </button>
        <div className={styles.contextDivider} />
        <button className={`${styles.contextItem} ${styles.contextItemDanger}`} onClick={onClose}>
          <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
            <path d="M2 2l9 9M11 2L2 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          Close
        </button>
      </div>
    </>
  );
}
