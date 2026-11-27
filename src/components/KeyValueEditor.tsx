import React, { useCallback } from 'react';
import type { KeyValuePair } from '../types/request';
import { createKeyValuePair } from '../utils/helpers';
import styles from './KeyValueEditor.module.css';

// ============================================================
// Reusable Key-Value pair editor (params, headers, form fields)
// ============================================================

interface KeyValueEditorProps {
  pairs: KeyValuePair[];
  onChange: (pairs: KeyValuePair[]) => void;
  placeholder?: { key?: string; value?: string };
  label?: string;
  readOnly?: boolean;
}

export default function KeyValueEditor({
  pairs,
  onChange,
  placeholder = {},
  label,
  readOnly = false,
}: KeyValueEditorProps) {
  const updatePair = useCallback((id: string, field: keyof KeyValuePair, value: string | boolean) => {
    onChange(pairs.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  }, [pairs, onChange]);

  const addPair = useCallback(() => {
    onChange([...pairs, createKeyValuePair()]);
  }, [pairs, onChange]);

  const removePair = useCallback((id: string) => {
    const remaining = pairs.filter((p) => p.id !== id);
    // Always keep at least one empty row
    onChange(remaining.length > 0 ? remaining : [createKeyValuePair()]);
  }, [pairs, onChange]);

  // Auto-add row when last row has content
  const handleKeyChange = useCallback((id: string, value: string) => {
    const idx = pairs.findIndex((p) => p.id === id);
    updatePair(id, 'key', value);
    // If typing in the last row, add a new empty row
    if (idx === pairs.length - 1 && value.trim()) {
      onChange([...pairs.map((p) => (p.id === id ? { ...p, key: value } : p)), createKeyValuePair()]);
    }
  }, [pairs, updatePair, onChange]);

  const enabledCount = pairs.filter((p) => p.enabled && p.key.trim()).length;

  return (
    <div className={styles.editor}>
      {/* Header */}
      <div className={styles.editorHeader}>
        {label && <span className={styles.editorLabel}>{label}</span>}
        <span className={styles.editorCount}>
          {enabledCount} active
        </span>
        {!readOnly && (
          <button className={styles.addBtn} onClick={addPair} title="Add row">
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <path d="M5.5 1v9M1 5.5h9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            Add
          </button>
        )}
      </div>

      {/* Column labels */}
      <div className={styles.colLabels}>
        <span className={styles.colCheck} />
        <span className={styles.colKey}>Key</span>
        <span className={styles.colValue}>Value</span>
        {!readOnly && <span className={styles.colActions} />}
      </div>

      {/* Rows */}
      <div className={styles.rows}>
        {pairs.map((pair, idx) => (
          <div key={pair.id} className={`${styles.row} ${!pair.enabled ? styles.rowDisabled : ''}`}>
            {/* Enable/disable checkbox */}
            <label className={styles.checkLabel} title={pair.enabled ? 'Disable' : 'Enable'}>
              <input
                type="checkbox"
                checked={pair.enabled}
                onChange={(e) => updatePair(pair.id, 'enabled', e.target.checked)}
                className={styles.checkbox}
                disabled={readOnly}
              />
              <span className={styles.checkCustom} />
            </label>

            {/* Key */}
            <input
              className={styles.keyInput}
              type="text"
              value={pair.key}
              onChange={(e) => !readOnly && handleKeyChange(pair.id, e.target.value)}
              placeholder={placeholder.key ?? 'Key'}
              readOnly={readOnly}
              spellCheck={false}
              autoComplete="off"
            />

            {/* Value */}
            <input
              className={styles.valueInput}
              type="text"
              value={pair.value}
              onChange={(e) => !readOnly && updatePair(pair.id, 'value', e.target.value)}
              placeholder={placeholder.value ?? 'Value'}
              readOnly={readOnly}
              spellCheck={false}
              autoComplete="off"
            />

            {/* Delete */}
            {!readOnly && (
              <button
                className={styles.deleteBtn}
                onClick={() => removePair(pair.id)}
                title="Remove"
                aria-label="Remove row"
              >
                <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
                  <path d="M1 1l9 9M10 1L1 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
