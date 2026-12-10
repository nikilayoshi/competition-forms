import type {
  BrandSetting,
  CompetitionForm,
  CompetitionPost,
  CoordinatorContact,
  FolderNode,
  FolderReminderItem,
  GroupMember,
  HomeSlide,
  ReminderTier,
  StudentCompetitionItem,
  StudentDatabaseRecord,
  StudentDeliveryAlert,
  StudentEntry,
  StudentIdInviteLink,
  StudentProfile,
} from '../types.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export const AUTHORIZED_ADMIN_IDS: Record<string, string> = {
  'Nikila2008326@': 'Nikila Yoshitha',
  'Kalanagimhan2008@': 'Kalana Gimhan',
};

export const COORDINATOR_CONTACTS: CoordinatorContact[] = [
  {
    id: 'nikila',
    name: 'Nikila Yoshitha',
    displayPhone: '0762266917',
    waDigits: '94762266917',
    role: 'Competition Coordinator',
  },
  {
    id: 'kalana',
    name: 'Kalana Gimhan',
    displayPhone: '+94 71 621 3967',
    waDigits: '94716213967',
    role: 'Competition Coordinator',
  },
];

export function validateAdminAccessId(rawId: string): {
  valid: boolean;
  adminName?: string;
} {
  const trimmed = rawId.trim();
  const adminName = AUTHORIZED_ADMIN_IDS[trimmed];
  if (!adminName) return { valid: false };
  return { valid: true, adminName };
}

export function generateUniqueStudentCode(
  examYear: string,
  existingCodes: string[]
): string {
  const cleanYear = examYear.replace(/[^a-zA-Z0-9]/g, '').trim() || '2026';
  const normalizedExisting = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  const base = `NCSCIENC${cleanYear.toUpperCase()}`;
  if (!normalizedExisting.has(base)) return base;

  let index = 2;
  while (normalizedExisting.has(`${base}-${index}`)) {
    index += 1;
  }
  return `${base}-${index}`;
}

export function getFolderBreadcrumbs(
  folders: FolderNode[],
  folderId: string | null
): FolderNode[] {
  if (!folderId) return [];
  const byId = new Map<string, FolderNode>();
  for (const f of folders) byId.set(f.id, f);

  const trail: FolderNode[] = [];
  const visited = new Set<string>();
  let currentId: string | null = folderId;

  while (currentId) {
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const node = byId.get(currentId);
    if (!node) break;
    trail.unshift(node);
    currentId = node.parentId;
  }

  return trail;
}

export function getFolderCategoryPath(
  folders: FolderNode[],
  folderId: string
): string {
  const trail = getFolderBreadcrumbs(folders, folderId);
  return trail.map((f) => f.name).join(' / ');
}

export function getDescendantFolderIds(
  folders: FolderNode[],
  rootFolderId: string
): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (folder.parentId) {
      const list = childrenByParent.get(folder.parentId) ?? [];
      list.push(folder.id);
      childrenByParent.set(folder.parentId, list);
    }
  }

  const result: string[] = [];
  const queue: string[] = [rootFolderId];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    result.push(id);
    const children = childrenByParent.get(id) ?? [];
    for (const childId of children) {
      queue.push(childId);
    }
  }

  return result;
}

export function countStudentsRecursive(
  folders: FolderNode[],
  students: StudentEntry[],
  folderId: string
): number {
  const ids = new Set(getDescendantFolderIds(folders, folderId));
  let count = 0;
  for (const student of students) {
    if (ids.has(student.folderId)) count += 1;
  }
  return count;
}

export function classifyReminderTier(diffMs: number): ReminderTier {
  if (diffMs < 0) return 'overdue';
  const days = Math.ceil(diffMs / DAY_MS);
  if (days <= 1) return '1d';
  if (days <= 3) return '3d';
  if (days <= 7) return '7d';
  if (days <= 10) return '10d';
  return 'upcoming';
}

