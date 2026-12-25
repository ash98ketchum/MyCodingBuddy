// frontend/src/components/contest/ParticipantsPanel.tsx
import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Input } from '@/components/ui';
import { AdminParticipant, adminContestApi, ParticipantSolution } from '@/services/contestApi';
import { EmptyState, ErrorState, ListSkeleton } from './ContestStates';
import { formatDateTime } from './contestUtils';

const Solutions: React.FC<{ contestId: string; participant: AdminParticipant }> = ({ contestId, participant }) => {
  const [solutions, setSolutions] = useState<ParticipantSolution[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setSolutions((await adminContestApi.solutions(contestId, participant.userId)).submissions);
    } catch {
      setFailed(true);
    }
  }, [contestId, participant.userId]);

  useEffect(() => {
    load();
  }, [load]);

  if (failed) return <ErrorState title="Could not load submissions" onRetry={load} />;
  if (!solutions) return <ListSkeleton rows={3} />;
  if (solutions.length === 0) return <p className="text-sm text-gray-500">No submissions.</p>;

  return (
    <div className="space-y-2">
      {solutions.map((s) => (
        <details key={s.id} className="border border-gray-200 rounded-lg">
          <summary className="p-3 cursor-pointer text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold">{s.problem.title}</span>
            <span className={s.verdict === 'ACCEPTED' ? 'text-green-700' : 'text-red-700'}>{s.verdict.replace(/_/g, ' ')}</span>
            <span className="text-gray-500">{s.testCasesPassed}/{s.totalTestCases} tests, {s.language}, {formatDateTime(s.createdAt)}</span>
          </summary>
          <pre className="p-3 bg-[#0F1115] text-gray-200 text-xs overflow-x-auto rounded-b-lg">{s.code}</pre>
        </details>
      ))}
    </div>
  );
};

const ParticipantsPanel: React.FC<{ contestId: string }> = ({ contestId }) => {
  const [participants, setParticipants] = useState<AdminParticipant[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [viewing, setViewing] = useState<AdminParticipant | null>(null);
  const [banning, setBanning] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setParticipants(await adminContestApi.participants(contestId));
    } catch {
      setFailed(true);
    }
  }, [contestId]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action: () => Promise<unknown>, message: string) => {
    setSaving(true);
    try {
      await action();
      toast.success(message);
      setBanning(null);
      setReason('');
      await load();
    } catch {
      // the API client already shows the reason
    } finally {
      setSaving(false);
    }
  };

  if (failed) return <ErrorState title="Could not load participants" onRetry={load} />;
  if (!participants) return <ListSkeleton rows={4} />;
  if (participants.length === 0) return <EmptyState icon={Users} title="Nobody has registered yet" />;

  if (viewing) {
    return (
      <div>
        <button onClick={() => setViewing(null)} className="flex items-center gap-1 text-sm text-gray-600 hover:text-accent mb-4">
          <ArrowLeft size={16} />All participants
        </button>
        <h3 className="font-bold mb-3">Submissions by {viewing.user.username}</h3>
        <Solutions contestId={contestId} participant={viewing} />
      </div>
    );
  }

  return (
    <ul className="divide-y divide-gray-100">
      {participants.map((p) => (
        <li key={p.id} className="py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[12rem]">
              <div className="font-semibold flex items-center gap-2">
                {p.user.username}
                {p.isBanned && <Badge className="bg-red-100 text-red-700">Banned</Badge>}
              </div>
              <div className="text-xs text-gray-500 break-all">{p.isBanned ? p.bannedReason : p.user.email}</div>
            </div>
            <span className="text-sm text-gray-600">{p.score} points, {p.problemsSolved} solved</span>
            <Button size="sm" variant="ghost" onClick={() => setViewing(p)}>Submissions</Button>
            {p.isBanned ? (
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => run(() => adminContestApi.unban(contestId, p.userId), `${p.user.username} unbanned`)}
              >
                Unban
              </Button>
            ) : (
              <Button size="sm" variant="danger" disabled={saving} onClick={() => { setBanning(p.userId); setReason(''); }}>Ban</Button>
            )}
          </div>
          {banning === p.userId && !p.isBanned && (
            <form
              className="mt-3 flex flex-col sm:flex-row gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => adminContestApi.ban(contestId, p.userId, reason.trim()), `${p.user.username} banned`);
              }}
            >
              <Input
                autoFocus
                maxLength={500}
                aria-label="Reason for the ban"
                placeholder="Reason, shown to the participant (optional)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <Button type="submit" size="sm" variant="danger" loading={saving}>Confirm ban</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setBanning(null)}>Cancel</Button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
};

export default ParticipantsPanel;
