export const frontendUrl = (path: string) =>
  `${(process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '')}${path}`;
