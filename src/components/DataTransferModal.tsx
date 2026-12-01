import React, { useEffect, useState } from 'react';
import type { Collection, RequestConfig } from '../types/request';
import { formatForExport, parseImport } from '../engine/importExport';
import styles from './DataTransferModal.module.css';

type ImportFormat = 'postman' | 'native' | 'openapi' | 'curl';
type ExportFormat = 'postman' | 'native' | 'curl';
type TransferMode = 'import' | 'export';

interface DataTransferModalProps {
  collections: Collection[];
  activeRequest: RequestConfig;
  onImportCollection: (collection: Collection) => void;
  onImportRequest: (request: RequestConfig) => void;
  onClose: () => void;
}

function isCollection(value: Collection | RequestConfig): value is Collection {
  return 'requests' in value && Array.isArray(value.requests);
}

export default function DataTransferModal({
  collections,
  activeRequest,
  onImportCollection,
  onImportRequest,
  onClose,
}: DataTransferModalProps) {
  const [mode, setMode] = useState<TransferMode>('import');
  const [importFormat, setImportFormat] = useState<ImportFormat>('postman');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('postman');
  const [source, setSource] = useState('');
  const [selectedCollectionId, setSelectedCollectionId] = useState(collections[0]?.id ?? '');
  const [includeSecrets, setIncludeSecrets] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!selectedCollectionId && collections.length > 0) {
      setSelectedCollectionId(collections[0]!.id);
    }
  }, [collections, selectedCollectionId]);

  const selectedCollection = collections.find((collection) => collection.id === selectedCollectionId);

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Import file is too large (maximum 10 MB).');
      setMessage('');
      return;
    }
    try {
      setSource(await file.text());
      setError('');
      setMessage(`Loaded ${file.name}.`);
    } catch {
      setError('Could not read the selected file.');
      setMessage('');
    }
  };

  const handleImport = (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      const imported = parseImport(source, importFormat);
      if (isCollection(imported)) {
        onImportCollection(imported);
        setMessage(`Imported "${imported.name}" with ${imported.requests.length} requests.`);
      } else {
        onImportRequest(imported);
        setMessage(`Imported "${imported.name}" as an open request.`);
      }
      setSource('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Import failed.');
    }
  };

  const handleExport = () => {
    setError('');
    setMessage('');
    const collection = selectedCollection ?? {
      id: 'active-request',
      name: activeRequest.name || 'Request',
      requests: [activeRequest],
      createdAt: activeRequest.createdAt,
      updatedAt: activeRequest.updatedAt,
    };
    if (exportFormat !== 'curl' && !selectedCollection) {
      setError('Choose a collection to export.');
      return;
    }
    if (exportFormat === 'curl' && !activeRequest.url.trim()) {
      setError('The active request needs a URL before it can be exported as cURL.');
      return;
    }
    try {
      const output = formatForExport(collection, activeRequest, exportFormat, includeSecrets);
      const blob = new Blob([output.content], { type: `${output.mimeType};charset=utf-8` });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = output.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      setMessage(`Downloaded ${output.filename}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Export failed.');
    }
  };

  return (
    <div
      className={styles.overlay}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="transfer-title">
        <header className={styles.header}>
          <div>
            <h2 id="transfer-title">Import / Export</h2>
            <p>Move collections and requests between API tools.</p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close transfer dialog">
            ×
          </button>
        </header>

        <div className={styles.modeTabs} role="tablist" aria-label="Transfer mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'import'}
            className={mode === 'import' ? styles.modeActive : ''}
            onClick={() => { setMode('import'); setError(''); setMessage(''); }}
          >
            Import
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'export'}
            className={mode === 'export' ? styles.modeActive : ''}
            onClick={() => { setMode('export'); setError(''); setMessage(''); }}
          >
            Export
          </button>
        </div>

        {mode === 'import' ? (
          <form className={styles.content} onSubmit={handleImport}>
            <label className={styles.fieldLabel} htmlFor="import-format">Format</label>
            <select
              id="import-format"
              className={styles.select}
              value={importFormat}
              onChange={(event) => { setImportFormat(event.target.value as ImportFormat); setError(''); }}
            >
              <option value="postman">Postman Collection JSON</option>
              <option value="native">ToolNest Collection JSON</option>
              <option value="openapi">OpenAPI 3.0 / 3.1 JSON</option>
              <option value="curl">cURL command</option>
            </select>
            <label className={styles.fieldLabel} htmlFor="import-file">Choose a file (optional)</label>
            <input id="import-file" className={styles.fileInput} type="file" accept=".json,.txt,.curl" onChange={handleFile} />
            <label className={styles.fieldLabel} htmlFor="import-source">Paste document or command</label>
            <textarea
              id="import-source"
              className={styles.source}
              value={source}
              onChange={(event) => setSource(event.target.value)}
              placeholder={importFormat === 'curl' ? "curl --request GET 'https://api.example.com/users'" : 'Paste JSON here…'}
              spellCheck={false}
            />
            {importFormat === 'openapi' && (
              <p className={styles.note}>OpenAPI import accepts JSON 3.0 and 3.1 documents. YAML and external references are not resolved.</p>
            )}
            <div className={styles.actions}>
              <button type="submit" className={styles.primaryBtn} disabled={!source.trim()}>
                Import
              </button>
            </div>
          </form>
        ) : (
          <div className={styles.content}>
            <label className={styles.fieldLabel} htmlFor="export-format">Format</label>
            <select
              id="export-format"
              className={styles.select}
              value={exportFormat}
              onChange={(event) => setExportFormat(event.target.value as ExportFormat)}
            >
              <option value="postman">Postman Collection JSON</option>
              <option value="native">ToolNest Collection JSON</option>
              <option value="curl">Active request as cURL</option>
            </select>
            {exportFormat !== 'curl' ? (
              <>
                <label className={styles.fieldLabel} htmlFor="export-collection">Collection</label>
                <select
                  id="export-collection"
                  className={styles.select}
                  value={selectedCollectionId}
                  onChange={(event) => setSelectedCollectionId(event.target.value)}
                  disabled={collections.length === 0}
                >
                  {collections.length === 0 && <option value="">No collections available</option>}
                  {collections.map((collection) => (
                    <option key={collection.id} value={collection.id}>{collection.name}</option>
                  ))}
                </select>
              </>
            ) : (
              <p className={styles.note}>Exports the currently active request.</p>
            )}
            <label className={styles.secretToggle}>
              <input
                type="checkbox"
                checked={includeSecrets}
                onChange={(event) => setIncludeSecrets(event.target.checked)}
              />
              Include request bodies and credentials
            </label>
            <p className={styles.note}>
              By default, request bodies are omitted and authentication values are replaced with placeholders.
            </p>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={handleExport}
                disabled={exportFormat !== 'curl' && collections.length === 0}
              >
                Download export
              </button>
            </div>
          </div>
        )}

        {(error || message) && (
          <div className={`${styles.feedback} ${error ? styles.feedbackError : styles.feedbackSuccess}`} role="status">
            {error || message}
          </div>
        )}
      </section>
    </div>
  );
}
