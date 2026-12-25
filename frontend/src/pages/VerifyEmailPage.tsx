// frontend/src/pages/VerifyEmailPage.tsx
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Code2 } from 'lucide-react';
import api from '@/services/api';
import { returnTo } from '@/services/returnTo';
import { useAuthStore } from '@/store';
import { useSignedIn } from '@/components/contest/contestUtils';

const VerifyEmailPage: React.FC = () => {
  const signedIn = useSignedIn();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'));
  const [done, setDone] = useState(false);
  const [error, setError] = useState(token ? '' : 'This link is not complete. Open it again from the email.');

  useEffect(() => {
    // Keep the token out of the browser history
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);

  useEffect(() => {
    if (!token) return;
    if (!signedIn) {
      returnTo(`/verify-email#token=${token}`);
      return;
    }
    let cancelled = false;
    api.verifyEmail(token)
      .then(() => {
        const { user, token: session, setAuth } = useAuthStore.getState();
        if (user && session) setAuth({ ...user, needsEmailVerification: false }, session);
        if (!cancelled) setDone(true);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message ?? 'Could not reach the server. Open the link from the email again in a moment.');
      });
    return () => { cancelled = true; };
  }, [token, signedIn]);

  const [title, text, action] = done
    ? ['Email address confirmed', 'Thank you. You are all set.', <Link key="go" to="/problems" className="btn btn-primary">Start solving</Link>]
    : token && !signedIn
      ? ['Sign in to finish', 'Sign in to the account you created with this email address, and we will confirm it.', <Link key="login" to="/login" className="btn btn-primary">Sign in</Link>]
      : error
        ? ['We could not confirm your email', error, <Link key="home" to="/problems" className="btn btn-primary">Continue to CodingBuddy</Link>]
        : ['Confirming your email address...', '', null];

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-white to-accent/10 p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center justify-center gap-2">
            <Code2 className="text-accent" size={40} />
            <span className="text-3xl font-bold gradient-text">CodingBuddy</span>
          </Link>
        </div>
        <div className="card p-8 text-center" role="status">
          <h1 className="text-2xl font-bold text-text-primary mb-2">{title}</h1>
          {text && <p className="text-text-secondary mb-6">{text}</p>}
          {action}
        </div>
      </div>
    </div>
  );
};

export default VerifyEmailPage;
