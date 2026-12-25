import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { useAuthStore } from '@/store';
import { Button, Card, Input } from './ui';

type Profile = Record<'fullName' | 'bio' | 'country' | 'organization', string | null> & { username: string; showDetails: boolean };

interface Props {
  profile: Profile & { hasPassword: boolean };
  onSaved: (changes: Profile) => void;
}

export const AccountSettings: React.FC<Props> = ({ profile, onSaved }) => {
  const [open, setOpen] = useState<'profile' | 'password' | 'delete' | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const card = useRef<HTMLDivElement>(null);
  // The field with the problem can be far above the button that was pressed
  useEffect(() => {
    const field = card.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]');
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: 'center' });
  }, [errors]);
  const [confirmation, setConfirmation] = useState('');
  const navigate = useNavigate();
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ username: '', fullName: '', bio: '', country: '', organization: '', showDetails: false });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });

  const startEditing = () => {
    setErrors({});
    setForm({
      username: profile.username,
      showDetails: profile.showDetails,
      fullName: profile.fullName ?? '',
      bio: profile.bio ?? '',
      country: profile.country ?? '',
      organization: profile.organization ?? '',
    });
    setOpen('profile');
  };

  const close = () => {
    setErrors({});
    setConfirmation('');
    setPasswords({ currentPassword: '', newPassword: '' });
    setOpen(null);
  };

  const save = async (request: () => Promise<unknown>, onDone: () => void, message: string) => {
    setSaving(true);
    setErrors({});
    try {
      await request();
      onDone();
      toast.success(message);
    } catch (error: any) {
      // The API client shows everything that does not belong to one field
      const { field, message: reason } = error.response?.data ?? {};
      if (field) setErrors({ [field]: reason });
    } finally {
      setSaving(false);
    }
  };

  const saveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[A-Za-z0-9_.-]{3,30}$/.test(form.username.trim())) {
      setErrors({ username: 'Use 3 to 30 letters, numbers, dots, dashes or underscores' });
      return;
    }
    save(() => api.updateProfile(form), () => { onSaved({ ...form, username: form.username.trim() }); setOpen(null); }, 'Profile saved');
  };

  const savePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwords.newPassword.length < 8) {
      setErrors({ newPassword: 'Must be at least 8 characters' });
      return;
    }
    save(() => api.changePassword(passwords), close, 'Password changed');
  };

  const deleteAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm('Delete your account for good? This cannot be undone.')) return;
    save(
      () => api.deleteAccount(profile.hasPassword ? { password: confirmation } : { username: confirmation }),
      () => {
        navigate('/', { replace: true });
        // After leaving this page, which would ask to sign in again
        setTimeout(() => useAuthStore.getState().logout());
      },
      'Your account has been deleted'
    );
  };

  if (!open) {
    return (
      <div className="flex flex-wrap gap-3 mb-6">
        <Button size="sm" variant="secondary" onClick={startEditing}>Edit profile</Button>
        <Button size="sm" variant="secondary" onClick={() => setOpen('password')}>Change password</Button>
        {!isAdmin && <Button size="sm" variant="ghost" onClick={() => setOpen('delete')}>Delete account</Button>}
      </div>
    );
  }

  return (
    <Card ref={card} variant="default" className="p-6 mb-6">
      {open === 'profile' ? (
        <form onSubmit={saveProfile} className="space-y-4">
          <h2 className="text-xl font-bold">Edit profile</h2>
          <Input
            label="Username"
            maxLength={30}
            value={form.username}
            error={errors.username}
            helperText="Links to your old public page stop working when you change it"
            onChange={(e) => { setForm({ ...form, username: e.target.value }); setErrors({}); }}
          />
          <Input label="Full name" helperText="Only you can see this" maxLength={100} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          <Input label="About you" maxLength={500} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          <Input label="Country" maxLength={100} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
          <Input label="College or company" maxLength={150} value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} />
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 w-4 h-4 accent-accent"
              checked={form.showDetails}
              onChange={(e) => setForm({ ...form, showDetails: e.target.checked })}
            />
            <span>Show these on my public page<span className="block text-text-secondary">About you, country, and college or company. Otherwise only you can see them.</span></span>
          </label>
          <div className="flex gap-3">
            <Button type="submit" size="sm" loading={saving}>Save</Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(null)}>Cancel</Button>
          </div>
        </form>
      ) : open === 'delete' ? (
        <form onSubmit={deleteAccount} className="space-y-4">
          <h2 className="text-xl font-bold text-error">Delete account</h2>
          <p className="text-sm">
            This deletes your account, submissions, contest results and rating, and your discussions and comments together with the replies to them. It cannot be undone.
          </p>
          <Input
            type={profile.hasPassword ? 'password' : 'text'}
            label={profile.hasPassword ? 'Your password' : `Type your username (${profile.username}) to confirm`}
            autoComplete={profile.hasPassword ? 'current-password' : 'off'}
            required
            error={errors.password ?? errors.username}
            value={confirmation}
            onChange={(e) => { setConfirmation(e.target.value); setErrors({}); }}
          />
          <div className="flex gap-3">
            <Button type="submit" size="sm" variant="danger" loading={saving}>Delete my account</Button>
            <Button type="button" size="sm" variant="secondary" onClick={close}>Keep my account</Button>
          </div>
        </form>
      ) : (
        <form onSubmit={savePassword} className="space-y-4">
          <h2 className="text-xl font-bold">Change password</h2>
          <Input
            type="password"
            label="Current password"
            autoComplete="current-password"
            required
            error={errors.currentPassword}
            value={passwords.currentPassword}
            onChange={(e) => { setPasswords({ ...passwords, currentPassword: e.target.value }); setErrors({}); }}
          />
          <Input
            type="password"
            label="New password"
            autoComplete="new-password"
            helperText="Minimum 8 characters"
            required
            error={errors.newPassword}
            value={passwords.newPassword}
            onChange={(e) => { setPasswords({ ...passwords, newPassword: e.target.value }); setErrors({}); }}
          />
          <p className="text-sm text-text-secondary">
            No password yet, or forgot it? <Link to="/forgot-password" className="text-accent hover:underline">Get a reset link</Link>.
          </p>
          <div className="flex gap-3">
            <Button type="submit" size="sm" loading={saving}>Change password</Button>
            <Button type="button" size="sm" variant="secondary" onClick={close}>Cancel</Button>
          </div>
        </form>
      )}
    </Card>
  );
};
