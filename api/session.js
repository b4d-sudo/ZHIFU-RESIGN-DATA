import { hasValidSession } from '../server/auth.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  try {
    return res.status(200).json({ authenticated: hasValidSession(req) });
  } catch (error) {
    console.error('Staff session configuration error:', error);
    return res.status(500).json({ error: error.message });
  }
}
