import { ContestSummary } from './contestApi';

const stamp = (iso: string | number) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');
const escapeText = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** Downloads a calendar file, which Google, Apple and Outlook calendars all open. */
export const downloadCalendarEntry = (contest: Pick<ContestSummary, 'id' | 'title' | 'slug' | 'startTime' | 'endTime'>) => {
  const url = `${window.location.origin}/contests/${contest.slug}`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CodingBuddy//Contests//EN',
    'BEGIN:VEVENT',
    `UID:${contest.id}@codingbuddy`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(contest.startTime)}`,
    `DTEND:${stamp(contest.endTime)}`,
    `SUMMARY:${escapeText(contest.title)}`,
    `URL:${url}`,
    `DESCRIPTION:${escapeText(url)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT15M',
    `DESCRIPTION:${escapeText(contest.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' }));
  link.download = `${contest.slug}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
