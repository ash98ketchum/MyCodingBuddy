import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { adminProblemApi } from '@/services/contestApi';
import { Problem } from '@/types';

const LEVELS: Problem['difficulty'][] = ['EASY', 'MEDIUM', 'HARD'];
const NEW_TEST = { input: '', expectedOutput: '' };

interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
}

const TextArea: React.FC<TextAreaProps> = ({ label, className = '', ...props }) => (
  <label className="block min-w-0">
    <span className="block text-sm font-medium text-gray-700 mb-2">{label}</span>
    <textarea className={`input ${className}`} {...props} />
  </label>
);

interface Props {
  problem?: Problem;
  onSaved: () => void;
  onCancel: () => void;
}

const ProblemForm: React.FC<Props> = ({ problem, onSaved, onCancel }) => {
  const [form, setForm] = useState({
    title: problem?.title ?? '',
    difficulty: problem?.difficulty ?? 'EASY',
    rating: problem?.rating ?? 1200,
    tags: problem?.tags.join(', ') ?? '',
    description: problem?.description ?? '',
    constraints: problem?.constraints ?? '',
    sampleInput: problem?.sampleInput ?? '',
    sampleOutput: problem?.sampleOutput ?? '',
  });
  const [tests, setTests] = useState([NEW_TEST]);
  const [saving, setSaving] = useState(false);

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value })),
  });
  const changeTest = (index: number, change: Partial<typeof NEW_TEST>) =>
    setTests((list) => list.map((test, i) => (i === index ? { ...test, ...change } : test)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      ...form,
      rating: Number(form.rating),
      tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    };
    setSaving(true);
    try {
      if (problem) await adminProblemApi.update(problem.id, data);
      else await adminProblemApi.create({ ...data, isHidden: true, testCases: tests.map((test) => ({ ...test, isHidden: true })) });
      toast.success(problem ? 'Problem updated' : 'Hidden problem created');
      onSaved();
    } catch {
      setSaving(false); // the API client already shows the reason
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Input label="Title" aria-label="Title" required maxLength={200} {...field('title')} />
      <div className="grid sm:grid-cols-3 gap-4">
        <label className="block">
          <span className="block text-sm font-medium text-gray-700 mb-2">Difficulty</span>
          <select className="input" {...field('difficulty')}>
            {LEVELS.map((level) => <option key={level} value={level}>{level[0] + level.slice(1).toLowerCase()}</option>)}
          </select>
        </label>
        <Input label="Rating" aria-label="Rating" type="number" required min={0} max={5000} {...field('rating')} />
        <Input label="Tags" aria-label="Tags" placeholder="arrays, sorting" {...field('tags')} />
      </div>
      <TextArea label="Statement" required rows={6} {...field('description')} />
      <TextArea label="Constraints" rows={2} {...field('constraints')} />
      <div className="grid sm:grid-cols-2 gap-4">
        <TextArea label="Sample input" rows={3} className="font-mono" {...field('sampleInput')} />
        <TextArea label="Sample output" required rows={3} className="font-mono" {...field('sampleOutput')} />
      </div>

      {problem ? (
        <p className="text-sm text-gray-600">The test cases stay as they are. To change them, delete the problem and add it again.</p>
      ) : (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-gray-700 mb-2">Test cases (participants never see these)</legend>
          {tests.map((test, i) => (
            <div key={i} className="flex items-start gap-2">
              <div className="flex-1 grid sm:grid-cols-2 gap-4">
                <TextArea
                  label={`Input ${i + 1}`} rows={2} className="font-mono" value={test.input}
                  onChange={(e) => changeTest(i, { input: e.target.value })}
                />
                <TextArea
                  label={`Expected output ${i + 1}`} required rows={2} className="font-mono" value={test.expectedOutput}
                  onChange={(e) => changeTest(i, { expectedOutput: e.target.value })}
                />
              </div>
              <button
                type="button"
                aria-label={`Remove test case ${i + 1}`}
                disabled={tests.length === 1}
                onClick={() => setTests((list) => list.filter((_, j) => j !== i))}
                className="p-1 mt-8 text-red-600 disabled:opacity-30"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" icon={<Plus size={16} />} onClick={() => setTests((list) => [...list, NEW_TEST])}>
            Add test case
          </Button>
        </fieldset>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" loading={saving}>{problem ? 'Save changes' : 'Create hidden problem'}</Button>
      </div>
    </form>
  );
};

export default ProblemForm;
