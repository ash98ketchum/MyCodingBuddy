import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PublicProfile } from '@/types';
import { Badge, Button, Card } from './ui';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKS = 53;
const CELL = 11;
const STEP = 14;
// One hue, light to dark; days without a submission are grey
const LEVELS = ['#E9EAEC', '#FFDC9E', '#F5AC2B', '#C27A00', '#7A4B00'];
const level = (count: number) => (count === 0 ? 0 : count <= 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4);
const dayKey = (time: number) => new Date(time).toISOString().slice(0, 10);
const utc = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', ...options });
const monthName = utc({ month: 'short' });
const fullDate = utc({ dateStyle: 'medium' });

/** Submissions per day over the last year. Days are UTC days, like the streak. */
export const ActivityCalendar: React.FC<{ activity: Record<string, number> }> = ({ activity }) => {
  const [hovered, setHovered] = useState<string | null>(null);
  const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  const firstSunday = today - (new Date(today).getUTCDay() + (WEEKS - 1) * 7) * DAY_MS;
  const days = Array.from({ length: (today - firstSunday) / DAY_MS + 1 }, (_, i) => firstSunday + i * DAY_MS);
  const counted = days.map((time) => ({ time, count: activity[dayKey(time)] ?? 0 }));
  const total = counted.reduce((sum, day) => sum + day.count, 0);
  const activeDays = counted.filter((day) => day.count > 0).length;
  const describe = (time: number, count: number) =>
    `${count === 0 ? 'No submissions' : `${count} submission${count === 1 ? '' : 's'}`} on ${fullDate.format(time)}`;
  const summary = `${total} submission${total === 1 ? '' : 's'} on ${activeDays} day${activeDays === 1 ? '' : 's'} in the last year`;

  return (
    <Card variant="default" className="p-6 mb-6">
      <h2 className="text-xl font-bold">Activity</h2>
      <p className="text-sm text-text-secondary mb-4" aria-live="off">{hovered ?? summary}</p>
      {/* On a phone the latest weeks are in view first */}
      <div className="overflow-x-auto" ref={(element) => { if (element && !hovered) element.scrollLeft = element.scrollWidth; }}>
        <svg width={WEEKS * STEP} height={7 * STEP + 18} role="img" aria-label={summary} onMouseLeave={() => setHovered(null)}>
          {days.map((time, i) => {
            const week = i / 7;
            const startsMonth = i % 7 === 0 && new Date(time).getUTCDate() <= 7;
            return startsMonth && <text key={time} x={week * STEP} y={11} fontSize={11} fill="#5F6670">{monthName.format(time)}</text>;
          })}
          {counted.map(({ time, count }, i) => (
            <rect
              key={time}
              x={Math.floor(i / 7) * STEP}
              y={18 + (i % 7) * STEP}
              width={CELL}
              height={CELL}
              rx={2}
              fill={LEVELS[level(count)]}
              onMouseEnter={() => setHovered(describe(time, count))}
              onClick={() => setHovered(describe(time, count))}
            />
          ))}
        </svg>
      </div>
      <p className="flex items-center gap-1 mt-3 text-xs text-text-secondary">
        Less
        {LEVELS.map((color) => <span key={color} className="w-[11px] h-[11px] rounded-sm" style={{ background: color }} />)}
        More
      </p>
    </Card>
  );
};

const WIDTH = 640;
const HEIGHT = 200;
const PAD = { left: 44, right: 52, top: 14, bottom: 26 };

