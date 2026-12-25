import React from 'react';
import { Mail } from 'lucide-react';
import { useResendVerification } from '@/services/emailVerification';
import { useAuthStore } from '@/store';

/** Takes the place of a form that needs a confirmed email address. */
export const ConfirmEmailPrompt: React.FC<{ action: string }> = ({ action }) => {
  const email = useAuthStore((state) => state.user?.email);
  const { resend, sending } = useResendVerification();

  return (
    <div className="card p-4 flex flex-wrap items-center gap-3 text-sm" role="note">
      <Mail size={18} className="flex-shrink-0 text-accent-700" />
      <p className="flex-1 min-w-[12rem] [overflow-wrap:anywhere]">
        Confirm your email address to {action}. We sent a link to <strong>{email}</strong>.
      </p>
      <button type="button" onClick={resend} disabled={sending} className="btn btn-outline btn-sm">
        {sending ? 'Sending...' : 'Send a new link'}
      </button>
    </div>
  );
};
