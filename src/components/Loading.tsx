import type { ReactNode } from 'react';

export interface LoadingProps {
  /** What is being loaded, such as "Loading the studies". The application's words. */
  label: ReactNode;
  /** How many placeholder rows stand where the content will. 0 shows the sentence alone. */
  rows?: number;
}

/**
 * A sentence that says what is being loaded, over rows that hold the room for
 * it, so that the page does not jump when it arrives. The rows are still and
 * are not read aloud.
 */
export function Loading({ label, rows = 3 }: LoadingProps) {
  return (
    <div className="ekd-loading" role="status">
      <p className="ekd-loading-label">{label}</p>
      {rows > 0 && (
        <div className="ekd-loading-rows" aria-hidden="true">
          {Array.from({ length: rows }, (_, row) => (
            <span key={row} className="ekd-loading-row" />
          ))}
        </div>
      )}
    </div>
  );
}
