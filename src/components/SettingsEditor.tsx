import React from 'react';
import type { RequestConfig } from '../types/request';
import styles from './SettingsEditor.module.css';

// ============================================================
// SettingsEditor — per-request name, timeout, redirects
// ============================================================

interface SettingsEditorProps {
  request: RequestConfig;
  onChange: (updates: Partial<RequestConfig>) => void;
}

export default function SettingsEditor({ request, onChange }: SettingsEditorProps) {
  return (
    <div className={styles.settings}>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="req-name">
          Request Name
        </label>
        <input
          id="req-name"
          type="text"
          className={styles.input}
          value={request.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="New Request"
        />
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="req-timeout">
          Timeout (ms)
        </label>
        <input
          id="req-timeout"
          type="number"
          min={0}
          step={1000}
          className={styles.input}
          value={request.timeout}
          onChange={(e) => {
            const val = Number(e.target.value);
            onChange({ timeout: Number.isFinite(val) && val >= 0 ? val : 0 });
          }}
        />
        <span className={styles.hint}>Set to 0 to disable request timeout.</span>
      </div>

      <div className={styles.toggleRow}>
        <div className={styles.toggleText}>
          <span className={styles.toggleTitle}>Follow Redirects</span>
          <span className={styles.hint}>Automatically follow HTTP 3xx responses.</span>
        </div>
        <label className={styles.switch}>
          <input
            type="checkbox"
            checked={request.followRedirects}
            onChange={(e) => onChange({ followRedirects: e.target.checked })}
          />
          <span className={styles.slider} />
        </label>
      </div>
    </div>
  );
}
