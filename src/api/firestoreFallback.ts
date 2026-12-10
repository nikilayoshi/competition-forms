import {
  fetchFirestoreDatabase,
  removeFirestoreDoc,
  removeFirestoreDocsBatch,
  upsertFirestoreDoc,
  type CollectionKey,
} from '../lib/firebase.ts';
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
import {
  canUseIdInviteLink,
  DEFAULT_BRAND_SETTING,
  DEFAULT_HOME_SLIDES,
  generateUniqueStudentCode,
  getDescendantFolderIds,
  getFolderCategoryPath,
  hasDuplicateStudentSubmission,
  sanitizeCompetitionFormLink,
  sanitizeExternalUrl,
  sanitizeGroupMembers,
  slugifyFormTitle,
  validatePromisedDeliveryBeforeDeadline,
} from '../utils/competitionLogic.ts';

function makeClientId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${rand}`;
}

function makeClientToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(36).slice(2, 14);
}

export const firestoreDirectApi = {
  async getState(): Promise<AppDatabase> {
    const db = await fetchFirestoreDatabase();
    if (db.homeSlides.length === 0) {
      db.homeSlides = [...DEFAULT_HOME_SLIDES];
    }
    if (db.brandSettings.length === 0) {
      db.brandSettings = [{ ...DEFAULT_BRAND_SETTING }];
    }
    return db;
  },

  async createFolder(payload: {
    name: string;
    parentId: string | null;
    startDate: string | null;
    deadline: string | null;
    description?: string;
  }): Promise<FolderNode> {
    const cleanName = (payload.name ?? '').trim();
    if (!cleanName || cleanName.length > 100) {
      throw new Error('Folder name is required (max 100 chars).');
    }
    const resolvedParentId = payload.parentId?.trim() ? payload.parentId.trim() : null;
    const cleanDeadline =
      resolvedParentId !== null && payload.deadline?.trim() ? payload.deadline.trim() : null;
    if (cleanDeadline && Number.isNaN(Date.parse(cleanDeadline))) {
      throw new Error('Invalid deadline date and time.');
    }
    const nowIso = new Date().toISOString();
    const newFolder: FolderNode = {
      id: makeClientId('fld'),
      name: cleanName,
      parentId: resolvedParentId,
      startDate: payload.startDate?.trim() || null,
      deadline: cleanDeadline,
      description: (payload.description ?? '').trim().slice(0, 300),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await upsertFirestoreDoc('folders', newFolder.id, { ...newFolder });
    return newFolder;
  },

  async updateFolder(
    id: string,
    payload: {
      name?: string;
      startDate?: string | null;
      deadline?: string | null;
      description?: string;
    }
  ): Promise<FolderNode> {
    const db = await fetchFirestoreDatabase();
    const folder = db.folders.find((f) => f.id === id);
    if (!folder) throw new Error('Folder not found.');

    if (payload.name !== undefined) {
      const cleanName = payload.name.trim();
      if (!cleanName || cleanName.length > 100) {
        throw new Error('Folder name is required (max 100 chars).');
      }
      folder.name = cleanName;
    }
    if (payload.startDate !== undefined) {
      folder.startDate = payload.startDate?.trim() || null;
    }
    if (payload.deadline !== undefined && folder.parentId !== null) {
      const cleanDeadline = payload.deadline?.trim() || null;
      if (cleanDeadline && Number.isNaN(Date.parse(cleanDeadline))) {
        throw new Error('Invalid deadline date and time.');
      }
      folder.deadline = cleanDeadline;
    }
    if (payload.description !== undefined) {
      folder.description = payload.description.trim().slice(0, 300);
    }
    folder.updatedAt = new Date().toISOString();
    await upsertFirestoreDoc('folders', folder.id, { ...folder });
    return folder;
  },

  async deleteFolder(id: string): Promise<{ deletedFolderIds: string[] }> {
    const db = await fetchFirestoreDatabase();
    if (!db.folders.some((f) => f.id === id)) {
      throw new Error('Folder not found.');
    }
    const subtreeIds = new Set(getDescendantFolderIds(db.folders, id));
    const deletes: { col: CollectionKey; id: string }[] = [];
    for (const f of db.folders) {
      if (subtreeIds.has(f.id)) deletes.push({ col: 'folders', id: f.id });
    }
    for (const s of db.students) {
      if (subtreeIds.has(s.folderId)) deletes.push({ col: 'students', id: s.id });
    }
    for (const fm of db.forms) {
      if (subtreeIds.has(fm.folderId)) deletes.push({ col: 'forms', id: fm.id });
    }
    await removeFirestoreDocsBatch(deletes);
    return { deletedFolderIds: Array.from(subtreeIds) };
  },

  async createStudent(payload: {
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
  }): Promise<StudentEntry> {
    const db = await fetchFirestoreDatabase();
    const folder = db.folders.find((f) => f.id === payload.folderId);
    if (!folder) throw new Error('Target folder not found.');

    const cleanName = payload.name.trim();
    const cleanClass = payload.className.trim();
    const cleanPhone = payload.phone.trim();
    const cleanEmail = payload.email.trim();
    if (!cleanName || !cleanClass || !cleanPhone || !cleanEmail) {
      throw new Error('Name, Class, Phone No, and Gmail are required.');
    }
    const cleanPromised = (payload.promisedDeliveryAt ?? '').trim();
    if (cleanPromised) {
      const check = validatePromisedDeliveryBeforeDeadline(cleanPromised, folder.deadline);
      if (!check.valid) throw new Error(check.reason ?? 'Invalid delivery time.');
    }

    const cleanMembers = sanitizeGroupMembers(payload.groupMembers);
    const entry: StudentEntry = {
      id: makeClientId('stu'),
      folderId: folder.id,
      formId: null,
      studentCode: payload.studentCode?.trim().toUpperCase() || undefined,
      name: cleanName.slice(0, 120),
      className: cleanClass.slice(0, 60),
      phone: cleanPhone.slice(0, 40),
      email: cleanEmail.slice(0, 140),
      additionalNote: (payload.additionalNote ?? '').trim().slice(0, 500),
      promisedDeliveryAt: cleanPromised,
      groupName: payload.groupName?.trim().slice(0, 120) || undefined,
      groupMembers: cleanMembers.length > 0 ? cleanMembers : undefined,
      source: 'manual',
      submittedAt: new Date().toISOString(),
    };
    await upsertFirestoreDoc('students', entry.id, { ...entry });
    return entry;
  },

  async updateStudent(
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
  ): Promise<StudentEntry> {
    const db = await fetchFirestoreDatabase();
    const student = db.students.find((s) => s.id === id);
    if (!student) throw new Error('Student entry not found.');
    const folder = db.folders.find((f) => f.id === student.folderId);

    if (typeof payload.studentCode === 'string') {
      student.studentCode = payload.studentCode.trim().toUpperCase() || undefined;
    }
    if (typeof payload.name === 'string' && payload.name.trim()) {
      student.name = payload.name.trim().slice(0, 120);
    }
    if (typeof payload.className === 'string' && payload.className.trim()) {
      student.className = payload.className.trim().slice(0, 60);
    }
    if (typeof payload.phone === 'string' && payload.phone.trim()) {
      student.phone = payload.phone.trim().slice(0, 40);
    }
    if (typeof payload.email === 'string' && payload.email.trim()) {
      student.email = payload.email.trim().slice(0, 140);
    }
    if (typeof payload.additionalNote === 'string') {
      student.additionalNote = payload.additionalNote.trim().slice(0, 500);
    }
    if (typeof payload.groupName === 'string') {
      student.groupName = payload.groupName.trim().slice(0, 120) || undefined;
    }
    if (payload.groupMembers !== undefined) {
      const cleaned = sanitizeGroupMembers(payload.groupMembers);
      student.groupMembers = cleaned.length > 0 ? cleaned : undefined;
    }
    if (typeof payload.promisedDeliveryAt === 'string') {
      const trimmed = payload.promisedDeliveryAt.trim();
      if (trimmed) {
        const check = validatePromisedDeliveryBeforeDeadline(trimmed, folder?.deadline ?? null);
        if (!check.valid) throw new Error(check.reason ?? 'Invalid delivery time.');
      }
      student.promisedDeliveryAt = trimmed;
    }

    await upsertFirestoreDoc('students', student.id, { ...student });
    return student;
  },

  async deleteStudent(id: string): Promise<{ deleted: string }> {
    await removeFirestoreDoc('students', id);
    return { deleted: id };
  },

  async createStudentProfile(payload: {
    name: string;
    className: string;
    examYear: string;
    phone: string;
    email: string;
  }): Promise<StudentProfile> {
    const cleanName = payload.name.trim();
    const cleanClass = payload.className.trim();
    const cleanYear = payload.examYear.trim();
    const cleanPhone = payload.phone.trim();
    const cleanEmail = payload.email.trim();
    if (!cleanName || !cleanClass || !cleanYear || !cleanPhone || !cleanEmail) {
      throw new Error('Name, Class, Exam Year, Phone No, and Gmail are required.');
    }
    const db = await fetchFirestoreDatabase();
    const studentCode = generateUniqueStudentCode(
      cleanYear,
      db.studentProfiles.map((p) => p.studentCode)
    );
    const profile: StudentProfile = {
      id: makeClientId('prof'),
      studentCode,
      name: cleanName.slice(0, 120),
      className: cleanClass.slice(0, 60),
      examYear: cleanYear.slice(0, 20),
      phone: cleanPhone.slice(0, 40),
      email: cleanEmail.slice(0, 140),
      source: 'coordinator',
      createdAt: new Date().toISOString(),
    };
    await upsertFirestoreDoc('studentProfiles', profile.id, { ...profile });
    return profile;
  },

  async updateStudentProfile(
    id: string,
    payload: Partial<{
      name: string;
      className: string;
      examYear: string;
      phone: string;
      email: string;
    }>
  ): Promise<StudentProfile> {
    const db = await fetchFirestoreDatabase();
    const profile = db.studentProfiles.find((p) => p.id === id);
    if (!profile) throw new Error('Student ID profile not found.');

    if (typeof payload.name === 'string' && payload.name.trim()) {
      profile.name = payload.name.trim().slice(0, 120);
    }
    if (typeof payload.className === 'string' && payload.className.trim()) {
      profile.className = payload.className.trim().slice(0, 60);
    }
    if (typeof payload.examYear === 'string' && payload.examYear.trim()) {
      profile.examYear = payload.examYear.trim().slice(0, 20);
    }
    if (typeof payload.phone === 'string' && payload.phone.trim()) {
      profile.phone = payload.phone.trim().slice(0, 40);
    }
    if (typeof payload.email === 'string') {
      const cleanEmail = payload.email.trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error('Please enter a valid Gmail / email address.');
      }
      profile.email = cleanEmail.slice(0, 140);
    }

    await upsertFirestoreDoc('studentProfiles', profile.id, { ...profile });
    return profile;
  },

  async deleteStudentProfile(id: string): Promise<{ deleted: string }> {
    await removeFirestoreDoc('studentProfiles', id);
    return { deleted: id };
  },

  async createIdInvite(payload: {
    label?: string;
    createdBy?: string;
  }): Promise<StudentIdInviteLink> {
    const invite: StudentIdInviteLink = {
      id: makeClientId('inv'),
      token: makeClientToken(),
      label: (payload.label ?? '').trim().slice(0, 100),
      status: 'active',
      createdBy: payload.createdBy?.trim().slice(0, 80) || 'Coordinator',
      createdAt: new Date().toISOString(),
      usedAt: null,
      studentProfileId: null,
      studentCode: null,
      submittedName: null,
    };
    await upsertFirestoreDoc('idInviteLinks', invite.id, { ...invite });
    return invite;
  },

  async deleteIdInvite(id: string): Promise<{ deleted: string }> {
    await removeFirestoreDoc('idInviteLinks', id);
    return { deleted: id };
  },

  async getPublicIdInvite(token: string) {
    const normalizedToken = token.trim().toLowerCase();
    const db = await fetchFirestoreDatabase();
    const invite = db.idInviteLinks.find(
      (inv) => inv.token.trim().toLowerCase() === normalizedToken
    );
    if (!invite) throw new Error('Student ID registration link not found.');
    if (!canUseIdInviteLink(invite)) {
      return { status: 'used' as const, usedAt: invite.usedAt };
    }
    return {
      status: 'active' as const,
      token: invite.token,
      label: invite.label,
      createdAt: invite.createdAt,
    };
  },

  async submitPublicIdInvite(
    token: string,
    payload: {
      name: string;
      className: string;
      examYear: string;
      phone: string;
      email: string;
    }
  ) {
    const normalizedToken = token.trim().toLowerCase();
    const db = await fetchFirestoreDatabase();
    const invite = db.idInviteLinks.find(
      (inv) => inv.token.trim().toLowerCase() === normalizedToken
    );
    if (!invite) throw new Error('Student ID registration link not found.');
    if (!canUseIdInviteLink(invite)) {
      throw new Error(
        'This one-time registration link has already been submitted and cannot be used again.'
      );
    }

    const cleanName = payload.name.trim();
    const cleanClass = payload.className.trim();
    const cleanYear = payload.examYear.trim();
    const cleanPhone = payload.phone.trim();
    const cleanEmail = payload.email.trim();
    if (!cleanName || !cleanClass || !cleanYear || !cleanPhone || !cleanEmail) {
      throw new Error('Name, Class, Exam Year, Phone No, and Gmail are required.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid Gmail / email address.');
    }

    const studentCode = generateUniqueStudentCode(
      cleanYear,
      db.studentProfiles.map((p) => p.studentCode)
    );
    const nowIso = new Date().toISOString();
    const profile: StudentProfile = {
      id: makeClientId('prof'),
      studentCode,
      name: cleanName.slice(0, 120),
      className: cleanClass.slice(0, 60),
      examYear: cleanYear.slice(0, 20),
      phone: cleanPhone.slice(0, 40),
      email: cleanEmail.slice(0, 140),
      source: 'invite-link',
      inviteToken: invite.token,
      createdAt: nowIso,
    };

    invite.status = 'used';
    invite.usedAt = nowIso;
    invite.studentProfileId = profile.id;
    invite.studentCode = profile.studentCode;
    invite.submittedName = profile.name;

    await upsertFirestoreDoc('studentProfiles', profile.id, { ...profile });
    await upsertFirestoreDoc('idInviteLinks', invite.id, { ...invite });
    return { profile, invite };
  },

  async lookupStudentByCode(code: string): Promise<StudentProfile> {
    const cleaned = code.trim().toUpperCase();
    const db = await fetchFirestoreDatabase();
    const found = db.studentProfiles.find(
      (p) => p.studentCode.trim().toUpperCase() === cleaned
    );
    if (!found) throw new Error('Student ID not found.');
    return found;
  },

  async createCompetitionPost(payload: {
    title: string;
    category: string;
    description: string;
    imageUrl: string;
    rulesUrl: string;
    registrationFormUrl?: string;
    startDate: string | null;
    deadline: string | null;
    isActive: boolean;
  }): Promise<CompetitionPost> {
    const cleanTitle = payload.title.trim();
    const cleanCategory = payload.category.trim();
    if (!cleanTitle || !cleanCategory) {
      throw new Error('Competition title and category are required.');
    }
    const cleanRulesUrl = payload.rulesUrl?.trim()
      ? sanitizeExternalUrl(payload.rulesUrl)
      : '';
    if (payload.rulesUrl?.trim() && !cleanRulesUrl) {
      throw new Error('Please enter a valid http/https Rules URL.');
    }
    const cleanFormUrl = payload.registrationFormUrl?.trim()
      ? sanitizeCompetitionFormLink(payload.registrationFormUrl)
      : '';
    if (payload.registrationFormUrl?.trim() && !cleanFormUrl) {
      throw new Error('Please enter a valid Competition Form URL.');
    }

    const nowIso = new Date().toISOString();
    const post: CompetitionPost = {
      id: makeClientId('post'),
      title: cleanTitle.slice(0, 140),
      category: cleanCategory.slice(0, 80),
      description: (payload.description ?? '').trim().slice(0, 1000),
      imageUrl: (payload.imageUrl ?? '').trim(),
      rulesUrl: cleanRulesUrl,
      registrationFormUrl: cleanFormUrl,
      startDate: payload.startDate?.trim() || null,
      deadline: payload.deadline?.trim() || null,
      isActive: payload.isActive !== false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await upsertFirestoreDoc('competitionPosts', post.id, { ...post });
    return post;
  },

  async updateCompetitionPost(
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
  ): Promise<CompetitionPost> {
    const db = await fetchFirestoreDatabase();
    const post = db.competitionPosts.find((p) => p.id === id);
    if (!post) throw new Error('Competition post not found.');

    if (typeof payload.title === 'string' && payload.title.trim()) {
      post.title = payload.title.trim().slice(0, 140);
    }
    if (typeof payload.category === 'string' && payload.category.trim()) {
      post.category = payload.category.trim().slice(0, 80);
    }
    if (typeof payload.description === 'string') {
      post.description = payload.description.trim().slice(0, 1000);
    }
    if (payload.imageUrl !== undefined) {
      post.imageUrl = payload.imageUrl.trim();
    }
    if (payload.rulesUrl !== undefined) {
      const cleanRules = payload.rulesUrl.trim()
        ? sanitizeExternalUrl(payload.rulesUrl)
        : '';
      if (payload.rulesUrl.trim() && !cleanRules) {
        throw new Error('Please enter a valid http/https Rules URL.');
      }
      post.rulesUrl = cleanRules;
    }
    if (payload.registrationFormUrl !== undefined) {
      const cleanForm = payload.registrationFormUrl.trim()
        ? sanitizeCompetitionFormLink(payload.registrationFormUrl)
        : '';
      if (payload.registrationFormUrl.trim() && !cleanForm) {
        throw new Error('Please enter a valid Competition Form URL.');
      }
      post.registrationFormUrl = cleanForm;
    }
    if (payload.startDate !== undefined) {
      post.startDate = payload.startDate?.trim() || null;
    }
    if (payload.deadline !== undefined) {
      post.deadline = payload.deadline?.trim() || null;
    }
    if (typeof payload.isActive === 'boolean') {
      post.isActive = payload.isActive;
    }

    post.updatedAt = new Date().toISOString();
    await upsertFirestoreDoc('competitionPosts', post.id, { ...post });
    return post;
  },

  async deleteCompetitionPost(id: string): Promise<{ deleted: string }> {
    await removeFirestoreDoc('competitionPosts', id);
    return { deleted: id };
  },

  async createHomeSlide(payload: {
    title: string;
    subtitle: string;
    imageUrl: string;
    order?: number;
    isActive?: boolean;
  }): Promise<HomeSlide> {
    const cleanTitle = payload.title.trim();
    const cleanImg = payload.imageUrl.trim();
    if (!cleanTitle || !cleanImg) {
      throw new Error('Slide title and a WebP image or URL are required.');
    }
    const db = await fetchFirestoreDatabase();
    const nowIso = new Date().toISOString();
    const slide: HomeSlide = {
      id: makeClientId('slide'),
      title: cleanTitle.slice(0, 120),
      subtitle: (payload.subtitle ?? '').trim().slice(0, 220),
      imageUrl: cleanImg,
      order:
        typeof payload.order === 'number' && Number.isFinite(payload.order)
          ? Math.round(payload.order)
          : db.homeSlides.length + 1,
      isActive: payload.isActive !== false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await upsertFirestoreDoc('homeSlides', slide.id, { ...slide });
    return slide;
  },

  async updateHomeSlide(
    id: string,
    payload: Partial<{
      title: string;
      subtitle: string;
      imageUrl: string;
      order: number;
      isActive: boolean;
    }>
  ): Promise<HomeSlide> {
    const db = await fetchFirestoreDatabase();
    let slide = db.homeSlides.find((s) => s.id === id);
    if (!slide) {
      const def = DEFAULT_HOME_SLIDES.find((s) => s.id === id);
      if (!def) throw new Error('Home slide not found.');
      slide = { ...def };
    }
    if (typeof payload.title === 'string' && payload.title.trim()) {
      slide.title = payload.title.trim().slice(0, 120);
    }
    if (typeof payload.subtitle === 'string') {
      slide.subtitle = payload.subtitle.trim().slice(0, 220);
    }
    if (payload.imageUrl !== undefined && payload.imageUrl.trim()) {
      slide.imageUrl = payload.imageUrl.trim();
    }
    if (typeof payload.order === 'number' && Number.isFinite(payload.order)) {
      slide.order = Math.round(payload.order);
    }
    if (typeof payload.isActive === 'boolean') {
      slide.isActive = payload.isActive;
    }
    slide.updatedAt = new Date().toISOString();
    await upsertFirestoreDoc('homeSlides', slide.id, { ...slide });
    return slide;
  },

  async deleteHomeSlide(id: string): Promise<{ deleted: string }> {
    await removeFirestoreDoc('homeSlides', id);
    return { deleted: id };
  },

  async createForm(payload: {
    folderId: string;
    title: string;
    description: string;
    rulesUrl: string;
    allowGroup?: boolean;
    isActive: boolean;
  }): Promise<CompetitionForm> {
    const db = await fetchFirestoreDatabase();
    const folder = db.folders.find((f) => f.id === payload.folderId);
    if (!folder) throw new Error('Selected folder not found.');

    const cleanTitle = payload.title.trim();
    if (!cleanTitle || cleanTitle.length > 140) {
      throw new Error('Form title is required (max 140 chars).');
    }

    const baseSlug = slugifyFormTitle(cleanTitle);
    let uniqueSlug = baseSlug;
    let suffix = 2;
    while (db.forms.some((f) => f.slug === uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const cleanRules = payload.rulesUrl?.trim()
      ? sanitizeExternalUrl(payload.rulesUrl)
      : '';
    if (payload.rulesUrl?.trim() && !cleanRules) {
      throw new Error('Please enter a valid http/https Rules URL.');
    }

    const nowIso = new Date().toISOString();
    const newForm: CompetitionForm = {
      id: makeClientId('form'),
      slug: uniqueSlug,
      folderId: folder.id,
      title: cleanTitle,
      description: (payload.description ?? '').trim().slice(0, 400),
      rulesUrl: cleanRules,
      allowGroup: Boolean(payload.allowGroup),
      isActive: payload.isActive !== false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await upsertFirestoreDoc('forms', newForm.id, { ...newForm });
    return newForm;
  },

  async updateForm(
    id: string,
    payload: Partial<{
      folderId: string;
      title: string;
      description: string;
      rulesUrl: string;
      allowGroup: boolean;
      isActive: boolean;
    }>
  ): Promise<CompetitionForm> {
    const db = await fetchFirestoreDatabase();
    const form = db.forms.find((f) => f.id === id);
    if (!form) throw new Error('Form not found.');

    if (payload.folderId !== undefined) {
      if (!db.folders.some((f) => f.id === payload.folderId)) {
        throw new Error('Target folder not found.');
      }
      form.folderId = payload.folderId;
    }
    if (typeof payload.title === 'string' && payload.title.trim()) {
      form.title = payload.title.trim().slice(0, 140);
    }
    if (typeof payload.description === 'string') {
      form.description = payload.description.trim().slice(0, 400);
    }
    if (payload.rulesUrl !== undefined) {
      const cleanRules = payload.rulesUrl.trim()
        ? sanitizeExternalUrl(payload.rulesUrl)
        : '';
      if (payload.rulesUrl.trim() && !cleanRules) {
        throw new Error('Please enter a valid http/https Rules URL.');
      }
      form.rulesUrl = cleanRules;
    }
    if (typeof payload.allowGroup === 'boolean') {
      form.allowGroup = payload.allowGroup;
    }
    if (typeof payload.isActive === 'boolean') {
      form.isActive = payload.isActive;
    }
    form.updatedAt = new Date().toISOString();
    await upsertFirestoreDoc('forms', form.id, { ...form });
    return form;
  },

  async deleteForm(id: string): Promise<{ deleted: string }> {
    await removeFirestoreDoc('forms', id);
    return { deleted: id };
  },

  async getPublicForm(slug: string) {
    const normalizedSlug = slug.trim().toLowerCase();
    const db = await fetchFirestoreDatabase();
    const form = db.forms.find((f) => f.slug.trim().toLowerCase() === normalizedSlug);
    if (!form) throw new Error('Registration form not found.');
    const folder = db.folders.find((f) => f.id === form.folderId);
    if (!folder) throw new Error('Competition folder no longer exists.');
    return {
      id: form.id,
      slug: form.slug,
      title: form.title,
      description: form.description,
      rulesUrl: form.rulesUrl,
      allowGroup: Boolean(form.allowGroup),
      isActive: form.isActive,
      folderId: folder.id,
      folderName: folder.name,
      categoryPath: getFolderCategoryPath(db.folders, folder.id),
      folderStartDate: folder.startDate,
      folderDeadline: folder.deadline,
    };
  },

  async submitPublicForm(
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
  ) {
    const normalizedSlug = slug.trim().toLowerCase();
    const db = await fetchFirestoreDatabase();
    const form = db.forms.find((f) => f.slug.trim().toLowerCase() === normalizedSlug);
    if (!form) throw new Error('Registration form not found.');
    if (!form.isActive) {
      throw new Error('This registration form is currently closed.');
    }
    const folder = db.folders.find((f) => f.id === form.folderId);
    if (!folder) throw new Error('Target folder not found.');

    const cleanName = payload.name.trim();
    const cleanClass = payload.className.trim();
    const cleanPhone = payload.phone.trim();
    const cleanEmail = payload.email.trim();
    if (!cleanName || !cleanClass || !cleanPhone || !cleanEmail) {
      throw new Error('Name, Class, Phone No, and Gmail are all required.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid Gmail / email address.');
    }
    const check = validatePromisedDeliveryBeforeDeadline(
      payload.promisedDeliveryAt,
      folder.deadline
    );
    if (!check.valid) throw new Error(check.reason ?? 'Invalid delivery time.');

    const cleanCode = payload.studentCode?.trim().toUpperCase() || '';
    if (
      hasDuplicateStudentSubmission(
        db.students,
        folder.id,
        form.id,
        cleanEmail,
        cleanPhone,
        cleanCode
      )
    ) {
      throw new Error(
        'You have already submitted this registration form. Only one submission per student is allowed.'
      );
    }

    const cleanGroupName =
      form.allowGroup && payload.groupName ? payload.groupName.trim().slice(0, 120) : '';
    const cleanMembers = form.allowGroup ? sanitizeGroupMembers(payload.groupMembers) : [];

    const newStudent: StudentEntry = {
      id: makeClientId('stu'),
      folderId: folder.id,
      formId: form.id,
      studentCode: cleanCode || undefined,
      name: cleanName.slice(0, 120),
      className: cleanClass.slice(0, 60),
      phone: cleanPhone.slice(0, 40),
      email: cleanEmail.slice(0, 140),
      additionalNote: (payload.additionalNote ?? '').trim().slice(0, 500),
      promisedDeliveryAt: payload.promisedDeliveryAt.trim(),
      groupName: cleanGroupName || undefined,
      groupMembers: cleanMembers.length > 0 ? cleanMembers : undefined,
      source: 'form',
      submittedAt: new Date().toISOString(),
    };
    await upsertFirestoreDoc('students', newStudent.id, { ...newStudent });
    return {
      success: true,
      submissionId: newStudent.id,
      folderName: folder.name,
      categoryPath: getFolderCategoryPath(db.folders, folder.id),
    };
  },
};
