import { createHash } from 'node:crypto';
import { createSessionToken, setSessionCookie, verifyStaffPassword } from '../server/auth.js';
import { ensureLoginAttemptsTable, getDatabase } from '../server/neon.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
  } catch {
    return res.status(400).json({ error: 'Invalid request body.' });
  }

  try {
    const sql = getDatabase();
    await ensureLoginAttemptsTable(sql);
    const clientAddress = String(
      req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown'
    )
      .split(',')[0]
      .trim();
    const clientKey = createHash('sha256').update(clientAddress).digest('hex');
    const [existingAttempt] = await sql`
      SELECT failed_attempts,
        window_started_at > NOW() - INTERVAL '15 minutes' AS window_active
      FROM staff_login_attempts
      WHERE client_key = ${clientKey}
    `;
    if (
      existingAttempt &&
      existingAttempt.window_active &&
      Number(existingAttempt.failed_attempts) >= 10
    ) {
      res.setHeader('Retry-After', '900');
      return res.status(429).json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' });
    }

    if (!verifyStaffPassword(body.password)) {
      const [attempt] = await sql`
        INSERT INTO staff_login_attempts (client_key, failed_attempts, window_started_at)
        VALUES (${clientKey}, 1, NOW())
        ON CONFLICT (client_key) DO UPDATE SET
          failed_attempts = CASE
            WHEN staff_login_attempts.window_started_at < NOW() - INTERVAL '15 minutes' THEN 1
            ELSE staff_login_attempts.failed_attempts + 1
          END,
          window_started_at = CASE
            WHEN staff_login_attempts.window_started_at < NOW() - INTERVAL '15 minutes' THEN NOW()
            ELSE staff_login_attempts.window_started_at
          END
        RETURNING failed_attempts
      `;
      if (Number(attempt.failed_attempts) > 10) {
        res.setHeader('Retry-After', '900');
        return res.status(429).json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' });
      }
      return res.status(401).json({ error: 'Incorrect staff password.' });
    }
    await sql`DELETE FROM staff_login_attempts WHERE client_key = ${clientKey}`;
    setSessionCookie(res, createSessionToken());
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Staff login configuration error:', error);
    return res.status(500).json({ error: error.message });
  }
}
