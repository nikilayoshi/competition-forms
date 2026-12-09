import type {
  AppDatabase,
  CompetitionForm,
  CompetitionPost,
  FolderNode,
  GroupMember,
  HomeSlide,
  StudentEntry,
  StudentIdInviteLink,
  StudentProfile,
} from '../types.ts';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`
    );
  }
  return data as T;
}

export const api = {
  getState: () => requestJson<AppDatabase>('/api/state'),

  createFolder: (payload: {
    name: string;
    parentId: string | null;
    startDate: string | null;
    deadline: string | null;
    description?: string;
  }) =>
    requestJson<FolderNode>('/api/folders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateFolder: (
    id: string,
    payload: {
      name?: string;
      startDate?: string | null;
      deadline?: string | null;
      description?: string;
    }
  ) =>
    requestJson<FolderNode>(`/api/folders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteFolder: (id: string) =>
    requestJson<{ deletedFolderIds: string[] }>(
      `/api/folders/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  createStudent: (payload: {
    folderId: string;
    studentCode?: string;
    name: string;
    className: string;
    phone: string;
    email: string;
    additionalNote: string;
    promisedDeliveryAt: string;
    groupName?: string;
    groupMembers?: GroupMember[];
  }) =>
    requestJson<StudentEntry>('/api/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateStudent: (
    id: string,
    payload: Partial<
      Pick<
        StudentEntry,
        | 'studentCode'
        | 'name'
        | 'className'
        | 'phone'
        | 'email'
        | 'additionalNote'
        | 'promisedDeliveryAt'
        | 'groupName'
        | 'groupMembers'
      >
    >
  ) =>
    requestJson<StudentEntry>(`/api/students/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteStudent: (id: string) =>
    requestJson<{ deleted: string }>(`/api/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createStudentProfile: (payload: {
    name: string;
    className: string;
    examYear: string;
    phone: string;
    email: string;
  }) =>
    requestJson<StudentProfile>('/api/student-profiles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateStudentProfile: (
    id: string,
    payload: Partial<{
      name: string;
      className: string;
      examYear: string;
      phone: string;
      email: string;
    }>
  ) =>
    requestJson<StudentProfile>(`/api/student-profiles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteStudentProfile: (id: string) =>
    requestJson<{ deleted: string }>(
      `/api/student-profiles/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  createIdInvite: (payload: { label?: string; createdBy?: string }) =>
    requestJson<StudentIdInviteLink>('/api/id-invites', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteIdInvite: (id: string) =>
    requestJson<{ deleted: string }>(`/api/id-invites/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getPublicIdInvite: (token: string) =>
    requestJson<{
      status: 'active' | 'used';
      token?: string;
      label?: string;
      createdAt?: string;
      usedAt?: string | null;
    }>(`/api/public/id-invites/${encodeURIComponent(token)}`),

  submitPublicIdInvite: (
    token: string,
    payload: {
      name: string;
      className: string;
      examYear: string;
      phone: string;
      email: string;
    }
  ) =>
    requestJson<{
      profile: StudentProfile;
      invite: StudentIdInviteLink;
    }>(`/api/public/id-invites/${encodeURIComponent(token)}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  lookupStudentByCode: (code: string) =>
    requestJson<StudentProfile>(
      `/api/public/student-lookup/${encodeURIComponent(code)}`
    ),

  createCompetitionPost: (payload: {
    title: string;
    category: string;
    description: string;
    imageUrl: string;
    rulesUrl: string;
    startDate: string | null;
    deadline: string | null;
    isActive: boolean;
  }) =>
    requestJson<CompetitionPost>('/api/competition-posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCompetitionPost: (
    id: string,
    payload: Partial<{
      title: string;
      category: string;
      description: string;
      imageUrl: string;
      rulesUrl: string;
      startDate: string | null;
      deadline: string | null;
      isActive: boolean;
    }>
  ) =>
    requestJson<CompetitionPost>(
      `/api/competition-posts/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  deleteCompetitionPost: (id: string) =>
    requestJson<{ deleted: string }>(
      `/api/competition-posts/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  createHomeSlide: (payload: {
    title: string;
    subtitle: string;
    imageUrl: string;
    order?: number;
    isActive?: boolean;
  }) =>
    requestJson<HomeSlide>('/api/home-slides', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateHomeSlide: (
    id: string,
    payload: Partial<{
      title: string;
      subtitle: string;
      imageUrl: string;
      order: number;
      isActive: boolean;
    }>
  ) =>
    requestJson<HomeSlide>(`/api/home-slides/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteHomeSlide: (id: string) =>
    requestJson<{ deleted: string }>(`/api/home-slides/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createForm: (payload: {
    folderId: string;
    title: string;
    description: string;
    rulesUrl: string;
    allowGroup?: boolean;
    isActive: boolean;
  }) =>
    requestJson<CompetitionForm>('/api/forms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateForm: (
    id: string,
    payload: Partial<{
      folderId: string;
      title: string;
      description: string;
      rulesUrl: string;
      allowGroup: boolean;
      isActive: boolean;
    }>
  ) =>
    requestJson<CompetitionForm>(`/api/forms/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteForm: (id: string) =>
    requestJson<{ deleted: string }>(`/api/forms/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getPublicForm: (slug: string) =>
    requestJson<{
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
    }>(`/api/public/forms/${encodeURIComponent(slug)}`),

  submitPublicForm: (
    slug: string,
    payload: {
      studentCode?: string;
      name: string;
      className: string;
      phone: string;
      email: string;
      additionalNote: string;
      promisedDeliveryAt: string;
      groupName?: string;
      groupMembers?: GroupMember[];
    }
  ) =>
    requestJson<{
      success: boolean;
      submissionId: string;
      folderName: string;
      categoryPath: string;
    }>(`/api/public/forms/${encodeURIComponent(slug)}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
