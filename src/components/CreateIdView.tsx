import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  BadgeCheck,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Link2,
  Lock,
  Mail,
  Phone,
  Plus,
  QrCode,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { StudentIdInviteLink, StudentProfile } from '../types.ts';
import { getIdInviteShareUrl } from '../utils/competitionLogic.ts';
import { downloadStudentIdCard } from '../utils/idCardCanvas.ts';

interface CreateIdViewProps {
  profiles: StudentProfile[];
  idInviteLinks: StudentIdInviteLink[];
  adminName: string;
  onCreateProfile: (payload: {
    name: string;
    className: string;
    examYear: string;
    phone: string;
    email: string;
  }) => Promise<StudentProfile>;
  onDeleteProfile: (id: string) => Promise<void>;
  onCreateIdInvite: (payload: {
    label?: string;
    createdBy?: string;
  }) => Promise<StudentIdInviteLink>;
  onDeleteIdInvite: (id: string) => Promise<void>;
  onPreviewStudent: (studentCode: string) => void;
  onNavigate: (to: string) => void;
}

export function CreateIdView({
  profiles,
  idInviteLinks,
  adminName,
  onCreateProfile,
  onDeleteProfile,
  onCreateIdInvite,
  onDeleteIdInvite,
  onPreviewStudent,
  onNavigate,
}: CreateIdViewProps) {
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [examYear, setExamYear] = useState('2008');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [selectedId, setSelectedId] = useState<string>(profiles[0]?.id ?? '');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloadingCard, setDownloadingCard] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // One-time Student ID Invite Link state
  const [inviteLabel, setInviteLabel] = useState('');
  const [inviteGenerating, setInviteGenerating] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  const selectedProfile = useMemo(
    () =>
      profiles.find((p) => p.id === selectedId) ?? profiles[0] ?? null,
    [profiles, selectedId]
  );

  useEffect(() => {
    if (!selectedProfile) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    const targetUrl = `${window.location.origin}/student?id=${encodeURIComponent(
      selectedProfile.studentCode
    )}`;
    QRCode.toDataURL(targetUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#111318',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [selectedProfile]);

  const sortedInviteLinks = useMemo(
    () =>
      [...idInviteLinks].sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      ),
    [idInviteLinks]
  );

  const filteredProfiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.studentCode.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.className.toLowerCase().includes(q) ||
        p.examYear.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
    );
  }, [profiles, query]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !name.trim() ||
      !className.trim() ||
      !examYear.trim() ||
      !phone.trim() ||
      !email.trim()
    ) {
      setError('Name, Class, Exam Year, Phone No, and Gmail are all required.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const created = await onCreateProfile({
        name: name.trim(),
        className: className.trim(),
        examYear: examYear.trim(),
        phone: phone.trim(),
        email: email.trim(),
      });
      setSelectedId(created.id);
      setName('');
      setClassName('');
      setPhone('');
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create Student ID.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setCopiedCode(code);
    }
  };

  const handleDownloadIdCard = async () => {
    if (!selectedProfile) return;
    setDownloadingCard(true);
    try {
      await downloadStudentIdCard(selectedProfile, qrDataUrl || undefined);
    } finally {
      setDownloadingCard(false);
    }
  };

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteGenerating(true);
    setInviteError('');
    try {
      const created = await onCreateIdInvite({
        label: inviteLabel.trim(),
        createdBy: adminName,
      });
      setInviteLabel('');
      const shareUrl = getIdInviteShareUrl(window.location.origin, created);
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedInviteId(created.id);
        setTimeout(() => setCopiedInviteId(null), 2500);
      } catch {
        // Ignore clipboard denial in headless contexts
      }
    } catch (err) {
      setInviteError(
        err instanceof Error ? err.message : 'Failed to generate registration link.'
      );
    } finally {
      setInviteGenerating(false);
    }
  };

  const handleCopyInviteLink = async (invite: StudentIdInviteLink) => {
    const shareUrl = getIdInviteShareUrl(window.location.origin, invite);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedInviteId(invite.id);
      setTimeout(() => setCopiedInviteId(null), 2000);
    } catch {
      setCopiedInviteId(invite.id);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          Create Student ID &amp; QR Pass
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Generate unique <span className="font-mono-tabular font-semibold">NCSCIENC</span> Student IDs with scannable QR codes saved to the database.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Create ID Form */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-[#14171F]">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111318] text-[#C3F44D] dark:bg-white dark:text-slate-950">
              <UserPlus className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Register New Student ID
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ID format automatically begins with NCSCIENC + Exam Year (e.g. NCSCIENC2008)
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="cid-name"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Student Name *
                </label>
                <input
                  id="cid-name"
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
                  htmlFor="cid-class"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Class *
                </label>
                <input
                  id="cid-class"
                  type="text"
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="e.g. Grade 10-A"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="cid-year"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Exam Year / Batch *
                </label>
                <input
                  id="cid-year"
                  type="text"
                  required
                  value={examYear}
                  onChange={(e) => setExamYear(e.target.value)}
                  placeholder="e.g. 2008 or 2026"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="cid-phone"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Phone No *
                </label>
                <input
                  id="cid-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="077 123 4567"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cid-email"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Gmail *
              </label>
              <input
                id="cid-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@gmail.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-full bg-[#111318] px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
              >
                <QrCode className="h-4 w-4 text-[#C3F44D] dark:text-emerald-600" />
                {saving ? 'Generating ID...' : 'Generate Student ID & QR'}
              </button>
            </div>
          </form>
        </section>

        {/* Live QR ID Card Preview */}
        <section className="flex flex-col justify-between rounded-3xl bg-[#111318] p-6 text-white lg:col-span-5">
          {selectedProfile ? (
            <>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wider text-[#C3F44D] uppercase">
                    NexusComp Student Pass
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Verified ID
                  </span>
                </div>

                <div className="mt-5 flex flex-col items-center rounded-2xl bg-white p-5 text-slate-900 sm:flex-row sm:items-start sm:gap-5">
                  <div className="shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR Code for ${selectedProfile.studentCode}`}
                        className="h-32 w-32 object-contain"
                      />
                    ) : (
                      <div className="flex h-32 w-32 items-center justify-center bg-slate-100 text-xs text-slate-400">
                        Generating QR
                      </div>
                    )}
                  </div>

                  <div className="mt-4 min-w-0 flex-1 text-center sm:mt-0 sm:text-left">
                    <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      Your Personal Student ID
                    </div>
                    <div className="font-mono-tabular text-lg font-extrabold tracking-tight text-red-600">
                      {selectedProfile.studentCode}
                    </div>
                    <div className="font-display mt-1 truncate text-base font-bold text-slate-900">
                      {selectedProfile.name}
                    </div>
                    <div className="text-xs font-medium text-slate-600">
                      {selectedProfile.className} · Exam Year {selectedProfile.examYear}
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-slate-600">
                      <div className="flex items-center justify-center gap-1.5 sm:justify-start">
                        <Phone className="h-3 w-3 text-slate-400" />
                        <span className="font-mono-tabular">{selectedProfile.phone}</span>
                      </div>
                      <div className="flex items-center justify-center gap-1.5 sm:justify-start">
                        <Mail className="h-3 w-3 text-slate-400" />
                        <span className="truncate">{selectedProfile.email}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadIdCard()}
                  disabled={downloadingCard}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-slate-200 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5 text-red-600" />
                  {downloadingCard ? 'Rendering PNG...' : 'Download ID Card'}
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy(selectedProfile.studentCode)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  {copiedCode === selectedProfile.studentCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied ID
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy ID
                    </>
                  )}
                </button>

                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`${selectedProfile.studentCode}-qr.png`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    QR Only
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => onPreviewStudent(selectedProfile.studentCode)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#C3F44D] px-4 py-2 text-xs font-bold text-slate-950 hover:opacity-90"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Open Portal
                </button>
              </div>
            </>
          ) : (
            <div className="flex h-full items-center justify-center py-12 text-center text-sm text-slate-400">
              Create your first Student ID to preview its pass and QR code.
            </div>
          )}
        </section>
      </div>

      {/* One-Time Student ID Registration Link Generator */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#14171F]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Link2 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Send One-Time Student ID Form Link
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Generate a single-use link to send to a student. Once filled and submitted, the form permanently disappears, shows their NCSCIENC ID &amp; QR pass, and saves all details to the Student Database.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleGenerateInvite}
            className="flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              value={inviteLabel}
              onChange={(e) => setInviteLabel(e.target.value)}
              placeholder="Optional note (e.g. Grade 10-A / Kavindu)"
              aria-label="Optional invite link note"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-slate-900 sm:w-64 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={inviteGenerating}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#111318] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap dark:bg-white dark:text-slate-950"
            >
              <Plus className="h-4 w-4 text-[#C3F44D] dark:text-emerald-600" />
              {inviteGenerating ? 'Generating Link...' : 'Generate One-Time ID Link'}
            </button>
          </form>
        </div>

        {inviteError && (
          <div className="mt-3 rounded-xl bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
            {inviteError}
          </div>
        )}

        <div className="mt-5">
          {sortedInviteLinks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              No one-time ID links generated yet. Click &quot;Generate One-Time ID Link&quot; above whenever you want to send a new student registration link.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
              {sortedInviteLinks.map((invite) => {
                const shareUrl = getIdInviteShareUrl(window.location.origin, invite);
                const isUsed = invite.status === 'used';
                return (
                  <div
                    key={invite.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {isUsed ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-400">
                            <Lock className="h-3.5 w-3.5 text-red-500" />
                            Used · Permanently Locked
                          </span>
                        ) : (
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            Active · Ready for Student
                          </span>
                        )}
                        {invite.label && (
                          <>
                            <span aria-hidden="true" className="text-slate-400">·</span>
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              {invite.label}
                            </span>
                          </>
                        )}
                        {isUsed && invite.studentCode && (
                          <>
                            <span aria-hidden="true" className="text-slate-400">·</span>
                            <span className="font-mono-tabular font-bold text-red-600 dark:text-red-400">
                              {invite.studentCode}
                            </span>
                            {invite.submittedName && (
                              <span className="text-slate-600 dark:text-slate-300">
                                ({invite.submittedName})
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      <div className="truncate font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        {shareUrl}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {!isUsed && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleCopyInviteLink(invite)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#111318] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
                          >
                            {copiedInviteId === invite.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[#C3F44D] dark:text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                Copy Link
                              </>
                            )}
                          </button>
                          <a
                            href={`/register-id/${invite.token}`}
                            onClick={(e) => {
                              e.preventDefault();
                              onNavigate(`/register-id/${invite.token}`);
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Open
                          </a>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeleteIdInvite(invite.id)}
                        aria-label={`Delete invite link ${invite.token}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Directory Table */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#14171F]">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Registered Student IDs
              <span className="ml-2 text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                ({filteredProfiles.length})
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any student row to display their QR pass or preview their student portal.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 sm:w-72 dark:border-slate-800 dark:bg-slate-900">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search NCSCIENC ID or name..."
              className="w-full bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
            />
          </div>
        </div>

        {filteredProfiles.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No matching student IDs found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-4 pl-3">Student ID</th>
                  <th className="py-3 pr-4">Name</th>
                  <th className="py-3 pr-4">Class</th>
                  <th className="py-3 pr-4">Exam Year</th>
                  <th className="py-3 pr-4">Phone</th>
                  <th className="py-3 pr-4">Gmail</th>
                  <th className="py-3 pr-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredProfiles.map((p) => {
                  const isSelected = selectedProfile?.id === p.id;
                  return (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedId(p.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/25'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-900/40'
                      }`}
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
                      <td
                        className="py-3.5 pr-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(p.id)}
                          aria-label={`View QR for ${p.studentCode}`}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <QrCode className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreviewStudent(p.studentCode)}
                          aria-label={`Preview portal as ${p.name}`}
                          className="ml-1 rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProfile(p.id)}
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
        )}
      </section>
    </div>
  );
}
