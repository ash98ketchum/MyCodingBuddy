import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Search } from 'lucide-react';
import { Button, Input } from '@/components/ui';

const PLACES = [
  { to: '/contests', label: 'Contests' },
  { to: '/leaderboard', label: 'Leaderboard' },
  { to: '/discuss', label: 'Discuss' },
  { to: '/help', label: 'Help Center' },
];

const NotFoundPage: React.FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(query.trim() ? `/problems?q=${encodeURIComponent(query.trim())}` : '/problems');
  };

  return (
    <div className="flex-1 bg-background py-16 px-4">
      <Helmet>
        <title>Page not found - CodingBuddy</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="max-w-xl mx-auto text-center">
        <p className="text-7xl sm:text-8xl font-extrabold gradient-text mb-4">404</p>
        <h1 className="text-3xl font-bold mb-3">Page not found</h1>
        <p className="text-text-secondary mb-8">This page does not exist or has moved. The rest of the site is fine.</p>

        {/* The address, shown the way the judge shows a failed test */}
        <dl className="text-left font-mono text-sm rounded-xl bg-[#0F1115] text-gray-200 p-5 mb-8 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 shadow-lg">
          <dt className="text-gray-400">Verdict</dt>
          <dd className="text-rose-400 font-semibold">Wrong Address</dd>
          <dt className="text-gray-400">Input</dt>
          <dd className="[overflow-wrap:anywhere]">{pathname}</dd>
          <dt className="text-gray-400">Expected</dt>
          <dd>a page</dd>
          <dt className="text-gray-400">Output</dt>
          <dd>404</dd>
        </dl>

        <form onSubmit={search} className="flex flex-col sm:flex-row gap-3 mb-8" role="search">
          <div className="flex-1 text-left">
            <Input
              type="text"
              placeholder="Search problems..."
              aria-label="Search problems"
              leftIcon={<Search size={18} />}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Button type="submit">Search</Button>
        </form>

        <div className="flex flex-wrap justify-center gap-3 mb-6">
          <Link to="/" className="btn btn-primary btn-sm">Go home</Link>
          <Link to="/problems" className="btn btn-outline btn-sm">Browse problems</Link>
        </div>
        <nav aria-label="Other pages" className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
          {PLACES.map(({ to, label }) => <Link key={to} to={to} className="text-accent-700 hover:underline">{label}</Link>)}
        </nav>
      </div>
    </div>
  );
};

export default NotFoundPage;
