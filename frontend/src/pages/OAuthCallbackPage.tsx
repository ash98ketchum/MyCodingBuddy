// frontend/src/pages/OAuthCallbackPage.tsx
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { useAuthStore } from '../store';
import api from '../services/api';
import { getReturnPath } from '../services/returnTo';

const DEFAULT_ERROR = 'We could not complete the sign in. Please try again.';

const ERROR_MESSAGES: Record<string, string> = {
  not_configured: 'This sign-in option is not available right now. Please use your email and password.',
  invalid_state: 'This sign-in attempt expired or was started in another browser. Please try again.',
  denied: 'The sign in was cancelled.',
  no_email: 'Your account there has no email address we can use. Add one, or sign up with an email and password.',
  email_not_verified: 'Your email address there is not verified. Verify it first, or sign up with an email and password.',
  already_linked: 'Another account from this provider is already connected to your email address.',
};

const OAuthCallbackPage = () => {
  const navigate = useNavigate();
  const { setAuth, logout } = useAuthStore();
  const [params] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    // Keep the token out of the browser history
    window.history.replaceState(window.history.state, '', window.location.pathname);

    // Set by the login page, so a link from elsewhere can't sign someone in to another account
    const startedHere = sessionStorage.getItem('oauth_started');
    sessionStorage.removeItem('oauth_started');

    const errorCode = params.get('error');
    const token = params.get('token');

    if (errorCode || !token || !startedHere) {
      setError(ERROR_MESSAGES[errorCode ?? (startedHere ? '' : 'invalid_state')] ?? DEFAULT_ERROR);
      return;
    }

    const finishLogin = async () => {
      try {
        logout();
        const response = await api.get('/auth/profile', {
          headers: { Authorization: `Bearer ${token}` },
        });
        setAuth(response.data, token);
        toast.success('Successfully logged in!');
        navigate(getReturnPath(), { replace: true });
      } catch {
        setError(DEFAULT_ERROR);
      }
    };

    finishLogin();
  }, [params, navigate, setAuth, logout]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="card p-8 max-w-md text-center" role="alert">
          <h1 className="text-2xl font-bold text-text-primary mb-2">Sign in failed</h1>
          <p className="text-text-secondary mb-6">{error}</p>
          <Link to="/login" className="btn btn-primary">
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin"></div>
        <p className="text-text-secondary">Completing sign in...</p>
      </div>
    </div>
  );
};

export default OAuthCallbackPage;
