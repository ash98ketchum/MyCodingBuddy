// frontend/src/pages/ProfilePage.tsx
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore, useProblemStore } from '@/store';
import { Trophy, Award, Calendar } from 'lucide-react';
import { motion } from 'framer-motion';
import api from '@/services/api';
import { PublicProfile, User } from '@/types';
import { Badge, Button, Card, LoadError, Skeleton } from '../components/ui';
import { Loading } from '../components/PageSkeletons';
import { ActivityCalendar, RatingGraph, SolvedProblems } from '../components/ProfileInsights';
import { SubmissionDialog } from '../components/SubmissionDialog';
import { ContestHistory } from '../components/ContestHistory';
import { AccountSettings } from '../components/AccountSettings';

const ACTIVITY_PAGE = 10;

const ProfilePage = () => {
  const { user, isGuest, setAuth } = useAuthStore();
  const [profileData, setProfileData] = React.useState<any>(null);
  const [attempt, setAttempt] = React.useState(0);
  const [recentActivity, setRecentActivity] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [activityTotal, setActivityTotal] = React.useState(0);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [standing, setStanding] = React.useState<PublicProfile | null>(null);
  const [totals, setTotals] = React.useState<Record<string, number> | null>(null);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const navigate = useNavigate();
  const loadCode = useProblemStore((state) => state.loadCode);
  const signedInId = isGuest ? undefined : user?.id;

  const loadActivity = React.useCallback(async (page: number) => {
    const { data } = await api.getUserSubmissions({ page, limit: ACTIVITY_PAGE });
    const activity = data.submissions.map((sub: any) => ({
      id: sub.id,
      problem: sub.problem.title,
      slug: sub.problem.slug,
      difficulty: sub.problem.difficulty,
      solvedAt: new Date(sub.createdAt).toLocaleDateString(),
      status: sub.verdict.charAt(0) + sub.verdict.slice(1).toLowerCase().replace(/_/g, ' ')
    }));
    setRecentActivity((current) => {
      if (page === 1) return activity;
      // A new submission shifts the pages, so skip entries that are already listed
      const known = new Set(current.map((item) => item.id));
      return [...current, ...activity.filter((item: any) => !known.has(item.id))];
    });
    setActivityTotal(data.pagination.total);
  }, []);

  React.useEffect(() => {
    if (!signedInId) return;
    setLoading(true);
    const fetchData = async () => {
      try {
        const { data } = await api.getProfile();
        setProfileData(data);
        const { token } = useAuthStore.getState();
        if (token) setAuth(data, token);

        await Promise.all([
          loadActivity(1),
          api.getPublicProfile(data.username).then(setStanding),
          api.getProblemStats().then((stats) =>
            setTotals(Object.fromEntries(stats.data.byDifficulty.map((row: any) => [row.difficulty, row._count.id])))),
        ]);
      } catch (error) {
        console.error('Failed to fetch profile data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [signedInId, attempt, setAuth, loadActivity]);

  const loadMoreActivity = async () => {
    setLoadingMore(true);
    try {
      await loadActivity(Math.floor(recentActivity.length / ACTIVITY_PAGE) + 1);
    } catch {
      // the API client already shows the reason
    } finally {
      setLoadingMore(false);
    }
  };

  if (isGuest) {
    return (
      <div className="min-h-screen bg-background py-8">
        <div className="container-custom max-w-2xl">
          <Card variant="default" className="p-12 text-center">
            <h1 className="text-2xl font-bold mb-2">You're browsing as a guest</h1>
            <p className="text-text-secondary mb-6">
              Sign in to see your profile and keep track of the problems you solve.
            </p>
            <div className="flex justify-center gap-3">
              <Link to="/login" className="btn btn-primary">Sign in</Link>
              <Link to="/register" className="btn btn-secondary">Create account</Link>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  if (loading && !profileData) { // Show loading only if we don't have data yet
    return (
      <Loading className="min-h-screen container-custom max-w-6xl py-8">
        <Skeleton variant="rectangular" className="h-44 w-full mb-6" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rectangular" className="h-28 w-full" />)}
        </div>
        <Skeleton variant="rectangular" className="h-64 w-full" />
      </Loading>
    );
  }

  if (!profileData) {
    return (
      <div className="min-h-screen container-custom py-8">
        <LoadError title="Could not load your profile" onRetry={() => setAttempt((n) => n + 1)} />
      </div>
    );
  }

  // Use profileData from API if available, otherwise fallback to store user (which might be stale but has basic info)
  // The API response `profileData` now includes `solvedStats`
  const displayUser = profileData || user;

  const stats = {
    totalSolved: displayUser?.solvedStats?.total || 0,
    easySolved: displayUser?.solvedStats?.easy || 0,
    mediumSolved: displayUser?.solvedStats?.medium || 0,
    hardSolved: displayUser?.solvedStats?.hard || 0,
    streak: displayUser?.streak || 0,
  };

  return (
    <div className="min-h-screen bg-background py-8">
      <div className="container-custom max-w-6xl">
        {/* User Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Card variant="default" className="p-8 mb-6">
            <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
              {/* Avatar */}
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-accent to-secondary flex items-center justify-center text-white font-bold text-4xl shadow-xl">
                {displayUser?.username?.charAt(0).toUpperCase()}
              </div>

              {/* User Info */}
              <div className="flex-1 text-center md:text-left">
                <h1 className="text-3xl font-bold mb-2">{displayUser?.username}</h1>
                {displayUser?.username && <Link to={`/users/${encodeURIComponent(displayUser.username)}`} className="text-sm text-accent-600 hover:underline">See your public page</Link>}
                {displayUser?.fullName && <p className="font-medium">{displayUser.fullName}</p>}
                <p className="text-text-secondary mb-4">{displayUser?.email}</p>
                {displayUser?.bio && <p className="mb-4 whitespace-pre-wrap [overflow-wrap:anywhere]">{displayUser.bio}</p>}

                <div className="flex flex-wrap gap-2 justify-center md:justify-start">
                  <Badge variant="tag">
                    {displayUser?.role === 'ADMIN' ? 'Administrator' : 'Member'}
                  </Badge>
                  <Badge variant="easy">
                    🔥 {stats.streak} Day Streak
                  </Badge>
                </div>
              </div>

              {/* Rating */}
              <div className="text-center">
                <div className="text-4xl font-bold text-accent mb-1">{displayUser?.rating ?? '—'}</div>
                <div className="text-sm text-text-secondary">Rating</div>
                {standing?.rank && (
                  <Link to="/leaderboard" className="block mt-2 text-sm font-medium hover:text-accent">Rank #{standing.rank}</Link>
                )}
              </div>
            </div>
            <p className="mt-6 text-sm text-text-secondary">
              Everyone starts from 1200. Solving a problem for the first time raises your rating, and harder problems raise it more.
              Opening its solution first means no rating for it. Rated contests can move it up or down.
            </p>
          </Card>
        </motion.div>

        {profileData && (
          <AccountSettings
            profile={profileData}
            onSaved={(changes) => {
              setProfileData((current: any) => ({ ...current, ...changes }));
              const { token, user: current } = useAuthStore.getState();
              if (token && current) setAuth({ ...current, ...changes } as User, token);
            }}
          />
        )}

        {/* Stats Grid */}
        <motion.div
          className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <Card variant="hover" className="p-6 text-center">
            <Trophy className="mx-auto mb-3 text-accent" size={32} />
            <div className="text-3xl font-bold text-accent mb-1">{stats.totalSolved}</div>
            <div className="text-sm text-text-secondary">Total Solved</div>
          </Card>

          <Card variant="hover" className="p-6 text-center">
            <div className="text-3xl font-bold text-success mb-1">{stats.easySolved}</div>
            <div className="text-sm text-text-secondary">Easy{totals && ` · ${stats.easySolved} of ${totals.EASY}`}</div>
            <div className="mt-2">
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-success" style={{ width: `${totals?.EASY ? (stats.easySolved / totals.EASY) * 100 : 0}%` }}></div>
              </div>
            </div>
          </Card>

          <Card variant="hover" className="p-6 text-center">
            <div className="text-3xl font-bold text-warning mb-1">{stats.mediumSolved}</div>
            <div className="text-sm text-text-secondary">Medium{totals && ` · ${stats.mediumSolved} of ${totals.MEDIUM}`}</div>
            <div className="mt-2">
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-warning" style={{ width: `${totals?.MEDIUM ? (stats.mediumSolved / totals.MEDIUM) * 100 : 0}%` }}></div>
              </div>
            </div>
          </Card>

          <Card variant="hover" className="p-6 text-center">
            <div className="text-3xl font-bold text-error mb-1">{stats.hardSolved}</div>
            <div className="text-sm text-text-secondary">Hard{totals && ` · ${stats.hardSolved} of ${totals.HARD}`}</div>
            <div className="mt-2">
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-error" style={{ width: `${totals?.HARD ? (stats.hardSolved / totals.HARD) * 100 : 0}%` }}></div>
              </div>
            </div>
          </Card>
        </motion.div>

        {standing && (
          <>
            <ActivityCalendar activity={standing.activity} />
            <RatingGraph ratings={standing.ratings} />
          </>
        )}

        {openId && (
          <SubmissionDialog
            id={openId}
            onClose={() => setOpenId(null)}
            onLoad={({ problem, code, language }) => {
              if (problem && loadCode(problem.slug, code, language)) navigate(`/problems/${problem.slug}`);
            }}
          />
        )}

        {/* Recent Activity */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Calendar size={28} />
            Recent Activity
          </h2>

          <Card variant="default" className="overflow-hidden">
            <div className="divide-y divide-gray-100">
              {recentActivity.length > 0 ? (
                recentActivity.map((activity) => (
                  <div
                    key={activity.id}
                    className="p-5 hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-3">
                      <div className="flex-1">
                        <h3 className="font-semibold text-gray-900 mb-1">
                          <Link to={`/problems/${activity.slug}`} className="hover:text-accent">{activity.problem}</Link>
                        </h3>
                        <div className="flex items-center gap-2 text-sm">
                          <Badge variant={activity.difficulty.toLowerCase() as any}>
                            {activity.difficulty}
                          </Badge>
                          <span className="text-text-tertiary">{activity.solvedAt}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setOpenId(activity.id)}>View code</Button>
                        <span className={`px-3 py-1 rounded-lg text-sm font-medium ${activity.status === 'Accepted' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
                          {activity.status === 'Accepted' ? '✓' : '✖'} {activity.status}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-text-secondary">
                  No recent activity found. Start solving problems!
                </div>
              )}
              {recentActivity.length < activityTotal && (
                <div className="p-4 text-center">
                  <Button size="sm" variant="secondary" loading={loadingMore} onClick={loadMoreActivity}>Show more</Button>
                </div>
              )}
            </div>
          </Card>
        </motion.div>

        {standing && <div className="mt-6"><SolvedProblems problems={standing.solvedProblems} /><ContestHistory contests={standing.contests} /></div>}

        {/* Achievements Section */}
        <motion.div
          className="mt-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Award size={28} />
            Achievements
          </h2>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { icon: '🎯', title: 'First Step', desc: 'Solve your first problem', earned: stats.totalSolved >= 1 },
              { icon: '🔥', title: 'On Fire', desc: '5 day streak', earned: stats.streak >= 5 },
              { icon: '🏅', title: 'Half Century', desc: 'Solve 50 problems', earned: stats.totalSolved >= 50 },
              { icon: '🧠', title: 'Hard Hitter', desc: 'Solve a hard problem', earned: stats.hardSolved >= 1 },
            ].map((achievement, index) => (
              <Card key={index} variant="hover" className={`p-4 text-center ${achievement.earned ? 'ring-2 ring-accent' : 'opacity-50 grayscale'}`}>
                <div className="text-4xl mb-2">{achievement.icon}</div>
                <div className="font-semibold text-sm mb-1">{achievement.title}</div>
                <div className="text-xs text-text-tertiary">{achievement.desc}</div>
                <div className={`mt-2 text-xs font-medium ${achievement.earned ? 'text-success' : 'text-text-tertiary'}`}>
                  {achievement.earned ? 'Earned' : 'Not earned yet'}
                </div>
              </Card>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default ProfilePage;
