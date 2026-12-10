export interface FolderNode {
  id: string;
  name: string;
  parentId: string | null;
  startDate: string | null; // ISO date or datetime string
  deadline: string | null; // ISO datetime string (used on sub-folders)
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GroupMember {
  studentCode: string;
  name: string;
}

export interface StudentEntry {
  id: string;
  folderId: string;
  formId: string | null;
  studentCode?: string; // e.g. NCSCIENC2008
  name: string;
  className: string;
  phone: string;
  email: string;
  additionalNote: string;
  promisedDeliveryAt: string; // ISO datetime string before folder deadline
  groupName?: string;
  groupMembers?: GroupMember[];
  source: 'form' | 'manual';
  submittedAt: string;
}

export interface CompetitionForm {
  id: string;
  slug: string;
  folderId: string;
  title: string;
  description: string;
  rulesUrl: string;
  allowGroup?: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudentProfile {
  id: string;
  studentCode: string; // Starts with NCSCIENC, e.g. NCSCIENC2008
  name: string;
  className: string;
  examYear: string;
  phone: string;
  email: string;
  source?: 'coordinator' | 'invite-link';
  inviteToken?: string;
  createdAt: string;
}

export interface StudentIdInviteLink {
  id: string;
  token: string;
  label: string;
  status: 'active' | 'used';
  createdBy: string;
  createdAt: string;
  usedAt: string | null;
  studentProfileId: string | null;
  studentCode: string | null;
  submittedName: string | null;
}

export interface StudentDatabaseRecord {
  profile: StudentProfile;
  entries: {
    entry: StudentEntry;
    folderName: string;
    categoryPath: string;
  }[];
}

export interface CompetitionPost {
  id: string;
  title: string;
  category: string;
  description: string;
  imageUrl: string;
  rulesUrl: string;
  registrationFormUrl?: string;
  startDate: string | null;
  deadline: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HomeSlide {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  order: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BrandSetting {
  id: string;
  logoUrl: string;
  societyName: string;
  locationText: string;
  updatedAt: string;
}

export interface AppDatabase {
  folders: FolderNode[];
  students: StudentEntry[];
  forms: CompetitionForm[];
  studentProfiles: StudentProfile[];
  competitionPosts: CompetitionPost[];
  idInviteLinks: StudentIdInviteLink[];
  homeSlides: HomeSlide[];
  brandSettings: BrandSetting[];
}

export type ReminderTier = 'overdue' | '1d' | '3d' | '7d' | '10d' | 'upcoming';

export interface FolderReminderItem {
  folder: FolderNode;
  categoryPath: string;
  deadlineMs: number;
  daysRemaining: number;
  hoursRemaining: number;
  tier: ReminderTier;
  studentCount: number;
}

export interface StudentDeliveryAlert {
  student: StudentEntry;
  folderName: string;
  categoryPath: string;
  promisedMs: number;
  hoursRemaining: number;
  daysRemaining: number;
  isUrgent: boolean;
}

export interface StudentCompetitionItem {
  entry: StudentEntry;
  folder: FolderNode;
  categoryPath: string;
  rulesUrl: string;
  deadlineMs: number | null;
  daysRemaining: number | null;
  hoursRemaining: number | null;
  tier: ReminderTier | null;
}

export interface CoordinatorContact {
  id: string;
  name: string;
  displayPhone: string;
  waDigits: string;
  role: string;
}
