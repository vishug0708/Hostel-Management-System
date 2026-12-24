// Backend origin only. Credentials belong on the Express server.
export const API_ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '')
