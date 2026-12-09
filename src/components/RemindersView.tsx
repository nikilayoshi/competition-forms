import React, { useMemo, useState } from 'react';
import { ArrowUpRight, BellRing, CalendarClock, Clock } from 'lucide-react';
import type { FolderNode, ReminderTier, StudentEntry } from '../types.ts';
import {
  formatCountdownLabel,
  getFolderReminders,
  getUpcomingStudentDeliveryAlerts,
} from '../utils/competitionLogic.ts';

interface RemindersViewProps {
  folders: FolderNode[];
  students: StudentEntry[];
  onNavigate: (to: string) => void;
}

const TIER_LABELS: Record<ReminderTier, string> = {
  overdue: 'Overdue',
  '1d': '1 Day Reminder',
  '3d': '3 Days Reminder',
  '7d': '7 Days Reminder',
  '10d': '10 Days Reminder',
  upcoming: 'Scheduled Later',
};

const TIER_STYLES: Record<ReminderTier, string> = {
  overdue: 'text-red-600 dark:text-red-400',
  '1d': 'text-red-600 dark:text-red-400',
  '3d': 'text-amber-600 dark:text-amber-400',
  '7d': 'text-indigo-600 dark:text-indigo-400',
  '10d': 'text-emerald-600 dark:text-emerald-400',
  upcoming: 'text-slate-500 dark:text-slate-400',
};

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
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

export function RemindersView({
  folders,
  students,
  onNavigate,
}: RemindersViewProps) {
  const [filterTier, setFilterTier] = useState<'all' | ReminderTier>('all');
  const nowMs = Date.now();

  const reminders = useMemo(
    () => getFolderReminders(folders, students, nowMs),
    [folders, students, nowMs]
  );

  const studentAlerts = useMemo(
    () => getUpcomingStudentDeliveryAlerts(folders, students, nowMs, 10),
    [folders, students, nowMs]
  );

  const counts = useMemo(() => {
    const map: Record<ReminderTier, number> = {
      overdue: 0,
      '1d': 0,
      '3d': 0,
      '7d': 0,
      '10d': 0,
      upcoming: 0,
    };
    for (const r of reminders) map[r.tier] += 1;
    return map;
  }, [reminders]);

  const filteredReminders = useMemo(() => {
    if (filterTier === 'all') return reminders;
    return reminders.filter((r) => r.tier === filterTier);
  }, [reminders, filterTier]);

  const milestoneCards: { tier: ReminderTier; title: string; subtitle: string }[] =
    [
      { tier: '10d', title: '10 Days Before', subtitle: '8–10 days left' },
      { tier: '7d', title: '7 Days Before', subtitle: '4–7 days left' },
      { tier: '3d', title: '3 Days Before', subtitle: '2–3 days left' },
      { tier: '1d', title: '1 Day Before', subtitle: '≤ 24 hours left' },
    ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          Deadline Reminders (10 / 7 / 3 / 1 Days)
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Automatic milestone reminders before competition sub-folder deadlines and student delivery dates.
        </p>
      </div>

      {/* 10 / 7 / 3 / 1 Day Milestone Summary Row */}
      <section aria-label="Reminder milestones" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {milestoneCards.map((card) => {
          const active = filterTier === card.tier;
          return (
            <button
              key={card.tier}
              type="button"
              onClick={() =>
                setFilterTier(active ? 'all' : card.tier)
              }
              className={`rounded-3xl border p-5 text-left transition-colors ${
                active
                  ? 'border-slate-900 bg-[#111318] text-white dark:border-white dark:bg-white dark:text-slate-950'
                  : 'border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#14171F] dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-xs font-semibold ${
                    active ? 'text-[#C3F44D] dark:text-emerald-700' : TIER_STYLES[card.tier]
                  }`}
                >
                  {card.title}
                </span>
                <BellRing className="h-4 w-4 opacity-70" />
              </div>
              <div className="font-display mt-3 text-3xl font-bold tabular-nums">
                {counts[card.tier]}
              </div>
              <div
                className={`mt-1 text-xs ${
                  active ? 'text-slate-300 dark:text-slate-600' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {card.subtitle}
              </div>
            </button>
          );
        })}
      </section>

      {/* Filter Segmented Control */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-200/60 p-1.5 dark:bg-slate-900">
        {(
          [
            { id: 'all', label: `All (${reminders.length})` },
            { id: '1d', label: `1 Day (${counts['1d']})` },
            { id: '3d', label: `3 Days (${counts['3d']})` },
            { id: '7d', label: `7 Days (${counts['7d']})` },
            { id: '10d', label: `10 Days (${counts['10d']})` },
            { id: 'overdue', label: `Overdue (${counts.overdue})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTier(tab.id)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              filterTier === tab.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Folder Deadlines List */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#14171F]">
        <h2 className="font-display mb-4 text-lg font-bold text-slate-900 dark:text-white">
          Competition & Sub-Folder Deadlines
        </h2>

        {filteredReminders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No competition folder deadlines match this reminder window.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredReminders.map((rem) => (
              <div
                key={rem.folder.id}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-bold ${TIER_STYLES[rem.tier]}`}>
                      {TIER_LABELS[rem.tier]}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                      {formatCountdownLabel(rem.deadlineMs - nowMs)}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="text-slate-500 tabular-nums dark:text-slate-400">
                      {rem.studentCount}{' '}
                      {rem.studentCount === 1 ? 'student' : 'students'}
                    </span>
                  </div>

                  <h3 className="font-display mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {rem.folder.name}
                  </h3>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {rem.categoryPath}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <div className="flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <CalendarClock className="h-3.5 w-3.5" />
                      Deadline
                    </div>
                    <div className="font-mono-tabular text-xs font-semibold text-slate-900 dark:text-white">
                      {formatDateTime(rem.folder.deadline)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate(`/competitions/${rem.folder.id}`)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#111318] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
                  >
                    Open Folder
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Student Delivery Commitments List */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#14171F]">
        <h2 className="font-display mb-4 text-lg font-bold text-slate-900 dark:text-white">
          Student Submission Commitments Due Soon
        </h2>

        {studentAlerts.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No student delivery dates approaching within the next 10 days.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {studentAlerts.map((alert) => (
              <button
                key={alert.student.id}
                type="button"
                onClick={() => onNavigate(`/competitions/${alert.student.folderId}`)}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-colors hover:border-slate-900 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-500"
              >
                <div className="min-w-0">
                  <div className="font-display truncate text-sm font-bold text-slate-900 dark:text-white">
                    {alert.student.name} · {alert.student.className}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {alert.categoryPath}
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {formatDateTime(alert.student.promisedDeliveryAt)}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      alert.isUrgent
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatCountdownLabel(alert.promisedMs - nowMs)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Open folder <ArrowUpRight className="h-3 w-3" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
