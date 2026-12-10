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
import { firestoreDirectApi } from './firestoreFallback.ts';

const STATIC_HOST_RE =
  /\.(vercel\.app|web\.app|firebaseapp\.com|netlify\.app|pages\.dev|github\.io)$/i;

let useDirectFirestore =
  typeof window !== 'undefined' && STATIC_HOST_RE.test(window.location.hostname);

async function withFirestoreFallback<T>(
  url: string,
  options: RequestInit | undefined,
  fallbackFn: () => Promise<T>
): Promise<T> {
  if (useDirectFirestore) {
    return fallbackFn();
  }

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
  } catch {
    // Offline or no local API server
    useDirectFirestore = true;
    return fallbackFn();
  }

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : {};

  if (!res.ok) {
    // Static hosts (Firebase Hosting / Vercel / Netlify) return HTML/non-JSON 404 or 405 on /api/*
    if (
      res.status === 404 &&
      (!isJson || url === '/api/state' || data?.error === 'API route not found')
    ) {
      useDirectFirestore = true;
      return fallbackFn();
    }
    if (res.status === 405 || res.status === 502 || res.status === 503) {
      useDirectFirestore = true;
      return fallbackFn();
    }
    throw new Error(
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`
    );
  }

  if (!isJson) {
    // SPA HTML rewrite fallback returned 200 index.html for /api/*
    useDirectFirestore = true;
    return fallbackFn();
  }

  return data as T;
}

export const api = {
  getState: () =>
    withFirestoreFallback<AppDatabase>('/api/state', undefined, () =>
      firestoreDirectApi.getState()
    ),

  createFolder: (payload: {
    name: string;
    parentId: string | null;
    startDate: string | null;
    deadline: string | null;
    description?: string;
  }) =>
    withFirestoreFallback<FolderNode>(
      '/api/folders',
      { method: 'POST', body: JSON.stringify(payload) },
      () => firestoreDirectApi.createFolder(payload)
    ),

  updateFolder: (
    id: string,
    payload: {
      name?: string;
      startDate?: string | null;
      deadline?: string | null;
      description?: string;
    }
  ) =>
    withFirestoreFallback<FolderNode>(
      `/api/folders/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      () => firestoreDirectApi.updateFolder(id, payload)
    ),

  deleteFolder: (id: string) =>
    withFirestoreFallback<{ deletedFolderIds: string[] }>(
      `/api/folders/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      () => firestoreDirectApi.deleteFolder(id)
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
    withFirestoreFallback<StudentEntry>(
      '/api/students',
      { method: 'POST', body: JSON.stringify(payload) },
      () => firestoreDirectApi.createStudent(payload)
    ),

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
    withFirestoreFallback<StudentEntry>(
      `/api/students/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      () => firestoreDirectApi.updateStudent(id, payload)
    ),

  deleteStudent: (id: string) =>
    withFirestoreFallback<{ deleted: string }>(
      `/api/students/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      () => firestoreDirectApi.deleteStudent(id)
    ),

  createStudentProfile: (payload: {
    name: string;
    className: string;
    examYear: string;
    phone: string;
    email: string;
  }) =>
    withFirestoreFallback<StudentProfile>(
      '/api/student-profiles',
      { method: 'POST', body: JSON.stringify(payload) },
      () => firestoreDirectApi.createStudentProfile(payload)
    ),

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
    withFirestoreFallback<StudentProfile>(
      `/api/student-profiles/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      () => firestoreDirectApi.updateStudentProfile(id, payload)
    ),

  deleteStudentProfile: (id: string) =>
    withFirestoreFallback<{ deleted: string }>(
      `/api/student-profiles/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      () => firestoreDirectApi.deleteStudentProfile(id)
    ),

  createIdInvite: (payload: { label?: string; createdBy?: string }) =>
    withFirestoreFallback<StudentIdInviteLink>(
      '/api/id-invites',
      { method: 'POST', body: JSON.stringify(payload) },
      () => firestoreDirectApi.createIdInvite(payload)
    ),

  deleteIdInvite: (id: string) =>
    withFirestoreFallback<{ deleted: string }>(
      `/api/id-invites/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      () => firestoreDirectApi.deleteIdInvite(id)
    ),

  getPublicIdInvite: (token: string) =>
    withFirestoreFallback<{
      status: 'active' | 'used';
      token?: string;
      label?: string;
      createdAt?: string;
      usedAt?: string | null;
    }>(`/api/public/id-invites/${encodeURIComponent(token)}`, undefined, () =>
      firestoreDirectApi.getPublicIdInvite(token)
    ),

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
    withFirestoreFallback<{
      profile: StudentProfile;
      invite: StudentIdInviteLink;
    }>(
      `/api/public/id-invites/${encodeURIComponent(token)}/submit`,
      { method: 'POST', body: JSON.stringify(payload) },
      () => firestoreDirectApi.submitPublicIdInvite(token, payload)
    ),

  lookupStudentByCode: (code: string) =>
    withFirestoreFallback<StudentProfile>(
      `/api/public/student-lookup/${encodeURIComponent(code)}`,
      undefined,
      () => firestoreDirectApi.lookupStudentByCode(code)
    ),

  createCompetitionPost: (payload: {
    title: string;
    category: string;
    description: string;
    imageUrl: string;
    rulesUrl: string;
    registrationFormUrl?: string;
    startDate: string | null;
    deadline: string | null;
    isActive: boolean;
  }) =>
    withFirestoreFallback<CompetitionPost>(
      '/api/competition-posts',
      { method: 'POST', body: JSON.stringify(payload) },
      () => firestoreDirectApi.createCompetitionPost(payload)
    ),

  updateCompetitionPost: (
    id: string,
    payload: Partial<{
      title: string;
      category: string;
      description: string;
      imageUrl: string;
      rulesUrl: string;
      registrationFormUrl: string;
      startDate: string | null;
      deadline: string | null;
      isActive: boolean;
    }>
  ) =>
    withFirestoreFallback<CompetitionPost>(
      `/api/competition-posts/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      () => firestoreDirectApi.updateCompetitionPost(id, payload)
    ),

  deleteCompetitionPost: (id: string) =>
    withFirestoreFallback<{ deleted: string }>(
      `/api/competition-posts/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      () => firestoreDirectApi.deleteCompetitionPost(id)
    ),

  createHomeSlide: (payload: {
    title: string;
    subtitle: string;
    imageUrl: string;
    order?: number;
    isActive?: boolean;
  }) =>
    withFirestoreFallback<HomeSlide>(
      '/api/home-slides',
      { method: 'POST', body: JSON.stringify(payload) },
      () => firestoreDirectApi.createHomeSlide(payload)
    ),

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
    withFirestoreFallback<HomeSlide>(
      `/api/home-slides/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      () => firestoreDirectApi.updateHomeSlide(id, payload)
    ),

  deleteHomeSlide: (id: string) =>
    withFirestoreFallback<{ deleted: string }>(
      `/api/home-slides/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      () => firestoreDirectApi.deleteHomeSlide(id)
    ),

  createForm: (payload: {
    folderId: string;
    title: string;
    description: string;
    rulesUrl: string;
    allowGroup?: boolean;
    isActive: boolean;
  }) =>
    withFirestoreFallback<CompetitionForm>(
      '/api/forms',
      { method: 'POST', body: JSON.stringify(payload) },
      () => firestoreDirectApi.createForm(payload)
    ),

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
    withFirestoreFallback<CompetitionForm>(
      `/api/forms/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      () => firestoreDirectApi.updateForm(id, payload)
    ),

  deleteForm: (id: string) =>
    withFirestoreFallback<{ deleted: string }>(
      `/api/forms/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      () => firestoreDirectApi.deleteForm(id)
    ),

  getPublicForm: (slug: string) =>
    withFirestoreFallback<{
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
    }>(`/api/public/forms/${encodeURIComponent(slug)}`, undefined, () =>
      firestoreDirectApi.getPublicForm(slug)
    ),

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
    withFirestoreFallback<{
      success: boolean;
      submissionId: string;
      folderName: string;
      categoryPath: string;
    }>(
      `/api/public/forms/${encodeURIComponent(slug)}/submit`,
      { method: 'POST', body: JSON.stringify(payload) },
      () => firestoreDirectApi.submitPublicForm(slug, payload)
    ),
};
