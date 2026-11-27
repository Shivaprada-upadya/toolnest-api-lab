import React, { useState } from 'react';
import type { RequestConfig, RequestState } from '../types/request';
import { getMethodColor, getStatusColor } from '../utils/helpers';
import styles from './Sidebar.module.css';

// ============================================================
// Sidebar — request list / history panel
// ============================================================

interface SidebarProps {
  requests: RequestConfig[];
  activeRequestId: string;
  requestStates: Record<string, RequestState>;
  onSelectRequest: (id: string) => void;
  onNewRequest: () => void;
  onDuplicateRequest: (id: string) => void;
  onCloseRequest: (id: string) => void;
}

export default function Sidebar({
  requests,
  activeRequestId,
  requestStates,
  onSelectRequest,
  onNewRequest,
  onDuplicateRequest,
  onCloseRequest,
}: SidebarProps) {
  const [contextMenu, setContextMenu] = useState<{ id: string; x: number; y: number } | null>(null);

  const handleContextMenu = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setContextMenu({ id, x: e.clientX, y: e.clientY });
  };

  const closeContextMenu = () => setContextMenu(null);

  return (
    <aside className={styles.sidebar} onClick={closeContextMenu}>
      {/* Header */}
      <div className={styles.sidebarHeader}>
        <span className={styles.sidebarTitle}>Requests</span>
        <button
          className={styles.newBtn}
          onClick={onNewRequest}
          title="New request"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          New
        </button>
      </div>

      {/* Request list */}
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

      {/* Footer */}
      <div className={styles.sidebarFooter}>
        <div className={styles.footerInfo}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1" fill="none" />
            <path d="M6 5.5v3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="6" cy="4" r="0.6" fill="currentColor" />
          </svg>
          <span>Phase 2 — Auth &amp; Response Tools</span>
        </div>
      </div>

      {/* Context menu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onDuplicate={() => { onDuplicateRequest(contextMenu.id); closeContextMenu(); }}
          onClose={() => { onCloseRequest(contextMenu.id); closeContextMenu(); }}
          onDismiss={closeContextMenu}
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
