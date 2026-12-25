import React from 'react';
import { Link } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { Card } from './ui';
import { PublicProfile } from '@/types';

export const ContestHistory: React.FC<{ contests: PublicProfile['contests'] }> = ({ contests }) => (
  <section className="mb-6">
    <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
      <Trophy size={28} />
      Contest History
    </h2>
    <Card variant="default" className="overflow-hidden">
      {contests.length === 0 ? (
        <p className="p-8 text-center text-text-secondary">No finished contests yet.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {contests.map((contest) => (
            <li key={contest.slug} className="p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <Link to={`/contests/${contest.slug}/leaderboard`} className="font-semibold hover:text-accent [overflow-wrap:anywhere]">
                  {contest.title}
                </Link>
                <p className="text-sm text-text-tertiary">{new Date(contest.endTime).toLocaleDateString()}</p>
              </div>
              <div className="flex gap-5 text-sm">
                <span>Rank <strong>#{contest.rank}</strong></span>
                <span>Score <strong>{contest.score}</strong></span>
                {contest.ratingChange !== null && (
                  <span>Rating <strong>{contest.ratingChange > 0 && '+'}{contest.ratingChange}</strong></span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  </section>
);
