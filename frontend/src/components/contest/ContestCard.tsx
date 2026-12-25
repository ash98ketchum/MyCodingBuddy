// frontend/src/components/contest/ContestCard.tsx
import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle, Clock, ListChecks, Users } from 'lucide-react';
import { ContestSummary } from '@/services/contestApi';
import { Badge } from '@/components/ui';
import Countdown from './Countdown';
import { ContestStatusBadge } from './ContestStates';
import { formatDateTime, formatDuration } from './contestUtils';
import RatedBadge from './RatedBadge';

interface Props {
  contest: ContestSummary;
  onStatusChange?: () => void;
}

const ContestCard: React.FC<Props> = ({ contest, onStatusChange }) => {
  const { status, startTime, endTime, _count } = contest;
  const counting = status === 'UPCOMING' || status === 'ACTIVE';

  return (
    <Link to={`/contests/${contest.slug}`} className="block">
      <div className="card-hover p-5 group flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <ContestStatusBadge status={status} />
            <RatedBadge rated={contest.ratingChange} />
            {!contest.isPublic && <Badge className="bg-gray-800 text-white">Private</Badge>}
            {contest.isRegistered && (
              <Badge className="bg-green-100 text-green-700" icon={<CheckCircle size={12} />}>
                Registered
              </Badge>
            )}
          </div>
          <h3 className="text-lg font-semibold text-gray-900 group-hover:text-accent transition-colors break-words mb-2">
            {contest.title}
          </h3>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600">
            <span className="flex items-center gap-1"><Calendar size={14} />{formatDateTime(startTime)}</span>
            <span className="flex items-center gap-1"><Clock size={14} />{formatDuration(contest.duration)}</span>
            <span className="flex items-center gap-1"><ListChecks size={14} />{_count.problems} problems</span>
            <span className="flex items-center gap-1"><Users size={14} />{_count.participants} registered</span>
          </div>
        </div>

        {counting && (
          <div className="md:text-right flex-shrink-0">
            <div className="text-xs text-gray-500">{status === 'ACTIVE' ? 'Ends in' : 'Starts in'}</div>
            <Countdown
              to={status === 'ACTIVE' ? endTime : startTime}
              onDone={onStatusChange}
              className="text-2xl font-bold text-accent-700"
            />
          </div>
        )}
      </div>
    </Link>
  );
};

export default ContestCard;
