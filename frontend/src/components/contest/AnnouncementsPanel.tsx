// frontend/src/components/contest/AnnouncementsPanel.tsx
import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Input } from '@/components/ui';
import { adminContestApi, ContestAnnouncement } from '@/services/contestApi';
import { ErrorState, ListSkeleton } from './ContestStates';
import { formatDateTime } from './contestUtils';

const AnnouncementsPanel: React.FC<{ contestId: string }> = ({ contestId }) => {
  const [announcements, setAnnouncements] = useState<ContestAnnouncement[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setAnnouncements(await adminContestApi.announcements(contestId));
    } catch {
      setFailed(true);
    }
  }, [contestId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await adminContestApi.announce(contestId, title, message);
      toast.success('Announcement posted');
      setTitle('');
      setMessage('');
      load();
    } catch {
      // the API client already shows the reason
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-3">
        <Input label="Title" aria-label="Title" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        <label className="block">
          <span className="block text-sm font-medium text-gray-700 mb-2">Message</span>
          <textarea required rows={3} maxLength={5000} className="input" value={message} onChange={(e) => setMessage(e.target.value)} />
        </label>
        <Button type="submit" size="sm" loading={sending} disabled={!title.trim() || !message.trim()}>Post announcement</Button>
      </form>

      {failed && <ErrorState title="Could not load announcements" onRetry={load} />}
      {!failed && !announcements && <ListSkeleton rows={2} />}
      {announcements?.length === 0 && <p className="text-sm text-gray-500">No announcements yet.</p>}
      <ul className="space-y-4">
        {announcements?.map((a) => (
          <li key={a.id} className="border-t border-gray-100 pt-4">
            <h3 className="font-semibold break-words">{a.title}</h3>
            <p className="text-sm text-gray-700 whitespace-pre-wrap break-words">{a.message}</p>
            <time className="text-xs text-gray-500">{formatDateTime(a.createdAt)}</time>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default AnnouncementsPanel;
