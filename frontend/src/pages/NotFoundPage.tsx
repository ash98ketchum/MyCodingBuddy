import { Link } from 'react-router-dom';

const NotFoundPage = () => (
  <div className="flex-1 bg-background py-24 text-center px-4">
    <p className="text-6xl font-bold text-accent mb-4">404</p>
    <h1 className="text-2xl font-bold mb-2">Page not found</h1>
    <p className="text-text-secondary mb-8">The page you are looking for does not exist or has moved.</p>
    <div className="flex justify-center gap-4">
      <Link to="/" className="btn btn-primary">Go home</Link>
      <Link to="/problems" className="btn btn-outline">Browse problems</Link>
    </div>
  </div>
);

export default NotFoundPage;