export function getFolderReminders(
  folders: FolderNode[],
  students: StudentEntry[],
  nowMs: number = Date.now()
): FolderReminderItem[] {
  const items: FolderReminderItem[] = [];

  for (const folder of folders) {
    if (!folder.deadline) continue;
    const deadlineMs = Date.parse(folder.deadline);
    if (Number.isNaN(deadlineMs)) continue;

    const diffMs = deadlineMs - nowMs;
    const hoursRemaining = Math.round(diffMs / HOUR_MS);
    const daysRemaining = Math.ceil(diffMs / DAY_MS);
    const tier = classifyReminderTier(diffMs);

    items.push({
      folder,
      categoryPath: getFolderCategoryPath(folders, folder.id),
      deadlineMs,
      daysRemaining,
      hoursRemaining,
      tier,
      studentCount: countStudentsRecursive(folders, students, folder.id),
    });
  }

  items.sort((a, b) => a.deadlineMs - b.deadlineMs);
  return items;
}

export function getUpcomingStudentDeliveryAlerts(
  folders: FolderNode[],
  students: StudentEntry[],
  nowMs: number = Date.now(),
  maxWindowDays: number = 10
): StudentDeliveryAlert[] {
  const folderMap = new Map<string, FolderNode>();
  for (const f of folders) folderMap.set(f.id, f);

  const alerts: StudentDeliveryAlert[] = [];
  const maxWindowMs = maxWindowDays * DAY_MS;

  for (const student of students) {
    if (!student.promisedDeliveryAt) continue;
    const promisedMs = Date.parse(student.promisedDeliveryAt);
    if (Number.isNaN(promisedMs)) continue;

    const diffMs = promisedMs - nowMs;
    if (diffMs > maxWindowMs || diffMs < -2 * DAY_MS) continue;

    const folder = folderMap.get(student.folderId);
    if (!folder) continue;

    const hoursRemaining = Math.round(diffMs / HOUR_MS);
    const daysRemaining = Math.ceil(diffMs / DAY_MS);

    alerts.push({
      student,
      folderName: folder.name,
      categoryPath: getFolderCategoryPath(folders, folder.id),
      promisedMs,
      hoursRemaining,
      daysRemaining,
      isUrgent: diffMs <= 3 * DAY_MS,
    });
  }

  alerts.sort((a, b) => a.promisedMs - b.promisedMs);
  return alerts;
}

export function sanitizeGroupMembers(raw: unknown): GroupMember[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: GroupMember[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const code =
      typeof rec.studentCode === 'string'
        ? rec.studentCode.trim().toUpperCase().slice(0, 40)
        : '';
    const name =
      typeof rec.name === 'string' ? rec.name.trim().slice(0, 120) : '';
    if (!code && !name) continue;
    cleaned.push({ studentCode: code, name });
  }
  return cleaned.slice(0, 20);
}

export function doesEntryMatchStudentProfile(
  entry: StudentEntry,
  profile: StudentProfile
): boolean {
  const profileCode = profile.studentCode.trim().toUpperCase();
  const profileEmail = normalizeEmail(profile.email);
  const profilePhone = normalizePhone(profile.phone);

  const codeMatch =
    Boolean(entry.studentCode) &&
    entry.studentCode!.trim().toUpperCase() === profileCode;
  const emailMatch =
    profileEmail.length > 0 && normalizeEmail(entry.email) === profileEmail;
  const phoneMatch =
    profilePhone.length >= 7 && normalizePhone(entry.phone) === profilePhone;
  const groupMemberMatch =
    Array.isArray(entry.groupMembers) &&
    entry.groupMembers.some(
      (m) =>
        Boolean(m.studentCode) &&
        m.studentCode.trim().toUpperCase() === profileCode
    );

  return codeMatch || emailMatch || phoneMatch || groupMemberMatch;
}

