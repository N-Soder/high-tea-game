import { useEffect, useState } from 'react';

// Renders seconds remaining until an absolute epoch-ms deadline. Display only — the server enforces.
export function Countdown({ deadline, label }: { deadline: number | null; label?: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (deadline === null) return;
    const t = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(t);
  }, [deadline]);
  if (deadline === null) return null;
  const secs = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  return <span className="countdown">{label ? `${label} ` : ''}{secs}s</span>;
}
