// frontend/src/pages/ResetPasswordPage.tsx
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '@/services/api';
import toast from 'react-hot-toast';
import { Code2, Lock } from 'lucide-react';
import { Button, Input } from '../components/ui';

const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'));
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirmation?: string }>({});
  const [loading, setLoading] = useState(false);
  const [linkInvalid, setLinkInvalid] = useState(!token);
  const [checking, setChecking] = useState(!!token);

  useEffect(() => {
    // Keep the token out of the browser history
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);

  useEffect(() => {
    if (!token) return;
    api.post('/auth/reset-password/check', { token }, { silent: true })
      .catch((error) => { if (error.response?.status === 400) setLinkInvalid(true); }) // submitting checks it again
      .finally(() => setChecking(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password.length < 8) {
      setErrors({ password: 'Password must be at least 8 characters' });
      return;
    }
    if (password !== confirmation) {
      setErrors({ confirmation: 'Passwords do not match' });
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      toast.success('Password updated. You can now sign in.');
      navigate('/login', { replace: true });
    } catch (error: any) {
      if (error.response?.status === 400) {
        setLinkInvalid(true);
      } else {
        setErrors({ password: 'We could not update your password. Please try again.' });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-white to-accent/10 p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center justify-center gap-2 group">
            <Code2 className="text-accent group-hover:scale-110 transition-transform" size={40} />
            <span className="text-3xl font-bold gradient-text">CodingBuddy</span>
          </Link>
        </div>

        {checking ? (
          <p className="card p-8 text-center text-text-secondary" role="status">Checking your link...</p>
        ) : linkInvalid ? (
          <div className="card p-8 text-center" role="alert">
            <h1 className="text-2xl font-bold text-text-primary mb-2">This link no longer works</h1>
            <p className="text-text-secondary mb-6">
              Password reset links work once and expire after 30 minutes.
            </p>
            <Link to="/forgot-password" className="btn btn-primary">
              Request a new link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="card p-8 space-y-6">
            <h1 className="text-2xl font-bold text-text-primary">Choose a new password</h1>

            <Input
              type="password"
              label="New Password"
              aria-label="New Password"
              autoComplete="new-password"
              leftIcon={<Lock size={18} />}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              helperText="Minimum 8 characters"
            />

            <Input
              type="password"
              label="Confirm New Password"
              aria-label="Confirm New Password"
              autoComplete="new-password"
              leftIcon={<Lock size={18} />}
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              error={errors.confirmation}
            />

            <Button type="submit" size="lg" className="w-full" loading={loading}>
              {!loading && 'Update password'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPasswordPage;
