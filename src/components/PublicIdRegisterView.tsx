import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Check,
  Copy,
  Download,
  GraduationCap,
  Lock,
  QrCode,
  ShieldAlert,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { api } from '../api/client.ts';
import type { StudentProfile } from '../types.ts';
import { downloadStudentIdCard } from '../utils/idCardCanvas.ts';

interface PublicIdRegisterViewProps {
  token: string;
  onEnterStudentPortal: (profile: StudentProfile) => void;
  onGoToStudentLogin: () => void;
}

export function PublicIdRegisterView({
  token,
  onEnterStudentPortal,
  onGoToStudentLogin,
}: PublicIdRegisterViewProps) {
  const [inviteStatus, setInviteStatus] = useState<'loading' | 'active' | 'used' | 'error'>(
    'loading'
  );
  const [inviteLabel, setInviteLabel] = useState('');
  const [usedAt, setUsedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');

  // Form fields (exact fields matching Register New Student ID)
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [examYear, setExamYear] = useState('2008');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Immediately after submission in this session, show the issued ID & QR pass
  const [issuedProfile, setIssuedProfile] = useState<StudentProfile | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [downloadingCard, setDownloadingCard] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    let active = true;
    setInviteStatus('loading');
    setLoadError('');

    api
      .getPublicIdInvite(token)
      .then((res) => {
        if (!active) return;
        if (res.status === 'used') {
          setUsedAt(res.usedAt ?? null);
          setInviteStatus('used');
        } else {
          setInviteLabel(res.label ?? '');
          setInviteStatus('active');
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Student ID registration link not found.'
        );
        setInviteStatus('error');
      });

    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!issuedProfile) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    const portalUrl = `${window.location.origin}/student?id=${encodeURIComponent(
      issuedProfile.studentCode
    )}`;
    QRCode.toDataURL(portalUrl, {
      width: 260,
      margin: 2,
      color: { dark: '#111318', light: '#FFFFFF' },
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
  }, [issuedProfile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !name.trim() ||
      !className.trim() ||
      !examYear.trim() ||
      !phone.trim() ||
      !email.trim()
    ) {
      setSubmitError('Name, Class, Exam Year, Phone No, and Gmail are all required.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const result = await api.submitPublicIdInvite(token, {
        name: name.trim(),
        className: className.trim(),
        examYear: examYear.trim(),
        phone: phone.trim(),
        email: email.trim(),
      });
      setIssuedProfile(result.profile);
      setInviteStatus('used');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to complete registration.';
      if (msg.toLowerCase().includes('already been submitted')) {
        setInviteStatus('used');
      } else {
        setSubmitError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(true);
    }
  };

  const handleDownloadIdCard = async () => {
    if (!issuedProfile) return;
    setDownloadingCard(true);
    try {
      await downloadStudentIdCard(issuedProfile, qrDataUrl || undefined);
    } finally {
      setDownloadingCard(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] px-4 py-8 text-slate-900 sm:py-12 dark:bg-[#0B0D12] dark:text-slate-100">
      <div className="mx-auto max-w-2xl space-y-5">
        {/* Top Brand Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111318] text-[#C3F44D] dark:bg-white dark:text-slate-950">
              <Trophy className="h-4 w-4" />
            </span>
            <span className="font-display text-base font-bold text-slate-900 dark:text-white">
              NexusComp Student ID
            </span>
          </div>

          <button
            type="button"
            onClick={onGoToStudentLogin}
            className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-4 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:bg-[#14171F] dark:text-red-300"
          >
            <GraduationCap className="h-3.5 w-3.5" />
            Student Login
          </button>
        </div>

        {/* 1. Loading */}
        {inviteStatus === 'loading' ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#14171F]">
            <p className="text-sm font-medium text-slate-500">
              Verifying registration link...
            </p>
          </div>
        ) : issuedProfile ? (
          /* 2. Issued Student ID & QR Pass (shown immediately on submit; form is completely removed) */
          <section
            data-testid="issued-student-id-card"
            className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-[#14171F]"
          >
            <div className="bg-[#111318] p-6 text-white sm:p-8">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#C3F44D]">
                  Registration Complete
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                  <BadgeCheck className="h-4 w-4" />
                  Saved to Database
                </span>
              </div>
              <h1 className="font-display mt-2 text-2xl font-bold tracking-tight text-white">
                Your Student ID is Ready
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                Save or download your QR pass below. Use your{' '}
                <span className="font-mono-tabular font-semibold text-white">
                  {issuedProfile.studentCode}
                </span>{' '}
                ID anytime to log into the Student Portal.
              </p>

              {/* Pass Card */}
              <div className="mt-6 flex flex-col items-center rounded-2xl bg-white p-5 text-slate-900 sm:flex-row sm:items-start sm:gap-6">
                <div className="shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR Code for ${issuedProfile.studentCode}`}
                      className="h-36 w-36 object-contain"
                    />
                  ) : (
                    <div className="flex h-36 w-36 items-center justify-center bg-slate-100 text-xs text-slate-400">
                      Generating QR...
                    </div>
                  )}
                </div>

                <div className="mt-4 min-w-0 flex-1 text-center sm:mt-0 sm:text-left">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Your Personal Student ID
                  </div>
                  <div
                    data-testid="issued-student-code"
                    className="font-mono-tabular mt-0.5 text-2xl font-extrabold tracking-tight text-red-600"
                  >
                    {issuedProfile.studentCode}
                  </div>
                  <div className="font-display mt-1.5 text-lg font-bold text-slate-900">
                    {issuedProfile.name}
                  </div>
                  <div className="text-xs font-medium text-slate-600">
                    {issuedProfile.className} · Exam Year {issuedProfile.examYear}
                  </div>
                  <div className="mt-2.5 space-y-0.5 text-xs text-slate-600">
                    <div className="font-mono-tabular">{issuedProfile.phone}</div>
                    <div className="truncate">{issuedProfile.email}</div>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleDownloadIdCard()}
                  disabled={downloadingCard}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#C3F44D] px-4 py-2.5 text-xs font-bold text-slate-950 hover:opacity-90 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloadingCard ? 'Preparing Image...' : 'Download ID Card'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyCode(issuedProfile.studentCode)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-slate-200"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied ID
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Student ID
                    </>
                  )}
                </button>

                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`${issuedProfile.studentCode}-qr.png`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    QR Only
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => onEnterStudentPortal(issuedProfile)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-red-700"
                >
                  Enter Student Portal
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="bg-emerald-50/70 px-6 py-4 text-xs font-medium text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
              This one-time registration link is now permanently locked and cannot be opened again.
            </div>
          </section>
        ) : inviteStatus === 'used' ? (
          /* 3. Link Already Used — Form NEVER rendered again */
          <div
            data-testid="invite-link-locked-card"
            className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10 dark:border-slate-800 dark:bg-[#14171F]"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
              <Lock className="h-7 w-7" />
            </div>
            <h1 className="font-display mt-4 text-xl font-bold text-slate-900 dark:text-white">
              Registration Link Already Used
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
              This one-time Student ID link has already been submitted and permanently closed. The form is no longer available.
            </p>
            {usedAt && (
              <p className="mt-2 font-mono-tabular text-xs text-slate-400">
                Closed at {new Date(usedAt).toLocaleString()}
              </p>
            )}
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={onGoToStudentLogin}
                className="inline-flex items-center gap-2 rounded-full bg-red-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-red-700"
              >
                <GraduationCap className="h-4 w-4" />
                Log In with Your Student ID
              </button>
            </div>
          </div>
        ) : inviteStatus === 'error' ? (
          /* 4. Invalid Link */
          <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#14171F]">
            <ShieldAlert className="mx-auto h-10 w-10 text-red-500" />
            <h1 className="font-display mt-3 text-xl font-bold text-slate-900 dark:text-white">
              Registration Link Unavailable
            </h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              {loadError || 'This link is invalid or has been removed by a coordinator.'}
            </p>
            <button
              type="button"
              onClick={onGoToStudentLogin}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#111318] px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
            >
              Go to Student Login
            </button>
          </div>
        ) : (
          /* 5. Active One-Time Student ID Registration Form */
          <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-[#14171F]">
            <div className="bg-[#111318] p-6 text-white sm:p-7">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-950">
                  <UserPlus className="h-5 w-5" />
                </span>
                <div>
                  <h1 className="font-display text-xl font-bold tracking-tight text-white">
                    Register New Student ID
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-300">
                    ID format automatically begins with NCSCIENC + Exam Year (e.g. NCSCIENC2008)
                  </p>
                </div>
              </div>
              {inviteLabel && (
                <div className="mt-3 text-xs font-medium text-[#C3F44D]">
                  Batch / Note: {inviteLabel}
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6 sm:p-7">
              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="invite-name"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Student Name *
                  </label>
                  <input
                    id="invite-name"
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
                    htmlFor="invite-class"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Class *
                  </label>
                  <input
                    id="invite-class"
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
                    htmlFor="invite-year"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Exam Year / Batch *
                  </label>
                  <input
                    id="invite-year"
                    type="text"
                    required
                    value={examYear}
                    onChange={(e) => setExamYear(e.target.value)}
                    placeholder="2008"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="invite-phone"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Phone No *
                  </label>
                  <input
                    id="invite-phone"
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
                  htmlFor="invite-email"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Gmail *
                </label>
                <input
                  id="invite-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@gmail.com"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Single-use link — locks permanently once you submit.
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#111318] px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
                >
                  <QrCode className="h-4 w-4 text-[#C3F44D] dark:text-emerald-600" />
                  {submitting ? 'Generating Your ID...' : 'Generate Student ID & QR'}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
