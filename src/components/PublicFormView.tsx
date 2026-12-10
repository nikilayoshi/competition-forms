import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { api } from '../api/client.ts';
import type { GroupMember } from '../types.ts';
import { validatePromisedDeliveryBeforeDeadline } from '../utils/competitionLogic.ts';

interface PublicFormViewProps {
  slug: string;
  embedded?: boolean;
  onNavigateDashboard: () => void;
  onSubmissionSuccess: () => Promise<void>;
}

interface PublicFormMeta {
  id: string;
  slug: string;
  title: string;
  description: string;
  rulesUrl: string;
  allowGroup: boolean;
  isActive: boolean;
  folderId: string;
  folderName: string;
  categoryPath: string;
  folderStartDate: string | null;
  folderDeadline: string | null;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function formatDateTimeDisplay(iso: string | null): string {
  if (!iso) return 'Not specified';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnly(iso: string | null): string {
  if (!iso) return '';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso.trim())
    ? new Date(`${iso.trim()}T00:00:00`)
    : new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function PublicFormView({
  slug,
  embedded = false,
  onNavigateDashboard,
  onSubmissionSuccess,
}: PublicFormViewProps) {
  const [formMeta, setFormMeta] = useState<PublicFormMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [studentCode, setStudentCode] = useState(
    () => localStorage.getItem('nexuscomp_student_code') ?? ''
  );
  const [lookupStatus, setLookupStatus] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [promisedDeliveryAt, setPromisedDeliveryAt] = useState('');
  const [additionalNote, setAdditionalNote] = useState('');

  // Group registration fields (shown when formMeta.allowGroup is true)
  const [registrationType, setRegistrationType] = useState<'group' | 'individual'>('group');
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([
    { studentCode: '', name: '' },
  ]);
  const [memberLookupBusyIndex, setMemberLookupBusyIndex] = useState<number | null>(null);

  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<{
    name: string;
    groupName?: string;
    categoryPath: string;
    submittedAt: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    api
      .getPublicForm(slug)
      .then((data) => {
        if (!active) return;
        setFormMeta(data);
        const lockKey = `nexuscomp_submitted_${data.id}`;
        const existingLock = localStorage.getItem(lockKey);
        if (existingLock) {
          try {
            setSubmittedRecord(JSON.parse(existingLock));
          } catch {
            setSubmittedRecord({
              name: 'Student',
              categoryPath: data.categoryPath,
              submittedAt: new Date().toISOString(),
            });
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Form not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const handleLookupCode = async (codeOverride?: string) => {
    const code = (codeOverride ?? studentCode).trim().toUpperCase();
    if (!code) {
      setLookupStatus('');
      return;
    }
    setLookupBusy(true);
    setLookupStatus('');
    try {
      const profile = await api.lookupStudentByCode(code);
      setStudentCode(profile.studentCode);
      setName(profile.name);
      setClassName(profile.className);
      setPhone(profile.phone);
      setEmail(profile.email);
      setLookupStatus(`Loaded profile for ${profile.name} (${profile.className})`);
      setGroupMembers((prev) => {
        if (prev.length === 1 && !prev[0].studentCode && !prev[0].name) {
          return [{ studentCode: profile.studentCode, name: profile.name }];
        }
        return prev;
      });
    } catch {
      setLookupStatus('Student ID not found yet — you can fill your details below.');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleMemberCodeChange = (index: number, rawCode: string) => {
    const upper = rawCode.toUpperCase();
    setGroupMembers((prev) =>
      prev.map((m, i) => (i === index ? { ...m, studentCode: upper } : m))
    );
  };

  const handleLookupMemberCode = async (index: number) => {
    const target = groupMembers[index];
    const code = target?.studentCode.trim().toUpperCase();
    if (!code) return;
    setMemberLookupBusyIndex(index);
    try {
      const profile = await api.lookupStudentByCode(code);
      setGroupMembers((prev) =>
        prev.map((m, i) =>
          i === index
            ? { studentCode: profile.studentCode, name: profile.name }
            : m
        )
      );
    } catch {
      // Allow manual name entry if Register No isn't stored in studentProfiles
    } finally {
      setMemberLookupBusyIndex(null);
    }
  };

  useEffect(() => {
    if (studentCode && formMeta && !submittedRecord && !name) {
      void handleLookupCode(studentCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formMeta]);

  const handleDateChange = (value: string) => {
    setPromisedDeliveryAt(value);
    if (!formMeta) return;
    if (value) {
      const check = validatePromisedDeliveryBeforeDeadline(
        value,
        formMeta.folderDeadline
      );
      if (!check.valid) {
        setSubmitError(check.reason ?? 'Invalid date selected.');
      } else {
        setSubmitError('');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formMeta) return;

    const check = validatePromisedDeliveryBeforeDeadline(
      promisedDeliveryAt,
      formMeta.folderDeadline
    );
    if (!check.valid) {
      setSubmitError(check.reason ?? 'Please choose a valid delivery time.');
      return;
    }

    const useGroup = Boolean(formMeta.allowGroup && registrationType === 'group');
    const cleanGroupName = useGroup ? groupName.trim() : '';
    const cleanedMembers = useGroup
      ? groupMembers
          .map((m) => ({
            studentCode: m.studentCode.trim().toUpperCase(),
            name: m.name.trim(),
          }))
          .filter((m) => m.studentCode || m.name)
      : [];

    if (useGroup && !cleanGroupName) {
      setSubmitError('Please enter your Group Name.');
      return;
    }

    if (useGroup && cleanedMembers.length === 0) {
      setSubmitError(
        'Please add at least one group member with Register No and Name.'
      );
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const result = await api.submitPublicForm(slug, {
        studentCode: studentCode.trim().toUpperCase() || undefined,
        name: name.trim(),
        className: className.trim(),
        phone: phone.trim(),
        email: email.trim(),
        promisedDeliveryAt: promisedDeliveryAt.trim(),
        additionalNote: additionalNote.trim(),
        groupName: cleanGroupName || undefined,
        groupMembers: cleanedMembers.length > 0 ? cleanedMembers : undefined,
      });

      const receipt = {
        name: name.trim(),
        groupName: cleanGroupName || undefined,
        categoryPath: result.categoryPath,
        submittedAt: new Date().toISOString(),
      };
      localStorage.setItem(
        `nexuscomp_submitted_${formMeta.id}`,
        JSON.stringify(receipt)
      );
      setSubmittedRecord(receipt);
      await onSubmissionSuccess();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit registration.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={
        embedded
          ? 'text-slate-900 dark:text-slate-100'
          : 'min-h-screen bg-[#F4F7FA] px-4 py-8 text-slate-900 sm:py-12 dark:bg-[#0B0D12] dark:text-slate-100'
      }
    >
      <div className={embedded ? 'space-y-4' : 'mx-auto max-w-2xl space-y-5'}>
        {/* Top Bar (Standalone only) */}
        {!embedded && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111318] text-[#C3F44D] dark:bg-white dark:text-slate-950">
                <Trophy className="h-4 w-4" />
              </span>
              <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                NexusComp Registration
              </span>
            </div>

            <button
              type="button"
              onClick={onNavigateDashboard}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#14171F] dark:text-slate-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Portal
            </button>
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#14171F]">
            <p className="text-sm text-slate-500">Loading registration form...</p>
          </div>
        ) : loadError || !formMeta ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#14171F]">
            <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
            <h1 className="font-display mt-3 text-xl font-bold text-slate-900 dark:text-white">
              Form Unavailable
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {loadError || 'This competition form link is invalid or removed.'}
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-[#14171F]">
            {/* Dark Onyx Banner */}
            <div className="bg-[#111318] p-6 text-white sm:p-8">
              <div className="text-xs font-medium text-emerald-400">
                {formMeta.categoryPath}
              </div>
              <h1 className="font-display mt-1.5 text-2xl font-bold tracking-tight text-white">
                {formMeta.title}
              </h1>
              {formMeta.description && (
                <p className="mt-2 text-sm text-slate-300">
                  {formMeta.description}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-3">
                {formMeta.folderStartDate && (
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white">
                    <CalendarDays className="h-3.5 w-3.5 text-indigo-300" />
                    <span>Starts: {formatDateOnly(formMeta.folderStartDate)}</span>
                  </div>
                )}

                {formMeta.folderDeadline && (
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white">
                    <CalendarClock className="h-3.5 w-3.5 text-[#C3F44D]" />
                    <span>
                      Deadline: {formatDateTimeDisplay(formMeta.folderDeadline)}
                    </span>
                  </div>
                )}

                {formMeta.rulesUrl && (
                  <a
                    href={formMeta.rulesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#C3F44D] px-4 py-1.5 text-xs font-bold text-slate-950 transition-transform hover:-translate-y-0.5"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Rules
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="p-6 sm:p-8">
              {!formMeta.isActive ? (
                <div className="rounded-2xl bg-slate-100 p-6 text-center dark:bg-slate-900">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Registration Closed
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    The coordinator is no longer accepting new entries on this form.
                  </p>
                </div>
              ) : submittedRecord ? (
                <div
                  data-testid="already-submitted-card"
                  className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center dark:border-emerald-900/60 dark:bg-emerald-950/30"
                >
                  <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600 dark:text-emerald-400" />
                  <h2 className="font-display mt-3 text-xl font-bold text-slate-900 dark:text-white">
                    Registration Recorded
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                    Thank you, <span className="font-semibold">{submittedRecord.name}</span>
                    {submittedRecord.groupName
                      ? ` (${submittedRecord.groupName})`
                      : ''}
                    . Your entry for{' '}
                    <span className="font-semibold">{submittedRecord.categoryPath}</span> has been saved.
                  </p>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Only one submission per student is permitted on this form.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {submitError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-2xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {/* Student ID Auto-fill */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                    <label
                      htmlFor="pub-student-code"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Student ID (Optional — Links directly to &quot;Your Competitions&quot;)
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="pub-student-code"
                        type="text"
                        value={studentCode}
                        onChange={(e) => setStudentCode(e.target.value.toUpperCase())}
                        placeholder="e.g. NCSCIENC2008"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono-tabular text-sm uppercase text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void handleLookupCode()}
                        disabled={lookupBusy || !studentCode.trim()}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
                      >
                        <Search className="h-3.5 w-3.5" />
                        {lookupBusy ? 'Checking...' : 'Load ID'}
                      </button>
                    </div>
                    {lookupStatus && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <BadgeCheck className="h-3.5 w-3.5 shrink-0" />
                        {lookupStatus}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="pub-name"
                        className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Full Name *
                      </label>
                      <input
                        id="pub-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Kavindu Perera"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="pub-class"
                        className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Class *
                      </label>
                      <input
                        id="pub-class"
                        type="text"
                        required
                        value={className}
                        onChange={(e) => setClassName(e.target.value)}
                        placeholder="e.g. Grade 9-B"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="pub-phone"
                        className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Phone No *
                      </label>
                      <input
                        id="pub-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="077 123 4567"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="pub-email"
                        className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Gmail *
                      </label>
                      <input
                        id="pub-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="yourname@gmail.com"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="pub-delivery"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Before when can you submit / deliver your work? (Date & Time) *
                    </label>
                    <input
                      id="pub-delivery"
                      type="datetime-local"
                      required
                      max={toDatetimeLocalValue(formMeta.folderDeadline) || undefined}
                      value={promisedDeliveryAt}
                      onChange={(e) => handleDateChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    {formMeta.folderDeadline && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Must be strictly before the folder deadline:{' '}
                        <span className="font-semibold">
                          {formatDateTimeDisplay(formMeta.folderDeadline)}
                        </span>
                      </p>
                    )}
                  </div>

                  {formMeta.allowGroup && (
                    <div className="space-y-4 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                          <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                          Group / Team Details
                        </div>

                        <div className="inline-flex rounded-xl bg-white p-1 shadow-xs dark:bg-slate-900">
                          <button
                            type="button"
                            onClick={() => setRegistrationType('group')}
                            className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                              registrationType === 'group'
                                ? 'bg-[#111318] text-white dark:bg-white dark:text-slate-950'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                            }`}
                          >
                            Group Team
                          </button>
                          <button
                            type="button"
                            onClick={() => setRegistrationType('individual')}
                            className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                              registrationType === 'individual'
                                ? 'bg-[#111318] text-white dark:bg-white dark:text-slate-950'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                            }`}
                          >
                            Individual
                          </button>
                        </div>
                      </div>

                      {registrationType === 'group' && (
                        <>
                          <div>
                            <label
                              htmlFor="pub-group-name"
                              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                              Group Name *
                            </label>
                            <input
                              id="pub-group-name"
                              type="text"
                              required
                              value={groupName}
                              onChange={(e) => setGroupName(e.target.value)}
                              placeholder="e.g. Nalanda Robotics Alpha"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            />
                          </div>

                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                Team Members (Register No &amp; Name)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setGroupMembers((prev) => [
                                    ...prev,
                                    { studentCode: '', name: '' },
                                  ])
                                }
                                className="inline-flex items-center gap-1 rounded-full bg-[#111318] px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
                              >
                                <Plus className="h-3 w-3" />
                                Add Member
                              </button>
                            </div>

                            <div className="space-y-2">
                              {groupMembers.map((member, idx) => (
                                <div
                                  key={idx}
                                  className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 bg-white p-2.5 sm:grid-cols-[170px_1fr_auto] sm:items-center dark:border-slate-800 dark:bg-slate-900"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      aria-label={`Member ${idx + 1} Register No`}
                                      value={member.studentCode}
                                      onChange={(e) =>
                                        handleMemberCodeChange(idx, e.target.value)
                                      }
                                      onBlur={() => void handleLookupMemberCode(idx)}
                                      placeholder="NCSCIENC2008"
                                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono-tabular text-xs font-semibold uppercase text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleLookupMemberCode(idx)}
                                      disabled={
                                        memberLookupBusyIndex === idx ||
                                        !member.studentCode.trim()
                                      }
                                      aria-label={`Lookup member ${idx + 1} ID`}
                                      className="shrink-0 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                                    >
                                      <Search className="h-3.5 w-3.5" />
                                    </button>
                                  </div>

                                  <input
                                    type="text"
                                    aria-label={`Member ${idx + 1} Name`}
                                    value={member.name}
                                    onChange={(e) =>
                                      setGroupMembers((prev) =>
                                        prev.map((m, i) =>
                                          i === idx
                                            ? { ...m, name: e.target.value }
                                            : m
                                        )
                                      )
                                    }
                                    placeholder="Student Full Name"
                                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                  />

                                  {groupMembers.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setGroupMembers((prev) =>
                                          prev.filter((_, i) => i !== idx)
                                        )
                                      }
                                      aria-label={`Remove member ${idx + 1}`}
                                      className="inline-flex items-center justify-center rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="pub-note"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Additional Note
                    </label>
                    <textarea
                      id="pub-note"
                      rows={3}
                      value={additionalNote}
                      onChange={(e) => setAdditionalNote(e.target.value)}
                      placeholder="Any additional notes, project title, or team details..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Each student can submit this form only once.
                    </span>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-full bg-[#111318] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
                    >
                      {submitting ? 'Submitting...' : 'Submit Registration'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
