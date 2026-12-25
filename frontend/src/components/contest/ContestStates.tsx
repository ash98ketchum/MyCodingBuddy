// frontend/src/components/contest/ContestStates.tsx
import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, LogIn, LucideIcon } from 'lucide-react';
import { Badge, Button, Skeleton } from '@/components/ui';
import { ContestStatus } from '@/services/contestApi';

const STATUS_STYLES: Record<ContestStatus, { label: string; className: string }> = {
  ACTIVE: { label: 'Live', className: 'bg-green-100 text-green-700' },
  UPCOMING: { label: 'Upcoming', className: 'bg-blue-100 text-blue-700' },
  ENDED: { label: 'Ended', className: 'bg-gray-100 text-gray-600' },
  CANCELLED: { label: 'Cancelled', className: 'bg-red-100 text-red-700' },
};

export const ContestStatusBadge: React.FC<{ status: ContestStatus }> = ({ status }) => (
  <Badge className={STATUS_STYLES[status].className}>
    {status === 'ACTIVE' && <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />}
    {STATUS_STYLES[status].label}
  </Badge>
);

export const EmptyState: React.FC<{ icon: LucideIcon; title: string; children?: React.ReactNode }> = ({
  icon: Icon,
  title,
  children,
}) => (
  <div className="card p-8 sm:p-12 text-center">
    <Icon className="mx-auto mb-4 text-gray-400" size={48} />
    <h3 className="text-xl font-semibold mb-2">{title}</h3>
    <div className="text-gray-600">{children}</div>
  </div>
);

export const ErrorState: React.FC<{ title: string; onRetry?: () => void }> = ({ title, onRetry }) => (
  <EmptyState icon={AlertTriangle} title={title}>
    {onRetry ? (
      <Button size="sm" variant="outline" className="mt-2" onClick={onRetry}>
        Try again
      </Button>
    ) : (
      <Link to="/contests" className="text-accent-700 hover:underline">
        Back to contests
      </Link>
    )}
  </EmptyState>
);

export const SignInPrompt: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-accent/5">
    <p className="text-gray-700">{children}</p>
    <div className="flex gap-2 flex-shrink-0">
      <Link to="/login" className="btn btn-primary btn-sm">
        <LogIn size={16} />
        Sign in
      </Link>
      <Link to="/register" className="btn btn-outline btn-sm">
        Create account
      </Link>
    </div>
  </div>
);

export const ListSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="space-y-3" aria-busy="true" aria-label="Loading">
    {[...Array(rows)].map((_, i) => (
      <Skeleton key={i} variant="rectangular" height="6rem" className="w-full" />
    ))}
  </div>
);
