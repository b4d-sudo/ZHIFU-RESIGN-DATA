import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Users,
  CalendarOff,
  CheckCircle2,
  Upload,
  FileSpreadsheet,
  Search,
  Download,
  Plus,
  Trash2,
  X,
  Database,
  ShieldCheck,
  Building2,
  FileText,
  ArrowUpDown,
  ChevronRight,
  Check,
  Copy,
  RefreshCw,
  Eye,
  Edit3,
  Image as ImageIcon,
  UserPlus,
  ZoomIn,
  ChevronLeft,
  LogOut,
  LockKeyhole
} from 'lucide-react';

// ============================================================================
// NEON POSTGRESQL DATABASE CONFIGURATION & REFERENCE CONSTANTS
// ============================================================================
const DATABASE_MODE = 'Shared Neon PostgreSQL';
const LOCAL_RECORDS_KEY = 'resigned_employee_absences_v2';
const MAX_RECORDS_REQUEST_BYTES = 3 * 1024 * 1024;
const MAX_IMAGES_PER_RECORD_BYTES = 2 * 1024 * 1024;

async function requestApi(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options
  });
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  if (!response.ok) {
    const error = new Error(payload.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function saveRecordsToApi(records, insertOnly = false) {
  const batches = [];
  let batch = [];
  for (const record of records) {
    const candidate = [...batch, record];
    const requestBody = JSON.stringify({ records: candidate, insertOnly });
    if (new Blob([requestBody]).size > MAX_RECORDS_REQUEST_BYTES) {
      if (batch.length === 0) {
        throw new Error('An employee record has too many or too-large images to upload.');
      }
      batches.push(batch);
      batch = [record];
      if (
        new Blob([JSON.stringify({ records: batch, insertOnly })]).size >
        MAX_RECORDS_REQUEST_BYTES
      ) {
        throw new Error('An employee record has too many or too-large images to upload.');
      }
    } else {
      batch = candidate;
    }
    if (batch.length >= 100) {
      batches.push(batch);
      batch = [];
    }
  }
  if (batch.length > 0) batches.push(batch);

  let result = { records: [] };
  for (const recordsBatch of batches) {
    result = await requestApi('/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: recordsBatch, insertOnly })
    });
  }
  return result.records;
}

async function loadSharedRecords() {
  const response = await requestApi('/api/records');
  let records = response.records;
  const legacyRecordsJson = localStorage.getItem(LOCAL_RECORDS_KEY);
  if (legacyRecordsJson) {
    const legacyRecords = JSON.parse(legacyRecordsJson);
    if (!Array.isArray(legacyRecords)) {
      throw new Error('The saved browser records are invalid and could not be migrated.');
    }
    if (legacyRecords.length > 0) {
      const migratedRecords = legacyRecords.map((record) => ({
        ...record,
        id: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          String(record.id || '')
        )
          ? record.id
          : crypto.randomUUID(),
        settlementStatus: 'Verified',
        updatedAt: record.updatedAt || new Date().toISOString()
      }));
      localStorage.setItem(LOCAL_RECORDS_KEY, JSON.stringify(migratedRecords));
      records = await saveRecordsToApi(migratedRecords, true);
    }
    localStorage.removeItem(LOCAL_RECORDS_KEY);
  }
  return records;
}

function normalizeRecords(records) {
  return records.map((record) => ({
    ...record,
    settlementStatus: 'Verified',
    totalDays: calculateDaysFromResignedUntilNow(record.resignationDate)
  }));
}

const DEPARTMENTS = [
  'Engineering',
  'Finance & Accounting',
  'Human Resources',
  'Customer Operations',
  'Sales & Partnerships',
  'Product & Design',
  'Logistics & Supply',
  'Marketing'
];

const ABSENCE_TYPES = [
  'ច្បាប់សម្រាលកូន',
  'លាលែងពីការងារ',
  'ខ្លែងបន្លំឯកសារ'
];

const SETTLEMENT_STATUSES = [
  'Verified'
];

const PORTAL_LOGO_URL =
  'https://raw.githubusercontent.com/ALSIN-KH/NCR-LOGO/main/Gemini_Generated_Image_l7kmcil7kmcil7km.jpg';

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================
function calculateDaysInclusive(startStr, endStr) {
  if (!startStr || !endStr) return 1;
  const start = new Date(startStr);
  const end = new Date(endStr);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diffTime = end.getTime() - start.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return diffDays > 0 ? diffDays : 1;
}

function calculateDaysFromResignedUntilNow(resignationDateStr) {
  if (!resignationDateStr) return 1;
  const parts = String(resignationDateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    const parsed = new Date(resignationDateStr);
    if (Number.isNaN(parsed.getTime())) return 1;
    const now = new Date();
    const startUtc = Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
    const nowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.floor((nowUtc - startUtc) / (1000 * 60 * 60 * 24)) + 1;
    return diffDays > 0 ? diffDays : 1;
  }

  const [year, month, day] = parts;
  const now = new Date();
  const resignedUtc = Date.UTC(year, month - 1, day);
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((todayUtc - resignedUtc) / (1000 * 60 * 60 * 24)) + 1;
  return diffDays > 0 ? diffDays : 1;
}

function formatDisplayDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function createSampleDocumentDataUrl(title, subtitle, accentColor = '#1e293b') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
    <rect width="640" height="420" fill="#f8fafc"/>
    <rect x="24" y="24" width="592" height="372" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="24" y="24" width="592" height="58" rx="12" fill="${accentColor}"/>
    <text x="48" y="60" font-family="sans-serif" font-size="18" font-weight="bold" fill="#ffffff">${title}</text>
    <text x="48" y="114" font-family="sans-serif" font-size="14" font-weight="bold" fill="#334155">${subtitle}</text>
    <line x1="48" y1="132" x2="592" y2="132" stroke="#e2e8f0" stroke-width="2"/>
    <rect x="48" y="152" width="380" height="12" rx="6" fill="#cbd5e1"/>
    <rect x="48" y="178" width="510" height="12" rx="6" fill="#e2e8f0"/>
    <rect x="48" y="204" width="460" height="12" rx="6" fill="#e2e8f0"/>
    <rect x="48" y="244" width="240" height="86" rx="8" fill="#f1f5f9" stroke="#cbd5e1"/>
    <text x="66" y="276" font-family="monospace" font-size="12" fill="#475569">HR VERIFICATION STAMP</text>
    <text x="66" y="302" font-family="monospace" font-size="13" font-weight="bold" fill="#059669">APPROVED &amp; ARCHIVED</text>
    <rect x="330" y="244" width="262" height="86" rx="8" fill="#f8fafc" stroke="#cbd5e1"/>
    <text x="348" y="276" font-family="sans-serif" font-size="12" fill="#64748b">Employee Signature</text>
    <path d="M352 312 Q390 282 420 308 T490 296" fill="none" stroke="#1e293b" stroke-width="2.5"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function getAbsenceTypeBadgeStyle(type) {
  switch (type) {
    case 'ខ្លែងបន្លំឯកសារ':
      return 'bg-rose-50/90 text-rose-700 border-rose-200/80 ring-1 ring-inset ring-rose-500/10';
    case 'ច្បាប់សម្រាលកូន':
      return 'bg-sky-50/90 text-sky-700 border-sky-200/80 ring-1 ring-inset ring-sky-500/10';
    case 'លាលែងពីការងារ':
      return 'bg-amber-50/90 text-amber-800 border-amber-200/80 ring-1 ring-inset ring-amber-500/10';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  // Navigation & UI State
  const [activeTab, setActiveTab] = useState('dashboard');
  const [toastMessage, setToastMessage] = useState(null);
  const [copiedSql, setCopiedSql] = useState(false);

  // Quick Employee Info & Multi-Image Upload Modal State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [empUploadForm, setEmpUploadForm] = useState({
    employeeName: '',
    employeeId: '',
    resignationDate: '2026-11-27',
    recordType: ABSENCE_TYPES[1],
    images: []
  });
  const [empUploadErrors, setEmpUploadErrors] = useState({});
  const multiImageInputRef = useRef(null);

  // Export PDF User Confirmation Modal State
  const [isPdfExportModalOpen, setIsPdfExportModalOpen] = useState(false);
  const [pdfExportForm, setPdfExportForm] = useState({
    userName: '',
    userRole: '',
    purposeNote: '',
    dateRangeMode: 'this_month',
    fromDate: '2026-11-01',
    toDate: '2026-11-27'
  });
  const [pdfExportError, setPdfExportError] = useState('');

  // Lightbox Image Viewer State
  const [lightboxState, setLightboxState] = useState({
    isOpen: false,
    images: [],
    currentIndex: 0,
    employeeName: ''
  });

  // Shared records are loaded from the authenticated Neon API.
  const [records, setRecords] = useState([]);
  const [authStatus, setAuthStatus] = useState('checking');
  const [staffPassword, setStaffPassword] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState('');
  const [syncError, setSyncError] = useState('');

  const persistRecordsToDatabase = async (recordsToSave, insertOnly = false) =>
    normalizeRecords(await saveRecordsToApi(recordsToSave, insertOnly));

  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  const refreshRecordsFromDatabase = async () => {
    const response = await requestApi('/api/records');
    setRecords(normalizeRecords(response.records));
    setSyncError('');
  };

  useEffect(() => {
    let active = true;
    const initializeRecords = async () => {
      try {
        const session = await requestApi('/api/session');
        if (!active) return;
        if (!session.authenticated) {
          setAuthStatus('signedOut');
          return;
        }
        const sharedRecords = await loadSharedRecords();
        if (!active) return;
        setRecords(normalizeRecords(sharedRecords));
        setAuthStatus('authenticated');
        setAuthError('');
      } catch (error) {
        if (!active) return;
        if (error.status === 401) {
          setAuthStatus('signedOut');
          return;
        }
        console.error('Failed to load shared employee records:', error);
        setAuthError(error.message);
        setAuthStatus('error');
      }
    };
    initializeRecords();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (authStatus !== 'authenticated') return undefined;
    let active = true;
    let isRefreshing = false;
    const refresh = async () => {
      if (isRefreshing) return;
      isRefreshing = true;
      try {
        await refreshRecordsFromDatabase();
      } catch (error) {
        if (!active) return;
        if (error.status === 401) {
          setRecords([]);
          setAuthStatus('signedOut');
        } else {
          console.error('Failed to sync shared employee records:', error);
          setSyncError(`Shared database sync failed: ${error.message}`);
        }
      } finally {
        isRefreshing = false;
      }
    };
    const timer = window.setInterval(refresh, 8000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [authStatus]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setIsAuthenticating(true);
    setAuthError('');
    try {
      await requestApi('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: staffPassword })
      });
      const sharedRecords = await loadSharedRecords();
      setRecords(normalizeRecords(sharedRecords));
      setStaffPassword('');
      setAuthStatus('authenticated');
    } catch (error) {
      console.error('Staff sign-in failed:', error);
      setAuthError(error.message);
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleLogout = async () => {
    try {
      await requestApi('/api/logout', { method: 'POST' });
      setRecords([]);
      setAuthStatus('signedOut');
      setStaffPassword('');
    } catch (error) {
      console.error('Staff sign-out failed:', error);
      triggerToast(`Could not sign out: ${error.message}`);
    }
  };

  // Filter & Sort State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('All');
  const [filterAbsenceType, setFilterAbsenceType] = useState(ABSENCE_TYPES[0]);
  const [sortConfig, setSortConfig] = useState({ key: 'resignationDate', direction: 'desc' });

  // Detail / Edit Drawer State
  const [selectedRecordId, setSelectedRecordId] = useState(null);
  const [isEditingRecord, setIsEditingRecord] = useState(false);
  const [editForm, setEditForm] = useState(null);

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedRecordId) || null,
    [records, selectedRecordId]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = records.filter((rec) => {
      if (filterAbsenceType && rec.absenceType !== filterAbsenceType) return false;
      if (filterDepartment && filterDepartment !== 'All' && rec.department !== filterDepartment) {
        return false;
      }
      if (!q) return true;
      return (
        String(rec.fullName || '').toLowerCase().includes(q) ||
        String(rec.employeeId || '').toLowerCase().includes(q) ||
        String(rec.department || '').toLowerCase().includes(q) ||
        String(rec.hrNotes || '').toLowerCase().includes(q)
      );
    });

    const { key, direction } = sortConfig;
    const factor = direction === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (key === 'totalDays') {
        return ((Number(a.totalDays) || 0) - (Number(b.totalDays) || 0)) * factor;
      }
      return String(a[key] || '').localeCompare(String(b[key] || '')) * factor;
    });
  }, [records, searchQuery, filterDepartment, filterAbsenceType, sortConfig]);

  const kpis = useMemo(() => {
    const uniqueEmpIds = new Set(
      records.map((r) => String(r.employeeId || r.fullName || r.id).trim()).filter(Boolean)
    );
    const verifiedReviews = records.filter((r) => r.settlementStatus === 'Verified').length;
    const totalDaysSum = records.reduce((acc, r) => acc + (Number(r.totalDays) || 0), 0);
    const avgDaysPerEmployee =
      records.length > 0 ? Math.round((totalDaysSum / records.length) * 10) / 10 : 0;

    return {
      uniqueEmployees: uniqueEmpIds.size,
      verifiedReviews,
      avgDaysPerEmployee
    };
  }, [records]);

  // Single Entry Form State (Settlement Status always 'Verified')
  const [singleForm, setSingleForm] = useState({
    employeeId: '',
    fullName: '',
    department: 'Engineering',
    resignationDate: '2026-11-15',
    lastWorkingDay: '2026-11-30',
    absenceType: 'ច្បាប់សម្រាលកូន',
    startDate: '2026-11-24',
    endDate: '2026-11-25',
    totalDays: 2,
    hrNotes: '',
    settlementStatus: 'Verified'
  });

  // CSV Bulk Upload State
  const [csvPreviewRows, setCsvPreviewRows] = useState([]);
  const [csvError, setCsvError] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const fileInputRef = useRef(null);

  // ==========================================================================
  // PDF EXPORT, LIGHTBOX, SORT, DRAWER & CSV / SINGLE ENTRY HANDLERS
  // ==========================================================================
  const getDateRangeBounds = (mode, fromDateStr, toDateStr) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const toIsoDate = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    if (mode === 'custom') {
      return {
        label: `${fromDateStr || 'Start'} to ${toDateStr || 'End'}`,
        startStr: fromDateStr || '',
        endStr: toDateStr || ''
      };
    }

    if (mode === 'this_week') {
      const dayOfWeek = today.getDay();
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const start = new Date(today);
      start.setDate(today.getDate() + diffToMonday);
      return {
        label: 'This Week',
        startStr: toIsoDate(start),
        endStr: toIsoDate(today)
      };
    }

    if (mode === 'this_month') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return {
        label: 'This Month',
        startStr: toIsoDate(start),
        endStr: toIsoDate(today)
      };
    }

    if (mode === 'last_month') {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return {
        label: 'Last Month',
        startStr: toIsoDate(start),
        endStr: toIsoDate(end)
      };
    }

    if (mode === '3_months') {
      const start = new Date(today.getFullYear(), today.getMonth() - 2, 1);
      return {
        label: 'Last 3 Months',
        startStr: toIsoDate(start),
        endStr: toIsoDate(today)
      };
    }

    if (mode === '6_months') {
      const start = new Date(today.getFullYear(), today.getMonth() - 5, 1);
      return {
        label: 'Last 6 Months',
        startStr: toIsoDate(start),
        endStr: toIsoDate(today)
      };
    }

    if (mode === 'this_year') {
      const start = new Date(today.getFullYear(), 0, 1);
      return {
        label: 'This Year',
        startStr: toIsoDate(start),
        endStr: toIsoDate(today)
      };
    }

    return { label: 'All Dates', startStr: '', endStr: '' };
  };

  const handleOpenPdfExportModal = () => {
    setPdfExportError('');
    setIsPdfExportModalOpen(true);
  };

  const loadScriptOnce = (src) =>
    new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.body.appendChild(script);
    });

  const handleConfirmPdfExport = async (e) => {
    e.preventDefault();
    if (!pdfExportForm.userName.trim()) {
      setPdfExportError('Please enter your full name before downloading the PDF.');
      return;
    }

    const bounds = getDateRangeBounds(
      pdfExportForm.dateRangeMode,
      pdfExportForm.fromDate,
      pdfExportForm.toDate
    );

    if (
      pdfExportForm.dateRangeMode === 'custom' &&
      bounds.startStr &&
      bounds.endStr &&
      bounds.startStr > bounds.endStr
    ) {
      setPdfExportError('From Date must be on or before To Date.');
      return;
    }

    const exportRows = filteredRecords.filter((rec) => {
      const d = rec.resignationDate || '';
      if (!d) return !bounds.startStr && !bounds.endStr;
      if (bounds.startStr && d < bounds.startStr) return false;
      if (bounds.endStr && d > bounds.endStr) return false;
      return true;
    });

    const escapeHtml = (str) =>
      String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const rowsHtml =
      exportRows.length > 0
        ? exportRows
            .map(
              (rec) => `
              <tr>
                <td><strong>${escapeHtml(rec.fullName)}</strong><br/><span style="color:#64748b;font-size:11px;">${escapeHtml(rec.employeeId)}</span></td>
                <td>${escapeHtml(rec.department)}</td>
                <td>${escapeHtml(formatDisplayDate(rec.resignationDate))}</td>
                <td>${escapeHtml(rec.absenceType)}</td>
                <td style="text-align:right;font-weight:700;">${escapeHtml(rec.totalDays)}d</td>
                <td>Verified</td>
              </tr>`
            )
            .join('')
        : `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:18px;">No records found in ${escapeHtml(filterAbsenceType)} for ${escapeHtml(bounds.label)}.</td></tr>`;

    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    container.style.width = '1050px';
    container.style.background = '#ffffff';
    container.style.padding = '28px';
    container.style.fontFamily = 'sans-serif';
    container.style.color = '#0f172a';
    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:14px;margin-bottom:18px;">
        <div>
          <h1 style="margin:0;font-size:22px;font-weight:800;">Pheng Development</h1>
          <p style="margin:4px 0 0;font-size:12px;color:#475569;">Record Type Report: <strong>${escapeHtml(filterAbsenceType)}</strong> • Period: <strong>${escapeHtml(bounds.label)}</strong></p>
          <p style="margin:3px 0 0;font-size:11px;color:#64748b;">Downloaded by: <strong>${escapeHtml(pdfExportForm.userName.trim())}</strong></p>
        </div>
        <div style="text-align:right;font-size:12px;color:#475569;">
          <div>Generated: ${escapeHtml(new Date().toLocaleString())}</div>
          <div>Records: <strong>${exportRows.length}</strong></div>
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#f1f5f9;text-align:left;border-bottom:1px solid #cbd5e1;">
            <th style="padding:10px;">Employee</th>
            <th style="padding:10px;">Department</th>
            <th style="padding:10px;">Resigned Date</th>
            <th style="padding:10px;">Record Type</th>
            <th style="padding:10px;text-align:right;">Days</th>
            <th style="padding:10px;">Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    document.body.appendChild(container);

    try {
      await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');

      const canvas = await window.html2canvas(container, { scale: 2, useCORS: true });
      const imgData = canvas.toDataURL('image/png');
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: 'a4'
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 24;
      const printableWidth = pageWidth - margin * 2;
      const printableHeight = (canvas.height * printableWidth) / canvas.width;

      if (printableHeight <= pageHeight - margin * 2) {
        pdf.addImage(imgData, 'PNG', margin, margin, printableWidth, printableHeight);
      } else {
        const pageCanvasHeight = Math.floor((canvas.width * (pageHeight - margin * 2)) / printableWidth);
        let offsetY = 0;
        let pageIndex = 0;
        while (offsetY < canvas.height) {
          const sliceHeight = Math.min(pageCanvasHeight, canvas.height - offsetY);
          const pageCanvas = document.createElement('canvas');
          pageCanvas.width = canvas.width;
          pageCanvas.height = sliceHeight;
          const ctx = pageCanvas.getContext('2d');
          ctx.drawImage(canvas, 0, offsetY, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
          const pageImgData = pageCanvas.toDataURL('image/png');
          if (pageIndex > 0) pdf.addPage();
          pdf.addImage(
            pageImgData,
            'PNG',
            margin,
            margin,
            printableWidth,
            (sliceHeight * printableWidth) / canvas.width
          );
          offsetY += sliceHeight;
          pageIndex += 1;
        }
      }

      const dateStamp = new Date().toISOString().slice(0, 10);
      pdf.save(`Pheng_Development_Report_${dateStamp}.pdf`);
      setIsPdfExportModalOpen(false);
      triggerToast(`Downloaded PDF (${exportRows.length} record(s), ${bounds.label}) for ${pdfExportForm.userName.trim()}.`);
    } catch (err) {
      console.error('PDF export error:', err);
      setPdfExportError('Could not generate PDF file. Please try again.');
    } finally {
      if (container.parentNode) {
        container.parentNode.removeChild(container);
      }
    }
  };

  const handleMultiImageSelection = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    const existingBytes = empUploadForm.images.reduce(
      (total, image) => total + (Number(image.sizeKB) || 0) * 1024,
      0
    );
    const selectedBytes = files.reduce((total, file) => total + file.size, 0);
    if (existingBytes + selectedBytes > MAX_IMAGES_PER_RECORD_BYTES) {
      setEmpUploadErrors((prev) => ({
        ...prev,
        images: 'Images must total 2 MB or less per employee record.'
      }));
      return;
    }

    const readFileAsDataUrl = (file) =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve({
            id: `IMG-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            sizeKB: Math.max(1, Math.round(file.size / 1024)),
            dataUrl: String(reader.result || '')
          });
        reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
        reader.readAsDataURL(file);
      });

    try {
      const loaded = await Promise.all(files.map(readFileAsDataUrl));
      setEmpUploadForm((prev) => ({
        ...prev,
        images: [...prev.images, ...loaded]
      }));
      if (empUploadErrors.images) {
        setEmpUploadErrors((prev) => ({ ...prev, images: undefined }));
      }
    } catch (error) {
      console.error('Failed to read employee images:', error);
      setEmpUploadErrors((prev) => ({ ...prev, images: error.message }));
    }
  };

  const handleRemoveUploadImage = (imageId) => {
    setEmpUploadForm((prev) => ({
      ...prev,
      images: prev.images.filter((img) => img.id !== imageId)
    }));
  };

  const handleConfirmEmployeeUpload = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!empUploadForm.employeeName.trim()) {
      errors.employeeName = 'Employee name is required.';
    }
    if (!empUploadForm.employeeId.trim()) {
      errors.employeeId = 'Employee ID is required.';
    }
    if (!empUploadForm.resignationDate) {
      errors.resignationDate = 'Resignation date is required.';
    }

    if (Object.keys(errors).length > 0) {
      setEmpUploadErrors(errors);
      return;
    }

    const cleanId = empUploadForm.employeeId.trim().toUpperCase();
    const cleanName = empUploadForm.employeeName.trim();
    const chosenType = empUploadForm.recordType || ABSENCE_TYPES[1];

    const attachments =
      empUploadForm.images.length > 0
        ? empUploadForm.images
        : [
            {
              id: `DOC-${Date.now()}`,
              name: `${cleanId}_record.svg`,
              sizeKB: 12,
              dataUrl: createSampleDocumentDataUrl(chosenType, `${cleanName} (${cleanId})`)
            }
          ];

    const newRecord = {
      id: crypto.randomUUID(),
      employeeId: cleanId,
      fullName: cleanName,
      department: 'Human Resources',
      resignationDate: empUploadForm.resignationDate,
      lastWorkingDay: empUploadForm.resignationDate,
      absenceType: chosenType,
      startDate: empUploadForm.resignationDate,
      endDate: empUploadForm.resignationDate,
      totalDays: calculateDaysFromResignedUntilNow(empUploadForm.resignationDate),
      hrNotes: 'Uploaded via Employee Information modal.',
      settlementStatus: 'Verified',
      images: attachments,
      updatedAt: new Date().toISOString()
    };

    try {
      const savedRecords = await persistRecordsToDatabase([newRecord]);
      setRecords(savedRecords);
    } catch (error) {
      console.error('Failed to save employee information:', error);
      triggerToast(`Could not save employee information: ${error.message}`);
      return;
    }
    setFilterAbsenceType(chosenType);
    setActiveTab('dashboard');
    setEmpUploadForm({
      employeeName: '',
      employeeId: '',
      resignationDate: '2026-11-27',
      recordType: chosenType,
      images: []
    });
    setEmpUploadErrors({});
    setIsUploadModalOpen(false);
    triggerToast(`Saved ${cleanName} to the shared database.`);
  };

  const openLightbox = (images, currentIndex = 0, employeeName = '') => {
    if (!images || images.length === 0) return;
    setLightboxState({
      isOpen: true,
      images,
      currentIndex,
      employeeName
    });
  };

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const handleOpenDrawer = (record, editMode = false) => {
    setSelectedRecordId(record.id);
    setIsEditingRecord(editMode);
    setEditForm({ ...record });
  };

  const handleSaveEditedRecord = async (e) => {
    e.preventDefault();
    if (!editForm || !editForm.fullName.trim()) return;
    const updatedDays = calculateDaysFromResignedUntilNow(editForm.resignationDate);
    const updatedRecord = {
      ...editForm,
      fullName: editForm.fullName.trim(),
      totalDays: updatedDays,
      settlementStatus: 'Verified',
      updatedAt: new Date().toISOString()
    };
    try {
      const savedRecords = await persistRecordsToDatabase([updatedRecord]);
      setRecords(savedRecords);
      setIsEditingRecord(false);
      triggerToast(`Updated ${editForm.fullName} in the shared database.`);
    } catch (error) {
      console.error('Failed to update employee record:', error);
      triggerToast(`Could not update employee record: ${error.message}`);
    }
  };

  const handleDeleteRecord = async (id) => {
    const target = records.find((r) => r.id === id);
    try {
      const result = await requestApi(`/api/records?id=${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      setRecords(normalizeRecords(result.records));
      if (selectedRecordId === id) {
        setSelectedRecordId(null);
        setIsEditingRecord(false);
      }
      triggerToast(`Removed ${target?.fullName || 'record'} from the shared database.`);
    } catch (error) {
      console.error('Failed to remove employee record:', error);
      triggerToast(`Could not remove employee record: ${error.message}`);
    }
  };

  const handleDownloadSampleCSV = () => {
    const sampleCsv = [
      'employee_id,full_name,department,resignation_date,absence_type,hr_notes',
      'EMP-5001,Sothea Lim,Engineering,2026-11-10,លាលែងពីការងារ,Voluntary resignation notice verified',
      'EMP-5002,Bopha Keo,Human Resources,2026-11-15,ច្បាប់សម្រាលកូន,Maternity leave record attached'
    ].join('\n');
    const blob = new Blob([sampleCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pheng_development_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCSVFileUpload = (file) => {
    if (!file) return;
    setCsvError('');
    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = String(evt.target?.result || '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setCsvError('CSV must include a header row and at least one data row.');
        setCsvPreviewRows([]);
        return;
      }
      const headers = parseCSVLine(lines[0]).map((h) => h.toLowerCase());
      const rows = lines.slice(1).map((line, idx) => {
        const cols = parseCSVLine(line);
        const rowObj = {};
        headers.forEach((h, i) => {
          rowObj[h] = cols[i] || '';
        });
        const resignationDate = rowObj.resignation_date || rowObj.resignationdate || '2026-11-27';
        const absenceType = ABSENCE_TYPES.includes(rowObj.absence_type)
          ? rowObj.absence_type
          : ABSENCE_TYPES[1];
        return {
          tempKey: `CSV-${idx}-${Date.now()}`,
          employeeId: (rowObj.employee_id || rowObj.employeeid || `EMP-${2000 + idx}`).toUpperCase(),
          fullName: rowObj.full_name || rowObj.fullname || `Employee ${idx + 1}`,
          department: DEPARTMENTS.includes(rowObj.department)
            ? rowObj.department
            : 'Human Resources',
          resignationDate,
          lastWorkingDay: resignationDate,
          absenceType,
          startDate: resignationDate,
          endDate: resignationDate,
          totalDays: calculateDaysFromResignedUntilNow(resignationDate),
          hrNotes: rowObj.hr_notes || rowObj.notes || 'Imported via Bulk CSV Upload',
          settlementStatus: 'Verified',
          images: []
        };
      });
      setCsvPreviewRows(rows);
    };
    reader.onerror = () => {
      setCsvError('Failed to read CSV file.');
    };
    reader.readAsText(file);
  };

  const handleCommitCSVRows = async () => {
    if (csvPreviewRows.length === 0) return;
    const committed = csvPreviewRows.map((r) => ({
      ...r,
      id: crypto.randomUUID(),
      updatedAt: new Date().toISOString()
    }));
    try {
      const savedRecords = await persistRecordsToDatabase(committed);
      setRecords(savedRecords);
      setCsvPreviewRows([]);
      setCsvFileName('');
      setActiveTab('dashboard');
      triggerToast(`Committed ${committed.length} CSV record(s) to the shared database.`);
    } catch (error) {
      console.error('Failed to import CSV records:', error);
      triggerToast(`Could not import CSV records: ${error.message}`);
    }
  };

  const handleSingleDateChange = (field, value) => {
    setSingleForm((prev) => ({
      ...prev,
      [field]: value,
      totalDays:
        field === 'resignationDate'
          ? calculateDaysFromResignedUntilNow(value)
          : prev.totalDays
    }));
  };

  const handleSingleSubmit = async (e) => {
    e.preventDefault();
    if (!singleForm.employeeId.trim() || !singleForm.fullName.trim()) {
      triggerToast('Please enter both Employee ID and Full Name.');
      return;
    }
    const newRecord = {
      id: crypto.randomUUID(),
      employeeId: singleForm.employeeId.trim().toUpperCase(),
      fullName: singleForm.fullName.trim(),
      department: singleForm.department,
      resignationDate: singleForm.resignationDate,
      lastWorkingDay: singleForm.lastWorkingDay || singleForm.resignationDate,
      absenceType: singleForm.absenceType,
      startDate: singleForm.resignationDate,
      endDate: singleForm.resignationDate,
      totalDays: calculateDaysFromResignedUntilNow(singleForm.resignationDate),
      hrNotes: singleForm.hrNotes.trim() || 'Logged via Quick Single Entry.',
      settlementStatus: 'Verified',
      images: [
        {
          id: `DOC-${Date.now()}`,
          name: `${singleForm.employeeId.trim().toUpperCase()}_record.svg`,
          sizeKB: 12,
          dataUrl: createSampleDocumentDataUrl(
            singleForm.absenceType,
            `${singleForm.fullName.trim()} (${singleForm.employeeId.trim().toUpperCase()})`
          )
        }
      ],
      updatedAt: new Date().toISOString()
    };
    try {
      const savedRecords = await persistRecordsToDatabase([newRecord]);
      setRecords(savedRecords);
    } catch (error) {
      console.error('Failed to save employee record:', error);
      triggerToast(`Could not save employee record: ${error.message}`);
      return;
    }
    setFilterAbsenceType(singleForm.absenceType);
    setSingleForm((prev) => ({
      ...prev,
      employeeId: '',
      fullName: '',
      hrNotes: ''
    }));
    setActiveTab('dashboard');
    triggerToast(`Saved ${newRecord.fullName} to the shared database.`);
  };

  // ==========================================================================
  // SQL SCHEMA & DATABASE REFERENCE SNIPPETS
  // ==========================================================================
  const neonSchemaSql = `-- Neon PostgreSQL Schema for Resigned Employee Absence & Final Settlement Ledger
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
);

CREATE INDEX IF NOT EXISTS idx_resigned_absences_emp_id
    ON resigned_employee_absences (employee_id);

CREATE INDEX IF NOT EXISTS idx_resigned_absences_images
    ON resigned_employee_absences USING GIN (document_images);`;

  const handleCopySql = () => {
    navigator.clipboard?.writeText(neonSchemaSql);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
    triggerToast('Neon PostgreSQL DDL copied to clipboard.');
  };

  const handleResetDemoData = async () => {
    if (!window.confirm('Delete every shared employee record? This cannot be undone.')) return;
    try {
      const result = await requestApi('/api/records?all=true', { method: 'DELETE' });
      setRecords(normalizeRecords(result.records));
      triggerToast('Cleared all shared employee records.');
    } catch (error) {
      console.error('Failed to clear shared employee records:', error);
      triggerToast(`Could not clear shared records: ${error.message}`);
    }
  };

  // ==========================================================================
  // RENDER
  // ==========================================================================
  if (authStatus === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f8fb] px-4">
        <p className="text-sm font-semibold text-slate-600">Connecting to the shared staff database…</p>
      </div>
    );
  }

  if (authStatus === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f8fb] px-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-7 shadow-lg">
          <h1 className="text-lg font-bold text-slate-900">Shared database unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{authError}</p>
          <p className="mt-3 text-xs text-slate-500">
            Set up .env.local for local development or Vercel environment variables for deployment,
            then verify the Neon connection and try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Retry connection
          </button>
        </div>
      </div>
    );
  }

  if (authStatus === 'signedOut') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f8fb] px-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-lg"
        >
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <LockKeyhole className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-950">Staff sign in</h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter the shared staff password to access employee records.
          </p>
          <label className="mt-6 block text-xs font-bold uppercase tracking-wider text-slate-700">
            Staff password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={staffPassword}
              onChange={(e) => setStaffPassword(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm font-normal normal-case tracking-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </label>
          {authError && (
            <p role="alert" className="mt-3 text-sm font-medium text-rose-600">
              {authError}
            </p>
          )}
          <button
            type="submit"
            disabled={isAuthenticating}
            className="mt-5 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60"
          >
            {isAuthenticating ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f8fb] text-slate-900 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      {/* ==================================================================== */}
      {/* MODAL: UPLOAD EMPLOYEE INFORMATION & MULTI-IMAGE DOCUMENTS           */}
      {/* ==================================================================== */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setIsUploadModalOpen(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
          />

          <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-b from-indigo-600 to-indigo-700 text-white shadow-sm">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Upload Employee Information
                  </h2>
                  <p className="text-xs text-slate-500">
                    Attach multiple verification images, choose record type, and confirm resignation details.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmEmployeeUpload}
              className="flex-1 space-y-5 overflow-y-auto p-6"
            >
              {/* 1. UPLOAD MULTIPLE IMAGES */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    1. Upload Multiple Images *
                  </label>
                  <span className="text-xs font-semibold text-slate-500">
                    {empUploadForm.images.length} selected
                  </span>
                </div>

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleMultiImageSelection(e.dataTransfer.files);
                  }}
                  onClick={() => multiImageInputRef.current?.click()}
                  className="mt-2 cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30"
                >
                  <input
                    ref={multiImageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      handleMultiImageSelection(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-xs ring-1 ring-slate-200/80">
                    <ImageIcon className="h-5 w-5" />
                  </div>
                  <p className="mt-2.5 text-sm font-bold text-slate-900">
                    Click to upload multiple images or drag &amp; drop
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Supports PNG, JPG, WEBP — select multiple files at once
                  </p>
                </div>

                {empUploadErrors.images && (
                  <p className="mt-1.5 text-xs font-semibold text-rose-600">
                    {empUploadErrors.images}
                  </p>
                )}

                {empUploadForm.images.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {empUploadForm.images.map((img) => (
                      <div
                        key={img.id}
                        className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                      >
                        <img
                          src={img.dataUrl}
                          alt={img.name}
                          className="h-24 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveUploadImage(img.id)}
                          title="Remove image"
                          className="absolute right-1.5 top-1.5 rounded-full bg-slate-900/80 p-1 text-white shadow transition hover:bg-rose-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                        <div className="truncate bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700">
                          {img.name}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. EMPLOYEE NAME & 3. EMPLOYEE ID */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    2. Employee Name *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Sokha Chan"
                    value={empUploadForm.employeeName}
                    onChange={(e) => {
                      setEmpUploadForm({ ...empUploadForm, employeeName: e.target.value });
                      if (empUploadErrors.employeeName) {
                        setEmpUploadErrors({ ...empUploadErrors, employeeName: undefined });
                      }
                    }}
                    className="mt-1.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  />
                  {empUploadErrors.employeeName && (
                    <p className="mt-1 text-xs font-semibold text-rose-600">
                      {empUploadErrors.employeeName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    3. Employee ID *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., EMP-4092"
                    value={empUploadForm.employeeId}
                    onChange={(e) => {
                      setEmpUploadForm({ ...empUploadForm, employeeId: e.target.value });
                      if (empUploadErrors.employeeId) {
                        setEmpUploadErrors({ ...empUploadErrors, employeeId: undefined });
                      }
                    }}
                    className="mt-1.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 font-mono text-sm text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  />
                  {empUploadErrors.employeeId && (
                    <p className="mt-1 text-xs font-semibold text-rose-600">
                      {empUploadErrors.employeeId}
                    </p>
                  )}
                </div>
              </div>

              {/* 4. PICK DATE THAT EMPLOYEE RESIGNED & RECORD TYPE */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    4. Pick Date That Employee Resigned *
                  </label>
                  <input
                    type="date"
                    value={empUploadForm.resignationDate}
                    onChange={(e) => {
                      setEmpUploadForm({ ...empUploadForm, resignationDate: e.target.value });
                      if (empUploadErrors.resignationDate) {
                        setEmpUploadErrors({
                          ...empUploadErrors,
                          resignationDate: undefined
                        });
                      }
                    }}
                    className="mt-1.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  />
                  {empUploadErrors.resignationDate && (
                    <p className="mt-1 text-xs font-semibold text-rose-600">
                      {empUploadErrors.resignationDate}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Record Type *
                  </label>
                  <select
                    value={empUploadForm.recordType}
                    onChange={(e) =>
                      setEmpUploadForm({ ...empUploadForm, recordType: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  >
                    {ABSENCE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 5. CONFIRM BUTTON */}
              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-indigo-600 to-indigo-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:from-indigo-500 hover:to-indigo-600 active:scale-[0.99]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>5. Confirm &amp; Save Employee Info</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: EXPORT PDF USER VERIFICATION FORM                             */}
      {/* ==================================================================== */}
      {isPdfExportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setIsPdfExportModalOpen(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
          />
          <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
                  <Download className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Export PDF Report
                  </h2>
                  <p className="text-xs text-slate-500">
                    Enter your details &amp; select date range ({filterAbsenceType})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPdfExportModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmPdfExport} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Downloaded By (User Full Name) *
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="Enter your full name (e.g., Sokha Chan)"
                  value={pdfExportForm.userName}
                  onChange={(e) => {
                    setPdfExportForm({ ...pdfExportForm, userName: e.target.value });
                    if (pdfExportError) setPdfExportError('');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Download Period / Date Range *
                </label>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    { id: 'custom', label: 'Date to Date' },
                    { id: 'this_week', label: 'This Week' },
                    { id: 'this_month', label: 'This Month' },
                    { id: 'last_month', label: 'Last Month' },
                    { id: '3_months', label: '3 Months' },
                    { id: '6_months', label: '6 Months' },
                    { id: 'this_year', label: 'This Year' }
                  ].map((opt) => {
                    const selected = pdfExportForm.dateRangeMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPdfExportForm({ ...pdfExportForm, dateRangeMode: opt.id });
                          if (pdfExportError) setPdfExportError('');
                        }}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                          selected
                            ? 'border-indigo-600 bg-indigo-600 text-white shadow-2xs'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {pdfExportForm.dateRangeMode === 'custom' && (
                  <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        From Date
                      </label>
                      <input
                        type="date"
                        value={pdfExportForm.fromDate}
                        onChange={(e) => {
                          setPdfExportForm({ ...pdfExportForm, fromDate: e.target.value });
                          if (pdfExportError) setPdfExportError('');
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        To Date
                      </label>
                      <input
                        type="date"
                        value={pdfExportForm.toDate}
                        onChange={(e) => {
                          setPdfExportForm({ ...pdfExportForm, toDate: e.target.value });
                          if (pdfExportError) setPdfExportError('');
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {pdfExportError && (
                  <p className="mt-1.5 text-xs font-semibold text-rose-600">
                    {pdfExportError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsPdfExportModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99]"
                >
                  <Download className="h-4 w-4" />
                  <span>Confirm &amp; Download PDF</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* FULL-SCREEN IMAGE LIGHTBOX MODAL                                     */}
      {/* ==================================================================== */}
      {lightboxState.isOpen && lightboxState.images.length > 0 && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 p-4 backdrop-blur-md">
          <div className="mb-3 flex w-full max-w-4xl items-center justify-between text-white">
            <div>
              <h3 className="text-sm font-bold">
                {lightboxState.employeeName} —{' '}
                {lightboxState.images[lightboxState.currentIndex]?.name}
              </h3>
              <p className="text-xs text-slate-400">
                Image {lightboxState.currentIndex + 1} of {lightboxState.images.length}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLightboxState({ ...lightboxState, isOpen: false })}
              className="rounded-xl bg-white/10 p-2 text-white transition hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="relative flex w-full max-w-4xl items-center justify-center">
            {lightboxState.images.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxState((prev) => ({
                    ...prev,
                    currentIndex:
                      (prev.currentIndex - 1 + prev.images.length) % prev.images.length
                  }))
                }
                className="absolute left-2 rounded-full bg-slate-900/85 p-2.5 text-white shadow-lg transition hover:bg-slate-800"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            <img
              src={lightboxState.images[lightboxState.currentIndex]?.dataUrl}
              alt={lightboxState.images[lightboxState.currentIndex]?.name}
              className="max-h-[75vh] w-auto rounded-2xl border border-slate-700 bg-white object-contain shadow-2xl"
            />

            {lightboxState.images.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxState((prev) => ({
                    ...prev,
                    currentIndex: (prev.currentIndex + 1) % prev.images.length
                  }))
                }
                className="absolute right-2 rounded-full bg-slate-900/85 p-2.5 text-white shadow-lg transition hover:bg-slate-800"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TOAST NOTIFICATION BANNER                                            */}
      {/* ==================================================================== */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/95 px-4 py-3 text-sm font-medium text-white shadow-2xl backdrop-blur-md">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TOP NAVIGATION HEADER                                                */}
      {/* ==================================================================== */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm ring-4 ring-slate-100/80">
              <img
                src={PORTAL_LOGO_URL}
                alt="Pheng Development Logo"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-bold tracking-tight text-slate-950 sm:text-xl">
                  Pheng Development
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 shadow-2xs">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Shared Staff Database
                </span>
              </div>
              <p className="text-xs font-medium text-slate-500">
                Executive HR Resignation &amp; Absence Compliance Portal
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsUploadModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-indigo-600 to-indigo-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-indigo-600 active:scale-[0.99] sm:text-sm"
            >
              <Upload className="h-4 w-4" />
              <span>Upload Employee Info</span>
            </button>

            <nav className="flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  activeTab === 'dashboard'
                    ? 'bg-white text-slate-950 shadow-xs ring-1 ring-slate-200/70'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <Users className="h-4 w-4 text-indigo-600" />
                <span>Dashboard &amp; Review</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  activeTab === 'upload'
                    ? 'bg-white text-slate-950 shadow-xs ring-1 ring-slate-200/70'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
                <span>Bulk CSV Import</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('database')}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  activeTab === 'database'
                    ? 'bg-white text-slate-950 shadow-xs ring-1 ring-slate-200/70'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <Database className="h-4 w-4 text-indigo-600" />
                <span>Database &amp; Schema</span>
              </button>
            </nav>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* MAIN CONTENT CONTAINER                                               */}
      {/* ==================================================================== */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {syncError && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            <span>{syncError}</span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await refreshRecordsFromDatabase();
                } catch (error) {
                  console.error('Manual database sync failed:', error);
                  setSyncError(`Shared database sync failed: ${error.message}`);
                }
              }}
              className="font-semibold underline underline-offset-2"
            >
              Retry sync
            </button>
          </div>
        )}
        {/* ================================================================== */}
        {/* TAB 1: DASHBOARD & REVIEW                                          */}
        {/* ================================================================== */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* KPI SUMMARY CARDS */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 to-blue-500" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Resigned Employees
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Users className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 tabular-nums">
                  {kpis.uniqueEmployees}
                </p>
                <p className="mt-1.5 text-xs font-medium text-slate-500">
                  Across {records.length} verified records
                </p>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Verified Status
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-extrabold tracking-tight text-emerald-700 tabular-nums">
                  {kpis.verifiedReviews}
                  <span className="ml-1.5 text-sm font-semibold text-emerald-600">/ {records.length}</span>
                </p>
                <p className="mt-1.5 text-xs font-medium text-slate-500">
                  100% Verified for final settlement
                </p>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-violet-500 to-purple-500" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Avg Days / Employee
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <FileText className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 tabular-nums">
                  {kpis.avgDaysPerEmployee}
                  <span className="ml-1 text-base font-semibold text-slate-400">d</span>
                </p>
                <p className="mt-1.5 text-xs font-medium text-slate-500">
                  Elapsed average since offboarding
                </p>
              </div>
            </div>

            {/* RECORD TYPE DASHBOARD SWITCHER */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Select Record Type Dashboard
                  </h2>
                  <p className="text-xs text-slate-500">
                    Switch categories to inspect dedicated employee resignation &amp; document logs.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {ABSENCE_TYPES.map((type) => {
                    const count = records.filter((r) => r.absenceType === type).length;
                    const isActive = filterAbsenceType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setFilterAbsenceType(type)}
                        className={`inline-flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
                          isActive
                            ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                            : 'border-slate-200/90 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-white'
                        }`}
                      >
                        <span>{type}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-200/80 text-slate-700'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* SEARCH, DEPARTMENT FILTER & EXPORT PDF BAR */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by employee name, ID, department, or HR note..."
                  className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={filterDepartment}
                  onChange={(e) => setFilterDepartment(e.target.value)}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition focus:border-indigo-500 focus:bg-white focus:outline-none sm:text-sm"
                >
                  <option value="All">All Departments</option>
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>

                <select
                  value={filterAbsenceType}
                  onChange={(e) => setFilterAbsenceType(e.target.value)}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition focus:border-indigo-500 focus:bg-white focus:outline-none sm:text-sm"
                >
                  {ABSENCE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleOpenPdfExportModal}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99] sm:text-sm"
                >
                  <Download className="h-4 w-4" />
                  <span>Export PDF</span>
                </button>
              </div>
            </div>

            {/* ACTIVE RECORD TYPE DASHBOARD TABLE */}
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getAbsenceTypeBadgeStyle(
                      filterAbsenceType
                    )}`}
                  >
                    {filterAbsenceType}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {filteredRecords.length} record(s) •{' '}
                    {filteredRecords.reduce((s, r) => s + (Number(r.totalDays) || 0), 0)} total days
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Employee Record</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-6 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleSort('fullName')}
                          className="inline-flex items-center gap-1.5 hover:text-slate-900"
                        >
                          <span>Employee</span>
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5">Department</th>
                      <th className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleSort('resignationDate')}
                          className="inline-flex items-center gap-1.5 hover:text-slate-900"
                        >
                          <span>Resigned Date</span>
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5">Documents / Images</th>
                      <th className="px-4 py-3.5">Record Type</th>
                      <th className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleSort('totalDays')}
                          className="inline-flex items-center gap-1.5 hover:text-slate-900"
                        >
                          <span>Days</span>
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5">Settlement Status</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-6 py-12 text-center">
                          <p className="text-sm font-semibold text-slate-700">
                            No records found in {filterAbsenceType}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Click &ldquo;Upload Employee Info&rdquo; to add a new employee entry or clear your search filters.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      filteredRecords.map((rec) => (
                        <tr
                          key={rec.id}
                          className="group transition-colors hover:bg-indigo-50/30"
                        >
                          <td className="px-6 py-4">
                            <div className="font-bold text-slate-900">{rec.fullName}</div>
                            <div className="font-mono text-xs text-slate-500">{rec.employeeId}</div>
                          </td>
                          <td className="px-4 py-4">
                            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                              <Building2 className="h-3.5 w-3.5 text-slate-400" />
                              <span>{rec.department}</span>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <div className="text-xs font-bold text-indigo-700">
                              {formatDisplayDate(rec.resignationDate)}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              LWD: {formatDisplayDate(rec.lastWorkingDay)}
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            {rec.images && rec.images.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => openLightbox(rec.images, 0, rec.fullName)}
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700"
                              >
                                <img
                                  src={rec.images[0].dataUrl}
                                  alt={rec.images[0].name}
                                  className="h-5 w-7 rounded object-cover ring-1 ring-slate-200"
                                />
                                <span>
                                  {rec.images.length}{' '}
                                  {rec.images.length === 1 ? 'image' : 'images'}
                                </span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">No images</span>
                            )}
                          </td>
                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${getAbsenceTypeBadgeStyle(
                                rec.absenceType
                              )}`}
                            >
                              {rec.absenceType}
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            <span className="inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold text-slate-800 tabular-nums">
                              {rec.totalDays}d
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-3 py-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              <span>Verified</span>
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenDrawer(rec, false)}
                                title="View Details"
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenDrawer(rec, true)}
                                title="Edit Record"
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-700"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRecord(rec.id)}
                                title="Delete Record"
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-3.5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  Showing <strong className="text-slate-800">{filteredRecords.length}</strong> of{' '}
                  <strong className="text-slate-800">{records.length}</strong> resigned employee
                  records (All Verified)
                </div>
                <div className="font-mono text-[11px] text-slate-400">
                  Storage: Browser Local Storage
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 2: BULK CSV IMPORT & MANUAL ENTRY                              */}
        {/* ================================================================== */}
        {activeTab === 'upload' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* BULK CSV UPLOAD PANEL */}
            <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Bulk CSV Absence Upload
                  </h2>
                  <p className="text-xs text-slate-500">
                    Upload a CSV batch of resigned employee records; all imported rows are automatically marked Verified.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleCSV}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download CSV Template</span>
                </button>
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-8 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => handleCSVFileUpload(e.target.files?.[0])}
                />
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-xs ring-1 ring-slate-200/80">
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-bold text-slate-900">
                  {csvFileName ? `Selected: ${csvFileName}` : 'Click to select a .CSV file'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Columns: employee_id, full_name, department, resignation_date, absence_type, hr_notes
                </p>
              </div>

              {csvError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  {csvError}
                </div>
              )}

              {csvPreviewRows.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Preview ({csvPreviewRows.length} rows ready to commit)
                    </span>
                    <button
                      type="button"
                      onClick={handleCommitCSVRows}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Commit {csvPreviewRows.length} Records</span>
                    </button>
                  </div>

                  <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 font-bold text-slate-600">
                        <tr>
                          <th className="px-3 py-2">ID</th>
                          <th className="px-3 py-2">Employee</th>
                          <th className="px-3 py-2">Resigned</th>
                          <th className="px-3 py-2">Record Type</th>
                          <th className="px-3 py-2">Days</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {csvPreviewRows.map((r) => (
                          <tr key={r.tempKey}>
                            <td className="px-3 py-2 font-mono">{r.employeeId}</td>
                            <td className="px-3 py-2 font-semibold">{r.fullName}</td>
                            <td className="px-3 py-2">{r.resignationDate}</td>
                            <td className="px-3 py-2">{r.absenceType}</td>
                            <td className="px-3 py-2 font-mono font-bold">{r.totalDays}d</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* SINGLE ENTRY LOGGING FORM */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5">
              <h2 className="text-base font-bold text-slate-900">
                Quick Single Entry
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Log an individual resigned employee record directly into the ledger.
              </p>

              <form onSubmit={handleSingleSubmit} className="mt-4 space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Employee ID *</label>
                    <input
                      type="text"
                      placeholder="EMP-4810"
                      value={singleForm.employeeId}
                      onChange={(e) =>
                        setSingleForm({ ...singleForm, employeeId: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Full Name *</label>
                    <input
                      type="text"
                      placeholder="Dara Pich"
                      value={singleForm.fullName}
                      onChange={(e) =>
                        setSingleForm({ ...singleForm, fullName: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Department</label>
                    <select
                      value={singleForm.department}
                      onChange={(e) =>
                        setSingleForm({ ...singleForm, department: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                    >
                      {DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Record Type</label>
                    <select
                      value={singleForm.absenceType}
                      onChange={(e) =>
                        setSingleForm({ ...singleForm, absenceType: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                    >
                      {ABSENCE_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Resignation Date (Days count automatically until today)
                  </label>
                  <input
                    type="date"
                    value={singleForm.resignationDate}
                    onChange={(e) => handleSingleDateChange('resignationDate', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">HR Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Optional verification notes..."
                    value={singleForm.hrNotes}
                    onChange={(e) =>
                      setSingleForm({ ...singleForm, hrNotes: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" />
                  <span>Save Verified Record</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 3: DATABASE & POSTGRESQL SCHEMA                                */}
        {/* ================================================================== */}
        {activeTab === 'database' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Database Storage &amp; PostgreSQL Table DDL
                  </h2>
                  <p className="text-xs text-slate-500">
                    Production database endpoint and schema definition for resigned_employee_absences.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopySql}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500"
                  >
                    {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedSql ? 'Copied SQL' : 'Copy SQL Schema'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDemoData}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Clear Shared Records</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Active Storage Mode
                </span>
                <code className="mt-1 block break-all font-mono text-xs text-slate-800">
                  {DATABASE_MODE}
                </code>
              </div>

              <pre className="mt-4 overflow-x-auto rounded-2xl bg-slate-950 p-5 font-mono text-xs leading-relaxed text-emerald-300">
                {neonSchemaSql}
              </pre>
            </div>
          </div>
        )}
      </main>

      {/* ==================================================================== */}
      {/* SLIDE-OVER DRAWER: RECORD DETAILS & EDITING                          */}
      {/* ==================================================================== */}
      {selectedRecord && (
        <div className="fixed inset-0 z-40 flex justify-end">
          <div
            onClick={() => {
              setSelectedRecordId(null);
              setIsEditingRecord(false);
            }}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
          />
          <div className="relative z-10 flex h-full w-full max-w-lg flex-col overflow-y-auto bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {isEditingRecord ? 'Edit Employee Record' : 'Employee Record Details'}
                </h3>
                <p className="font-mono text-xs text-slate-500">{selectedRecord.employeeId}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedRecordId(null);
                  setIsEditingRecord(false);
                }}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isEditingRecord && editForm ? (
              <form onSubmit={handleSaveEditedRecord} className="flex-1 space-y-4 p-6">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Employee Name</label>
                  <input
                    type="text"
                    value={editForm.fullName}
                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Department</label>
                    <select
                      value={editForm.department}
                      onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    >
                      {DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Record Type</label>
                    <select
                      value={editForm.absenceType}
                      onChange={(e) => setEditForm({ ...editForm, absenceType: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    >
                      {ABSENCE_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Resigned Date</label>
                  <input
                    type="date"
                    value={editForm.resignationDate}
                    onChange={(e) =>
                      setEditForm({ ...editForm, resignationDate: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">HR Notes</label>
                  <textarea
                    rows={3}
                    value={editForm.hrNotes || ''}
                    onChange={(e) => setEditForm({ ...editForm, hrNotes: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsEditingRecord(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex-1 space-y-5 p-6">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-lg font-bold text-slate-900">
                        {selectedRecord.fullName}
                      </h4>
                      <p className="text-xs text-slate-500">{selectedRecord.department}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verified
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-200 p-3">
                    <span className="text-slate-400">Resigned Date</span>
                    <p className="mt-1 font-bold text-slate-900">
                      {formatDisplayDate(selectedRecord.resignationDate)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <span className="text-slate-400">Days Until Now</span>
                    <p className="mt-1 font-mono font-bold text-indigo-700">
                      {selectedRecord.totalDays} days
                    </p>
                  </div>
                  <div className="col-span-2 rounded-xl border border-slate-200 p-3">
                    <span className="text-slate-400">Record Type</span>
                    <p className="mt-1 font-bold text-slate-900">{selectedRecord.absenceType}</p>
                  </div>
                </div>

                <div>
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    HR Notes
                  </h5>
                  <p className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
                    {selectedRecord.hrNotes || 'No notes recorded.'}
                  </p>
                </div>

                <div>
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Attached Documents ({selectedRecord.images?.length || 0})
                  </h5>
                  {selectedRecord.images && selectedRecord.images.length > 0 ? (
                    <div className="mt-2 grid grid-cols-2 gap-3">
                      {selectedRecord.images.map((img, idx) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() =>
                            openLightbox(selectedRecord.images, idx, selectedRecord.fullName)
                          }
                          className="group relative overflow-hidden rounded-xl border border-slate-200 text-left"
                        >
                          <img
                            src={img.dataUrl}
                            alt={img.name}
                            className="h-28 w-full object-cover transition group-hover:scale-105"
                          />
                          <div className="flex items-center justify-between bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700">
                            <span className="truncate">{img.name}</span>
                            <ZoomIn className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-400">
                      No document images attached to this record.
                    </p>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditForm({ ...selectedRecord });
                      setIsEditingRecord(true);
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Edit3 className="h-4 w-4" />
                    <span>Edit Record</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}