// frontend/src/pages/admin/AdminContestPage.tsx
import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Edit2, Megaphone, Plus, RotateCcw, Trash2, Trophy, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button } from '@/components/ui';
import AnnouncementsPanel from '@/components/contest/AnnouncementsPanel';
import ContestForm from '@/components/contest/ContestForm';
import { ContestStatusBadge, EmptyState, ErrorState, ListSkeleton } from '@/components/contest/ContestStates';
import { formatDateTime, formatDuration } from '@/components/contest/contestUtils';
import Modal from '@/components/contest/Modal';
import ParticipantsPanel from '@/components/contest/ParticipantsPanel';
import RatedBadge from '@/components/contest/RatedBadge';
import { adminContestApi, ContestDetail, ContestPage, ContestStatus, ContestSummary } from '@/services/contestApi';

type Dialog =
  | { type: 'create' }
  | { type: 'edit'; contest: ContestDetail }
  | { type: 'announcements' | 'participants' | 'cancel' | 'delete'; contest: ContestSummary };

const FILTERS: { value: ContestStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'ACTIVE', label: 'Live' },
  { value: 'ENDED', label: 'Ended' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const IconButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }> = ({ label, className = '', ...props }) => (
  <button
    title={label}
    aria-label={label}
    className={`p-2 text-gray-500 hover:text-accent hover:bg-accent-50 rounded-lg transition-colors ${className}`}
    {...props}
  />
);

const AdminContestPage: React.FC = () => {
  const [filter, setFilter] = useState<ContestStatus | ''>('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ContestPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setResult(await adminContestApi.list({ status: filter || undefined, page, limit: 20 }));
    } catch {
      setFailed(true);
    }
  }, [filter, page]);

  useEffect(() => {
    setResult(null);
    load();
  }, [load]);

  const close = () => setDialog(null);

  const openEdit = async (contest: ContestSummary) => {
    try {
      setDialog({ type: 'edit', contest: await adminContestApi.get(contest.slug) });
    } catch {
      // the API client already shows the reason
    }
  };

  const run = async (action: () => Promise<unknown>, message: string) => {
    setSaving(true);
    try {
      await action();
      toast.success(message);
      close();
      load();
    } catch {
      // the API client already shows the reason
    } finally {
      setSaving(false);
    }
  };

  const pages = result?.pagination.pages ?? 0;

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold">Contests</h1>
          <p className="text-gray-500 mt-1">Schedule contests, post announcements and manage participants.</p>
        </div>
        <Button size="sm" icon={<Plus size={16} />} onClick={() => setDialog({ type: 'create' })}>New contest</Button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => { setFilter(f.value); setPage(1); }}
            aria-pressed={filter === f.value}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${filter === f.value ? 'bg-accent text-white shadow-md' : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-200'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {failed && <ErrorState title="Could not load contests" onRetry={load} />}
      {!failed && !result && <ListSkeleton rows={5} />}
      {!failed && result?.data.length === 0 && (
        <EmptyState icon={Trophy} title="No contests here">Create one to get started.</EmptyState>
      )}

      {!failed && result && result.data.length > 0 && (
        <div className="card divide-y divide-gray-100">
          {result.data.map((contest) => (
            <div key={contest.id} className="p-4 flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <ContestStatusBadge status={contest.status} />
                  <RatedBadge rated={contest.ratingChange} />
                  {!contest.isPublic && <Badge className="bg-gray-800 text-white">Private</Badge>}
                  <span className="font-semibold break-words min-w-0">{contest.title}</span>
                </div>
                <p className="text-sm text-gray-500">
                  {formatDateTime(contest.startTime)}, {formatDuration(contest.duration)}, {contest._count.problems} problems,{' '}
                  {contest._count.participants} registered
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                <IconButton label="Edit" onClick={() => openEdit(contest)}><Edit2 size={18} /></IconButton>
                <IconButton label="Announcements" onClick={() => setDialog({ type: 'announcements', contest })}><Megaphone size={18} /></IconButton>
                <IconButton label="Participants" onClick={() => setDialog({ type: 'participants', contest })}><Users size={18} /></IconButton>
                {(contest.status === 'UPCOMING' || contest.status === 'ACTIVE') && (
                  <IconButton label="Cancel contest" onClick={() => setDialog({ type: 'cancel', contest })}><Ban size={18} /></IconButton>
                )}
                {contest.status === 'CANCELLED' && (
                  <IconButton
                    label="Restore contest"
                    disabled={saving}
                    onClick={() => run(() => adminContestApi.update(contest.id, { status: 'UPCOMING' }), 'Contest restored')}
                  >
                    <RotateCcw size={18} />
                  </IconButton>
                )}
                <IconButton label="Delete" className="hover:!text-red-600 hover:!bg-red-50" onClick={() => setDialog({ type: 'delete', contest })}>
                  <Trash2 size={18} />
                </IconButton>
              </div>
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-4 mt-6">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-sm text-gray-600">Page {page} of {pages}</span>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}

      {(dialog?.type === 'create' || dialog?.type === 'edit') && (
        <Modal wide title={dialog.type === 'edit' ? 'Edit contest' : 'New contest'} onClose={close}>
          <ContestForm
            contest={dialog.type === 'edit' ? dialog.contest : undefined}
            onSaved={() => { close(); load(); }}
            onCancel={close}
          />
        </Modal>
      )}
      {dialog?.type === 'announcements' && (
        <Modal title={`Announcements: ${dialog.contest.title}`} onClose={close}>
          <AnnouncementsPanel contestId={dialog.contest.id} />
        </Modal>
      )}
      {dialog?.type === 'participants' && (
        <Modal wide title={`Participants: ${dialog.contest.title}`} onClose={close}>
          <ParticipantsPanel contestId={dialog.contest.id} />
        </Modal>
      )}
      {dialog?.type === 'cancel' && (
        <Modal title="Cancel this contest?" onClose={close}>
          <p className="text-gray-700 mb-5">
            "{dialog.contest.title}" will stop accepting submissions and will not affect ratings. You can restore it until its end time.
          </p>
          <div className="flex justify-end gap-3">
            <Button size="sm" variant="ghost" onClick={close}>Keep it</Button>
            <Button
              size="sm"
              variant="danger"
              loading={saving}
              onClick={() => run(() => adminContestApi.update(dialog.contest.id, { status: 'CANCELLED' }), 'Contest cancelled')}
            >
              Cancel contest
            </Button>
          </div>
        </Modal>
      )}
      {dialog?.type === 'delete' && (
        <Modal title="Delete this contest?" onClose={close}>
          <p className="text-gray-700 mb-5">
            "{dialog.contest.title}", its {dialog.contest._count.participants} registrations, results and announcements will be
            permanently deleted. Rating changes already applied stay.
          </p>
          <div className="flex justify-end gap-3">
            <Button size="sm" variant="ghost" onClick={close}>Keep it</Button>
            <Button
              size="sm"
              variant="danger"
              loading={saving}
              onClick={() => run(() => adminContestApi.remove(dialog.contest.id), 'Contest deleted')}
            >
              Delete permanently
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default AdminContestPage;
