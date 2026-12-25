import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { useAuthStore } from '@/store';

/** Loads the signed-in user again, for example after they confirmed their email in another tab. */
export const refreshUser = async () => {
  const { token } = useAuthStore.getState();
  try {
    const { data } = await api.getProfile();
    if (token && useAuthStore.getState().token === token) useAuthStore.getState().setAuth(data, token);
  } catch {
    // the next check tries again
  }
};

export const useResendVerification = () => {
  const [sending, setSending] = useState(false);

  const resend = async () => {
    setSending(true);
    try {
      const { alreadyVerified } = await api.resendVerificationEmail();
      if (alreadyVerified) await refreshUser();
      else toast.success(`We sent a new link to ${useAuthStore.getState().user?.email}`);
    } catch (error: any) {
      toast.error(error.response?.data?.message ?? 'Could not reach the server. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return { resend, sending };
};
