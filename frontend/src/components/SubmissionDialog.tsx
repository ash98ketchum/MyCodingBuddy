import React, { useEffect, useState } from 'react';
import { Copy, FileCode2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { formatMemory, formatTime, isPending, LANGUAGE_LABEL, verdictLabel } from '@/services/verdicts';
import { Submission } from '@/types';
import Modal from './contest/Modal';
import { TextSkeleton } from './PageSkeletons';
import { Button, LoadError } from './ui';

interface Props {
  id: string;
  onClose: () => void;
  onLoad: (submission: Submission) => void;
}

/** An earlier submission, read-only. */
export const SubmissionDialog: React.FC<Props> = ({ id, onClose, onLoad }) => {
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    api.getSubmission(id)
      .then(({ data }) => { if (!cancelled) setSubmission(data); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [id, attempt]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(submission!.code);
      toast.success('Code copied');
    } catch {
      toast.error('Your browser did not allow copying');
    }
  };

  const facts = submission && [
    ['Language', LANGUAGE_LABEL[submission.language] ?? submission.language],
    ['Tests passed', isPending(submission) ? '—' : `${submission.testCasesPassed} of ${submission.totalTestCases}`],
    ['Slowest test', submission.executionTime != null ? formatTime(submission.executionTime) : '—'],
    ['Memory', submission.memoryUsed != null ? formatMemory(submission.memoryUsed) : '—'],
    ['Submitted', new Date(submission.createdAt).toLocaleString()],
  ];

  return (
    <Modal title={submission?.problem ? `Submission: ${submission.problem.title}` : 'Submission'} onClose={onClose} wide>
      {failed && <LoadError compact title="Could not load this submission" onRetry={() => setAttempt((n) => n + 1)} />}
      {!failed && !submission && <TextSkeleton lines={8} />}
      {submission && facts && (
        <div className="space-y-4 text-gray-900">
          <p className={`text-lg font-bold ${submission.verdict === 'ACCEPTED' ? 'text-success' : submission.judgeError || isPending(submission) ? 'text-gray-600' : 'text-error'}`}>
            {verdictLabel(submission)}
          </p>
          <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-text-tertiary">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <pre className="max-h-[50vh] overflow-auto p-4 rounded-lg bg-[#0F1115] text-gray-200 text-sm font-mono" tabIndex={0} aria-label="Submitted code">{submission.code}</pre>
          <div className="flex flex-wrap gap-3">
            <Button size="sm" onClick={() => onLoad(submission)} icon={<FileCode2 size={16} />}>Load into editor</Button>
            <Button size="sm" variant="secondary" onClick={copy} icon={<Copy size={16} />}>Copy</Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
