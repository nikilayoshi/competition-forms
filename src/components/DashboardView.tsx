import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BellRing,
  CalendarClock,
  FileSpreadsheet,
  FolderPlus,
  FolderTree,
  Images,
  Plus,
  Users,
} from 'lucide-react';
import type { CompetitionForm, FolderNode, StudentEntry } from '../types.ts';
import {
  buildWeeklySubmissionSeries,
  formatCountdownLabel,
  getFolderReminders,
  getUpcomingStudentDeliveryAlerts,
} from '../utils/competitionLogic.ts';

interface DashboardViewProps {
  folders: FolderNode[];
  students: StudentEntry[];
  forms: CompetitionForm[];
  onNavigate: (to: string) => void;
  onOpenNewCompetitionModal: () => void;
  onOpenHomeSlidesModal: () => void;
}

function formatDateTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DashboardView({
  folders,
  students,
  forms,
  onNavigate,
  onOpenNewCompetitionModal,
  onOpenHomeSlidesModal,
}: DashboardViewProps) {
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const nowMs = Date.now();

  const folderReminders = useMemo(
    () => getFolderReminders(folders, students, nowMs),
    [folders, students, nowMs]
  );

  const approachingFolders = useMemo(
    () =>
      folderReminders.filter(
        (r) => r.tier !== 'upcoming' || r.daysRemaining <= 14
      ),
    [folderReminders]
  );

  const studentAlerts = useMemo(
    () => getUpcomingStudentDeliveryAlerts(folders, students, nowMs, 10),
    [folders, students, nowMs]
  );

  const chartSeries = useMemo(
    () => buildWeeklySubmissionSeries(folders, students, nowMs),
    [folders, students, nowMs]
  );

  const maxChartValue = useMemo(() => {
    let max = 4;
    for (const row of chartSeries) {
      if (row.registrations > max) max = row.registrations;
      if (row.dueDeliveries > max) max = row.dueDeliveries;
    }
    return max;
  }, [chartSeries]);

  const rootCount = folders.filter((f) => f.parentId === null).length;
  const subCount = folders.length - rootCount;
  const formSubmissionsCount = students.filter((s) => s.source === 'form').length;
  const activeFormsCount = forms.filter((f) => f.isActive).length;
  const urgentFolderCount = folderReminders.filter(
    (r) => r.tier !== 'upcoming'
  ).length;

  const barPalette = [
    'bg-[#9FA8FF]',
    'bg-emerald-500',
    'bg-slate-900 dark:bg-slate-200',
    'bg-[#9FA8FF]',
    'bg-emerald-500',
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Command Center
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Live student competition folders, approaching deadlines, and registration tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenNewCompetitionModal}
            className="inline-flex items-center gap-2 rounded-full bg-[#111318] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            <FolderPlus className="h-4 w-4 text-[#C3F44D] dark:text-emerald-600" />
            New Competition
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/forms')}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-800 dark:bg-[#14171F] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-4 w-4 text-indigo-500" />
            Manage Forms
          </button>
          <button
            type="button"
            onClick={onOpenHomeSlidesModal}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-800 dark:bg-[#14171F] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Images className="h-4 w-4 text-red-600 dark:text-red-400" />
            Home Slides
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/reminders')}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-800 dark:bg-[#14171F] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <BellRing className="h-4 w-4 text-emerald-600" />
            Reminders ({urgentFolderCount})
          </button>
        </div>
      </div>

      {/* 4 KPI Cards Row */}
      <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('/competitions')}
          className="group rounded-3xl border border-slate-200/80 bg-white p-5 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#14171F] dark:hover:border-slate-700"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Competition Folders
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300">
              <FolderTree className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
              {folders.length}
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {rootCount} root · {subCount} nested
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Unlimited depth folder tree ready
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('/competitions')}
          className="group rounded-3xl border border-slate-200/80 bg-white p-5 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#14171F] dark:hover:border-slate-700"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Registered Students
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-400">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
              {students.length}
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {formSubmissionsCount} via form
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Active junior entries across categories
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('/reminders')}
          className="group rounded-3xl border border-slate-200/80 bg-white p-5 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#14171F] dark:hover:border-slate-700"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              10/7/3/1d Deadlines
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-400">
              <CalendarClock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
              {urgentFolderCount}
            </span>
            <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              {studentAlerts.length} student due soon
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Tracked in 10, 7, 3, and 1-day alerts
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('/forms')}
          className="group rounded-3xl border border-slate-200/80 bg-white p-5 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#14171F] dark:hover:border-slate-700"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Shareable Forms
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-400">
              <FileSpreadsheet className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
              {activeFormsCount} / {forms.length}
            </span>
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
              One-time per student
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Ready to send to junior competitors
          </p>
        </button>
      </section>

      {/* Student Committed Deadline Alert Boxes (Requested: compact clickable boxes with student name + category) */}
      <section
        aria-label="Approaching student submission commitments"
        className="rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#14171F]"
      >
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Student Submission Commitments Approaching
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Students whose promised delivery date is near — click any box to open that competition folder.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/reminders')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline self-start sm:self-auto dark:text-emerald-400"
          >
            All reminders
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {studentAlerts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-800">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No student delivery dates are due in the next 10 days.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              When students submit a form with a delivery date, approaching items appear here.
            </p>
          </div>
        ) : (
          <div
            data-testid="student-alert-grid"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          >
            {studentAlerts.map((alert) => (
              <button
                key={alert.student.id}
                type="button"
                onClick={() => onNavigate(`/competitions/${alert.student.folderId}`)}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-slate-900 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-500 dark:hover:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                      {alert.student.name}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {alert.student.className} · {alert.folderName}
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-900 dark:group-hover:text-white" />
                </div>

                <div className="mt-3 border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
                  <div className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {alert.categoryPath}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                      {formatDateTimeShort(alert.student.promisedDeliveryAt)}
                    </span>
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        alert.hoursRemaining < 0
                          ? 'text-red-600 dark:text-red-400'
                          : alert.isUrgent
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatCountdownLabel(alert.promisedMs - nowMs)}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Main 2-Column Split (Matching Onyx Reference Image) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Light Card: Sub-Folder Deadlines Approaching */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-[#14171F]">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Sub-Folder Deadlines Approaching
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Click any sub-folder to view students and manage entries
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/competitions')}
              className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Browse Tree
            </button>
          </div>

          {approachingFolders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No sub-folder deadlines scheduled yet.
              </p>
              <button
                type="button"
                onClick={onOpenNewCompetitionModal}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Competition Folder
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {approachingFolders.slice(0, 5).map((item, idx) => {
                // Progress bar fills higher as deadline gets closer (within 10 days)
                const clampedDays = Math.max(0, Math.min(10, item.daysRemaining));
                const urgencyPct =
                  item.tier === 'overdue'
                    ? 100
                    : Math.max(15, Math.round(((10 - clampedDays) / 10) * 100));
                const barColor = barPalette[idx % barPalette.length];

                return (
                  <button
                    key={item.folder.id}
                    type="button"
                    onClick={() => onNavigate(`/competitions/${item.folder.id}`)}
                    className="block w-full rounded-xl p-2 -mx-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60"
                  >
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate font-semibold text-slate-900 dark:text-white">
                        {item.folder.name}
                      </span>
                      <span className="shrink-0 font-mono-tabular text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {item.studentCount}{' '}
                        {item.studentCount === 1 ? 'student' : 'students'} ·{' '}
                        <span
                          className={
                            item.tier === 'overdue' || item.tier === '1d'
                              ? 'text-red-600 dark:text-red-400'
                              : item.tier === '3d'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {formatCountdownLabel(item.deadlineMs - nowMs)}
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                      {item.categoryPath} · Due{' '}
                      {item.folder.deadline
                        ? formatDateTimeShort(item.folder.deadline)
                        : '—'}
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{ width: `${urgencyPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Dark Onyx Card: Category Registrations & Due Deliveries */}
        <section className="flex flex-col justify-between rounded-3xl bg-[#111318] p-6 text-white lg:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-lg font-bold text-white">
                  Competition Circulation
                </h2>
                <span className="rounded-full bg-[#C3F44D] px-2.5 py-0.5 text-[11px] font-bold text-slate-950 tabular-nums">
                  {students.length} Total
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Registered students vs deliveries due within 7 days per competition
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#C3F44D]" />
                Registered
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#9FA8FF]" />
                Due 7d
              </span>
            </div>
          </div>

          <div className="mt-8 flex h-56 items-end justify-between gap-3 border-b border-slate-800/80 pb-3">
            {chartSeries.map((col, idx) => {
              const regHeight = Math.max(
                10,
                Math.round((col.registrations / maxChartValue) * 100)
              );
              const dueHeight = Math.max(
                8,
                Math.round((col.dueDeliveries / maxChartValue) * 100)
              );
              const isHovered = hoveredBarIdx === idx;

              return (
                <div
                  key={`${col.label}-${idx}`}
                  onMouseEnter={() => setHoveredBarIdx(idx)}
                  onMouseLeave={() => setHoveredBarIdx(null)}
                  className="relative flex h-full flex-1 flex-col items-center justify-end"
                >
                  {isHovered && (
                    <div className="absolute -top-9 z-10 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg whitespace-nowrap tabular-nums">
                      {col.registrations} reg · {col.dueDeliveries} due
                    </div>
                  )}
                  <div className="flex h-full w-full items-end justify-center gap-1.5 px-1">
                    <div
                      className="w-4 rounded-t-lg bg-[#C3F44D] transition-all sm:w-6"
                      style={{ height: `${regHeight}%` }}
                      title={`${col.label}: ${col.registrations} registered`}
                    />
                    <div
                      className="w-4 rounded-t-lg bg-[#9FA8FF] transition-all sm:w-6"
                      style={{ height: `${dueHeight}%` }}
                      title={`${col.label}: ${col.dueDeliveries} due within 7 days`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            {chartSeries.map((col, idx) => (
              <div
                key={`lbl-${col.label}-${idx}`}
                className="flex-1 truncate text-center text-[11px] font-medium text-slate-400"
                title={col.label}
              >
                {col.label}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
