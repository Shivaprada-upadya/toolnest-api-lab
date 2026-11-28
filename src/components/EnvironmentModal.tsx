import React, { useState } from 'react';
import type { Environment, KeyValuePair } from '../types/request';
import KeyValueEditor from './KeyValueEditor';
import styles from './EnvironmentModal.module.css';

// ============================================================
// EnvironmentModal — manage environments & {{variables}}
// ============================================================

interface EnvironmentModalProps {
  environments: Environment[];
  activeEnvironmentId: string | null;
  onSelectEnvironment: (id: string | null) => void;
  onCreateEnvironment: (name: string) => Environment;
  onUpdateEnvironment: (id: string, updates: { name?: string; variables?: KeyValuePair[] }) => void;
  onDeleteEnvironment: (id: string) => void;
  onClose: () => void;
}

export default function EnvironmentModal({
  environments,
  activeEnvironmentId,
  onSelectEnvironment,
  onCreateEnvironment,
  onUpdateEnvironment,
  onDeleteEnvironment,
  onClose,
}: EnvironmentModalProps) {
  const [editingId, setEditingId] = useState<string | null>(
    activeEnvironmentId ?? environments[0]?.id ?? null
  );
  const [newEnvName, setNewEnvName] = useState('');

  const selectedEnv = environments.find((e) => e.id === editingId) ?? environments[0] ?? null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newEnvName.trim();
    if (!trimmed) return;
    const created = onCreateEnvironment(trimmed);
    setEditingId(created.id);
    setNewEnvName('');
  };

  return (
    <div className={styles.overlay} onClick={onClose} role="dialog" aria-modal="true" aria-label="Manage Environments">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerText}>
            <h2 className={styles.title}>Environments</h2>
            <span className={styles.subtitle}>
              Use <code>{'{{variable}}'}</code> in URLs, params, headers, body, and auth.
            </span>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className={styles.body}>
          {/* Left: Environment list */}
          <div className={styles.envListPane}>
            <form className={styles.createForm} onSubmit={handleCreate}>
              <input
                type="text"
                className={styles.createInput}
                placeholder="New environment…"
                value={newEnvName}
                onChange={(e) => setNewEnvName(e.target.value)}
              />
              <button type="submit" className={styles.createBtn} disabled={!newEnvName.trim()}>
                Add
              </button>
            </form>

            <div className={styles.envList}>
              {environments.length === 0 ? (
                <div className={styles.emptyList}>No environments created yet.</div>
              ) : (
                environments.map((env) => {
                  const isEditing = selectedEnv?.id === env.id;
                  const isActive = activeEnvironmentId === env.id;
                  return (
                    <div
                      key={env.id}
                      className={`${styles.envItem} ${isEditing ? styles.envItemSelected : ''}`}
                      onClick={() => setEditingId(env.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setEditingId(env.id)}
                    >
                      <span className={styles.envName}>{env.name}</span>
                      {isActive && <span className={styles.activeBadge}>Active</span>}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Environment editor */}
          <div className={styles.editorPane}>
            {!selectedEnv ? (
              <div className={styles.emptyEditor}>
                Create an environment on the left to define <code>{'{{variables}}'}</code>.
              </div>
            ) : (
              <>
                <div className={styles.editorTopBar}>
                  <input
                    type="text"
                    className={styles.nameInput}
                    value={selectedEnv.name}
                    onChange={(e) =>
                      onUpdateEnvironment(selectedEnv.id, { name: e.target.value })
                    }
                    placeholder="Environment name"
                  />
                  <button
                    type="button"
                    className={`${styles.activateBtn} ${
                      activeEnvironmentId === selectedEnv.id ? styles.activateBtnActive : ''
                    }`}
                    onClick={() =>
                      onSelectEnvironment(
                        activeEnvironmentId === selectedEnv.id ? null : selectedEnv.id
                      )
                    }
                  >
                    {activeEnvironmentId === selectedEnv.id ? 'Active' : 'Set Active'}
                  </button>
                  <button
                    type="button"
                    className={styles.deleteEnvBtn}
                    onClick={() => {
                      const nextEnv = environments.find((e) => e.id !== selectedEnv.id);
                      onDeleteEnvironment(selectedEnv.id);
                      setEditingId(nextEnv?.id ?? null);
                    }}
                  >
                    Delete
                  </button>
                </div>

                <div className={styles.varsContainer}>
                  <KeyValueEditor
                    pairs={selectedEnv.variables}
                    onChange={(variables) =>
                      onUpdateEnvironment(selectedEnv.id, { variables })
                    }
                    placeholder={{ key: 'Variable name', value: 'Value' }}
                    label="Variables"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
