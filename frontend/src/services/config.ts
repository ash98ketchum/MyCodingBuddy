const DEFAULT_API_URL = import.meta.env.DEV ? 'http://localhost:5000/api' : '/api';

export const API_URL: string = (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

export const SOCKET_URL = API_URL.replace(/\/api$/, '');
