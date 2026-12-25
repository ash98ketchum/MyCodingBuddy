// frontend/src/pages/Contests/ContestsPage.tsx
import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Trophy } from 'lucide-react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui';
import ContestCard from '@/components/contest/ContestCard';
import { EmptyState, ErrorState, ListSkeleton, SignInPrompt } from '@/components/contest/ContestStates';
import { usePolling, useSignedIn } from '@/components/contest/contestUtils';
import { contestApi, ContestPage, ContestSummary } from '@/services/contestApi';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="mb-10">
    <h2 className="text-2xl font-bold mb-4">{title}</h2>
    <div className="space-y-3">{children}</div>
  </section>
);

const ContestsPage: React.FC = () => {
  const signedIn = useSignedIn();
  const [live, setLive] = useState<ContestSummary[]>([]);
  const [upcoming, setUpcoming] = useState<ContestSummary[]>([]);
  const [past, setPast] = useState<ContestPage | null>(null);
  const [pastPage, setPastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [active, next, ended] = await Promise.all([
        contestApi.list({ status: 'ACTIVE', limit: 50 }),
        contestApi.list({ status: 'UPCOMING', limit: 50 }),
        contestApi.list({ status: 'ENDED', page: pastPage, limit: 10 }),
      ]);
      setLive(active.data);
      setUpcoming(next.data);
      setPast(ended);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [pastPage]);

  useEffect(() => {
    load();
  }, [load, signedIn]);

  usePolling(load, 60_000);

  const pages = past?.pagination.pages ?? 0;

  return (
    <div className="min-h-screen bg-background py-8">
      <div className="container-custom">
        <motion.div className="mb-8" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-4xl font-bold mb-2">Contests</h1>
          <p className="text-gray-600 text-lg">
            Solve problems against the clock and climb the leaderboard. Times are shown in your timezone.
          </p>
        </motion.div>

        {!signedIn && (
          <div className="mb-8">
            <SignInPrompt>Sign in to register for contests and have your score counted.</SignInPrompt>
          </div>
        )}

        {loading ? (
          <ListSkeleton rows={5} />
        ) : failed && !past ? (
          <ErrorState title="Could not load contests" onRetry={() => { setLoading(true); load(); }} />
        ) : (
          <>
            {live.length > 0 && (
              <Section title="Live now">
                {live.map((c) => <ContestCard key={c.id} contest={c} onStatusChange={load} />)}
              </Section>
            )}

            <Section title="Upcoming">
              {upcoming.length > 0 ? (
                upcoming.map((c) => <ContestCard key={c.id} contest={c} onStatusChange={load} />)
              ) : (
                <EmptyState icon={CalendarDays} title="No upcoming contests">
                  New contests will appear here once they are scheduled.
                </EmptyState>
              )}
            </Section>

            <Section title="Past contests">
              {past && past.data.length > 0 ? (
                past.data.map((c) => <ContestCard key={c.id} contest={c} />)
              ) : (
                <EmptyState icon={Trophy} title="No past contests yet" />
              )}
            </Section>

            {pages > 1 && (
              <div className="flex items-center justify-center gap-4">
                <Button size="sm" variant="outline" disabled={pastPage <= 1} onClick={() => setPastPage((p) => p - 1)}>
                  Newer
                </Button>
                <span className="text-sm text-gray-600">Page {pastPage} of {pages}</span>
                <Button size="sm" variant="outline" disabled={pastPage >= pages} onClick={() => setPastPage((p) => p + 1)}>
                  Older
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ContestsPage;
