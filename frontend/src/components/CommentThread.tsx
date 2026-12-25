// frontend/src/components/CommentThread.tsx
import { FormattedText } from '@/components/FormattedText';
import { useState } from 'react';
import { Comment } from '@/types';
import { UserLink } from './UserLink';
import { useAuthStore } from '@/store';
import api from '@/services/api';
import { ThumbsUp, ThumbsDown, Reply, Edit, Trash2, Check } from 'lucide-react';
import { Button } from './ui';
import toast from 'react-hot-toast';

type VoteState = { upvotes: number; downvotes: number; userVote: 'UP' | 'DOWN' | null };

interface CommentThreadProps {
    comments: Comment[];
    discussionAuthorId: string;
    isClosed?: boolean;
    onReload: () => void;
    depth?: number;
}

const CommentThread = ({ comments, discussionAuthorId, isClosed = false, onReload, depth = 0 }: CommentThreadProps) => {
    const { user, isGuest, isAuthenticated } = useAuthStore();
    const signedOut = isGuest || !isAuthenticated;
    const [replyingTo, setReplyingTo] = useState<string | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [replyContent, setReplyContent] = useState('');
    const [editContent, setEditContent] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [votes, setVotes] = useState<Record<string, VoteState>>({});
    const [votingId, setVotingId] = useState<string | null>(null);

    const handleReply = async (parentId: string) => {
        if (!replyContent.trim() || submitting) return;

        setSubmitting(true);
        try {
            await api.createComment({
                discussionId: comments[0]?.discussionId || '',
                content: replyContent.trim(),
                parentId,
            });
            setReplyContent('');
            setReplyingTo(null);
            onReload();
            toast.success('Reply posted!');
        } catch (error) {
            console.error('Failed to post reply:', error);
        } finally {
            setSubmitting(false);
        }
    };

    const handleEdit = async (commentId: string) => {
        if (!editContent.trim()) return;

        try {
            await api.updateComment(commentId, editContent.trim());
            setEditContent('');
            setEditingId(null);
            onReload();
            toast.success('Comment updated!');
        } catch (error) {
            console.error('Failed to update comment:', error);
        }
    };

    const handleDelete = async (commentId: string) => {
        if (!confirm('Are you sure you want to delete this comment?')) return;

        try {
            await api.deleteComment(commentId);
            onReload();
            toast.success('Comment deleted!');
        } catch (error) {
            console.error('Failed to delete comment:', error);
        }
    };

    const handleMarkAsAccepted = async (commentId: string) => {
        try {
            await api.markAsAccepted(commentId);
            onReload();
            toast.success('Comment marked as accepted answer!');
        } catch (error) {
            console.error('Failed to mark comment as accepted:', error);
        }
    };

    const getVotes = (comment: Comment): VoteState =>
        votes[comment.id] ?? {
            upvotes: comment.upvotes,
            downvotes: comment.downvotes,
            userVote: (comment as Comment & Partial<VoteState>).userVote ?? null,
        };

    const handleVote = async (comment: Comment, type: 'UP' | 'DOWN') => {
        if (votingId) return;
        if (signedOut) {
            toast('Sign in to vote');
            return;
        }

        setVotingId(comment.id);
        try {
            const target = { commentId: comment.id };
            const response: any = getVotes(comment).userVote === type
                ? await api.removeVote(target)
                : await api.vote({ type, ...target });
            setVotes((current) => ({ ...current, [comment.id]: response.data }));
        } catch (error) {
            console.error('Failed to vote:', error);
        } finally {
            setVotingId(null);
        }
    };

    const handleReplyClick = (commentId: string) => {
        if (signedOut) {
            toast('Sign in to reply');
            return;
        }
        if (user?.needsEmailVerification) {
            toast('Confirm your email address to reply');
            return;
        }
        setReplyContent('');
        setReplyingTo(replyingTo === commentId ? null : commentId);
    };

    const formatTime = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const diff = now.getTime() - date.getTime();
        const minutes = Math.floor(diff / (1000 * 60));

        if (minutes < 1) return 'Just now';
        if (minutes < 60) return `${minutes}m ago`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours}h ago`;
        const days = Math.floor(hours / 24);
        if (days < 7) return `${days}d ago`;
        return date.toLocaleDateString();
    };

    return (
        <div className={depth > 0 ? 'ml-8 border-l-2 border-gray-200 dark:border-dark-700 pl-4' : 'space-y-4'}>
            {comments.map((comment) => {
                const isAuthor = user?.id === comment.userId;
                const isDiscussionAuthor = comment.userId === discussionAuthorId;
                const canDelete = isAuthor || user?.role === 'ADMIN';
                const canMarkAsAccepted = user?.id === discussionAuthorId;
                const isEditing = editingId === comment.id;
                const { upvotes, downvotes, userVote } = getVotes(comment);

                return (
                    <div key={comment.id} id={`comment-${comment.id}`} className={`${depth > 0 ? 'mb-4' : 'card p-5 mb-4'}`}>
                        {/* Comment header */}
                        <div className="flex items-start gap-3 mb-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-accent to-secondary flex items-center justify-center text-white font-medium shrink-0">
                                {comment.user.username?.charAt(0).toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <UserLink username={comment.user.username} className="font-semibold" />
                                    {comment.user.rating && (
                                        <span className="text-xs text-accent font-medium">{comment.user.rating}</span>
                                    )}
                                    {isDiscussionAuthor && (
                                        <span className="text-xs px-2 py-0.5 bg-accent/10 text-accent rounded font-medium">
                                            Author
                                        </span>
                                    )}
                                    {comment.isAccepted && (
                                        <span className="text-xs px-2 py-0.5 bg-success/10 text-success rounded font-medium flex items-center gap-1">
                                            <Check size={12} />
                                            Accepted Answer
                                        </span>
                                    )}
                                    <span className="text-sm text-text-tertiary">{formatTime(comment.createdAt)}</span>
                                    {comment.updatedAt !== comment.createdAt && (
                                        <span className="text-xs text-text-tertiary">(edited)</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Comment content */}
                        {isEditing ? (
                            <div className="mb-3">
                                <textarea
                                    rows={3}
                                    maxLength={5000}
                                    value={editContent}
                                    onChange={(e) => setEditContent(e.target.value)}
                                    className="w-full px-4 py-2 rounded-lg border-2 border-gray-200 focus:border-accent focus:outline-none transition-colors resize-none mb-2"
                                />
                                <div className="flex gap-2">
                                    <Button size="sm" onClick={() => handleEdit(comment.id)}>
                                        Save
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => {
                                            setEditingId(null);
                                            setEditContent('');
                                        }}
                                    >
                                        Cancel
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <FormattedText text={comment.content} className="text-gray-900 dark:text-gray-100 mb-3" />
                        )}

                        {/* Comment actions */}
                        <div className="flex items-center gap-4 text-sm">
                            {/* Vote buttons */}
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => handleVote(comment, 'UP')}
                                    disabled={isAuthor}
                                    title={isAuthor ? "You can't vote on your own comment" : undefined}
                                    aria-label="Upvote"
                                    aria-pressed={userVote === 'UP'}
                                    className={`flex items-center gap-1 hover:text-accent transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${userVote === 'UP' ? 'text-accent' : ''}`}
                                >
                                    <ThumbsUp size={16} />
                                    <span>{upvotes}</span>
                                </button>
                                <button
                                    onClick={() => handleVote(comment, 'DOWN')}
                                    disabled={isAuthor}
                                    title={isAuthor ? "You can't vote on your own comment" : undefined}
                                    aria-label="Downvote"
                                    aria-pressed={userVote === 'DOWN'}
                                    className={`flex items-center gap-1 hover:text-error transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${userVote === 'DOWN' ? 'text-error' : ''}`}
                                >
                                    <ThumbsDown size={16} />
                                    <span>{downvotes}</span>
                                </button>
                            </div>

                            {/* Reply button */}
                            {depth < 3 && !isClosed && (
                                <button
                                    onClick={() => handleReplyClick(comment.id)}
                                    className="flex items-center gap-1 text-text-secondary hover:text-accent transition-colors"
                                >
                                    <Reply size={16} />
                                    Reply
                                </button>
                            )}

                            {/* Edit button */}
                            {isAuthor && !isEditing && (
                                <button
                                    onClick={() => {
                                        setEditingId(comment.id);
                                        setEditContent(comment.content);
                                    }}
                                    className="flex items-center gap-1 text-text-secondary hover:text-accent transition-colors"
                                >
                                    <Edit size={16} />
                                    Edit
                                </button>
                            )}

                            {/* Delete button */}
                            {canDelete && (
                                <button
                                    onClick={() => handleDelete(comment.id)}
                                    className="flex items-center gap-1 text-text-secondary hover:text-error transition-colors"
                                >
                                    <Trash2 size={16} />
                                    Delete
                                </button>
                            )}

                            {/* Mark as accepted */}
                            {canMarkAsAccepted && !comment.isAccepted && (
                                <button
                                    onClick={() => handleMarkAsAccepted(comment.id)}
                                    className="flex items-center gap-1 text-text-secondary hover:text-success transition-colors"
                                >
                                    <Check size={16} />
                                    Mark as Answer
                                </button>
                            )}
                        </div>

                        {/* Reply form */}
                        {replyingTo === comment.id && (
                            <div className="mt-3 ml-13">
                                <textarea
                                    rows={3}
                                    maxLength={5000}
                                    placeholder="Write your reply..."
                                    value={replyContent}
                                    onChange={(e) => setReplyContent(e.target.value)}
                                    className="w-full px-4 py-2 rounded-lg border-2 border-gray-200 focus:border-accent focus:outline-none transition-colors resize-none mb-2"
                                />
                                <div className="flex gap-2">
                                    <Button size="sm" disabled={submitting} onClick={() => handleReply(comment.id)}>
                                        Reply
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => {
                                            setReplyingTo(null);
                                            setReplyContent('');
                                        }}
                                    >
                                        Cancel
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* Nested replies */}
                        {comment.replies && comment.replies.length > 0 && (
                            <div className="mt-4">
                                <CommentThread
                                    comments={comment.replies}
                                    discussionAuthorId={discussionAuthorId}
                                    isClosed={isClosed}
                                    onReload={onReload}
                                    depth={depth + 1}
                                />
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

export default CommentThread;
