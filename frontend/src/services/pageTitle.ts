import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const SITE = 'CodingBuddy';

const TITLES: Record<string, string> = {
  '/problems': 'Problems',
  '/leaderboard': 'Leaderboard',
  '/contests': 'Contests',
  '/discuss': 'Discuss',
  '/profile': 'Your profile',
  '/login': 'Sign in',
  '/register': 'Sign up',
  '/forgot-password': 'Forgot password',
  '/reset-password': 'Choose a new password',
  '/verify-email': 'Confirm your email',
  '/about': 'About',
  '/terms': 'Terms of Service',
  '/privacy': 'Privacy Policy',
  '/code-of-conduct': 'Code of Conduct',
  '/license': 'License',
  '/help': 'Help Center',
  '/contact': 'Contact',
  '/report': 'Report a bug',
  '/feature-request': 'Request a feature',
  '/support-us': 'Support us',
  '/docs': 'Docs',
};

/** Names the tab after the page. Pages about one thing refine it with usePageTitle once they have loaded. */
export const PageTitle = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const path = pathname.replace(/\/+$/, '');
    const title = path.startsWith('/admin') ? 'Admin' : TITLES[path] ?? TITLES[`/${path.split('/')[1]}`];
    document.title = title ? `${title} - ${SITE}` : `${SITE} - Competitive Programming Platform`;
  }, [pathname]);

  return null;
};

export const usePageTitle = (title?: string) => {
  useEffect(() => {
    if (title) document.title = `${title} - ${SITE}`;
  }, [title]);
};
