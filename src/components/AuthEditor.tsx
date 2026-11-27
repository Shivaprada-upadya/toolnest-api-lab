import React, { useState } from 'react';
import type { RequestAuth, AuthType, ApiKeyLocation } from '../types/request';
import styles from './AuthEditor.module.css';

// ============================================================
// AuthEditor — Bearer Token, Basic Auth, API Key
// ============================================================

const AUTH_TYPES: { id: AuthType; label: string }[] = [
  { id: 'none', label: 'No Auth' },
  { id: 'bearer', label: 'Bearer Token' },
  { id: 'basic', label: 'Basic Auth' },
  { id: 'api-key', label: 'API Key' },
];

interface AuthEditorProps {
  auth: RequestAuth;
  onChange: (auth: RequestAuth) => void;
}

export default function AuthEditor({ auth, onChange }: AuthEditorProps) {
  const [showSecret, setShowSecret] = useState(false);

  const setType = (type: AuthType) => {
    onChange({ ...auth, type });
  };

  return (
    <div className={styles.authEditor}>
      {/* Auth type selector bar */}
      <div className={styles.typeBar}>
        {AUTH_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`${styles.typeBtn} ${auth.type === t.id ? styles.typeBtnActive : ''}`}
            onClick={() => setType(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Auth panel */}
      <div className={styles.panel}>
        {auth.type === 'none' && (
          <div className={styles.empty}>
            <span>This request does not use any authentication.</span>
            <span className={styles.hint}>Select Bearer Token, Basic Auth, or API Key above.</span>
          </div>
        )}

        {auth.type === 'bearer' && (
          <div className={styles.form}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="auth-bearer-token">
                Token
              </label>
              <div className={styles.secretRow}>
                <input
                  id="auth-bearer-token"
                  type={showSecret ? 'text' : 'password'}
                  className={styles.input}
                  value={auth.bearer.token}
                  onChange={(e) =>
                    onChange({ ...auth, bearer: { token: e.target.value } })
                  }
                  placeholder="Enter bearer token…"
                  spellCheck={false}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className={styles.toggleBtn}
                  onClick={() => setShowSecret((v) => !v)}
                >
                  {showSecret ? 'Hide' : 'Show'}
                </button>
              </div>
              <span className={styles.hint}>
                Sent as <code>Authorization: Bearer &lt;token&gt;</code>
              </span>
            </div>
          </div>
        )}

        {auth.type === 'basic' && (
          <div className={styles.form}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="auth-basic-user">
                Username
              </label>
              <input
                id="auth-basic-user"
                type="text"
                className={styles.input}
                value={auth.basic.username}
                onChange={(e) =>
                  onChange({
                    ...auth,
                    basic: { ...auth.basic, username: e.target.value },
                  })
                }
                placeholder="Username"
                spellCheck={false}
                autoComplete="off"
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="auth-basic-pass">
                Password
              </label>
              <div className={styles.secretRow}>
                <input
                  id="auth-basic-pass"
                  type={showSecret ? 'text' : 'password'}
                  className={styles.input}
                  value={auth.basic.password}
                  onChange={(e) =>
                    onChange({
                      ...auth,
                      basic: { ...auth.basic, password: e.target.value },
                    })
                  }
                  placeholder="Password"
                  spellCheck={false}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className={styles.toggleBtn}
                  onClick={() => setShowSecret((v) => !v)}
                >
                  {showSecret ? 'Hide' : 'Show'}
                </button>
              </div>
              <span className={styles.hint}>
                Base64-encoded into <code>Authorization: Basic …</code>
              </span>
            </div>
          </div>
        )}

        {auth.type === 'api-key' && (
          <div className={styles.form}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="auth-apikey-key">
                Key
              </label>
              <input
                id="auth-apikey-key"
                type="text"
                className={styles.input}
                value={auth.apiKey.key}
                onChange={(e) =>
                  onChange({
                    ...auth,
                    apiKey: { ...auth.apiKey, key: e.target.value },
                  })
                }
                placeholder="e.g. X-API-Key"
                spellCheck={false}
                autoComplete="off"
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="auth-apikey-val">
                Value
              </label>
              <div className={styles.secretRow}>
                <input
                  id="auth-apikey-val"
                  type={showSecret ? 'text' : 'password'}
                  className={styles.input}
                  value={auth.apiKey.value}
                  onChange={(e) =>
                    onChange({
                      ...auth,
                      apiKey: { ...auth.apiKey, value: e.target.value },
                    })
                  }
                  placeholder="Enter API key value…"
                  spellCheck={false}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className={styles.toggleBtn}
                  onClick={() => setShowSecret((v) => !v)}
                >
                  {showSecret ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="auth-apikey-loc">
                Add to
              </label>
              <select
                id="auth-apikey-loc"
                className={styles.select}
                value={auth.apiKey.addTo}
                onChange={(e) =>
                  onChange({
                    ...auth,
                    apiKey: { ...auth.apiKey, addTo: e.target.value as ApiKeyLocation },
                  })
                }
              >
                <option value="header">Header</option>
                <option value="query">Query Params</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
