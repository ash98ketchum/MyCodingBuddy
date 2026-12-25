// frontend/src/pages/ForgotPasswordPage.tsx
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '@/services/api';
import { Code2, Mail } from 'lucide-react';
import { Button, Input } from '../components/ui';

const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!/\S+@\S+\.\S+/.test(email)) {
      setError('Enter a valid email address');
      return;
    }

    setError('');
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: email.trim() });
      setSent(true);
    } catch {
      setError('We could not send the request. Please try again in a moment.');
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

        {sent ? (
          <div className="card p-8 text-center" role="status">
            <h1 className="text-2xl font-bold text-text-primary mb-2">Check your email</h1>
            <p className="text-text-secondary mb-6">
              If an account exists for {email.trim()}, we sent it a link to choose a new password. The link expires in 30 minutes.
            </p>
            <Link to="/login" className="text-accent hover:text-accent-600 font-medium">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="card p-8 space-y-6" noValidate>
            <div>
              <h1 className="text-2xl font-bold text-text-primary mb-2">Forgot your password?</h1>
              <p className="text-sm text-text-secondary">
                Enter your email address and we'll send you a link to choose a new one.
              </p>
            </div>

            <Input
              type="email"
              label="Email Address"
              aria-label="Email Address"
              autoComplete="email"
              placeholder="you@example.com"
              leftIcon={<Mail size={18} />}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={error}
            />

            <Button type="submit" size="lg" className="w-full" loading={loading}>
              {!loading && 'Send reset link'}
            </Button>

            <p className="text-center text-sm">
              <Link to="/login" className="text-accent hover:text-accent-600 font-medium">
                Back to sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