export function getStudentRegisteredCompetitions(
  profile: StudentProfile,
  folders: FolderNode[],
  students: StudentEntry[],
  forms: CompetitionForm[],
  nowMs: number = Date.now()
): StudentCompetitionItem[] {
  const folderMap = new Map<string, FolderNode>();
  for (const f of folders) folderMap.set(f.id, f);

  const formById = new Map<string, CompetitionForm>();
  const formByFolderId = new Map<string, CompetitionForm>();
  for (const form of forms) {
    formById.set(form.id, form);
    if (!formByFolderId.has(form.folderId)) {
      formByFolderId.set(form.folderId, form);
    }
  }

  const matched = students.filter((entry) =>
    doesEntryMatchStudentProfile(entry, profile)
  );

  const items: StudentCompetitionItem[] = [];
  for (const entry of matched) {
    const folder = folderMap.get(entry.folderId);
    if (!folder) continue;
    const linkedForm =
      (entry.formId ? formById.get(entry.formId) : undefined) ??
      formByFolderId.get(folder.id);

    const deadlineMs =
      folder.deadline && !Number.isNaN(Date.parse(folder.deadline))
        ? Date.parse(folder.deadline)
        : null;
    const diffMs = deadlineMs !== null ? deadlineMs - nowMs : null;

    items.push({
      entry,
      folder,
      categoryPath: getFolderCategoryPath(folders, folder.id),
      rulesUrl: linkedForm?.rulesUrl ?? '',
      deadlineMs,
      daysRemaining: diffMs !== null ? Math.ceil(diffMs / DAY_MS) : null,
      hoursRemaining: diffMs !== null ? Math.round(diffMs / HOUR_MS) : null,
      tier: diffMs !== null ? classifyReminderTier(diffMs) : null,
    });
  }

  items.sort((a, b) => {
    if (a.deadlineMs === null && b.deadlineMs === null) return 0;
    if (a.deadlineMs === null) return 1;
    if (b.deadlineMs === null) return -1;
    return a.deadlineMs - b.deadlineMs;
  });

  return items;
}

export function buildCoordinatorWhatsAppMessage(
  post: CompetitionPost,
  profile: StudentProfile
): string {
  return [
    `Hello! I would like to apply for a competition.`,
    ``,
    `*Competition:* ${post.title}`,
    `*Category:* ${post.category}`,
    `*Student ID:* ${profile.studentCode}`,
    `*Name:* ${profile.name}`,
    `*Class:* ${profile.className}`,
    `*Exam Year:* ${profile.examYear}`,
    `*Phone:* ${profile.phone}`,
    `*Gmail:* ${profile.email}`,
  ].join('\n');
}

export function buildCoordinatorWhatsAppUrl(
  coordinator: CoordinatorContact,
  post: CompetitionPost,
  profile: StudentProfile
): string {
  const message = buildCoordinatorWhatsAppMessage(post, profile);
  return `https://wa.me/${coordinator.waDigits}?text=${encodeURIComponent(message)}`;
}

export function validatePromisedDeliveryBeforeDeadline(
  promisedDeliveryAt: string,
  folderDeadline: string | null,
  nowMs: number = Date.now()
): { valid: boolean; reason?: string } {
  if (!promisedDeliveryAt || !promisedDeliveryAt.trim()) {
    return { valid: false, reason: 'Please pick a delivery date and time.' };
  }

  const promisedMs = Date.parse(promisedDeliveryAt);
  if (Number.isNaN(promisedMs)) {
    return { valid: false, reason: 'Invalid delivery date and time.' };
  }

  if (promisedMs < nowMs - 5 * 60 * 1000) {
    return {
      valid: false,
      reason: 'Delivery date and time must be in the future.',
    };
  }

  if (folderDeadline) {
    const deadlineMs = Date.parse(folderDeadline);
    if (!Number.isNaN(deadlineMs) && promisedMs >= deadlineMs) {
      return {
        valid: false,
        reason:
          'Chosen date & time must be strictly before the competition folder deadline.',
      };
    }
  }

  return { valid: true };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()+]/g, '').trim();
}

export function hasDuplicateStudentSubmission(
  students: StudentEntry[],
  folderId: string,
  formId: string | null,
  email: string,
  phone: string,
  studentCode?: string
): boolean {
  const normEmail = normalizeEmail(email);
  const normPhone = normalizePhone(phone);
  const normCode = (studentCode ?? '').trim().toUpperCase();

  return students.some((s) => {
    const sameScope = formId
      ? s.formId === formId || s.folderId === folderId
      : s.folderId === folderId;
    if (!sameScope) return false;
    const emailMatch = normEmail.length > 0 && normalizeEmail(s.email) === normEmail;
    const phoneMatch = normPhone.length >= 7 && normalizePhone(s.phone) === normPhone;
    const codeMatch =
      normCode.length > 0 &&
      ((Boolean(s.studentCode) &&
        s.studentCode!.trim().toUpperCase() === normCode) ||
        (Array.isArray(s.groupMembers) &&
          s.groupMembers.some(
            (m) =>
              Boolean(m.studentCode) &&
              m.studentCode.trim().toUpperCase() === normCode
          )));
    return emailMatch || phoneMatch || codeMatch;
  });
}

export function slugifyFormTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'competition-form';
}

export function sanitizeExternalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return '';
}

