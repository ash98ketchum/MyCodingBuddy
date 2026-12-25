import React, { useEffect, useRef } from 'react';
import { CloudOff, RefreshCw, WifiOff } from 'lucide-react';
import clsx from 'clsx';
import { useServerStatus } from '@/services/serverStatus';
import { Button } from './Button';

interface LoadErrorProps {
  title: string;
  onRetry: () => void;
  /** For the coding pages. */
  dark?: boolean;
  /** For a panel inside a page. */
  compact?: boolean;
  /** Other ways forward, such as a link back. */
  children?: React.ReactNode;
}

const REASONS = {
  offline: 'You seem to be offline. This will load by itself when your connection is back.',
  down: 'We cannot reach the server right now. This will load by itself as soon as it is back.',
  other: 'Something went wrong on our side. Please try again in a moment.',
};

/** Shown in place of content that could not load. Tries again by itself once the server is back. */
export const LoadError: React.FC<LoadErrorProps> = ({ title, onRetry, dark, compact, children }) => {
  const { status, recoveries } = useServerStatus();
  const retry = useRef(onRetry);
  retry.current = onRetry;
  const seen = useRef(recoveries);

  useEffect(() => {
    if (recoveries === seen.current) return;
    seen.current = recoveries;
    retry.current();
  }, [recoveries]);

  const Icon = status === 'offline' ? WifiOff : CloudOff;

  return (
    <div role="alert" className={clsx('text-center px-4', compact ? 'py-8' : 'py-16', dark ? 'text-gray-300' : 'text-text-secondary')}>
      <Icon className={clsx('mx-auto mb-4', dark ? 'text-gray-500' : 'text-gray-400')} size={compact ? 32 : 48} aria-hidden />
      <p className={clsx('font-semibold mb-2', compact ? 'text-base' : 'text-xl', dark ? 'text-white' : 'text-text-primary')}>{title}</p>
      <p className="mb-5 text-sm max-w-md mx-auto">{REASONS[status === 'offline' || status === 'down' ? status : 'other']}</p>
      <Button size="sm" variant={dark ? 'outline' : 'primary'} onClick={onRetry} icon={<RefreshCw size={15} />}>Try again</Button>
      {children && <div className="mt-4 text-sm">{children}</div>}
    </div>
  );
};
