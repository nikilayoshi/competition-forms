import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowUpRight,
  BellRing,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Flame,
  GraduationCap,
  LayoutGrid,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Phone,
  QrCode,
  Shield,
  Sparkles,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  CompetitionForm,
  CompetitionPost,
  FolderNode,
  ReminderTier,
  StudentEntry,
  StudentProfile,
} from '../types.ts';
import {
  COORDINATOR_CONTACTS,
  NCSS_INFORMATION,
  buildCoordinatorWhatsAppMessage,
  buildCoordinatorWhatsAppUrl,
  extractInternalFormSlug,
  formatCountdownLabel,
  getStudentRegisteredCompetitions,
} from '../utils/competitionLogic.ts';
import { downloadStudentIdCard } from '../utils/idCardCanvas.ts';
import { Modal } from './Modal.tsx';
import { PublicFormView } from './PublicFormView.tsx';

interface StudentPortalViewProps {
  activeView: 'student-dashboard' | 'student-competitions' | 'student-available';
  profile: StudentProfile;
  allProfiles: StudentProfile[];
  isCoordinatorPreview: boolean;
  folders: FolderNode[];
  students: StudentEntry[];
  forms: CompetitionForm[];
  posts: CompetitionPost[];
  onRefreshState: () => Promise<void>;
  onNavigate: (to: string) => void;
  onSelectPreviewStudent: (studentCode: string) => void;
  onBackToAdmin: () => void;
  onSignOut: () => void;
}

function formatDateOnly(iso: string | null): string {
  if (!iso) return 'Not set';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso.trim())
    ? new Date(`${iso.trim()}T00:00:00`)
    : new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getTierReminderMessage(tier: ReminderTier | null, daysRemaining: number | null): string {
  if (tier === 'overdue') return 'Deadline passed — check with coordinator';
  if (tier === '1d') return '1 Day Reminder — Compete very soon!';
  if (tier === '3d') return '3 Days Reminder — Finalize your preparation';
  if (tier === '7d') return '7 Days Reminder — 1 week left to compete';
  if (tier === '10d') return '10 Days Reminder — Upcoming competition';
  if (daysRemaining !== null) return `${daysRemaining} days remaining`;
  return 'Registered competition';
}

