import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Mail, X } from 'lucide-react';
import { refreshUser, useResendVerification } from '@/services/emailVerification';
import { useAuthStore } from '@/store';
import { usePolling } from '@/components/contest/contestUtils';

const REFRESH_MS = 5 * 60_000;
const DISMISSED_KEY = 'verify_email_dismissed';

// The coding pages fill the whole screen, so the reminder would push the editor out of view
const CODING_PAGE = /^\/problems\/|^\/contests\/[^/]+\/problem\//;

/** Asks the signed-in user to confirm their email address. */
export const VerifyEmailBanner: React.FC = () => {
  const { user } = useAuthStore();
  const { pathname } = useLocation();
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISSED_KEY) === user?.id);

  const { resend, sending } = useResendVerification();

  // The link usually opens in another tab, so check again on returning to this one
  usePolling(refreshUser, REFRESH_MS);

  if (!user || dismissed || CODING_PAGE.test(pathname)) return null;

  const dismiss = () => {
    sessionStorage.setItem(DISMISSED_KEY, user.id);
    setDismissed(true);
  };

  return (
    <div className="bg-accent/10 border-b border-accent/30" role="region" aria-label="Confirm your email address">
      <div className="container-custom flex items-center gap-3 py-2 text-sm">
        <Mail size={18} className="flex-shrink-0 text-accent-700" />
        <p className="flex-1 min-w-0 [overflow-wrap:anywhere]">
          Confirm your email address, <strong>{user.email}</strong>, to post in Discuss and join contests. Open the link in
          your inbox, or{' '}
          <button onClick={resend} disabled={sending} className="font-semibold underline disabled:opacity-50">
            {sending ? 'sending...' : 'send a new link'}
          </button>
          .
        </p>
        <button onClick={dismiss} aria-label="Hide for now" className="p-1 text-gray-500 hover:text-gray-800">
          <X size={16} />
        </button>
      </div>
    </div>
  );
};
