import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Eye,
  FileSpreadsheet,
  FolderKanban,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  QrCode,
  Search,
  Sun,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type {
  FolderNode,
  FolderReminderItem,
  StudentEntry,
  StudentProfile,
} from '../types.ts';
import { formatCountdownLabel, getFolderCategoryPath } from '../utils/competitionLogic.ts';

type AdminViewId =
  | 'dashboard'
  | 'competitions'
  | 'forms'
  | 'reminders'
  | 'create-id'
  | 'student-database'
  | 'new-competitions';

interface AppShellProps {
  currentView: AdminViewId;
  breadcrumbItems: { label: string; to?: string }[];
  folders: FolderNode[];
  students: StudentEntry[];
  studentProfiles: StudentProfile[];
  urgentReminders: FolderReminderItem[];
  totalDeadlineFolders: number;
  adminName: string;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onNavigate: (to: string) => void;
  onOpenStudentPreview: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function AppShell({
  currentView,
  breadcrumbItems,
  folders,
  students,
  studentProfiles,
  urgentReminders,
  totalDeadlineFolders,
  adminName,
  darkMode,
  onToggleDarkMode,
  onNavigate,
  onOpenStudentPreview,
  onSignOut,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bellOpen, setBellOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setBellOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setSearchQuery('');
    }
  }, [searchOpen]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        folders: folders.slice(0, 4),
        profiles: studentProfiles.slice(0, 4),
        students: students.slice(0, 4),
      };
    }
    return {
      folders: folders
        .filter((f) => f.name.toLowerCase().includes(q))
        .slice(0, 5),
      profiles: studentProfiles
        .filter(
          (p) =>
            p.studentCode.toLowerCase().includes(q) ||
            p.name.toLowerCase().includes(q) ||
            p.className.toLowerCase().includes(q) ||
            p.email.toLowerCase().includes(q) ||
            p.phone.toLowerCase().includes(q)
        )
        .slice(0, 5),
      students: students
        .filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.className.toLowerCase().includes(q) ||
            s.email.toLowerCase().includes(q) ||
            s.phone.toLowerCase().includes(q) ||
            (s.studentCode ?? '').toLowerCase().includes(q)
        )
        .slice(0, 5),
    };
  }, [searchQuery, folders, students, studentProfiles]);

  const navItems: {
    id: AdminViewId;
    label: string;
    to: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', to: '/', icon: LayoutGrid },
    {
      id: 'competitions',
      label: 'Competitions',
      to: '/competitions',
      icon: FolderKanban,
    },
    {
      id: 'new-competitions',
      label: 'New Competitions',
      to: '/new-competitions',
      icon: Megaphone,
    },
    {
      id: 'create-id',
      label: 'Create ID',
      to: '/create-id',
      icon: QrCode,
    },
    {
      id: 'student-database',
      label: 'Student Database',
      to: '/student-database',
      icon: Users,
      badge: studentProfiles.length > 0 ? studentProfiles.length : undefined,
    },
    { id: 'forms', label: 'Forms & Links', to: '/forms', icon: FileSpreadsheet },
    {
      id: 'reminders',
      label: 'Reminders',
      to: '/reminders',
      icon: Bell,
      badge: urgentReminders.length,
    },
  ];

  const handleNavClick = (e: React.MouseEvent, to: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(to);
  };

  const initials = adminName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'CO';

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-y-auto bg-[#111318] px-4 py-6 text-slate-300">
      <div>
        <div className="mb-7 flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <Trophy className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display truncate text-base font-bold tracking-tight text-white">
              NexusComp
            </div>
            <div className="truncate text-xs text-slate-400">
              Coordinator Console
            </div>
          </div>
        </div>

        <nav aria-label="Main navigation" className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <a
                key={item.id}
                href={item.to}
                onClick={(e) => handleNavClick(e, item.to)}
                className={`flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      active ? 'text-slate-950' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`ml-2 inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                      active
                        ? 'bg-slate-900 text-[#C3F44D]'
                        : 'bg-[#C3F44D] text-slate-950'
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
          onClick={() => {
            setMobileMenuOpen(false);
            onOpenStudentPreview();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-500/35 bg-red-600/15 px-3.5 py-2.5 text-xs font-bold text-red-200 transition-colors hover:bg-red-600 hover:text-white"
        >
          <Eye className="h-4 w-4" />
          Student Portal Preview
        </button>

        <a
          href="/reminders"
          onClick={(e) => handleNavClick(e, '/reminders')}
          className="block rounded-2xl bg-[#B8F1CD] p-4 text-slate-950 transition-transform hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-sm font-bold">Deadline Watch</span>
            <span className="rounded-full bg-slate-950 px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
              {urgentReminders.length}/{totalDeadlineFolders} Due
            </span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-slate-800">
            {urgentReminders.length > 0
              ? `${urgentReminders.length} folder${urgentReminders.length === 1 ? '' : 's'} inside 10/7/3/1d window`
              : 'All competition deadlines on track'}
          </p>
        </a>

        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 px-3.5 py-2 text-xs font-semibold text-slate-400 transition-colors hover:bg-white/5 hover:text-white lg:hidden"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out ({adminName})
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F7FA] text-slate-900 dark:bg-[#0B0D12] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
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
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/95 px-4 py-3.5 backdrop-blur-sm sm:gap-4 sm:px-8 dark:border-slate-800 dark:bg-[#111318]/95">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              {breadcrumbItems.map((item, idx) => {
                const isLast = idx === breadcrumbItems.length - 1;
                const isFirst = idx === 0;
                const collapseMiddle =
                  breadcrumbItems.length > 3 && !isFirst && idx < breadcrumbItems.length - 2;
                if (collapseMiddle) {
                  if (idx === 1) {
                    return (
                      <React.Fragment key="collapsed-ellipsis">
                        <span className="hidden text-slate-400 sm:inline dark:text-slate-600">/</span>
                        <span className="hidden text-slate-400 sm:inline dark:text-slate-500">…</span>
                      </React.Fragment>
                    );
                  }
                  return null;
                }
                return (
                  <React.Fragment key={`${item.label}-${idx}`}>
                    {idx > 0 && (
                      <span className="hidden text-slate-400 sm:inline dark:text-slate-600">/</span>
                    )}
                    {item.to && !isLast ? (
                      <a
                        href={item.to}
                        onClick={(e) => handleNavClick(e, item.to!)}
                        className="hidden max-w-[160px] truncate text-slate-500 transition-colors hover:text-slate-900 sm:inline dark:text-slate-400 dark:hover:text-white"
                      >
                        {item.label}
                      </a>
                    ) : (
                      <span
                        className={`truncate ${
                          isLast
                            ? 'font-semibold text-slate-900 dark:text-white'
                            : 'hidden text-slate-500 sm:inline dark:text-slate-400'
                        }`}
                      >
                        {item.label}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={onOpenStudentPreview}
              className="hidden items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition-colors hover:bg-red-600 hover:text-white md:inline-flex dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
            >
              <Eye className="h-3.5 w-3.5" />
              Student Preview
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Quick search"
              className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-700"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">
                Search...
              </span>
              <kbd className="hidden rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 xl:inline dark:bg-slate-800 dark:text-slate-300">
                Ctrl K
              </kbd>
            </button>

            <div className="relative" ref={bellRef}>
              <button
                type="button"
                onClick={() => setBellOpen((v) => !v)}
                aria-label="View deadline reminders"
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
                {urgentReminders.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C3F44D] px-1 text-[10px] font-bold text-slate-950 tabular-nums">
                    {urgentReminders.length}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-800 dark:bg-[#14171F]">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      10 / 7 / 3 / 1-Day Reminders
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setBellOpen(false);
                        onNavigate('/reminders');
                      }}
                      className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                    >
                      View all
                    </button>
                  </div>
                  {urgentReminders.length === 0 ? (
                    <p className="px-1 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      No deadlines due within the next 10 days.
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-1.5 overflow-y-auto">
                      {urgentReminders.slice(0, 6).map((rem) => (
                        <button
                          key={rem.folder.id}
                          type="button"
                          onClick={() => {
                            setBellOpen(false);
                            onNavigate(`/competitions/${rem.folder.id}`);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/70"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                              {rem.folder.name}
                            </div>
                            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {rem.categoryPath}
                            </div>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                            {formatCountdownLabel(rem.deadlineMs - Date.now())}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:px-3 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {darkMode ? (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-400" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                  <span className="hidden sm:inline">Light</span>
                </>
              )}
            </button>

            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pr-2 pl-1 sm:flex dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {initials}
              </div>
              <span className="max-w-[120px] truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                {adminName}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out coordinator"
                title="Sign Out"
                className="rounded-full p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </main>
      </div>

      {/* Quick Jump Search Dialog */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 px-4 pt-20 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Quick search"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#14171F]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any competition folder, sub-folder, or student..."
                className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-3 space-y-4">
              <div>
                <div className="px-2 pb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Competition Folders
                </div>
                {searchResults.folders.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-slate-400">No matching folders</p>
                ) : (
                  <div className="space-y-1">
                    {searchResults.folders.map((folder) => (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          onNavigate(`/competitions/${folder.id}`);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900 dark:text-white">
                            {folder.name}
                          </div>
                          <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {getFolderCategoryPath(folders, folder.id)}
                          </div>
                        </div>
                        <span className="ml-3 shrink-0 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          Open
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="px-2 pb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Student Database Profiles
                </div>
                {searchResults.profiles.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-slate-400">No matching student IDs</p>
                ) : (
                  <div className="space-y-1">
                    {searchResults.profiles.map((profile) => (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          onNavigate('/student-database');
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900 dark:text-white">
                            {profile.studentCode} · {profile.name}
                          </div>
                          <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {profile.className} · {profile.phone} · {profile.email}
                          </div>
                        </div>
                        <span className="ml-3 shrink-0 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          Database
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="px-2 pb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Competition Entries
                </div>
                {searchResults.students.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-slate-400">No matching competition entries</p>
                ) : (
                  <div className="space-y-1">
                    {searchResults.students.map((student) => (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          onNavigate(`/competitions/${student.folderId}`);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900 dark:text-white">
                            {student.name} · {student.className}
                            {student.studentCode ? ` · ${student.studentCode}` : ''}
                          </div>
                          <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {getFolderCategoryPath(folders, student.folderId)}
                          </div>
                        </div>
                        <span className="ml-3 shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
                          Go to folder
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
