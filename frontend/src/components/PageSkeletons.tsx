import React from 'react';
import { useLocation } from 'react-router-dom';
import clsx from 'clsx';
import Navbar from './Navbar';
import { Skeleton } from './ui';

const DARK = 'bg-[#2B303B]';

/** Tells screen readers that the shapes inside stand for content on its way. */
export const Loading: React.FC<{ className?: string; children: React.ReactNode }> = ({ className, children }) => (
  <div role="status" aria-busy="true" className={className}>
    <span className="sr-only">Loading</span>
    {children}
  </div>
);

const times = (count: number) => Array.from({ length: count }, (_, i) => i);

/** A heading and a list, which is what most pages look like. */
export const PageSkeleton: React.FC = () => (
  <Loading className="flex-1 container-custom w-full py-8">
    <Skeleton className="h-10 w-56 mb-4" />
    <Skeleton className="h-5 w-full max-w-md mb-8" />
    <div className="space-y-3">{times(6).map((i) => <Skeleton key={i} variant="rectangular" className="h-20 w-full" />)}</div>
  </Loading>
);

/** Lines of text. */
export const TextSkeleton: React.FC<{ lines?: number; dark?: boolean }> = ({ lines = 5, dark }) => (
  <Loading className="space-y-3 py-4">
    {times(lines).map((i) => (
      <Skeleton key={i} className={clsx('h-4', dark && DARK, ['w-full', 'w-11/12', 'w-4/5', 'w-full', 'w-2/3'][i % 5])} />
    ))}
  </Loading>
);

/** Rows in a panel or menu. */
export const RowsSkeleton: React.FC<{ rows?: number; dark?: boolean }> = ({ rows = 4, dark }) => (
  <Loading className="space-y-3 py-2">
    {times(rows).map((i) => <Skeleton key={i} variant="rectangular" className={clsx('h-14 w-full', dark && DARK)} />)}
  </Loading>
);

export const CardsSkeleton: React.FC<{ cards?: number; className: string; height?: string }> = ({ cards = 3, className, height = 'h-44' }) => (
  <Loading className={clsx('grid gap-6', className)}>
    {times(cards).map((i) => <Skeleton key={i} variant="rectangular" className={clsx('w-full', height)} />)}
  </Loading>
);

/** The problem on the left and the editor on the right. */
export const WorkspaceSkeleton: React.FC = () => (
  <Loading className="h-[calc(100vh-4rem)] flex flex-col bg-[#0F1115] overflow-hidden">
    <div className="h-11 flex items-center gap-3 px-4 bg-[#15181E] border-b border-[#2B303B] flex-shrink-0">
      <Skeleton className={clsx(DARK, 'h-4 w-4')} />
      <Skeleton className={clsx(DARK, 'h-4 w-40')} />
    </div>
    <div className="flex-1 flex flex-col lg:flex-row min-h-0">
      <div className="lg:w-[42%] bg-[#15181E] p-5 lg:border-r border-[#2B303B]">
        <div className="flex gap-4 mb-6">{times(4).map((i) => <Skeleton key={i} className={clsx(DARK, 'h-4 w-20')} />)}</div>
        <Skeleton className={clsx(DARK, 'h-7 w-1/2 mb-6')} />
        <div className="space-y-3 mb-8">
          {['w-full', 'w-11/12', 'w-full', 'w-3/4'].map((width, i) => <Skeleton key={i} className={clsx(DARK, 'h-4', width)} />)}
        </div>
        <Skeleton variant="rectangular" className={clsx(DARK, 'h-24 w-full')} />
      </div>
      <div className="hidden lg:block flex-1 p-5">
        <div className="flex justify-between mb-6">
          <Skeleton variant="rectangular" className={clsx(DARK, 'h-8 w-28')} />
          <Skeleton variant="rectangular" className={clsx(DARK, 'h-8 w-44')} />
        </div>
        <div className="space-y-3">
          {['w-1/4', 'w-1/2', 'w-2/5', 'w-1/3', 'w-1/6'].map((width) => <Skeleton key={width} className={clsx(DARK, 'h-4', width)} />)}
        </div>
      </div>
    </div>
  </Loading>
);

const FORM_PAGE = /^\/(login|register|forgot-password|reset-password|verify-email|opt-out|auth|admin)(\/|$)/;
const CODING_PAGE = /^\/problems\/|^\/contests\/[^/]+\/problem\//;

/** Shown while a page's code downloads. The navigation stays in place, so the page does not jump. */
export const RouteSkeleton: React.FC = () => {
  const { pathname } = useLocation();
  if (FORM_PAGE.test(pathname)) {
    return (
      <Loading className="min-h-screen flex items-center justify-center p-4">
        <Skeleton variant="rectangular" className="h-96 w-full max-w-md" />
      </Loading>
    );
  }
  return (
    <>
      <Navbar />
      {CODING_PAGE.test(pathname) ? <WorkspaceSkeleton /> : <PageSkeleton />}
    </>
  );
};
