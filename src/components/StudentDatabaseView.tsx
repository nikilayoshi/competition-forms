import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Eye,
  FolderKanban,
  Mail,
  Pencil,
  Phone,
  QrCode,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  FolderNode,
  StudentDatabaseRecord,
  StudentEntry,
  StudentProfile,
} from '../types.ts';
import {
  buildStudentDatabaseRecords,
  exportStudentDatabaseCsv,
  getFolderCategoryPath,
} from '../utils/competitionLogic.ts';
import { downloadStudentIdCard } from '../utils/idCardCanvas.ts';
import { Modal } from './Modal.tsx';

interface StudentDatabaseViewProps {
  profiles: StudentProfile[];
  students: StudentEntry[];
  folders: FolderNode[];
  onUpdateProfile: (
    id: string,
    payload: {
      name: string;
      className: string;
      examYear: string;
      phone: string;
      email: string;
    }
  ) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onPreviewStudent: (studentCode: string) => void;
  onNavigate: (to: string) => void;
}

export function StudentDatabaseView({
  profiles,
  students,
  folders,
  onUpdateProfile,
  onDeleteProfile,
  onPreviewStudent,
  onNavigate,
}: StudentDatabaseViewProps) {
  const [activeTab, setActiveTab] = useState<'profiles' | 'entries'>('profiles');
  const [query, setQuery] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'invite-link' | 'coordinator'>('all');

  const [detailRecord, setDetailRecord] = useState<StudentDatabaseRecord | null>(null);
  const [detailQrUrl, setDetailQrUrl] = useState('');
  const [downloadingCard, setDownloadingCard] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Edit profile modal state
  const [editingProfile, setEditingProfile] = useState<StudentProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editClass, setEditClass] = useState('');
  const [editYear, setEditYear] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const sortedProfiles = useMemo(
    () =>
      [...profiles].sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      ),
    [profiles]
  );

  const records = useMemo(
    () => buildStudentDatabaseRecords(sortedProfiles, students, folders),
    [sortedProfiles, students, folders]
  );

  const examYears = useMemo(() => {
    const years = new Set<string>();
    for (const p of profiles) {
      if (p.examYear.trim()) years.add(p.examYear.trim());
    }
    return Array.from(years).sort();
  }, [profiles]);

  const filteredRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((rec) => {
      const p = rec.profile;
      if (yearFilter !== 'all' && p.examYear.trim() !== yearFilter) return false;
      if (sourceFilter !== 'all') {
        const normalizedSource = p.source === 'invite-link' ? 'invite-link' : 'coordinator';
        if (normalizedSource !== sourceFilter) return false;
      }
      if (!q) return true;
      const matchesProfile =
        p.studentCode.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.className.toLowerCase().includes(q) ||
        p.examYear.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q);
      const matchesCompetition = rec.entries.some((e) =>
        e.categoryPath.toLowerCase().includes(q)
      );
      return matchesProfile || matchesCompetition;
    });
  }, [records, query, yearFilter, sourceFilter]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((entry) => {
      if (!q) return true;
      const path = getFolderCategoryPath(folders, entry.folderId).toLowerCase();
      const memberMatch =
        Array.isArray(entry.groupMembers) &&
        entry.groupMembers.some(
          (m) =>
            m.studentCode.toLowerCase().includes(q) ||
            m.name.toLowerCase().includes(q)
        );
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.className.toLowerCase().includes(q) ||
        entry.phone.toLowerCase().includes(q) ||
        entry.email.toLowerCase().includes(q) ||
        (entry.studentCode ?? '').toLowerCase().includes(q) ||
        (entry.groupName ?? '').toLowerCase().includes(q) ||
        memberMatch ||
        path.includes(q)
      );
    });
  }, [students, folders, query]);

  useEffect(() => {
    if (!detailRecord) {
      setDetailQrUrl('');
      return;
    }
    let active = true;
    const targetUrl = `${window.location.origin}/student?id=${encodeURIComponent(
      detailRecord.profile.studentCode
    )}`;
    QRCode.toDataURL(targetUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#111318', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDetailQrUrl(url);
      })
      .catch(() => {
        if (active) setDetailQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [detailRecord]);

  const stats = useMemo(() => {
    const inviteCount = profiles.filter((p) => p.source === 'invite-link').length;
    const coordCount = profiles.length - inviteCount;
    return {
      totalProfiles: profiles.length,
      inviteCount,
      coordCount,
      totalEntries: students.length,
    };
  }, [profiles, students]);

  const handleOpenEdit = (profile: StudentProfile) => {
    setEditingProfile(profile);
    setEditName(profile.name);
    setEditClass(profile.className);
    setEditYear(profile.examYear);
    setEditPhone(profile.phone);
    setEditEmail(profile.email);
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProfile) return;
    if (
      !editName.trim() ||
      !editClass.trim() ||
      !editYear.trim() ||
      !editPhone.trim() ||
      !editEmail.trim()
    ) {
      setEditError('All student fields are required.');
      return;
    }

    setEditSaving(true);
    setEditError('');
    try {
      await onUpdateProfile(editingProfile.id, {
        name: editName.trim(),
        className: editClass.trim(),
        examYear: editYear.trim(),
        phone: editPhone.trim(),
        email: editEmail.trim(),
      });
      setEditingProfile(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update student details.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportStudentDatabaseCsv(filteredRecords);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexuscomp-student-database.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setCopiedCode(code);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Student Database
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Complete live directory of registered student IDs, contact details, QR passes, and competition entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRecords.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-[#14171F] dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/create-id')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111318] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap dark:bg-white dark:text-slate-950"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#C3F44D] dark:text-emerald-600" />
            Create ID / Send Link
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#14171F]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Student IDs
          </div>
          <div className="font-mono-tabular mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.totalProfiles}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#14171F]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Self-Registered via Link
          </div>
          <div className="font-mono-tabular mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {stats.inviteCount}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#14171F]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Coordinator Created
          </div>
          <div className="font-mono-tabular mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.coordCount}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#14171F]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Competition Registrations
          </div>
          <div className="font-mono-tabular mt-2 text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
            {stats.totalEntries}
          </div>
        </div>
      </div>

      {/* Directory Card */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#14171F]">
        {/* Toolbar: Tabs + Filters */}
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setActiveTab('profiles')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'profiles'
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Student ID Profiles ({profiles.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('entries')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'entries'
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Competition Folder Entries ({students.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeTab === 'profiles' && (
              <>
                <select
                  aria-label="Filter by Exam Year"
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="all">All Exam Years</option>
                  {examYears.map((yr) => (
                    <option key={yr} value={yr}>
                      Year {yr}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Registration Source"
                  value={sourceFilter}
                  onChange={(e) =>
                    setSourceFilter(
                      e.target.value as 'all' | 'invite-link' | 'coordinator'
                    )
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="all">All Sources</option>
                  <option value="invite-link">Invite Link Only</option>
                  <option value="coordinator">Coordinator Only</option>
                </select>
              </>
            )}

            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 sm:w-64 dark:border-slate-800 dark:bg-slate-900">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search ID, name, class, phone, gmail..."
                className="w-full bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
              />
            </div>
          </div>
        </div>

        {activeTab === 'profiles' ? (
          filteredRecords.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {profiles.length === 0
                  ? 'No students registered in the database yet'
                  : 'No student records match your current search or filter'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {profiles.length === 0
                  ? 'Generate a one-time Student ID link or create a student ID directly in Create ID.'
                  : 'Try clearing the search query or filters.'}
              </p>
              {profiles.length === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('/create-id')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#111318] px-5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Go to Create ID
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 pr-4 pl-3">Student ID</th>
                    <th className="py-3 pr-4">Name</th>
                    <th className="py-3 pr-4">Class</th>
                    <th className="py-3 pr-4">Exam Year</th>
                    <th className="py-3 pr-4">Phone No</th>
                    <th className="py-3 pr-4">Gmail</th>
                    <th className="py-3 pr-4">Source</th>
                    <th className="py-3 pr-4">Competitions</th>
                    <th className="py-3 pr-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredRecords.map((rec) => {
                    const p = rec.profile;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setDetailRecord(rec)}
                        className="cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/40"
                      >
                        <td className="py-3.5 pr-4 pl-3 font-mono-tabular text-xs font-bold text-red-600 dark:text-red-400">
                          {p.studentCode}
                        </td>
                        <td className="py-3.5 pr-4 font-semibold text-slate-900 dark:text-white">
                          {p.name}
                        </td>
                        <td className="py-3.5 pr-4 text-slate-700 dark:text-slate-300">
                          {p.className}
                        </td>
                        <td className="py-3.5 pr-4 font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                          {p.examYear}
                        </td>
                        <td className="py-3.5 pr-4 font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                          {p.phone}
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-300">
                          {p.email}
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-slate-500 dark:text-slate-400">
                          {p.source === 'invite-link' ? 'Invite Link' : 'Coordinator'}
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-slate-700 tabular-nums dark:text-slate-300">
                          {rec.entries.length === 0 ? (
                            <span className="text-slate-400">0 joined</span>
                          ) : (
                            <span>
                              {rec.entries.length} ·{' '}
                              <span className="text-slate-500 dark:text-slate-400">
                                {rec.entries[0].folderName}
                                {rec.entries.length > 1 ? ` +${rec.entries.length - 1}` : ''}
                              </span>
                            </span>
                          )}
                        </td>
                        <td
                          className="py-3.5 pr-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setDetailRecord(rec)}
                            aria-label={`Inspect details and QR for ${p.name}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <QrCode className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(p)}
                            aria-label={`Edit details for ${p.name}`}
                            className="ml-1 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPreviewStudent(p.studentCode)}
                            aria-label={`Open student portal for ${p.name}`}
                            className="ml-1 rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteProfile(p.id)}
                            aria-label={`Delete ${p.studentCode}`}
                            className="ml-1 rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : filteredEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No competition folder entries found
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Entries added manually inside folders or submitted via shareable competition forms will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-4 pl-3">Student</th>
                  <th className="py-3 pr-4">Student ID</th>
                  <th className="py-3 pr-4">Class</th>
                  <th className="py-3 pr-4">Phone / Gmail</th>
                  <th className="py-3 pr-4">Competition Folder</th>
                  <th className="py-3 pr-4">Delivery Target</th>
                  <th className="py-3 pr-3 text-right">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredEntries.map((entry) => {
                  const categoryPath = getFolderCategoryPath(folders, entry.folderId);
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => onNavigate(`/competitions/${entry.folderId}`)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/40"
                    >
                      <td className="py-3.5 pr-4 pl-3 font-semibold text-slate-900 dark:text-white">
                        <div>{entry.name}</div>
                        {entry.groupName && (
                          <div className="mt-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                            Group: {entry.groupName}
                            {entry.groupMembers && entry.groupMembers.length > 0 && (
                              <span className="ml-1 text-slate-500 dark:text-slate-400">
                                ({entry.groupMembers.map((m) => `${m.studentCode ? `${m.studentCode} ` : ''}${m.name}`).join(', ')})
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tabular text-xs font-bold text-red-600 dark:text-red-400">
                        {entry.studentCode || '—'}
                      </td>
                      <td className="py-3.5 pr-4 text-slate-700 dark:text-slate-300">
                        {entry.className}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-300">
                        <div className="font-mono-tabular">{entry.phone}</div>
                        <div className="text-slate-500 dark:text-slate-400">{entry.email}</div>
                      </td>
                      <td className="py-3.5 pr-4 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                        {categoryPath || 'Deleted Folder'}
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                        {entry.promisedDeliveryAt
                          ? new Date(entry.promisedDeliveryAt).toLocaleString()
                          : '—'}
                      </td>
                      <td className="max-w-[200px] truncate py-3.5 pr-3 text-right text-xs text-slate-500 dark:text-slate-400">
                        {entry.additionalNote || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Student Full Profile & QR Pass Modal */}
      <Modal
        open={Boolean(detailRecord)}
        onClose={() => setDetailRecord(null)}
        title={detailRecord ? detailRecord.profile.name : 'Student Details'}
        subtitle={
          detailRecord
            ? `${detailRecord.profile.studentCode} · ${detailRecord.profile.className}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {detailRecord && (
          <div className="space-y-5">
            <div className="flex flex-col items-center gap-5 rounded-2xl bg-[#111318] p-5 text-white sm:flex-row sm:items-start">
              <div className="shrink-0 overflow-hidden rounded-xl bg-white p-2">
                {detailQrUrl ? (
                  <img
                    src={detailQrUrl}
                    alt={`QR Code for ${detailRecord.profile.studentCode}`}
                    className="h-32 w-32 object-contain"
                  />
                ) : (
                  <div className="flex h-32 w-32 items-center justify-center text-xs text-slate-400">
                    QR
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
                <div className="font-mono-tabular text-xl font-extrabold text-[#C3F44D]">
                  {detailRecord.profile.studentCode}
                </div>
                <div className="text-sm font-semibold text-white">
                  {detailRecord.profile.name} · {detailRecord.profile.className}
                </div>
                <div className="text-xs text-slate-300">
                  Exam Year {detailRecord.profile.examYear} ·{' '}
                  {detailRecord.profile.source === 'invite-link'
                    ? 'Self-Registered via Link'
                    : 'Created by Coordinator'}
                </div>
                <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-300 sm:justify-start">
                  <span className="inline-flex items-center gap-1 font-mono-tabular">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {detailRecord.profile.phone}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {detailRecord.profile.email}
                  </span>
                </div>

                <div className="flex flex-wrap justify-center gap-2 pt-2 sm:justify-start">
                  <button
                    type="button"
                    disabled={downloadingCard}
                    onClick={() => {
                      setDownloadingCard(true);
                      void downloadStudentIdCard(
                        detailRecord.profile,
                        detailQrUrl || undefined
                      ).finally(() => setDownloadingCard(false));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#C3F44D] px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:opacity-90 disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {downloadingCard ? 'Rendering...' : 'Download ID Card'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyCode(detailRecord.profile.studentCode)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-950"
                  >
                    {copiedCode === detailRecord.profile.studentCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied ID
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy ID
                      </>
                    )}
                  </button>

                  {detailQrUrl && (
                    <a
                      href={detailQrUrl}
                      download={`${detailRecord.profile.studentCode}-qr.png`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      QR Only
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const code = detailRecord.profile.studentCode;
                      setDetailRecord(null);
                      onPreviewStudent(code);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-700"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Open Student Portal
                  </button>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Joined Competitions ({detailRecord.entries.length})
              </h3>
              {detailRecord.entries.length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-slate-200 px-4 py-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  This student has not registered inside any competition folder yet.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {detailRecord.entries.map(({ entry, categoryPath }) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        setDetailRecord(null);
                        onNavigate(`/competitions/${entry.folderId}`);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                          <FolderKanban className="h-3.5 w-3.5 text-indigo-500" />
                          <span className="truncate">{categoryPath}</span>
                        </div>
                        {entry.groupName && (
                          <div className="mt-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                            Group: {entry.groupName}
                          </div>
                        )}
                        {entry.additionalNote && (
                          <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                            Note: {entry.additionalNote}
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.promisedDeliveryAt
                          ? new Date(entry.promisedDeliveryAt).toLocaleDateString()
                          : 'No date'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Student Details Modal */}
      <Modal
        open={Boolean(editingProfile)}
        onClose={() => setEditingProfile(null)}
        title="Edit Student Details"
        subtitle={editingProfile ? `Student ID: ${editingProfile.studentCode}` : undefined}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {editError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-stu-name"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Student Name *
              </label>
              <input
                id="edit-stu-name"
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="edit-stu-class"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Class *
              </label>
              <input
                id="edit-stu-class"
                type="text"
                required
                value={editClass}
                onChange={(e) => setEditClass(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-stu-year"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Exam Year / Batch *
              </label>
              <input
                id="edit-stu-year"
                type="text"
                required
                value={editYear}
                onChange={(e) => setEditYear(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="edit-stu-phone"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Phone No *
              </label>
              <input
                id="edit-stu-phone"
                type="tel"
                required
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-stu-email"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Gmail *
            </label>
            <input
              id="edit-stu-email"
              type="email"
              required
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingProfile(null)}
              className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editSaving}
              className="rounded-full bg-[#111318] px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
            >
              {editSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
