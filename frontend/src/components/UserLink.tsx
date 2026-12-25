import React from 'react';
import { Link } from 'react-router-dom';

/** A username that opens the person's public profile. */
export const UserLink: React.FC<{ username: string; className?: string }> = ({ username, className = '' }) => (
  <Link to={`/users/${encodeURIComponent(username)}`} className={`hover:text-accent hover:underline ${className}`}>
    {username}
  </Link>
);