export function StudentPortalView({
  activeView,
  profile,
  allProfiles,
  isCoordinatorPreview,
  folders,
  students,
  forms,
  posts,
  onRefreshState,
  onNavigate,
  onSelectPreviewStudent,
  onBackToAdmin,
  onSignOut,
}: StudentPortalViewProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [applyModalPost, setApplyModalPost] = useState<CompetitionPost | null>(null);
  const [applyMode, setApplyMode] = useState<'form' | 'whatsapp'>('form');
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [downloadingCard, setDownloadingCard] = useState(false);

  const openApplyModal = (post: CompetitionPost) => {
    setApplyModalPost(post);
    setApplyMode(post.registrationFormUrl ? 'form' : 'whatsapp');
  };

  const embeddedSlug = useMemo(() => {
    if (!applyModalPost?.registrationFormUrl) return null;
    return extractInternalFormSlug(applyModalPost.registrationFormUrl, forms);
  }, [applyModalPost, forms]);

  const nowMs = Date.now();

  const registeredItems = useMemo(
    () =>
      getStudentRegisteredCompetitions(
        profile,
        folders,
        students,
        forms,
        nowMs
      ),
    [profile, folders, students, forms, nowMs]
  );

  const activePosts = useMemo(
    () => posts.filter((p) => p.isActive),
    [posts]
  );

  const urgentItems = useMemo(
    () =>
      registeredItems.filter(
        (item) => item.tier !== null && item.tier !== 'upcoming'
      ),
    [registeredItems]
  );

  const leftToCompeteCount = useMemo(
    () =>
      registeredItems.filter(
        (item) => item.tier !== 'overdue'
      ).length,
    [registeredItems]
  );

  useEffect(() => {
    if (!qrModalOpen) return;
    let active = true;
    const url = `${window.location.origin}/student?id=${encodeURIComponent(
      profile.studentCode
    )}`;
    QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: { dark: '#991B1B', light: '#FFFFFF' },
    })
      .then((res) => {
        if (active) setQrDataUrl(res);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrModalOpen, profile.studentCode]);

  const navItems: {
    id: 'student-dashboard' | 'student-competitions' | 'student-available';
    label: string;
    to: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'student-dashboard',
      label: 'Student Dashboard',
      to: '/student',
      icon: LayoutGrid,
    },
    {
      id: 'student-competitions',
      label: 'Your Competitions',
      to: '/student/competitions',
      icon: Trophy,
      badge: registeredItems.length,
    },
    {
      id: 'student-available',
      label: 'Available Competitions',
      to: '/student/available',
      icon: Sparkles,
      badge: activePosts.length,
    },
  ];

  const handleNavClick = (e: React.MouseEvent, to: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(to);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-y-auto bg-[#B91C1C] px-4 py-6 text-white">
      <div>
        <div className="mb-8 flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-red-700 shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display truncate text-base font-bold tracking-tight text-white">
              NexusComp
            </div>
            <div className="truncate text-xs text-red-100">
              Student Competition Portal
            </div>
          </div>
        </div>

        <nav aria-label="Student navigation" className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <a
                key={item.id}
                href={item.to}
                onClick={(e) => handleNavClick(e, item.to)}
                className={`flex items-center justify-between rounded-2xl px-3.5 py-3 text-[13px] font-semibold ${
                  active
                    ? 'bg-white text-red-700 shadow-sm'
                    : 'text-red-50 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={`h-[17px] w-[17px] shrink-0 ${
                      active ? 'text-red-700' : 'text-red-100'
                    }`}
                  />
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`ml-1.5 inline-flex min-w-[22px] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                      active
                        ? 'bg-red-600 text-white'
                        : 'bg-white/20 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </a>
            );
          })}
        </nav>
      </div>

      <div className="mt-6 space-y-3">
        <button
          type="button"
          onClick={() => setQrModalOpen(true)}
          className="w-full rounded-2xl bg-white p-4 text-left text-slate-900 shadow-sm transition-transform hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-tabular text-xs font-extrabold text-red-600">
              {profile.studentCode}
            </span>
            <QrCode className="h-4 w-4 text-red-600" />
          </div>
          <div className="font-display mt-1 truncate text-sm font-bold text-slate-900">
            {profile.name}
          </div>
          <div className="truncate text-xs text-slate-500">
            {profile.className} · Tap for QR Pass
          </div>
        </button>

        {isCoordinatorPreview && (
          <button
            type="button"
            onClick={onBackToAdmin}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/30 bg-red-900/50 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-red-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Coordinator Hub
          </button>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/25 px-3.5 py-2 text-xs font-semibold text-red-100 hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  const headerTitle =
    activeView === 'student-dashboard'
      ? 'Student Dashboard'
      : activeView === 'student-competitions'
      ? 'Your Competitions'
      : 'Available Competitions';

  return (
    <div className="flex min-h-screen bg-[#FEF2F2] text-slate-900">
      {/* Desktop Red Sidebar */}
      <aside className="hidden w-[272px] shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw]">
            {sidebarContent}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close student navigation menu"
              className="absolute top-4 right-3 rounded-lg p-1.5 text-red-100 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top White Bar */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-red-100 bg-white/95 px-4 py-3.5 backdrop-blur-sm sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open student navigation menu"
              className="rounded-xl border border-red-200 p-2 text-red-700 hover:bg-red-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0 text-sm">
              <span className="hidden text-slate-400 sm:inline">Student Hub / </span>
              <span className="font-semibold text-red-700">{headerTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isCoordinatorPreview && allProfiles.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Switch preview student"
                  value={profile.studentCode}
                  onChange={(e) => onSelectPreviewStudent(e.target.value)}
                  className="max-w-[165px] rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 outline-none"
                >
                  {allProfiles.map((p) => (
                    <option key={p.id} value={p.studentCode}>
                      {p.studentCode} · {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onBackToAdmin}
                  className="hidden rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 sm:inline-flex"
                >
                  Admin Hub
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              aria-label={`Open QR Pass for ${profile.studentCode}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-3 py-1.5 font-mono-tabular text-xs font-bold text-red-700 hover:bg-red-50"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{profile.studentCode}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 space-y-6 px-4 py-6 sm:px-8 sm:py-8">
          {/* Student Dashboard View */}
          {activeView === 'student-dashboard' && (
            <>
              {/* Hero Welcome Banner */}
              <section className="rounded-3xl bg-gradient-to-r from-red-600 to-red-700 p-6 text-white shadow-sm sm:p-8">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-red-100">
                      {profile.studentCode} · {profile.className} · Exam {profile.examYear}
                    </div>
                    <h1 className="font-display mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
                      Welcome, {profile.name}
                    </h1>
                    <p className="mt-1.5 text-sm text-red-100">
                      You have{' '}
                      <span className="font-bold text-white">
                        {leftToCompeteCount}
                      </span>{' '}
                      {leftToCompeteCount === 1
                        ? 'active competition'
                        : 'active competitions'}{' '}
                      ahead to compete in. Stay sharp for your upcoming rounds!
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onNavigate('/student/competitions')}
                      className="rounded-full bg-white px-4 py-2.5 text-xs font-bold text-red-700 transition-colors hover:bg-red-50"
                    >
                      Your Competitions ({registeredItems.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/student/available')}
                      className="rounded-full border border-white/40 bg-red-800/40 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-red-800"
                    >
                      Browse Available ({activePosts.length})
                    </button>
                  </div>
                </div>
              </section>

              {/* 3 Red & White KPI Cards */}
              <section
                aria-label="Student competition summary"
                className="grid grid-cols-1 gap-4 sm:grid-cols-3"
              >
                <button
                  type="button"
                  onClick={() => onNavigate('/student/competitions')}
                  className="rounded-3xl border border-red-100 bg-white p-5 text-left transition-colors hover:border-red-300"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-600">
                      Competitions Left
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-600">
                      <Trophy className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-display text-3xl font-bold text-red-700 tabular-nums">
                      {leftToCompeteCount}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      of {registeredItems.length} registered
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Open Your Competitions for rules &amp; schedules
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('/student/competitions')}
                  className="rounded-3xl border border-red-100 bg-white p-5 text-left transition-colors hover:border-red-300"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-600">
                      10/7/3/1-Day Alerts
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-600">
                      <BellRing className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-display text-3xl font-bold text-red-700 tabular-nums">
                      {urgentItems.length}
                    </span>
                    <span className="text-xs font-semibold text-red-600">
                      Due soon
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Automatic 10, 7, 3, and 1-day compete alerts
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('/student/available')}
                  className="rounded-3xl border border-red-100 bg-white p-5 text-left transition-colors hover:border-red-300"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-600">
                      Available Competitions
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-600">
                      <Sparkles className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-display text-3xl font-bold text-red-700 tabular-nums">
                      {activePosts.length}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      Open to apply
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Apply with embedded form or coordinator WhatsApp
                  </p>
                </button>
              </section>

              {/* Student Profile & NCSS Information */}
              <section
                aria-label="Student profile and NCSS information"
                className="grid grid-cols-1 gap-4 lg:grid-cols-2"
              >
                {/* Personal Student ID Card Summary */}
                <div className="flex flex-col justify-between rounded-3xl border border-red-100 bg-white p-6">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold tracking-wide text-red-600 uppercase">
                        Your Student Profile
                      </span>
                      <span className="font-mono-tabular rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-red-700">
                        {profile.studentCode}
                      </span>
                    </div>

                    <h2 className="font-display mt-2 text-xl font-bold text-slate-900">
                      {profile.name}
                    </h2>
                    <p className="text-xs font-medium text-slate-500">
                      {profile.className} · Exam Year {profile.examYear}
                    </p>

                    <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-2xl bg-red-50/50 p-3.5 text-xs sm:grid-cols-2">
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">
                          Phone Number
                        </div>
                        <div className="font-mono-tabular mt-0.5 font-semibold text-slate-900">
                          {profile.phone}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-slate-500">
                          Gmail Address
                        </div>
                        <div className="mt-0.5 truncate font-semibold text-slate-900">
                          {profile.email}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-red-100 pt-3.5">
                    <button
                      type="button"
                      onClick={() => setQrModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-red-700"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Open QR Pass &amp; Download ID
                    </button>
                  </div>
                </div>

                {/* NCSS Information Card */}
                <div className="flex flex-col justify-between rounded-3xl border border-red-200/80 bg-gradient-to-br from-white to-red-50/60 p-6">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-red-700 uppercase">
                        <Shield className="h-3.5 w-3.5" />
                        NCSS Information
                      </span>
                      <span className="text-[11px] font-semibold text-red-600">
                        Nalanda College Science Society
                      </span>
                    </div>

                    <h2 className="font-display mt-2 text-xl font-bold text-slate-900">
                      Official Society Contacts
                    </h2>

                    <div className="mt-4 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-100 bg-white px-3.5 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                            <UserCheck className="h-4 w-4" />
                          </span>
                          <div>
                            <div className="text-[11px] font-medium text-slate-500">
                              President&apos;s Name
                            </div>
                            <div className="font-display text-sm font-bold text-slate-900">
                              {NCSS_INFORMATION.presidentName}
                            </div>
                          </div>
                        </div>
                        <a
                          href={`tel:${NCSS_INFORMATION.presidentPhoneTel}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 font-mono-tabular text-xs font-bold text-red-700 hover:bg-red-100"
                        >
                          <Phone className="h-3 w-3" />
                          {NCSS_INFORMATION.presidentPhone}
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-100 bg-white px-3.5 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                            <GraduationCap className="h-4 w-4" />
                          </span>
                          <div>
                            <div className="text-[11px] font-medium text-slate-500">
                              TIC Name
                            </div>
                            <div className="font-display text-sm font-bold text-slate-900">
                              {NCSS_INFORMATION.ticName}
                            </div>
                          </div>
                        </div>
                        <a
                          href={`tel:${NCSS_INFORMATION.ticPhoneTel}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 font-mono-tabular text-xs font-bold text-red-700 hover:bg-red-100"
                        >
                          <Phone className="h-3 w-3" />
                          {NCSS_INFORMATION.ticPhone}
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-100 bg-white px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                            <Mail className="h-4 w-4" />
                          </span>
                          <div>
                            <div className="text-[11px] font-medium text-slate-500">
                              COMP Email
                            </div>
                            <a
                              href={`mailto:${NCSS_INFORMATION.compEmail}`}
                              className="font-mono-tabular text-xs font-bold text-red-700 hover:underline sm:text-sm"
                            >
                              {NCSS_INFORMATION.compEmail}
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Compete Reminders Section (10, 7, 3, 1 Days) */}
              <section className="rounded-3xl border border-red-100 bg-white p-6">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Competition Day Reminders (10 / 7 / 3 / 1 Days)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Get ready before your registered competition dates arrive.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/student/competitions')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:underline"
                  >
                    View all
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {registeredItems.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-red-200 bg-red-50/40 p-8 text-center">
                    <p className="text-sm font-semibold text-slate-700">
                      You have not registered for any competitions yet.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Check Available Competitions to apply via coordinator WhatsApp or submit a registration link.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('/student/available')}
                      className="mt-4 rounded-full bg-red-600 px-5 py-2 text-xs font-bold text-white hover:bg-red-700"
                    >
                      Explore Available Competitions
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {registeredItems.map((item) => {
                      const isCritical =
                        item.tier === '1d' || item.tier === '3d' || item.tier === 'overdue';
                      return (
                        <div
                          key={item.entry.id}
                          className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                            isCritical
                              ? 'border-red-300 bg-red-50/70'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span
                                className={`inline-flex items-center gap-1 font-bold ${
                                  isCritical ? 'text-red-700' : 'text-red-600'
                                }`}
                              >
                                <Flame className="h-3.5 w-3.5" />
                                {getTierReminderMessage(item.tier, item.daysRemaining)}
                              </span>
                              {item.deadlineMs !== null && (
                                <>
                                  <span aria-hidden="true" className="text-slate-400">
                                    ·
                                  </span>
                                  <span className="font-mono-tabular font-semibold text-slate-700">
                                    {formatCountdownLabel(item.deadlineMs - nowMs)}
                                  </span>
                                </>
                              )}
                            </div>

                            <h3 className="font-display mt-1 text-base font-bold text-slate-900">
                              {item.folder.name}
                            </h3>
                            <p className="truncate text-xs text-slate-500">
                              {item.categoryPath}
                              {item.entry.groupName ? ` · Group: ${item.entry.groupName}` : ''}
                              {item.folder.deadline
                                ? ` · Deadline ${formatDateTime(item.folder.deadline)}`
                                : ''}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {item.rulesUrl && (
                              <a
                                href={item.rulesUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                                Rules
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {/* Your Competitions Page */}
          {activeView === 'student-competitions' && (
            <section className="space-y-4">
              <div className="rounded-3xl border border-red-100 bg-white p-6">
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Your Registered Competitions
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Competitions linked to Student ID{' '}
                  <span className="font-mono-tabular font-bold text-red-600">
                    {profile.studentCode}
                  </span>{' '}
                  with official rules and deadlines.
                </p>
              </div>

              {registeredItems.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-red-200 bg-white p-10 text-center">
                  <Trophy className="mx-auto h-10 w-10 text-red-400" />
                  <h2 className="font-display mt-3 text-lg font-bold text-slate-900">
                    No Competitions Linked Yet
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Once you submit a registration form with your Student ID or apply via coordinator, your competitions appear here.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/student/available')}
                    className="mt-4 rounded-full bg-red-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-red-700"
                  >
                    View Available Competitions
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {registeredItems.map((item) => (
                    <article
                      key={item.entry.id}
                      className="flex flex-col justify-between rounded-3xl border border-red-100 bg-white p-6"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-red-600">
                            {getTierReminderMessage(item.tier, item.daysRemaining)}
                          </span>
                          {item.deadlineMs !== null && (
                            <span className="font-mono-tabular font-bold text-slate-800">
                              {formatCountdownLabel(item.deadlineMs - nowMs)}
                            </span>
                          )}
                        </div>

                        <h2 className="font-display mt-2 text-lg font-bold text-slate-900">
                          {item.folder.name}
                        </h2>
                        <p className="text-xs font-medium text-slate-500">
                          {item.categoryPath}
                        </p>

                        <div className="mt-4 space-y-2 rounded-2xl bg-red-50/50 p-3.5 text-xs">
                          {item.folder.startDate && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-slate-500">
                                <CalendarDays className="h-3.5 w-3.5 text-red-500" />
                                Start Date
                              </span>
                              <span className="font-mono-tabular font-semibold text-slate-800">
                                {formatDateOnly(item.folder.startDate)}
                              </span>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-slate-500">
                              <CalendarClock className="h-3.5 w-3.5 text-red-500" />
                              Competition Deadline
                            </span>
                            <span className="font-mono-tabular font-semibold text-slate-800">
                              {formatDateTime(item.folder.deadline)}
                            </span>
                          </div>

                          {item.entry.promisedDeliveryAt && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">Your Delivery Target</span>
                              <span className="font-mono-tabular font-semibold text-red-700">
                                {formatDateTime(item.entry.promisedDeliveryAt)}
                              </span>
                            </div>
                          )}
                        </div>

                        {item.entry.groupName && (
                          <div className="mt-3 rounded-2xl border border-red-100 bg-white p-3 text-xs">
                            <div className="font-bold text-red-700">
                              Group: {item.entry.groupName}
                            </div>
                            {item.entry.groupMembers &&
                              item.entry.groupMembers.length > 0 && (
                                <div className="mt-1.5 space-y-1 text-slate-700">
                                  {item.entry.groupMembers.map((m, idx) => (
                                    <div key={idx} className="flex items-center gap-2">
                                      {m.studentCode && (
                                        <span className="font-mono-tabular font-bold text-red-600">
                                          {m.studentCode}
                                        </span>
                                      )}
                                      <span className="font-medium">{m.name}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                          </div>
                        )}

                        {item.entry.additionalNote && (
                          <p className="mt-3 text-xs text-slate-600">
                            Note: {item.entry.additionalNote}
                          </p>
                        )}
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-red-100 pt-3.5">
                        {item.rulesUrl ? (
                          <a
                            href={item.rulesUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-red-700"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            View Rules
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Rules link will be shared by coordinator
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Available Competitions Page */}
          {activeView === 'student-available' && (
            <section className="space-y-4">
              <div className="rounded-3xl border border-red-100 bg-white p-6">
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Available Competitions
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Browse open competitions, read the rules, and tap &quot;Apply Now&quot; to message a coordinator on WhatsApp with your details automatically filled.
                </p>
              </div>

              {activePosts.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-red-200 bg-white p-10 text-center">
                  <Sparkles className="mx-auto h-10 w-10 text-red-400" />
                  <h2 className="font-display mt-3 text-lg font-bold text-slate-900">
                    No Available Competitions Right Now
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Coordinators will post upcoming competitions here soon.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {activePosts.map((post) => (
                    <article
                      key={post.id}
                      className="flex flex-col overflow-hidden rounded-3xl border border-red-100 bg-white shadow-xs"
                    >
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-red-950">
                        {post.imageUrl ? (
                          <img
                            src={post.imageUrl}
                            alt={post.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-red-600 to-red-800 text-xs font-semibold text-white">
                            {post.category}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-5">
                        <div>
                          <div className="text-xs font-bold text-red-600">
                            {post.category}
                          </div>
                          <h2 className="font-display mt-1 text-lg font-bold text-slate-900">
                            {post.title}
                          </h2>
                          {post.description && (
                            <p className="mt-2 text-xs leading-relaxed text-slate-600">
                              {post.description}
                            </p>
                          )}

                          <div className="mt-4 space-y-1.5 rounded-2xl bg-red-50/60 p-3 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">Start Date</span>
                              <span className="font-mono-tabular font-semibold text-slate-800">
                                {formatDateOnly(post.startDate)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">Deadline</span>
                              <span className="font-mono-tabular font-semibold text-red-700">
                                {formatDateTime(post.deadline)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-red-100 pt-3.5">
                          {post.rulesUrl ? (
                            <a
                              href={post.rulesUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              Rules
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Rules on request
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => openApplyModal(post)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-red-700"
                          >
                            Apply Now
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {/* Apply Now Modal: In-App Competition Form Preview + WhatsApp Coordinator Option */}
      <Modal
        open={Boolean(applyModalPost)}
        onClose={() => setApplyModalPost(null)}
        title={applyModalPost ? `Apply: ${applyModalPost.title}` : 'Apply Now'}
        subtitle={
          applyModalPost
            ? `Category: ${applyModalPost.category}${
                applyModalPost.registrationFormUrl
                  ? ' · Fill the competition form right here or contact senior coordinators on WhatsApp.'
                  : ' · Select a coordinator to open WhatsApp with your details.'
              }`
            : undefined
        }
        maxWidthClass={
          applyModalPost?.registrationFormUrl && applyMode === 'form'
            ? 'max-w-3xl'
            : 'max-w-lg'
        }
      >
        {applyModalPost && (
          <div className="space-y-4">
            {applyModalPost.registrationFormUrl && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-red-50/70 p-1.5">
                <button
                  type="button"
                  onClick={() => setApplyMode('form')}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    applyMode === 'form'
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'text-red-800 hover:bg-white'
                  }`}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Fill Competition Form
                </button>
                <button
                  type="button"
                  onClick={() => setApplyMode('whatsapp')}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    applyMode === 'whatsapp'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Coordinators
                </button>
              </div>
            )}

            {applyModalPost.registrationFormUrl && applyMode === 'form' ? (
              <div className="space-y-3">
                {embeddedSlug ? (
                  <div className="max-h-[70vh] overflow-y-auto rounded-2xl pr-1">
                    <PublicFormView
                      slug={embeddedSlug}
                      embedded
                      onNavigateDashboard={() => setApplyModalPost(null)}
                      onSubmissionSuccess={onRefreshState}
                    />
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-100 bg-red-50/50 px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-slate-700">
                        Embedded Competition Form Preview
                      </span>
                      <a
                        href={applyModalPost.registrationFormUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-red-700 hover:underline"
                      >
                        Open in New Tab
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <iframe
                      src={applyModalPost.registrationFormUrl}
                      title={`${applyModalPost.title} Registration Form`}
                      className="h-[60vh] w-full rounded-2xl border border-slate-200 bg-white"
                    />
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-red-100 bg-red-50/50 p-3.5 text-xs text-slate-700">
                  <div className="font-bold text-red-700">
                    Student Details Attached Automatically
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
                    <span>
                      <strong>ID:</strong> {profile.studentCode}
                    </span>
                    <span>
                      <strong>Name:</strong> {profile.name}
                    </span>
                    <span>
                      <strong>Class:</strong> {profile.className}
                    </span>
                    <span>
                      <strong>Phone:</strong> {profile.phone}
                    </span>
                  </div>
                  <div className="mt-1 truncate">
                    <strong>Gmail:</strong> {profile.email}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-700">
                    Choose Coordinator on WhatsApp (Optional):
                  </div>
                  {COORDINATOR_CONTACTS.map((coord, idx) => (
                    <a
                      key={coord.id}
                      href={buildCoordinatorWhatsAppUrl(coord, applyModalPost, profile)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-white p-3.5 transition-colors hover:border-red-600 hover:bg-red-50/40"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-display text-sm font-bold text-slate-900">
                            {coord.name}
                          </div>
                          <div className="font-mono-tabular text-xs font-semibold text-red-700">
                            {coord.displayPhone}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white">
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </span>
                    </a>
                  ))}
                </div>

                <details className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  <summary className="cursor-pointer font-semibold text-slate-700">
                    Preview WhatsApp Message
                  </summary>
                  <pre className="mt-2 whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-slate-700">
                    {buildCoordinatorWhatsAppMessage(applyModalPost, profile)}
                  </pre>
                </details>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Student QR Pass Modal (includes Download ID Card & NCSS Information) */}
      <Modal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title="Your Student QR Pass & NCSS Info"
        subtitle="Scan this QR code to open your Student Competition Dashboard directly."
      >
        <div className="flex flex-col items-center space-y-3 text-center">
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt={`QR code for ${profile.studentCode}`}
              className="h-48 w-48 rounded-2xl border border-red-100 p-2"
            />
          )}
          <div className="font-mono-tabular text-lg font-extrabold text-red-600">
            {profile.studentCode}
          </div>
          <div className="text-sm font-bold text-slate-900">{profile.name}</div>
          <div className="text-xs text-slate-500">
            {profile.className} · Exam Year {profile.examYear}
          </div>
          <div className="pt-1">
            <button
              type="button"
              disabled={downloadingCard}
              onClick={() => {
                setDownloadingCard(true);
                void downloadStudentIdCard(profile, qrDataUrl || undefined).finally(() =>
                  setDownloadingCard(false)
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {downloadingCard ? 'Preparing Card...' : 'Download ID Card'}
            </button>
          </div>

          <div className="mt-2 w-full rounded-2xl border border-red-100 bg-red-50/50 p-3.5 text-left text-xs">
            <div className="font-bold text-red-700">NCSS Information</div>
            <div className="mt-2 space-y-1 text-slate-700">
              <div>
                <strong>President&apos;s Name:</strong> {NCSS_INFORMATION.presidentName} (
                <a
                  href={`tel:${NCSS_INFORMATION.presidentPhoneTel}`}
                  className="font-mono-tabular font-semibold text-red-700 hover:underline"
                >
                  {NCSS_INFORMATION.presidentPhone}
                </a>
                )
              </div>
              <div>
                <strong>TIC Name:</strong> {NCSS_INFORMATION.ticName} (
                <a
                  href={`tel:${NCSS_INFORMATION.ticPhoneTel}`}
                  className="font-mono-tabular font-semibold text-red-700 hover:underline"
                >
                  {NCSS_INFORMATION.ticPhone}
                </a>
                )
              </div>
              <div>
                <strong>COMP Email:</strong>{' '}
                <a
                  href={`mailto:${NCSS_INFORMATION.compEmail}`}
                  className="font-mono-tabular font-semibold text-red-700 hover:underline"
                >
                  {NCSS_INFORMATION.compEmail}
                </a>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
