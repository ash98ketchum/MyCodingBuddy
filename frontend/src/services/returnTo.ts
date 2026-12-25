import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const KEY = 'return_to';
const AUTH_PAGES = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/auth/', '/admin', '/opt-out/'];

/** Remembers the last page, so signing in (also through Google or GitHub) can return to it. */
export const RememberLocation = () => {
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (!AUTH_PAGES.some((page) => pathname.startsWith(page))) sessionStorage.setItem(KEY, pathname + search);
  }, [pathname, search]);
  return null;
};

export const returnTo = (path: string) => sessionStorage.setItem(KEY, path);
export const forgetLocation = () => sessionStorage.removeItem(KEY);
export const getReturnPath = () => sessionStorage.getItem(KEY) ?? '/';
