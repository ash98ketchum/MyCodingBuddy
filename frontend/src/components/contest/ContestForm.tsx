// frontend/src/components/contest/ContestForm.tsx
import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Input } from '@/components/ui';
import { adminContestApi, ContestDetail, ContestPayload } from '@/services/contestApi';
import { formatDuration } from './contestUtils';
import ProblemPicker, { PickedProblem } from './ProblemPicker';

const toLocalInput = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

const tomorrowAt = (hour: number) => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(hour, 0, 0, 0);
  return toLocalInput(date);
};

const toForm = (contest?: ContestDetail) => ({
  title: contest?.title ?? '',
  description: contest?.description ?? '',
  start: contest ? toLocalInput(new Date(contest.startTime)) : tomorrowAt(20),
  end: contest ? toLocalInput(new Date(contest.endTime)) : tomorrowAt(22),
  isPublic: contest?.isPublic ?? true,
  ratingChange: contest?.ratingChange ?? true,
  problems: (contest?.problems ?? []).map<PickedProblem>((p) => ({
    problemId: p.problemId,
    title: p.problem.title,
    difficulty: p.problem.difficulty,
    points: p.points,
    isHidden: !!p.problem.isHidden,
  })),
});

const toProblemIds = (problems: PickedProblem[]) =>
  problems.map((p, i) => ({ problemId: p.problemId, points: p.points, order: i + 1 }));

interface Props {
  contest?: ContestDetail;
  onSaved: () => void;
  onCancel: () => void;
}

const ContestForm: React.FC<Props> = ({ contest, onSaved, onCancel }) => {
  const [initial] = useState(() => toForm(contest));
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);

  const status = contest?.status ?? 'UPCOMING';
  const started = status === 'ACTIVE' || status === 'ENDED';
  const ended = status === 'ENDED';

  // The server has the final say, for example when another contest uses a problem first
  const publicProblems = form.problems.filter((p) => !p.isHidden);
  const canBeRated = started || publicProblems.length === 0;
  const isRated = form.ratingChange && canBeRated;

  const minutes = Math.round((new Date(form.end).getTime() - new Date(form.start).getTime()) / 60000);
  const scheduleError = minutes > 0 ? undefined : 'Must be after the start time';

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scheduleError) return;
    if (form.problems.length === 0) {
      toast.error('Add at least one problem');
      return;
    }

    const problemIds = toProblemIds(form.problems);
    const all: Partial<ContestPayload> = {
      title: form.title.trim(),
      description: form.description.trim(),
      isPublic: form.isPublic,
      ratingChange: isRated,
      startTime: new Date(form.start).toISOString(),
      endTime: new Date(form.end).toISOString(),
      problemIds,
    };

    // The server refuses schedule and problem edits once a contest is running, so send only what changed
    if (contest) {
      if (form.start === initial.start) delete all.startTime;
      if (form.end === initial.end) delete all.endTime;
      if (started && isRated === initial.ratingChange) delete all.ratingChange;
      if (JSON.stringify(problemIds) === JSON.stringify(toProblemIds(initial.problems))) delete all.problemIds;
    }

    setSaving(true);
    try {
      const saved = await (contest ? adminContestApi.update(contest.id, all) : adminContestApi.create(all));
      const message = contest ? 'Contest updated' : 'Contest created';
      toast.success(
        isRated && !saved.ratingChange ? `${message}. It is unrated, because a problem will be public before it starts.` : message
      );
      onSaved();
    } catch {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Input
        label="Title"
        aria-label="Title"
        required
        minLength={3}
        maxLength={150}
        value={form.title}
        onChange={(e) => set('title', e.target.value)}
      />
      <label className="block">
        <span className="block text-sm font-medium text-gray-700 mb-2">Description</span>
        <textarea
          rows={3}
          maxLength={5000}
          className="input"
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </label>

      <div className="grid sm:grid-cols-2 gap-4">
        <Input
          label="Starts (your time)"
          aria-label="Starts (your time)"
          type="datetime-local"
          required
          disabled={started}
          value={form.start}
          onChange={(e) => set('start', e.target.value)}
        />
        <Input
          label="Ends (your time)"
          aria-label="Ends (your time)"
          type="datetime-local"
          required
          disabled={ended}
          value={form.end}
          error={scheduleError}
          helperText={minutes > 0 ? `Lasts ${formatDuration(minutes)}` : undefined}
          onChange={(e) => set('end', e.target.value)}
        />
      </div>

      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={form.isPublic} onChange={(e) => set('isPublic', e.target.checked)} />
          Public (private contests are only visible to admins)
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            disabled={ended || !canBeRated}
            checked={isRated}
            onChange={(e) => set('ratingChange', e.target.checked)}
          />
          Changes participants' ratings
        </label>
      </div>
      {!started && publicProblems.length > 0 && (
        <p className="text-sm text-gray-600">
          This contest is unrated, because people can already read {publicProblems.map((p) => p.title).join(', ')}. Use only
          hidden problems to make it rated.
        </p>
      )}

      <div>
        <h3 className="text-sm font-medium text-gray-700 mb-2">Problems</h3>
        {started ? (
          <p className="text-sm text-gray-600">
            Problems are locked once a contest starts: {form.problems.map((p) => `${p.title} (${p.points})`).join(', ')}
          </p>
        ) : (
          <ProblemPicker value={form.problems} onChange={(problems) => set('problems', problems)} />
        )}
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" loading={saving}>{contest ? 'Save changes' : 'Create contest'}</Button>
      </div>
    </form>
  );
};

export default ContestForm;
