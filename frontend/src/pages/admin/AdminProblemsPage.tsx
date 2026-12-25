import React, { useCallback, useEffect, useState } from 'react';
import { EyeOff, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import ProblemForm from '@/components/admin/ProblemForm';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/contest/ContestStates';
import Modal from '@/components/contest/Modal';
import { Badge, Button } from '@/components/ui';
import { adminProblemApi } from '@/services/contestApi';
import { Problem } from '@/types';

type Dialog = { type: 'create' } | { type: 'edit' | 'publish' | 'delete'; problem: Problem };

const AdminProblemsPage: React.FC = () => {
  const [problems, setProblems] = useState<Problem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setProblems(await adminProblemApi.listHidden());
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const close = () => setDialog(null);

  const openEdit = async ({ slug }: Problem) => {
    try {
      setDialog({ type: 'edit', problem: await adminProblemApi.get(slug) });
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

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold">Hidden problems</h1>
          <p className="text-gray-500 mt-1">
            Only administrators can see these. They become public when a contest that uses them starts. A contest can only be rated if all its problems are hidden.
          </p>
        </div>
        <Button size="sm" icon={<Plus size={16} />} onClick={() => setDialog({ type: 'create' })}>New hidden problem</Button>
      </div>

      {failed && <ErrorState title="Could not load problems" onRetry={load} />}
      {!failed && !problems && <ListSkeleton rows={3} />}
      {!failed && problems?.length === 0 && (
        <EmptyState icon={EyeOff} title="No hidden problems">Add one to prepare a rated contest.</EmptyState>
      )}
      {!failed && problems && problems.length > 0 && (
        <div className="card divide-y divide-gray-100">
          {problems.map((problem) => (
            <div key={problem.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2">
                <span className="font-semibold break-words min-w-0">{problem.title}</span>
                <Badge variant={problem.difficulty.toLowerCase() as 'easy' | 'medium' | 'hard'}>{problem.difficulty}</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => openEdit(problem)}>Edit</Button>
                <Button size="sm" variant="outline" onClick={() => setDialog({ type: 'publish', problem })}>Make public</Button>
                <Button size="sm" variant="ghost" onClick={() => setDialog({ type: 'delete', problem })}>Delete</Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(dialog?.type === 'create' || dialog?.type === 'edit') && (
        <Modal wide title={dialog.type === 'edit' ? 'Edit problem' : 'New hidden problem'} onClose={close}>
          <ProblemForm
            problem={dialog.type === 'edit' ? dialog.problem : undefined}
            onSaved={() => { close(); load(); }}
            onCancel={close}
          />
        </Modal>
      )}
      {(dialog?.type === 'publish' || dialog?.type === 'delete') && (
        <Modal title={dialog.type === 'publish' ? 'Make this problem public?' : 'Delete this problem?'} onClose={close}>
          <p className="text-gray-700 mb-5">
            {dialog.type === 'publish'
              ? `Everyone will be able to read "${dialog.problem.title}" now, and it cannot be hidden again. Upcoming contests that use it become unrated.`
              : `"${dialog.problem.title}" and its test cases will be permanently deleted, and it will be removed from any contest that uses it.`}
          </p>
          <div className="flex justify-end gap-3">
            <Button size="sm" variant="ghost" onClick={close}>Keep it</Button>
            {dialog.type === 'publish' ? (
              <Button
                size="sm"
                loading={saving}
                onClick={() => run(() => adminProblemApi.update(dialog.problem.id, { isHidden: false }), 'The problem is now public')}
              >
                Make public
              </Button>
            ) : (
              <Button
                size="sm"
                variant="danger"
                loading={saving}
                onClick={() => run(() => adminProblemApi.remove(dialog.problem.id), 'Problem deleted')}
              >
                Delete permanently
              </Button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};

export default AdminProblemsPage;
