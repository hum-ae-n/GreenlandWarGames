import { useEffect, useState } from 'react';
import { useSettings } from '../settings/settingsStore';

const LIFE_MS = 1500;

interface FloatingDeltaProps {
  /** The change just made. 0 shows nothing. */
  value: number;
  unit?: string;
  /** Change this to show the same amount a second time. */
  nonce?: number;
}

/**
 * A "+12" or "-5" that rises over its parent and fades. The parent needs `position: relative`
 * (the class `juice-host` does that). It takes no room and ignores the pointer.
 */
export const FloatingDelta: React.FC<FloatingDeltaProps> = ({ value, unit = '', nonce }) => {
  const { reducedMotion } = useSettings();
  const [float, setFloat] = useState<{ amount: number; id: number } | null>(null);

  useEffect(() => {
    if (value) setFloat(last => ({ amount: value, id: (last?.id ?? 0) + 1 }));
  }, [value, nonce]);

  const id = float?.id;
  useEffect(() => {
    if (id === undefined) return;
    const timer = window.setTimeout(() => setFloat(null), LIFE_MS);
    return () => window.clearTimeout(timer);
  }, [id]);

  if (!float) return null;
  return (
    <span
      key={float.id}
      className={`juice-delta ${float.amount > 0 ? 'is-up' : 'is-down'}${reducedMotion ? ' is-still' : ''}`}
      aria-hidden="true"
    >
      {float.amount > 0 ? '+' : ''}{float.amount}{unit}
    </span>
  );
};
