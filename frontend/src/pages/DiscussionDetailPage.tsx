// frontend/src/pages/DiscussionDetailPage.tsx
import { FormattedText, FormattingHint } from '@/components/FormattedText';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useParams, useNavigate, Link } from 'react-router-dom';
import { Discussion } from '@/types';
import api from '@/services/api';
import { usePageTitle } from '@/services/pageTitle';
import { parseTags } from '@/services/tags';
import { UserLink } from '../components/UserLink';
import CreateDiscussionModal from '../components/CreateDiscussionModal';
import { useAuthStore } from '@/store';
import { ArrowLeft, ThumbsUp, ThumbsDown, MessageCircle, Pin, Lock, Pencil, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { Badge, Button, LoadError, Skeleton } from '../components/ui';
import CommentThread from '../components/CommentThread';
import toast from 'react-hot-toast';
import { ConfirmEmailPrompt } from '@/components/ConfirmEmailPrompt';

const DiscussionDetailPage = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { user, isGuest, isAuthenticated } = useAuthStore();
    const signedOut = isGuest || !isAuthenticated;
    const [discussion, setDiscussion] = useState<Discussion | null>(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [lockedReason, setLockedReason] = useState<string | null>(null);
    const [commentContent, setCommentContent] = useState('');
    const [submittingComment, setSubmittingComment] = useState(false);
    const [userVote, setUserVote] = useState<'UP' | 'DOWN' | null>(null);
    const [voting, setVoting] = useState(false);

    const [editing, setEditing] = useState(false);
    const { hash } = useLocation();
    usePageTitle(discussion?.title);

    const loadDiscussion = useCallback(async () => {
        setFailed(false);
        try {
            const response = await api.getDiscussionById(id!);
            setDiscussion(response.data.discussion);
            setUserVote(response.data.discussion.userVote);
        } catch (error: any) {
            const status = error.response?.status;
            if (status === 403) setLockedReason(error.response.data.message);
            else if (status !== 404) setFailed(true);
        } finally {
            setLoading(false);
        }
    }, [id]);

    // A notification links to one comment, which may be newer than the comments already shown
    useEffect(() => {
        setLoading(true);
        loadDiscussion();
    }, [loadDiscussion, hash]);

    useEffect(() => {
        if (!loading && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' });
    }, [loading, hash]);

    const handleVote = async (type: 'UP' | 'DOWN') => {
        if (!discussion || voting) return;
        if (signedOut) {
            toast('Sign in to vote');
            return;
        }

        setVoting(true);
        try {
            const target = { discussionId: discussion.id };
            const response: any = userVote === type
                ? await api.removeVote(target)
                : await api.vote({ type, ...target });
            const { upvotes, downvotes, userVote: newVote } = response.data;
            setDiscussion((current) => current && { ...current, upvotes, downvotes });
            setUserVote(newVote);
        } catch (error) {
            console.error('Failed to vote:', error);
        } finally {
            setVoting(false);
        }
    };

    const handleSubmitComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!commentContent.trim() || !discussion) return;

        setSubmittingComment(true);
        try {
            await api.createComment({
                discussionId: discussion.id,
                content: commentContent.trim(),
            });
            setCommentContent('');
            await loadDiscussion(); // Reload to get new comment
            toast.success('Comment posted!');
        } catch (error) {
            console.error('Failed to post comment:', error);
        } finally {
            setSubmittingComment(false);
        }
    };

    const handleEdit = async (data: { title: string; content: string; tags: string }) => {
        if (!discussion) return;
        try {
            await api.updateDiscussion(discussion.id, { title: data.title, content: data.content, tags: data.tags });
            setEditing(false);
            await loadDiscussion();
            toast.success('Discussion updated');
        } catch {
            // the API client already shows the reason
        }
    };

    const handleDeleteDiscussion = async () => {
        if (!discussion) return;
        if (!confirm('Are you sure you want to delete this discussion?')) return;

        try {
            await api.deleteDiscussion(discussion.id);
            toast.success('Discussion deleted');
            navigate('/discuss');
        } catch (error) {
            console.error('Failed to delete discussion:', error);
        }
    };

    const formatTime = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleString();
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-background py-8">
                <div className="container-custom max-w-4xl">
                    <Skeleton variant="rectangular" className="h-12 w-32 mb-6" />
                    <Skeleton variant="rectangular" className="h-64 w-full mb-6" />
                    <Skeleton variant="rectangular" className="h-48 w-full" />
                </div>
            </div>
        );
    }

    if (!discussion && failed) {
        return (
            <div className="container-custom max-w-4xl py-8">
                <LoadError title="Could not load this discussion" onRetry={() => { setLoading(true); loadDiscussion(); }} />
            </div>
        );
    }

    if (!discussion) {
        return (
            <div className="min-h-screen bg-background py-8">
                <div className="container-custom max-w-4xl">
                    <div className="card p-12 text-center">
                        <h2 className="text-2xl font-bold mb-2">{lockedReason ? 'Closed during the contest' : 'Discussion Not Found'}</h2>
                        <p className="text-text-secondary mb-4">{lockedReason ?? "This discussion may have been deleted or doesn't exist."}</p>
                        <Button onClick={() => navigate('/discuss')} icon={<ArrowLeft size={18} />}>
                            Back to Discussions
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    const commentCount = discussion._count?.comments ?? 0;
    const isAuthor = user?.id === discussion.userId;
    const tags = parseTags(discussion.tags);
    const canDelete = isAuthor || user?.role === 'ADMIN';

    return (
        <div className="min-h-screen bg-background py-8">
            <div className="container-custom max-w-4xl">
                {/* Back button */}
                <motion.div
                    className="mb-6"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                >
                    <Link
                        to="/discuss"
                        className="inline-flex items-center gap-2 text-text-secondary hover:text-accent transition-colors"
                    >
                        <ArrowLeft size={18} />
                        Back to Discussions
                    </Link>
                </motion.div>

                {/* Discussion */}
                <motion.div
                    className="card p-6 mb-6"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                >
                    {/* Header */}
                    <div className="flex items-start gap-4 mb-4">
                        {/* Vote buttons */}
                        <div className="flex flex-col items-center gap-2">
                            <button
                                onClick={() => handleVote('UP')}
                                disabled={isAuthor}
                                title={isAuthor ? "You can't vote on your own post" : undefined}
                                aria-label="Upvote"
                                aria-pressed={userVote === 'UP'}
                                className={`p-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${userVote === 'UP'
                                    ? 'bg-accent text-white'
                                    : 'hover:bg-gray-100 dark:hover:bg-dark-800 text-gray-600'
                                    }`}
                            >
                                <ThumbsUp size={20} />
                            </button>
                            <span className="text-xl font-bold">
                                {discussion.upvotes - discussion.downvotes}
                            </span>
                            <button
                                onClick={() => handleVote('DOWN')}
                                disabled={isAuthor}
                                title={isAuthor ? "You can't vote on your own post" : undefined}
                                aria-label="Downvote"
                                aria-pressed={userVote === 'DOWN'}
                                className={`p-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${userVote === 'DOWN'
                                    ? 'bg-error text-white'
                                    : 'hover:bg-gray-100 dark:hover:bg-dark-800 text-gray-600'
                                    }`}
                            >
                                <ThumbsDown size={20} />
                            </button>
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-4 mb-3">
                                <h1 className="text-3xl font-bold">
                                    {discussion.isPinned && <Pin size={20} className="inline mr-2 text-accent" />}
                                    {discussion.isClosed && <Lock size={20} className="inline mr-2 text-gray-400" />}
                                    {discussion.title}
                                </h1>
                                {canDelete && (
                                    <div className="flex gap-2">
                                        {isAuthor && (
                                            <button
                                                onClick={() => setEditing(true)}
                                                className="p-2 text-text-secondary hover:text-accent hover:bg-gray-100 rounded-lg transition-colors"
                                                title="Edit discussion"
                                                aria-label="Edit discussion"
                                            >
                                                <Pencil size={18} />
                                            </button>
                                        )}
                                        <button
                                            onClick={handleDeleteDiscussion}
                                            className="p-2 text-error hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                            title="Delete discussion"
                                            aria-label="Delete discussion"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* Meta */}
                            <div className="flex flex-wrap items-center gap-3 text-sm text-text-secondary mb-4">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-accent to-secondary flex items-center justify-center text-white font-medium">
                                        {discussion.user.username?.charAt(0).toUpperCase()}
                                    </div>
                                    <UserLink username={discussion.user.username} className="font-medium" />
                                    {discussion.user.rating && (
                                        <span className="text-xs text-accent font-medium">
                                            {discussion.user.rating}
                                        </span>
                                    )}
                                </div>
                                <span>•</span>
                                <span>{formatTime(discussion.createdAt)}</span>
                                <span>•</span>
                                <span>{discussion.viewCount} {discussion.viewCount === 1 ? 'view' : 'views'}</span>
                            </div>

                            {/* Tags */}
                            {tags.length > 0 && (
                                <div className="flex gap-2 flex-wrap mb-4">
                                    {tags.map((tag) => (
                                        <Badge key={tag} variant="tag">
                                            {tag}
                                        </Badge>
                                    ))}
                                </div>
                            )}

                            {/* Problem link */}
                            {discussion.problem && (
                                <Link
                                    to={`/problems/${discussion.problem.slug}`}
                                    className="inline-block mb-4"
                                >
                                    <Badge variant={discussion.problem.difficulty.toLowerCase() as any}>
                                        Problem: {discussion.problem.title}
                                    </Badge>
                                </Link>
                            )}

                            {/* Content */}
                            <div className="prose prose-lg max-w-none">
                                <FormattedText text={discussion.content} />
                            </div>
                        </div>
                    </div>
                </motion.div>

                {/* Comment form */}
                {!discussion.isClosed && signedOut && (
                    <div className="card p-6 mb-6 text-center">
                        <p className="text-text-secondary mb-4">Sign in to join this discussion.</p>
                        <Link to="/login" className="btn btn-primary">Sign in</Link>
                    </div>
                )}
                {!discussion.isClosed && !signedOut && user?.needsEmailVerification && (
                    <div className="mb-6"><ConfirmEmailPrompt action="post a comment" /></div>
                )}
                {!discussion.isClosed && !signedOut && !user?.needsEmailVerification && (
                    <motion.div
                        className="card p-6 mb-6"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 }}
                    >
                        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                            <MessageCircle size={20} />
                            Post a Comment
                        </h3>
                        <form onSubmit={handleSubmitComment}>
                            <textarea
                                rows={4}
                                maxLength={5000}
                                placeholder="Share your thoughts..."
                                value={commentContent}
                                onChange={(e) => setCommentContent(e.target.value)}
                                className="w-full px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-accent focus:outline-none transition-colors resize-none"
                            />
                            <FormattingHint />
                            <div className="flex justify-end mt-3">
                                <Button
                                    type="submit"
                                    disabled={!commentContent.trim() || submittingComment}
                                >
                                    {submittingComment ? 'Posting...' : 'Post Comment'}
                                </Button>
                            </div>
                        </form>
                    </motion.div>
                )}

                {/* Comments */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                >
                    <h3 className="text-xl font-bold mb-4">
                        {commentCount} {commentCount === 1 ? 'Comment' : 'Comments'}
                    </h3>
                    {discussion.comments && discussion.comments.length > 0 ? (
                        <CommentThread
                            comments={discussion.comments}
                            discussionAuthorId={discussion.userId}
                            isClosed={discussion.isClosed}
                            onReload={loadDiscussion}
                        />
                    ) : (
                        <div className="card p-8 text-center">
                            <MessageCircle className="mx-auto mb-3 text-gray-400" size={48} />
                            <p className="text-text-secondary">No comments yet. Be the first to comment!</p>
                        </div>
                    )}
                </motion.div>
            </div>

            {editing && (
                <CreateDiscussionModal editing={discussion} onClose={() => setEditing(false)} onSubmit={handleEdit} />
            )}
        </div>
    );
};

export default DiscussionDetailPage;
