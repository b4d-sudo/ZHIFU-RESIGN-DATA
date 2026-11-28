import { neon } from '@neondatabase/serverless';

export function getDatabase() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured.');
  }
  return neon(process.env.DATABASE_URL);
}

export async function ensureRecordsTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS resigned_employee_absences (
      id UUID PRIMARY KEY,
      employee_id VARCHAR(32) NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      department VARCHAR(100) NOT NULL,
      resignation_date DATE NOT NULL,
      last_working_day DATE NOT NULL,
      absence_type VARCHAR(60) NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      total_days NUMERIC(5, 1) NOT NULL CHECK (total_days > 0),
      settlement_status VARCHAR(40) NOT NULL DEFAULT 'Verified' CHECK (
        settlement_status = 'Verified'
      ),
      document_images JSONB NOT NULL DEFAULT '[]'::jsonb,
      hr_notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_resigned_absences_emp_id
    ON resigned_employee_absences (employee_id)
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_resigned_absences_images
    ON resigned_employee_absences USING GIN (document_images)
  `;
}

export async function ensureLoginAttemptsTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS staff_login_attempts (
      client_key TEXT PRIMARY KEY,
      failed_attempts INTEGER NOT NULL,
      window_started_at TIMESTAMPTZ NOT NULL
    )
  `;
}

export function mapDatabaseRecord(row) {
  return {
    id: row.id,
    employeeId: row.employee_id,
    fullName: row.full_name,
    department: row.department,
    resignationDate: row.resignation_date,
    lastWorkingDay: row.last_working_day,
    absenceType: row.absence_type,
    startDate: row.start_date,
    endDate: row.end_date,
    totalDays: Number(row.total_days),
    settlementStatus: row.settlement_status,
    images: row.document_images || [],
    hrNotes: row.hr_notes || '',
    updatedAt: row.updated_at
  };
}

export async function listRecords(sql) {
  const rows = await sql`
    SELECT id, employee_id, full_name, department, resignation_date,
      last_working_day, absence_type, start_date, end_date, total_days,
      settlement_status, document_images, hr_notes, updated_at
    FROM resigned_employee_absences
    ORDER BY resignation_date DESC, created_at DESC
  `;
  return rows.map(mapDatabaseRecord);
}

export async function saveRecords(sql, records, insertOnly = false) {
  const rows = records.map((record) => ({
    id: record.id,
    employee_id: record.employeeId,
    full_name: record.fullName,
    department: record.department || 'Human Resources',
    resignation_date: record.resignationDate,
    last_working_day: record.lastWorkingDay || record.resignationDate,
    absence_type: record.absenceType,
    start_date: record.startDate || record.resignationDate,
    end_date: record.endDate || record.resignationDate,
    total_days: Math.max(1, Number(record.totalDays) || 1),
    settlement_status: 'Verified',
    document_images: JSON.stringify(Array.isArray(record.images) ? record.images : []),
    hr_notes: record.hrNotes || '',
    updated_at: record.updatedAt || new Date().toISOString()
  }));
  const conflictAction = insertOnly
    ? 'DO NOTHING'
    : `DO UPDATE SET
        employee_id = EXCLUDED.employee_id,
        full_name = EXCLUDED.full_name,
        department = EXCLUDED.department,
        resignation_date = EXCLUDED.resignation_date,
        last_working_day = EXCLUDED.last_working_day,
        absence_type = EXCLUDED.absence_type,
        start_date = EXCLUDED.start_date,
        end_date = EXCLUDED.end_date,
        total_days = EXCLUDED.total_days,
        settlement_status = EXCLUDED.settlement_status,
        document_images = EXCLUDED.document_images,
        hr_notes = EXCLUDED.hr_notes,
        updated_at = EXCLUDED.updated_at`;
  await sql.query(
    `INSERT INTO resigned_employee_absences (
      id, employee_id, full_name, department, resignation_date, last_working_day,
      absence_type, start_date, end_date, total_days, settlement_status,
      document_images, hr_notes, updated_at
    )
    SELECT id::uuid, employee_id, full_name, department, resignation_date::date,
      last_working_day::date, absence_type, start_date::date, end_date::date,
      total_days::numeric, settlement_status, document_images::jsonb, hr_notes,
      updated_at::timestamptz
    FROM jsonb_to_recordset($1::jsonb) AS item(
      id text, employee_id text, full_name text, department text,
      resignation_date text, last_working_day text, absence_type text,
      start_date text, end_date text, total_days text, settlement_status text,
      document_images text, hr_notes text, updated_at text
    )
    ON CONFLICT (id) ${conflictAction}`,
    [JSON.stringify(rows)]
  );
}
