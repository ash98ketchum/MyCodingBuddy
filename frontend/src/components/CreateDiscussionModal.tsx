// frontend/src/components/CreateDiscussionModal.tsx
import { useState, useEffect, useRef } from 'react';
import { Button, Input } from './ui';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { FormattingHint } from './FormattedText';
import api from '@/services/api';
import { parseTags } from '@/services/tags';
import { Problem } from '@/types';

interface CreateDiscussionModalProps {
    onClose: () => void;
    onSubmit: (data: { title: string; content: string; tags: string; problemId?: string }) => void;
    /** The post being edited. Leave out to create a new one. */
    editing?: { title: string; content: string; tags: string };
    /** The problem the new post is about, chosen beforehand. */
    problem?: Problem;
}

const CreateDiscussionModal = ({ onClose, onSubmit, editing, problem }: CreateDiscussionModalProps) => {
    const [title, setTitle] = useState(editing?.title ?? '');
    const [content, setContent] = useState(editing?.content ?? '');
    const [tags, setTags] = useState(editing ? parseTags(editing.tags).join(', ') : '');
    const [problemId, setProblemId] = useState(problem?.id ?? '');
    const [problems, setProblems] = useState<Problem[]>(problem ? [problem] : []);
    const [submitting, setSubmitting] = useState(false);
    const [errors, setErrors] = useState<{ title?: string; content?: string }>({});

    const isEditing = !!editing;

    useEffect(() => {
        if (isEditing) return; // the linked problem can't be changed later
        api.getAllProblems()
            .then((all) => setProblems([...all].sort((a, b) => a.title.localeCompare(b.title))))
            .catch((error) => console.error('Failed to load problems:', error));
    }, [isEditing]);

    const initial = useRef(JSON.stringify([title, content, tags]));
    const close = () => {
        const changed = JSON.stringify([title, content, tags]) !== initial.current;
        if (submitting || (changed && !window.confirm('Discard what you have written?'))) return;
        onClose();
    };
    const closeRef = useRef(close);
    closeRef.current = close;
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const validate = () => {
        const newErrors: { title?: string; content?: string } = {};

        if (!title.trim()) {
            newErrors.title = 'Title is required';
        } else if (title.trim().length < 5) {
            newErrors.title = 'Title must be at least 5 characters';
        }

        if (!content.trim()) {
            newErrors.content = 'Content is required';
        } else if (content.trim().length < 20) {
            newErrors.content = 'Content must be at least 20 characters';
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!validate()) return;

        setSubmitting(true);
        try {
            await onSubmit({
                title: title.trim(),
                content: content.trim(),
                tags: tags.trim(),
                problemId: problemId || undefined,
            });
        } finally {
            setSubmitting(false);
        }
    };

    // At the end of the page, so no panel can cover it
    return createPortal(
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div role="dialog" aria-modal="true" aria-label={editing ? 'Edit Discussion' : 'Create New Discussion'} className="bg-white text-gray-900 dark:bg-dark-900 rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-dark-800">
                    <h2 className="text-2xl font-bold">{editing ? 'Edit Discussion' : 'Create New Discussion'}</h2>
                    <button
                        onClick={close}
                        aria-label="Close"
                        className="p-2 hover:bg-gray-100 dark:hover:bg-dark-800 rounded-lg transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {/* Title */}
                    <div>
                        <label htmlFor="title" className="block text-sm font-medium mb-2">
                            Title <span className="text-error">*</span>
                        </label>
                        <Input
                            id="title"
                            type="text"
                            maxLength={200}
                            placeholder="What's your question or topic?"
                            value={title}
                            onChange={(e) => {
                                setTitle(e.target.value);
                                if (e.target.value.trim().length >= 5) setErrors((current) => ({ ...current, title: undefined }));
                            }}
                            error={errors.title}
                        />
                    </div>

                    {/* Content */}
                    <div>
                        <label htmlFor="content" className="block text-sm font-medium mb-2">
                            Description <span className="text-error">*</span>
                        </label>
                        <textarea
                            id="content"
                            rows={8}
                            maxLength={20000}
                            placeholder="Provide details about your question or topic..."
                            value={content}
                            onChange={(e) => {
                                setContent(e.target.value);
                                if (e.target.value.trim().length >= 20) setErrors((current) => ({ ...current, content: undefined }));
                            }}
                            className={`w-full px-4 py-3 rounded-lg border-2 ${errors.content ? 'border-error' : 'border-gray-200'
                                } focus:border-accent focus:outline-none transition-colors resize-none`}
                        />
                        {errors.content && <p className="text-error text-sm mt-1">{errors.content}</p>}
                        <p className="text-xs text-text-tertiary mt-1">
                            At least 20 characters
                        </p>
                        <FormattingHint />
                    </div>

                    {/* Tags */}
                    <div>
                        <label htmlFor="tags" className="block text-sm font-medium mb-2">
                            Tags (optional)
                        </label>
                        <Input
                            id="tags"
                            type="text"
                            maxLength={200}
                            placeholder="e.g., algorithms, data-structures, dynamic-programming"
                            value={tags}
                            onChange={(e) => setTags(e.target.value)}
                        />
                        <p className="text-xs text-text-tertiary mt-1">
                            Separate tags with commas
                        </p>
                    </div>

                    {/* Problem Link */}
                    {!editing && <div>
                        <label htmlFor="problemId" className="block text-sm font-medium mb-2">
                            Link to Problem (optional)
                        </label>
                        <select
                            id="problemId"
                            value={problemId}
                            onChange={(e) => setProblemId(e.target.value)}
                            className="w-full px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-accent focus:outline-none transition-colors bg-white"
                        >
                            <option value="">None</option>
                            {problems.map((problem) => (
                                <option key={problem.id} value={problem.id}>
                                    {problem.title} ({problem.difficulty})
                                </option>
                            ))}
                        </select>
                    </div>}

                    {/* Actions */}
                    <div className="flex gap-3 pt-4">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={close}
                            className="flex-1"
                            disabled={submitting}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            className="flex-1"
                            disabled={submitting}
                        >
                            {editing
                                ? submitting ? 'Saving...' : 'Save changes'
                                : submitting ? 'Creating...' : 'Create Discussion'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};

export default CreateDiscussionModal;
