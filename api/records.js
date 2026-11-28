import { hasValidSession } from '../server/auth.js';
import { ensureRecordsTable, getDatabase, listRecords, saveRecords } from '../server/neon.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateRecords(records) {
  if (!Array.isArray(records) || records.length === 0 || records.length > 100) {
    return 'Submit between 1 and 100 employee records per request.';
  }
  for (const record of records) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      return 'Each employee record must be an object.';
    }
    if (!UUID_PATTERN.test(String(record.id || ''))) {
      return 'An employee record has an invalid ID.';
    }
    if (!String(record.employeeId || '').trim() || !String(record.fullName || '').trim()) {
      return 'Employee ID and full name are required.';
    }
    if (!record.resignationDate || !record.absenceType) {
      return 'Resignation date and record type are required.';
    }
    if (!Array.isArray(record.images || [])) {
      return 'Employee images must be provided as a list.';
    }
  }
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    if (!hasValidSession(req)) {
      return res.status(401).json({ error: 'Please sign in to access shared employee records.' });
    }
    const sql = getDatabase();
    await ensureRecordsTable(sql);

    if (req.method === 'GET') {
      return res.status(200).json({ records: await listRecords(sql) });
    }

    if (req.method === 'POST') {
      let body;
      try {
        body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      } catch {
        return res.status(400).json({ error: 'Invalid request body.' });
      }
      const validationError = validateRecords(body.records);
      if (validationError) return res.status(400).json({ error: validationError });
      await saveRecords(sql, body.records, body.insertOnly === true);
      return res.status(200).json({ records: await listRecords(sql) });
    }

    if (req.query.all === 'true') {
      await sql`DELETE FROM resigned_employee_absences`;
    } else {
      const id = String(req.query.id || '');
      if (!UUID_PATTERN.test(id)) {
        return res.status(400).json({ error: 'A valid employee record ID is required.' });
      }
      await sql`DELETE FROM resigned_employee_absences WHERE id = ${id}::uuid`;
    }
    return res.status(200).json({ records: await listRecords(sql) });
  } catch (error) {
    console.error('Shared employee records API failed:', error);
    return res.status(500).json({ error: error.message || 'Shared database request failed.' });
  }
}
