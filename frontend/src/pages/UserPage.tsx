// frontend/src/pages/UserPage.tsx
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '@/services/api';
import { usePageTitle } from '@/services/pageTitle';
import { PublicProfile } from '@/types';
import { ActivityCalendar, RatingGraph, SolvedProblems } from '../components/ProfileInsights';
import { ContestHistory } from '../components/ContestHistory';
import { Card, LoadError, Skeleton } from '../components/ui';

const UserPage = () => {
  const { username = '' } = useParams<{ username: string }>();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState<'missing' | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle(username);

  useEffect(() => {
    let cancelled = false;
    setProfile(null);
    setError(null);
    api.getPublicProfile(username)
      .then((data) => { if (!cancelled) setProfile(data); })
      .catch((err) => { if (!cancelled) setError(err.response?.status === 404 ? 'missing' : 'failed'); });
    return () => { cancelled = true; };
  }, [username, attempt]);

  if (error === 'failed') {
    return <div className="container-custom py-8"><LoadError title="Could not load this profile" onRetry={() => setAttempt((n) => n + 1)} /></div>;
  }

  if (error) {
    return (
      <div className="container-custom py-24 text-center">
        <h1 className="text-xl font-semibold mb-4">User not found</h1>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="container-custom max-w-4xl py-8">
        <Skeleton variant="rectangular" className="h-40 w-full mb-6" />
        <Skeleton variant="rectangular" className="h-64 w-full" />
      </div>
    );
  }

  const stats = [
    { label: 'Rating', value: profile.rating ?? '–' },
    { label: 'Rank', value: profile.rank ? `#${profile.rank}` : '–' },
    { label: 'Solved', value: profile.solvedStats.total },
    { label: 'Easy', value: profile.solvedStats.easy },
    { label: 'Medium', value: profile.solvedStats.medium },
    { label: 'Hard', value: profile.solvedStats.hard },
  ];

  return (
    <div className="min-h-screen bg-background py-8">
      <div className="container-custom max-w-4xl">
        <Card variant="default" className="p-6 mb-6 flex items-center gap-5">
          <div className="w-16 h-16 flex-shrink-0 rounded-full bg-gradient-to-br from-accent to-secondary flex items-center justify-center text-white font-bold text-2xl">
            {profile.username.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold [overflow-wrap:anywhere]">{profile.username}</h1>
            <p className="text-text-secondary">
              {[profile.details?.organization, profile.details?.country].filter(Boolean).map((detail) => <span key={detail}>{detail} · </span>)}
              Joined {new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </p>
            {profile.details?.bio && <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{profile.details.bio}</p>}
          </div>
        </Card>

        <dl className="grid grid-cols-3 md:grid-cols-6 gap-3 mb-6">
          {stats.map(({ label, value }) => (
            <Card key={label} variant="default" className="p-4 text-center flex flex-col-reverse">
              <dt className="text-sm text-text-secondary">{label}</dt>
              <dd className="text-2xl font-bold">{value}</dd>
            </Card>
          ))}
        </dl>

        <ActivityCalendar activity={profile.activity} />
        <RatingGraph ratings={profile.ratings} />
        <SolvedProblems problems={profile.solvedProblems} />
        <ContestHistory contests={profile.contests} />
      </div>
    </div>
  );
};

export default UserPage;
