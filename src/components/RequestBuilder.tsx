import React, { useState } from 'react';
import type { RequestConfig, RequestState, TabId, KeyValuePair, BodyType, Collection } from '../types/request';
import { getMethodColor } from '../utils/helpers';
import KeyValueEditor from './KeyValueEditor';
import AuthEditor from './AuthEditor';
import SettingsEditor from './SettingsEditor';
import styles from './RequestBuilder.module.css';

// ============================================================
// RequestBuilder — URL bar + method selector + tabs
// ============================================================

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

const TABS: { id: TabId; label: string }[] = [
  { id: 'params', label: 'Params' },
  { id: 'auth', label: 'Auth' },
  { id: 'headers', label: 'Headers' },
  { id: 'body', label: 'Body' },
  { id: 'tests', label: 'Tests' },
  { id: 'settings', label: 'Settings' },
];

interface RequestBuilderProps {
  request: RequestConfig;
  state: RequestState;
  collections: Collection[];
  onChange: (updates: Partial<RequestConfig>) => void;
  onSend: () => void;
  onCancel?: () => void;
  onSaveToCollection: (target: { collectionId?: string; newCollectionName?: string }, name: string) => void;
}

export default function RequestBuilder({
  request,
  state,
  collections,
  onChange,
  onSend,
  onCancel,
  onSaveToCollection,
}: RequestBuilderProps) {
  const [activeTab, setActiveTab] = useState<TabId>('params');
  const [methodOpen, setMethodOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState(request.name);
  const [selectedColId, setSelectedColId] = useState<string>('');
  const [newColName, setNewColName] = useState('');

  // Count enabled, non-empty items in a tab (for badge)
  const paramCount = request.params.filter((p) => p.enabled && p.key.trim()).length;
  const headerCount = request.headers.filter((h) => h.enabled && h.key.trim()).length;
  const hasBody: boolean = request.body.type !== 'none' && Boolean(request.body.raw.trim() || request.body.formData.some(f => f.key.trim()) || request.body.urlEncoded.some(f => f.key.trim()));
  const hasAuth: boolean = request.auth.type !== 'none';

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && request.url.trim()) onSend();
  };

  const isLoading = state.status === 'loading';
  const methodColor = getMethodColor(request.method);

  return (
    <div className={styles.requestBuilder}>
      {/* ─── URL Bar ─────────────────────────────────────── */}
      <div className={styles.urlBar}>
        {/* Method selector */}
        <div className={styles.methodWrapper}>
          <button
            className={styles.methodBtn}
            style={{ color: methodColor }}
            onClick={() => setMethodOpen((v) => !v)}
            aria-haspopup="listbox"
            aria-expanded={methodOpen}
          >
            {request.method}
            <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" style={{ opacity: 0.6 }}>
              <path d="M2 3.5l3 3 3-3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
            </svg>
          </button>
          {methodOpen && (
            <MethodDropdown
              current={request.method}
              onSelect={(m) => { onChange({ method: m }); setMethodOpen(false); }}
              onClose={() => setMethodOpen(false)}
            />
          )}
        </div>

        {/* URL input */}
        <input
          className={styles.urlInput}
          type="text"
          placeholder="Enter URL — e.g. https://api.example.com/users"
          value={request.url}
          onChange={(e) => onChange({ url: e.target.value })}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
        />

        {/* Send / Cancel button */}
        <button
          className={`${styles.sendBtn} ${isLoading ? styles.sendBtnCancel : ''}`}
          onClick={isLoading ? onCancel : onSend}
          disabled={!isLoading && !request.url.trim()}
          aria-label={isLoading ? 'Cancel request' : 'Send request'}
        >
          {isLoading ? (
            <>
              <span className={styles.btnSpinner} />
              Cancel
            </>
          ) : (
            <>
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
                <path d="M1 6.5h10.5M8 3l4 3.5-4 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Send
            </>
          )}
        </button>

        {/* Save to Collection button */}
        <div className={styles.saveWrapper}>
          <button
            type="button"
            className={styles.saveBtn}
            onClick={() => {
              setSaveName(request.name || 'New Request');
              setSelectedColId(collections[0]?.id ?? '');
              setNewColName('');
              setSaveOpen((v) => !v);
            }}
            title="Save request to collection"
          >
            Save
          </button>

          {saveOpen && (
            <>
              <div className={styles.dropdownOverlay} onClick={() => setSaveOpen(false)} />
              <form
                className={styles.savePopover}
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmedNew = newColName.trim();
                  if (!trimmedNew && !selectedColId) return;
                  onSaveToCollection(
                    trimmedNew ? { newCollectionName: trimmedNew } : { collectionId: selectedColId },
                    saveName.trim() || 'Untitled Request'
                  );
                  setSaveOpen(false);
                }}
              >
                <div className={styles.saveTitle}>Save to Collection</div>
                <input
                  type="text"
                  className={styles.saveInput}
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder="Request name"
                />
                {collections.length > 0 && (
                  <select
                    className={styles.saveSelect}
                    value={newColName.trim() ? '__new__' : selectedColId}
                    onChange={(e) => {
                      if (e.target.value === '__new__') {
                        setSelectedColId('');
                      } else {
                        setSelectedColId(e.target.value);
                        setNewColName('');
                      }
                    }}
                  >
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    <option value="__new__">+ New collection…</option>
                  </select>
                )}
                {(collections.length === 0 || !selectedColId || newColName.trim() !== '') && (
                  <input
                    type="text"
                    className={styles.saveInput}
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="New collection name…"
                    autoFocus={collections.length === 0}
                  />
                )}
                <div className={styles.saveActions}>
                  <button
                    type="button"
                    className={styles.saveCancelBtn}
                    onClick={() => setSaveOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={styles.saveConfirmBtn}
                    disabled={!newColName.trim() && !selectedColId}
                  >
                    Save
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      {/* ─── Tabs ────────────────────────────────────────── */}
      <div className={styles.tabs}>
        {TABS.map((tab) => {
          let badge: number | boolean = false;
          if (tab.id === 'params') badge = paramCount;
          if (tab.id === 'auth') badge = hasAuth;
          if (tab.id === 'headers') badge = headerCount;
          if (tab.id === 'body') badge = hasBody;

          return (
            <button
              key={tab.id}
              className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ''}`}
              onClick={() => setActiveTab(tab.id)}
              role="tab"
              aria-selected={activeTab === tab.id}
            >
              {tab.label}
              {badge ? (
                <span className={styles.tabBadge}>
                  {typeof badge === 'number' ? badge : '•'}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* ─── Tab Panels ──────────────────────────────────── */}
      <div className={styles.tabPanel}>
        {activeTab === 'params' && (
          <KeyValueEditor
            pairs={request.params}
            onChange={(params) => onChange({ params })}
            placeholder={{ key: 'Parameter', value: 'Value' }}
            label="Query Parameters"
          />
        )}
        {activeTab === 'auth' && (
          <AuthEditor
            auth={request.auth}
            onChange={(auth) => onChange({ auth })}
          />
        )}
        {activeTab === 'headers' && (
          <KeyValueEditor
            pairs={request.headers}
            onChange={(headers) => onChange({ headers })}
            placeholder={{ key: 'Header', value: 'Value' }}
            label="Request Headers"
          />
        )}
        {activeTab === 'body' && (
          <BodyEditor
            body={request.body.type}
            rawBody={request.body.raw}
            formData={request.body.formData}
            urlEncoded={request.body.urlEncoded}
            onChange={(updates) => onChange({ body: { ...request.body, ...updates } })}
            method={request.method}
          />
        )}
        {activeTab === 'tests' && (
          <TestsEditor
            source={request.tests ?? ''}
            onChange={(tests) => onChange({ tests })}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsEditor
            request={request}
            onChange={onChange}
          />
        )}
      </div>
    </div>
  );
}

function TestsEditor({ source, onChange }: { source: string; onChange: (value: string) => void }) {
  return (
    <div className={styles.testsEditor}>
      <div className={styles.testsHelp}>
        One assertion per line. Supported targets: <code>status</code>, <code>responseTime</code>,
        {' '}<code>contentType</code>, <code>header.name</code>, and <code>body.path</code>.
        Values use JSON syntax. No JavaScript is executed.
      </div>
      <textarea
        className={styles.testsInput}
        aria-label="Response assertions"
        value={source}
        onChange={(event) => onChange(event.target.value)}
        placeholder={'# Example assertions\nstatus == 200\nresponseTime < 1000\nbody.user.id exists\nheader.content-type contains "application/json"'}
        spellCheck={false}
      />
      <div className={styles.testsExamples}>
        Operators: <code>==</code> <code>!=</code> <code>&gt;</code> <code>&gt;=</code>{' '}
        <code>&lt;</code> <code>&lt;=</code> <code>contains</code> <code>exists</code>
      </div>
    </div>
  );
}

// ─── Method Dropdown ───────────────────────────────────────

interface MethodDropdownProps {
  current: string;
  onSelect: (method: typeof HTTP_METHODS[number]) => void;
  onClose: () => void;
}

function MethodDropdown({ current, onSelect, onClose }: MethodDropdownProps) {
  const methodColors: Record<string, string> = {
    GET: '#3fb950', POST: '#388bfd', PUT: '#d29922',
    PATCH: '#bc8cff', DELETE: '#f85149', HEAD: '#39d353', OPTIONS: '#8b949e',
  };

  return (
    <>
      <div className={styles.dropdownOverlay} onClick={onClose} />
      <div className={styles.dropdown} role="listbox">
        {HTTP_METHODS.map((m) => (
          <button
            key={m}
            className={`${styles.dropdownItem} ${m === current ? styles.dropdownItemActive : ''}`}
            onClick={() => onSelect(m)}
            role="option"
            aria-selected={m === current}
            style={{ color: m === current ? methodColors[m] : undefined }}
          >
            <span style={{ color: methodColors[m] ?? '#8b949e', fontWeight: 700 }}>{m}</span>
          </button>
        ))}
      </div>
    </>
  );
}

// ─── Body Editor ───────────────────────────────────────────

type NoMethod = 'GET' | 'HEAD';

interface BodyEditorProps {
  body: BodyType;
  rawBody: string;
  formData: KeyValuePair[];
  urlEncoded: KeyValuePair[];
  onChange: (updates: { type?: BodyType; raw?: string; formData?: KeyValuePair[]; urlEncoded?: KeyValuePair[] }) => void;
  method: string;
}

const BODY_TYPES: { id: BodyType; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'json', label: 'JSON' },
  { id: 'form-data', label: 'Form Data' },
  { id: 'x-www-form-urlencoded', label: 'URL Encoded' },
  { id: 'raw', label: 'Raw Text' },
];

function BodyEditor({ body, rawBody, formData, urlEncoded, onChange, method }: BodyEditorProps) {
  const noBodyMethods: string[] = ['GET', 'HEAD'];
  const noBody = noBodyMethods.includes(method);

  if (noBody) {
    return (
      <div className={styles.noBody}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" style={{ opacity: 0.3 }}>
          <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.5" fill="none" />
          <path d="M7 10h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <span>{method} requests do not have a body</span>
      </div>
    );
  }

  return (
    <div className={styles.bodyEditor}>
      {/* Body type selector */}
      <div className={styles.bodyTypeBar}>
        {BODY_TYPES.map((bt) => (
          <button
            key={bt.id}
            className={`${styles.bodyTypeBtn} ${body === bt.id ? styles.bodyTypeBtnActive : ''}`}
            onClick={() => onChange({ type: bt.id })}
          >
            {bt.label}
          </button>
        ))}
      </div>

      {/* Body content */}
      {body === 'none' && (
        <div className={styles.noBody}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" style={{ opacity: 0.3 }}>
            <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.5" fill="none" />
            <path d="M7 10h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span>No body — select a body type above</span>
        </div>
      )}

      {(body === 'json' || body === 'raw') && (
        <div className={styles.rawBodyWrapper}>
          <textarea
            className={styles.rawBody}
            value={rawBody}
            onChange={(e) => onChange({ raw: e.target.value })}
            placeholder={body === 'json'
              ? '{\n  "key": "value"\n}'
              : 'Enter raw body content…'}
            spellCheck={false}
          />
          {body === 'json' && (
            <div className={styles.rawBodyActions}>
              <button
                className={styles.rawBodyAction}
                onClick={() => {
                  try {
                    onChange({ raw: JSON.stringify(JSON.parse(rawBody), null, 2) });
                  } catch {}
                }}
              >
                Beautify
              </button>
              <button
                className={styles.rawBodyAction}
                onClick={() => {
                  try {
                    onChange({ raw: JSON.stringify(JSON.parse(rawBody)) });
                  } catch {}
                }}
              >
                Minify
              </button>
            </div>
          )}
        </div>
      )}

      {body === 'form-data' && (
        <KeyValueEditor
          pairs={formData}
          onChange={(pairs) => onChange({ formData: pairs })}
          placeholder={{ key: 'Field name', value: 'Value' }}
          label="Form Fields"
        />
      )}

      {body === 'x-www-form-urlencoded' && (
        <KeyValueEditor
          pairs={urlEncoded}
          onChange={(pairs) => onChange({ urlEncoded: pairs })}
          placeholder={{ key: 'Field name', value: 'Value' }}
          label="URL Encoded Fields"
        />
      )}
    </div>
  );
}
