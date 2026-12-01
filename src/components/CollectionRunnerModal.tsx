import type { CollectionRunState } from '../types/request';
import styles from './CollectionRunnerModal.module.css';

interface CollectionRunnerModalProps {
  run: CollectionRunState;
  onClose: () => void;
}

export default function CollectionRunnerModal({ run, onClose }: CollectionRunnerModalProps) {
  const passed = run.results.filter((result) => result.status === 'passed').length;
  const failed = run.results.filter((result) => result.status === 'failed').length;
  const skipped = run.results.filter((result) => result.status === 'skipped').length;

  return (
    <div className={styles.overlay} role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="runner-title">
        <header className={styles.header}>
          <div>
            <h2 id="runner-title">Collection run</h2>
            <p>{run.collectionName}</p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close collection runner">
            ×
          </button>
        </header>

        <div className={styles.summary} aria-live="polite">
          {run.status === 'running' ? 'Running requests…' : 'Run complete'}
          <span className={styles.summaryCounts}>
            <span className={styles.passed}>{passed} passed</span>
            <span className={styles.failed}>{failed} failed</span>
            <span>{skipped} skipped</span>
          </span>
        </div>

        <div className={styles.results}>
          {run.results.length === 0 && run.status === 'completed' && (
            <div className={styles.empty}>This collection has no saved requests.</div>
          )}
          {run.results.map((result) => (
            <article key={result.requestId} className={styles.requestResult}>
              <div className={styles.requestHeading}>
                <strong>{result.requestName || 'Untitled request'}</strong>
                <span className={`${styles.status} ${styles[result.status]}`}>
                  {result.status}
                </span>
              </div>
              {result.error && <p className={styles.error}>{result.error}</p>}
              {result.assertions.map((assertion) => (
                <div
                  key={`${assertion.line}-${assertion.assertion}`}
                  className={`${styles.assertion} ${assertion.passed ? styles.assertionPassed : styles.assertionFailed}`}
                >
                  <span>{assertion.passed ? '✓' : '×'}</span>
                  <code>{assertion.assertion}</code>
                  <small>{assertion.message}</small>
                </div>
              ))}
              {result.status === 'skipped' && (
                <p className={styles.noAssertions}>Request succeeded; no assertions are configured.</p>
              )}
            </article>
          ))}
        </div>

        <footer className={styles.footer}>
          <button type="button" className={styles.doneBtn} onClick={onClose}>
            {run.status === 'running' ? 'Close' : 'Done'}
          </button>
        </footer>
      </section>
    </div>
  );
}
