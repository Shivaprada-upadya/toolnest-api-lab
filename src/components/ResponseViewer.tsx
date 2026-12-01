import React, { useState, useMemo } from 'react';
import type { RequestState, ResponseTabId, BodyViewMode, AssertionResult } from '../types/request';
import {
  getStatusColor,
  formatBytes,
  formatDuration,
  prettyJson,
  detectContentType,
} from '../utils/helpers';
import KeyValueEditor from './KeyValueEditor';
import styles from './ResponseViewer.module.css';

// ============================================================
// ResponseViewer — displays the HTTP response
// ============================================================

const RESPONSE_TABS: { id: ResponseTabId; label: string }[] = [
  { id: 'body', label: 'Body' },
  { id: 'headers', label: 'Headers' },
  { id: 'timing', label: 'Timing' },
  { id: 'tests', label: 'Tests' },
];

interface ResponseViewerProps {
  state: RequestState;
  testResults?: AssertionResult[];
  onCancel?: () => void;
}

export default function ResponseViewer({ state, testResults = [], onCancel }: ResponseViewerProps) {
  const [activeTab, setActiveTab] = useState<ResponseTabId>('body');
  const [viewMode, setViewMode] = useState<BodyViewMode>('pretty');
  const [wordWrap, setWordWrap] = useState(false);
  const [copied, setCopied] = useState(false);

  const { status, response, error } = state;

  // ── Idle state ──────────────────────────────────────────
  if (status === 'idle') {
    return (
      <div className={styles.responseViewer}>
        <EmptyState />
      </div>
    );
  }

  // ── Loading state ────────────────────────────────────────
  if (status === 'loading') {
    return (
      <div className={styles.responseViewer}>
        <LoadingState onCancel={onCancel} />
      </div>
    );
  }

  // ── Error state ──────────────────────────────────────────
  if (status === 'error' && error) {
    return (
      <div className={styles.responseViewer}>
        <ErrorState error={error} />
      </div>
    );
  }

  // ── Success state ────────────────────────────────────────
  if (!response) return null;

  const statusColor = getStatusColor(response.status);
  const contentType = detectContentType(response.headers);
  const headerPairs = Object.entries(response.headers).map(([key, value], i) => ({
    id: `h-${i}`,
    key,
    value,
    enabled: true,
  }));

  const handleCopyBody = async () => {
    const textToCopy =
      viewMode === 'pretty' && contentType === 'json'
        ? prettyJson(response.body)
        : response.body;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadBody = () => {
    const ext = contentType === 'json' ? 'json' : contentType === 'html' ? 'html' : contentType === 'xml' ? 'xml' : 'txt';
    const blob = new Blob([response.body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `response.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.responseViewer}>
      {/* Status bar */}
      <div className={styles.statusBar}>
        <div className={styles.statusLeft}>
          <span className={styles.statusCode} style={{ color: statusColor }}>
            {response.status}
          </span>
          <span className={styles.statusText} style={{ color: statusColor }}>
            {response.statusText}
          </span>
          {response.redirected && (
            <span className={styles.badge} title="Request was redirected">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <path d="M2 5h6M5.5 2.5L8 5l-2.5 2.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Redirected
            </span>
          )}
        </div>
        <div className={styles.statusRight}>
          <StatusPill label="Time" value={formatDuration(response.timing.durationMs)} />
          <StatusPill label="Size" value={formatBytes(response.bodySize)} />
        </div>
      </div>

      {/* Tabs */}
      <div className={styles.tabs}>
        {RESPONSE_TABS.map((tab) => (
          <button
            key={tab.id}
            className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
            {tab.id === 'headers' && (
              <span className={styles.tabBadge}>{headerPairs.length}</span>
            )}
            {tab.id === 'tests' && testResults.length > 0 && (
              <span className={styles.tabBadge}>
                {testResults.filter((result) => result.passed).length}/{testResults.length}
              </span>
            )}
          </button>
        ))}

        {/* View mode & body actions (body tab only) */}
        {activeTab === 'body' && response.body && (
          <div className={styles.bodyToolbar}>
            <div className={styles.viewModeToggle}>
              {(['pretty', 'raw', 'preview'] as BodyViewMode[]).map((mode) => (
                <button
                  key={mode}
                  className={`${styles.viewModeBtn} ${viewMode === mode ? styles.viewModeBtnActive : ''}`}
                  onClick={() => setViewMode(mode)}
                >
                  {mode.charAt(0).toUpperCase() + mode.slice(1)}
                </button>
              ))}
            </div>
            {viewMode !== 'preview' && (
              <button
                className={`${styles.actionBtn} ${wordWrap ? styles.actionBtnActive : ''}`}
                onClick={() => setWordWrap((v) => !v)}
                title="Toggle word wrap"
              >
                Wrap
              </button>
            )}
            <button
              className={styles.actionBtn}
              onClick={handleCopyBody}
              title="Copy response body"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <button
              className={styles.actionBtn}
              onClick={handleDownloadBody}
              title="Download response body"
            >
              Save
            </button>
          </div>
        )}
      </div>

      {/* Panel content */}
      <div className={styles.panel}>
        {activeTab === 'body' && (
          <BodyPanel
            body={response.body}
            contentType={contentType}
            viewMode={viewMode}
            wordWrap={wordWrap}
          />
        )}
        {activeTab === 'headers' && (
          <div className={styles.headersPanel}>
            <KeyValueEditor
              pairs={headerPairs}
              onChange={() => {}}
              readOnly
              label="Response Headers"
            />
          </div>
        )}
        {activeTab === 'timing' && (
          <TimingPanel timing={response.timing} />
        )}
        {activeTab === 'tests' && (
          <TestsPanel results={testResults} />
        )}
      </div>
    </div>
  );
}

function TestsPanel({ results }: { results: AssertionResult[] }) {
  if (results.length === 0) {
    return (
      <div className={styles.testsEmpty}>
        Add assertions in the request's Tests tab, then send the request to validate its response.
      </div>
    );
  }

  return (
    <div className={styles.testsPanel} aria-live="polite">
      <div className={styles.testsSummary}>
        {results.filter((result) => result.passed).length} of {results.length} assertions passed
      </div>
      {results.map((result) => (
        <div
          key={`${result.line}-${result.assertion}`}
          className={`${styles.testResult} ${result.passed ? styles.testPassed : styles.testFailed}`}
        >
          <span className={styles.testIcon} aria-label={result.passed ? 'Passed' : 'Failed'}>
            {result.passed ? '✓' : '×'}
          </span>
          <div className={styles.testText}>
            <code>{result.assertion}</code>
            <span>{result.message}</span>
          </div>
          <span className={styles.testLine}>L{result.line}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Status Pill ───────────────────────────────────────────

function StatusPill({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.statusPill}>
      <span className={styles.pillLabel}>{label}</span>
      <span className={styles.pillValue}>{value}</span>
    </div>
  );
}

// ─── Body Panel ───────────────────────────────────────────

interface BodyPanelProps {
  body: string;
  contentType: string;
  viewMode: BodyViewMode;
  wordWrap: boolean;
}

function BodyPanel({ body, contentType, viewMode, wordWrap }: BodyPanelProps) {
  const displayBody = useMemo(() => {
    if (viewMode === 'pretty' && contentType === 'json') {
      return prettyJson(body);
    }
    return body;
  }, [body, contentType, viewMode]);

  if (!body) {
    return (
      <div className={styles.emptyBody}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" style={{ opacity: 0.3 }}>
          <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.2" fill="none" />
          <path d="M5 8h6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
        <span>Empty response body</span>
      </div>
    );
  }

  if (viewMode === 'preview') {
    if (contentType === 'html') {
      return (
        <div className={styles.previewPanel}>
          <iframe
            className={styles.previewFrame}
            sandbox=""
            srcDoc={body}
            title="Response HTML Preview"
          />
        </div>
      );
    }
    return (
      <div className={styles.bodyPanel}>
        <div className={styles.bodyContent}>
          <JsonHighlighter
            code={contentType === 'json' ? prettyJson(body) : body}
            isJson={contentType === 'json'}
            wordWrap={wordWrap}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.bodyPanel}>
      <div className={styles.bodyContent}>
        <JsonHighlighter
          code={displayBody}
          isJson={contentType === 'json' && viewMode === 'pretty'}
          wordWrap={wordWrap}
        />
      </div>
    </div>
  );
}

// ─── JSON Syntax Highlighter ───────────────────────────────

interface JsonHighlighterProps {
  code: string;
  isJson: boolean;
  wordWrap: boolean;
}

const JSON_TOKEN_RE = /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g;

function JsonHighlighter({ code, isJson, wordWrap }: JsonHighlighterProps) {
  const preClass = `${styles.codeBlock} ${wordWrap ? styles.codeBlockWrap : ''}`;

  const nodes = useMemo(() => {
    if (!isJson) return null;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let keyIdx = 0;

    for (const match of code.matchAll(JSON_TOKEN_RE)) {
      const idx = match.index ?? 0;
      if (idx > lastIndex) {
        parts.push(code.slice(lastIndex, idx));
      }
      const token = match[0];
      let cls = styles.jsonNumber;
      if (/^"/.test(token)) {
        cls = token.endsWith(':') ? styles.jsonKey : styles.jsonString;
      } else if (token === 'true' || token === 'false') {
        cls = styles.jsonBool;
      } else if (token === 'null') {
        cls = styles.jsonNull;
      }
      parts.push(
        <span key={keyIdx++} className={cls}>
          {token}
        </span>
      );
      lastIndex = idx + token.length;
    }

    if (lastIndex < code.length) {
      parts.push(code.slice(lastIndex));
    }
    return parts;
  }, [code, isJson]);

  if (!isJson) {
    return <pre className={preClass}>{code}</pre>;
  }

  return <pre className={preClass}>{nodes}</pre>;
}

// ─── Timing Panel ─────────────────────────────────────────

function TimingPanel({ timing }: { timing: RequestState['response'] extends null ? never : NonNullable<RequestState['response']>['timing'] }) {
  const total = timing.durationMs;
  const ttfb = timing.ttfbMs ?? 0;
  const download = total - ttfb;

  const rows = [
    { label: 'Time to First Byte', value: formatDuration(ttfb), pct: (ttfb / total) * 100, color: 'var(--accent-blue)' },
    { label: 'Download', value: formatDuration(Math.max(0, download)), pct: (download / total) * 100, color: 'var(--accent-green)' },
    { label: 'Total Duration', value: formatDuration(total), pct: 100, color: 'var(--text-secondary)', bold: true },
  ];

  return (
    <div className={styles.timingPanel}>
      <div className={styles.timingTitle}>Request Timeline</div>
      {rows.map((row) => (
        <div key={row.label} className={styles.timingRow}>
          <span className={`${styles.timingLabel} ${row.bold ? styles.timingLabelBold : ''}`}>
            {row.label}
          </span>
          <div className={styles.timingBar}>
            <div
              className={styles.timingBarFill}
              style={{
                width: `${Math.max(2, row.pct)}%`,
                background: row.color,
              }}
            />
          </div>
          <span className={styles.timingValue} style={{ color: row.color }}>
            {row.value}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Empty / Loading / Error ───────────────────────────────

function EmptyState() {
  return (
    <div className={styles.emptyState}>
      <div className={styles.emptyIcon}>
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="18" stroke="var(--border-primary)" strokeWidth="1.5" />
          <path d="M12 20h16M24 14l6 6-6 6" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className={styles.emptyTitle}>Send a request</div>
      <div className={styles.emptyDesc}>
        Enter a URL above, configure your request, and click <strong>Send</strong> to see the response here.
      </div>
    </div>
  );
}

function LoadingState({ onCancel }: { onCancel?: () => void }) {
  return (
    <div className={styles.emptyState}>
      <div className={styles.loadingRing}>
        <div className={styles.loadingRingInner} />
      </div>
      <div className={styles.emptyTitle}>Sending request…</div>
      <div className={styles.emptyDesc}>Waiting for response from server</div>
      {onCancel && (
        <button className={styles.cancelBtn} onClick={onCancel}>
          Cancel Request
        </button>
      )}
    </div>
  );
}

function ErrorState({ error }: { error: NonNullable<RequestState['error']> }) {
  const iconColor =
    error.type === 'timeout'
      ? 'var(--accent-orange)'
      : error.type === 'aborted'
      ? 'var(--text-secondary)'
      : 'var(--accent-red)';
  return (
    <div className={styles.errorState}>
      <div className={styles.errorIcon} style={{ color: iconColor }}>
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="14" stroke="currentColor" strokeWidth="1.5" />
          <path d="M16 10v7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="16" cy="21" r="1.2" fill="currentColor" />
        </svg>
      </div>
      <div className={styles.errorTitle}>{error.message}</div>
      {error.details && (
        <pre className={styles.errorDetails}>{error.details}</pre>
      )}
      <div className={styles.errorType}>
        Error type: <code>{error.type}</code>
      </div>
    </div>
  );
}
