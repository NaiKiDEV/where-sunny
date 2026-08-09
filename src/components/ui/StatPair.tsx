import type { ReactNode } from 'react';

interface StatPairProps {
  /** The micro-label. Rendered uppercase by CSS - pass it in natural case. */
  label: string;
  /** Rendered value. ReactNode so a caller can emphasise a unit or a suffix. */
  value: ReactNode;
  className?: string;
}

/** Key-over-value micro stat (e.g. "SUNSHINE" / "13 h"). Purely presentational. */
export function StatPair({ label, value, className }: StatPairProps) {
  return (
    <div className={className ? `stat-pair ${className}` : 'stat-pair'}>
      <span className="stat-pair-key">{label}</span>
      <span className="stat-pair-value">{value}</span>
    </div>
  );
}
