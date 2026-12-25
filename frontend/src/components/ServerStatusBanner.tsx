import React, { useEffect, useState } from 'react';
import { CheckCircle, CloudOff, Coffee, WifiOff } from 'lucide-react';
import { useServerStatus } from '@/services/serverStatus';

const MESSAGES = {
  slow: { icon: Coffee, text: 'The server is waking up. This can take up to a minute.' },
  down: { icon: CloudOff, text: 'We cannot reach the server. Trying again...' },
  offline: { icon: WifiOff, text: 'You are offline. Check your internet connection.' },
  back: { icon: CheckCircle, text: 'Connected again' },
};

/** Tells the visitor why pages are slow or not loading. */
export const ServerStatusBanner: React.FC = () => {
  const { status, recoveries } = useServerStatus();
  const [showBack, setShowBack] = useState(false);

  useEffect(() => {
    if (recoveries === 0) return;
    setShowBack(true);
    const id = setTimeout(() => setShowBack(false), 3000);
    return () => clearTimeout(id);
  }, [recoveries]);

  const kind = status !== 'ok' ? status : showBack ? 'back' : null;
  const message = kind && MESSAGES[kind];

  return (
    <div role="status" className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 pointer-events-none">
      {message && (
        <p className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-gray-900 text-white text-sm font-medium shadow-xl animate-slide-up motion-reduce:animate-none">
          <message.icon size={17} className={kind === 'back' ? 'text-success' : 'text-accent'} aria-hidden />
          {message.text}
        </p>
      )}
    </div>
  );
};
