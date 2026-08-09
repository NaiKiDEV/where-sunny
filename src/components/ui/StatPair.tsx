import type { ReactNode } from 'react';

interface StatPairProps {
  label: string;
  value: ReactNode;
  className?: string;
}

export function StatPair({ label, value, className }: StatPairProps) {
  return (
    <div className={className ? `stat-pair ${className}` : 'stat-pair'}>
      <span className="stat-pair-key">{label}</span>
      <span className="stat-pair-value">{value}</span>
    </div>
  );
}