export function sanitizeCompetitionFormLink(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/apply/')) {
    return trimmed;
  }
  return sanitizeExternalUrl(trimmed);
}

export function extractInternalFormSlug(
  rawUrl: string,
  forms: Pick<CompetitionForm, 'slug'>[] = []
): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let pathname = '';
  if (trimmed.startsWith('/')) {
    pathname = trimmed.split(/[?#]/)[0];
  } else {
    try {
      const normalized = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      pathname = new URL(normalized).pathname;
    } catch {
      return null;
    }
  }

  const match = pathname.match(/^\/apply\/([^/]+)\/?$/i);
  if (!match) return null;
  const slug = decodeURIComponent(match[1]).trim();
  if (!slug) return null;
  if (forms.length === 0) return slug;
  const matched = forms.find((f) => f.slug.toLowerCase() === slug.toLowerCase());
  return matched ? matched.slug : slug;
}

export function formatCountdownLabel(diffMs: number): string {
  if (diffMs < 0) {
    const overdueDays = Math.abs(Math.floor(diffMs / DAY_MS));
    if (overdueDays === 0) return 'Overdue today';
    return `Overdue ${overdueDays}d`;
  }
  const hours = Math.floor(diffMs / HOUR_MS);
  if (hours < 1) return 'Due in <1h';
  if (hours < 24) return `In ${hours}h`;
  const days = Math.ceil(diffMs / DAY_MS);
  return `In ${days}d`;
}

export function buildWeeklySubmissionSeries(
  folders: FolderNode[],
  students: StudentEntry[],
  nowMs: number = Date.now()
): { label: string; registrations: number; dueDeliveries: number }[] {
  const rootFolders = folders.filter((f) => f.parentId === null).slice(0, 6);
  if (rootFolders.length > 0) {
    return rootFolders.map((rf) => {
      const ids = new Set(getDescendantFolderIds(folders, rf.id));
      const matching = students.filter((s) => ids.has(s.folderId));
      const dueSoon = matching.filter((s) => {
        const ms = Date.parse(s.promisedDeliveryAt);
        return !Number.isNaN(ms) && ms - nowMs <= 7 * DAY_MS && ms - nowMs >= -DAY_MS;
      });
      return {
        label: rf.name.length > 11 ? `${rf.name.slice(0, 10)}…` : rf.name,
        registrations: matching.length,
        dueDeliveries: dueSoon.length,
      };
    });
  }

  return [
    { label: 'Mon', registrations: 0, dueDeliveries: 0 },
    { label: 'Tue', registrations: 0, dueDeliveries: 0 },
    { label: 'Wed', registrations: 0, dueDeliveries: 0 },
  ];
}

export function getFormShareUrl(origin: string, form: CompetitionForm): string {
  const cleanOrigin = origin.replace(/\/$/, '');
  return `${cleanOrigin}/apply/${form.slug}`;
}

export function getIdInviteShareUrl(
  origin: string,
  invite: Pick<StudentIdInviteLink, 'token'>
): string {
  const cleanOrigin = origin.replace(/\/$/, '');
  return `${cleanOrigin}/register-id/${invite.token}`;
}

export function canUseIdInviteLink(
  invite: StudentIdInviteLink | undefined | null
): boolean {
  return Boolean(invite && invite.status === 'active');
}

export function buildStudentDatabaseRecords(
  profiles: StudentProfile[],
  students: StudentEntry[],
  folders: FolderNode[]
): StudentDatabaseRecord[] {
  const folderMap = new Map<string, FolderNode>();
  for (const folder of folders) {
    folderMap.set(folder.id, folder);
  }

  return profiles.map((profile) => {
    const matchedEntries = students
      .filter((entry) => doesEntryMatchStudentProfile(entry, profile))
      .map((entry) => {
        const folder = folderMap.get(entry.folderId);
        return {
          entry,
          folderName: folder?.name ?? 'Deleted Folder',
          categoryPath: folder ? getFolderCategoryPath(folders, folder.id) : 'Deleted Folder',
        };
      });

    return {
      profile,
      entries: matchedEntries,
    };
  });
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function exportStudentDatabaseCsv(records: StudentDatabaseRecord[]): string {
  const header = [
    'Student ID',
    'Name',
    'Class',
    'Exam Year',
    'Phone No',
    'Gmail',
    'Registration Source',
    'Competitions Joined',
    'Created At',
  ];

  const rows = records.map((rec) => [
    rec.profile.studentCode,
    rec.profile.name,
    rec.profile.className,
    rec.profile.examYear,
    rec.profile.phone,
    rec.profile.email,
    rec.profile.source === 'invite-link' ? 'Self-Registered Link' : 'Coordinator',
    rec.entries.map((e) => e.categoryPath).join(' | '),
    rec.profile.createdAt,
  ]);

  return [header, ...rows]
    .map((cols) => cols.map((cell) => escapeCsvCell(String(cell ?? ''))).join(','))
    .join('\n');
}

export const HOME_SLIDE_INTERVAL_MS = 5000;

export const NCSS_INFORMATION = {
  presidentName: 'Senuda Hansira',
  presidentPhone: '0775903489',
  presidentPhoneTel: '0775903489',
  ticName: 'Mrs. Thilini Thilakarathna',
  ticPhone: '+94 76 453 0327',
  ticPhoneTel: '+94764530327',
  compEmail: 'ncsciencesociety.1956@gmail.com',
};

export const NALANDA_SOCIETY_INFO = {
  collegeName: 'Nalanda College, Colombo',
  shortName: 'Nalanda College Science Society',
  societyName: 'Nalanda College Science Society',
  systemTitle: 'Competition Management System',
  founded: '1925',
  founderNote: 'Established November 1, 1925 by P. de S. Kularatne',
  mottoPali: 'Āpadāna Sobhinī Paññā',
  mottoEnglish: 'Character Illumines Wisdom',
  location: 'Siri Dhamma Mawatha, Colombo 10',
  addressShort: 'Colombo 10 · 01000',
  officialWebsite: 'ncsciencesociety.com',
  email: 'ncsciencesociety.1956@gmail.com',
  overview:
    'Empowering young Nalandians in scientific inquiry, robotics, STEAM innovation, and national Olympiad & NSF School Science Research (SRPC) excellence.',
};

export const DEFAULT_HOME_SLIDES: HomeSlide[] = [
  {
    id: 'slide-heritage-quadrangle',
    title: 'Heritage Quadrangle & Main Hall',
    subtitle: 'Nalanda College Colombo — Founded 1925 · Āpadāna Sobhinī Paññā',
    imageUrl: '/assets/slides/slide-1.webp',
    order: 1,
    isActive: true,
    createdAt: '2026-12-09T00:00:00Z',
    updatedAt: '2026-12-09T00:00:00Z',
  },
  {
    id: 'slide-campus-skyline',
    title: 'Colombo 10 Campus Panorama',
    subtitle: 'Nalanda College Science Society · Robotics, STEAM & Research Hub',
    imageUrl: '/assets/slides/slide-2.webp',
    order: 2,
    isActive: true,
    createdAt: '2026-12-09T00:00:00Z',
    updatedAt: '2026-12-09T00:00:00Z',
  },
  {
    id: 'slide-honour-memorial',
    title: 'Ranaviru Memorial & Honour Guard',
    subtitle: 'Character Illumines Wisdom · Representation across Sri Lanka',
    imageUrl: '/assets/slides/slide-3.webp',
    order: 3,
    isActive: true,
    createdAt: '2026-12-09T00:00:00Z',
    updatedAt: '2026-12-09T00:00:00Z',
  },
];

export function getOrderedActiveHomeSlides(slides: HomeSlide[]): HomeSlide[] {
  const active = (slides || []).filter((s) => s && s.isActive && s.imageUrl.trim());
  if (active.length === 0) {
    return DEFAULT_HOME_SLIDES;
  }
  return [...active].sort((a, b) => a.order - b.order);
}

export const DEFAULT_BRAND_LOGO_URL = '/assets/ncss-logo.webp';

export const DEFAULT_BRAND_SETTING: BrandSetting = {
  id: 'brand',
  logoUrl: DEFAULT_BRAND_LOGO_URL,
  societyName: 'Nalanda College Science Society',
  locationText: 'Siri Dhamma Mawatha, Colombo 10 · Est. 1925',
  updatedAt: '2026-12-10T00:00:00Z',
};

export function resolveActiveBrandSetting(
  settings?: BrandSetting[] | null
): BrandSetting {
  const match = (settings || []).find(
    (s) => s && s.id === 'brand' && typeof s.logoUrl === 'string' && s.logoUrl.trim()
  );
  return match ?? DEFAULT_BRAND_SETTING;
}

