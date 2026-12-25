// frontend/src/components/contest/Countdown.tsx
import React, { useEffect, useRef } from 'react';
import { formatCountdown, useNow } from './contestUtils';

interface Props {
  to: string;
  offset?: number;
  onDone?: () => void;
  className?: string;
}

const Countdown: React.FC<Props> = ({ to, offset = 0, onDone, className }) => {
  const remaining = new Date(to).getTime() - useNow(offset);
  const done = remaining <= 0;
  const firedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!done || firedFor.current === to) return;
    firedFor.current = to;
    onDone?.();
  }, [done, to, onDone]);

  return (
    <span role="timer" className={`tabular-nums ${className ?? ''}`}>
      {formatCountdown(remaining)}
    </span>
  );
};

export default Countdown;
