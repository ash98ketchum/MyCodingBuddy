import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import api from '@/services/api';
import { usePolling } from '@/components/contest/contestUtils';
import { formatDateTime } from '@/components/contest/contestUtils';
import { toPlainText } from '@/services/plainText';
import { Notification } from '@/types';
import { LoadError, Skeleton } from './ui';

const REFRESH_MS = 60_000;

/** Shows contest reminders and replies to the signed-in user's discussions and comments. */
export const NotificationBell: React.FC = () => {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[] | null>(null);
  const [failed, setFailed] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => {
    api.getUnreadNotifications().then(setUnread).catch(() => {}); // the next refresh tries again
  }, []);

  useEffect(refresh, [refresh]);
  usePolling(refresh, REFRESH_MS, !open);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (e: MouseEvent) => {
      if (!container.current?.contains(e.target as Node)) setOpen(false);
    };
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const toggle = () => {
    setOpen(!open);
    if (!open) load();
  };

  const load = async () => {
    setItems(null);
    setFailed(false);
    try {
      setItems(await api.readNotifications());
      setUnread(0);
    } catch {
      setFailed(true);
    }
  };

  return (
    <div ref={container} className="relative">
      <button
        onClick={toggle}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        className="relative p-2 text-gray-600 dark:text-gray-300 hover:text-accent rounded-lg transition-colors"
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute top-0 right-0 min-w-[1.125rem] h-[1.125rem] px-1 rounded-full bg-error text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-2 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-96 max-h-[70vh] overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl z-50">
          <h2 className="px-4 py-3 font-semibold border-b border-gray-100">Notifications</h2>
          {failed ? (
            <LoadError compact title="Could not load your notifications" onRetry={load} />
          ) : !items ? (
            <div role="status" className="p-4 space-y-3">
              <span className="sr-only">Loading</span>
              {[0, 1, 2].map((i) => <Skeleton key={i} variant="rectangular" className="h-14 w-full" />)}
            </div>
          ) : items.length === 0 ? (
            <p className="p-6 text-center text-sm text-text-secondary">
              Nothing yet. You'll see contest reminders and replies to your discussions and comments here.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    to={'contest' in item ? `/contests/${item.contest.slug}` : `/discuss/${item.discussion.id}#comment-${item.id}`}
                    onClick={() => setOpen(false)}
                    className={`block px-4 py-3 text-sm hover:bg-gray-50 [overflow-wrap:anywhere] ${item.unread ? 'bg-accent/10' : ''}`}
                  >
                    {'contest' in item ? (
                      <>
                        Contest reminder: <span className="font-semibold">{item.contest.title}</span>
                        <span className="block mt-1 text-text-secondary">
                          {new Date(item.contest.startTime) > new Date() ? 'Starts' : 'Started'} {formatDateTime(item.contest.startTime)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-semibold">{item.user.username}</span>{' '}
                        {item.isReply ? 'replied to your comment in' : 'commented on'}{' '}
                        <span className="font-semibold">{item.discussion.title}</span>
                        <span className="block mt-1 text-text-secondary line-clamp-2">{toPlainText(item.preview)}</span>
                      </>
                    )}
                    <time className="block mt-1 text-xs text-text-tertiary">{new Date(item.createdAt).toLocaleString()}</time>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