export const RatingGraph: React.FC<{ ratings: PublicProfile['ratings'] }> = ({ ratings }) => {
  const [active, setActive] = useState<number | null>(null);
  const points = useMemo(() => {
    const times = ratings.map((r) => new Date(r.createdAt).getTime());
    const values = ratings.map((r) => r.rating);
    const low = Math.floor((Math.min(...values) - 10) / 20) * 20;
    const high = Math.ceil((Math.max(...values) + 10) / 20) * 20;
    const span = Math.max(times[times.length - 1] - times[0], 1);
    return {
      low,
      high,
      list: ratings.map((r, i) => ({
        ...r,
        x: PAD.left + ((times[i] - times[0]) / span) * (WIDTH - PAD.left - PAD.right),
        y: PAD.top + ((high - r.rating) / (high - low)) * (HEIGHT - PAD.top - PAD.bottom),
      })),
    };
  }, [ratings]);

  if (ratings.length < 2) {
    return (
      <Card variant="default" className="p-6 mb-6">
        <h2 className="text-xl font-bold">Rating history</h2>
        <p className="text-sm text-text-secondary">There are not enough rating changes for a graph yet.</p>
      </Card>
    );
  }

  const { list, low, high } = points;
  const last = list[list.length - 1];
  const shown = active === null ? null : list[active];
  const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const follow = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * WIDTH;
    setActive(list.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(list[best].x - x) ? i : best), 0));
  };

  return (
    <Card variant="default" className="p-6 mb-6">
      <h2 className="text-xl font-bold">Rating history</h2>
      <p className="text-sm text-text-secondary mb-2">
        {shown ? `${shown.rating} on ${date(shown.createdAt)}` : `From ${list[0].rating} to ${last.rating} since ${date(list[0].createdAt)}`}
      </p>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full h-auto"
        role="img"
        aria-label={`Rating from ${list[0].rating} to ${last.rating}`}
        onPointerMove={follow}
        onPointerDown={follow}
        onPointerLeave={() => setActive(null)}
      >
        {[high, (high + low) / 2, low].map((value) => {
          const y = PAD.top + ((high - value) / (high - low)) * (HEIGHT - PAD.top - PAD.bottom);
          return (
            <g key={value}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y} y2={y} stroke="#E5E7EB" />
              <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize={12} fill="#5F6670">{value}</text>
            </g>
          );
        })}
        <text x={PAD.left} y={HEIGHT - 6} fontSize={12} fill="#5F6670">{date(list[0].createdAt)}</text>
        <text x={WIDTH - PAD.right} y={HEIGHT - 6} fontSize={12} fill="#5F6670" textAnchor="end">{date(last.createdAt)}</text>
        {shown && <line x1={shown.x} x2={shown.x} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="#9CA3AF" />}
        <polyline points={list.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#C27A00" strokeWidth={2} strokeLinejoin="round" />
        {[shown ?? last].map((p) => <circle key="dot" cx={p.x} cy={p.y} r={4.5} fill="#C27A00" stroke="#fff" strokeWidth={2} />)}
        <text x={last.x + 10} y={last.y + 4} fontSize={13} fontWeight={600} fill="#1F2937">{last.rating}</text>
      </svg>
    </Card>
  );
};

const FIRST_SHOWN = 10;

export const SolvedProblems: React.FC<{ problems: PublicProfile['solvedProblems'] }> = ({ problems }) => {
  const [showAll, setShowAll] = useState(false);
  return (
    <section className="mb-6">
      <h2 className="text-2xl font-bold mb-4">Solved Problems ({problems.length})</h2>
      <Card variant="default" className="overflow-hidden">
        {problems.length === 0 ? (
          <p className="p-8 text-center text-text-secondary">No solved problems yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {(showAll ? problems : problems.slice(0, FIRST_SHOWN)).map((problem) => (
              <li key={problem.slug} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                <Link to={`/problems/${problem.slug}`} className="font-medium hover:text-accent">{problem.title}</Link>
                <span className="flex items-center gap-3 text-sm text-text-tertiary">
                  <Badge variant={problem.difficulty.toLowerCase() as 'easy' | 'medium' | 'hard'}>{problem.difficulty}</Badge>
                  {new Date(problem.solvedAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        )}
        {!showAll && problems.length > FIRST_SHOWN && (
          <div className="p-4 text-center border-t border-gray-100">
            <Button size="sm" variant="secondary" onClick={() => setShowAll(true)}>Show all {problems.length}</Button>
          </div>
        )}
      </Card>
    </section>
  );
};
