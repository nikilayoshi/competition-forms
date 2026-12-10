import crypto from 'crypto';
import express from 'express';
import path from 'path';
import {
  deleteRecord,
  deleteRecordsBatch,
  loadDatabase,
  saveRecord,
} from './server/store.ts';
import type { CollectionKey } from './src/lib/firebase.ts';
import {
  canUseIdInviteLink,
  generateUniqueStudentCode,
  getDescendantFolderIds,
  getFolderCategoryPath,
  hasDuplicateStudentSubmission,
  sanitizeCompetitionFormLink,
  sanitizeExternalUrl,
  sanitizeGroupMembers,
  slugifyFormTitle,
  validatePromisedDeliveryBeforeDeadline,
} from './src/utils/competitionLogic.ts';
import type {
  CompetitionForm,
  CompetitionPost,
  FolderNode,
  HomeSlide,
  StudentEntry,
  StudentIdInviteLink,
  StudentProfile,
} from './src/types.ts';

const submittingInviteTokens = new Set<string>();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}

function validateImagePayload(raw: unknown): { valid: boolean; value: string; error?: string } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { valid: true, value: '' };
  }
  const trimmed = raw.trim();
  if (trimmed.length > 900_000) {
    return {
      valid: false,
      value: '',
      error: 'Uploaded WebP image exceeds 900 KB limit. Please pick a smaller image.',
    };
  }
  return { valid: true, value: trimmed };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/state', async (_req, res) => {
    const db = await loadDatabase();
    res.json(db);
  });

  // Folders CRUD (Root folders have startDate and no deadline; sub-folders have startDate + deadline)
  app.post('/api/folders', async (req, res) => {
    const { name, parentId, startDate, deadline, description } = req.body ?? {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName || cleanName.length > 100) {
      res.status(400).json({ error: 'Folder name is required (max 100 chars).' });
      return;
    }

    const db = await loadDatabase();
    const resolvedParentId =
      typeof parentId === 'string' && parentId.trim() ? parentId.trim() : null;
    if (resolvedParentId && !db.folders.some((f) => f.id === resolvedParentId)) {
      res.status(404).json({ error: 'Parent folder not found.' });
      return;
    }

    const cleanStartDate =
      typeof startDate === 'string' && startDate.trim() ? startDate.trim() : null;

    const cleanDeadline =
      resolvedParentId !== null && typeof deadline === 'string' && deadline.trim()
        ? deadline.trim()
        : null;

    if (cleanDeadline && Number.isNaN(Date.parse(cleanDeadline))) {
      res.status(400).json({ error: 'Invalid deadline date and time.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const newFolder: FolderNode = {
      id: makeId('fld'),
      name: cleanName,
      parentId: resolvedParentId,
      startDate: cleanStartDate,
      deadline: cleanDeadline,
      description:
        typeof description === 'string' ? description.trim().slice(0, 300) : '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.folders.push(newFolder);
    await saveRecord('folders', newFolder.id, { ...newFolder }, db);
    res.status(201).json(newFolder);
  });

  app.patch('/api/folders/:id', async (req, res) => {
    const { id } = req.params;
    const { name, startDate, deadline, description } = req.body ?? {};
    const db = await loadDatabase();
    const folder = db.folders.find((f) => f.id === id);
    if (!folder) {
      res.status(404).json({ error: 'Folder not found.' });
      return;
    }

    if (name !== undefined) {
      const cleanName = typeof name === 'string' ? name.trim() : '';
      if (!cleanName || cleanName.length > 100) {
        res.status(400).json({ error: 'Folder name is required (max 100 chars).' });
        return;
      }
      folder.name = cleanName;
    }

    if (startDate !== undefined) {
      folder.startDate =
        typeof startDate === 'string' && startDate.trim() ? startDate.trim() : null;
    }

    if (deadline !== undefined && folder.parentId !== null) {
      const cleanDeadline =
        typeof deadline === 'string' && deadline.trim() ? deadline.trim() : null;
      if (cleanDeadline && Number.isNaN(Date.parse(cleanDeadline))) {
        res.status(400).json({ error: 'Invalid deadline date and time.' });
        return;
      }
      folder.deadline = cleanDeadline;
    }

    if (description !== undefined && typeof description === 'string') {
      folder.description = description.trim().slice(0, 300);
    }

    folder.updatedAt = new Date().toISOString();
    await saveRecord('folders', folder.id, { ...folder }, db);
    res.json(folder);
  });

  app.delete('/api/folders/:id', async (req, res) => {
    const { id } = req.params;
    const db = await loadDatabase();
    if (!db.folders.some((f) => f.id === id)) {
      res.status(404).json({ error: 'Folder not found.' });
      return;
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

    db.folders = db.folders.filter((f) => !subtreeIds.has(f.id));
    db.students = db.students.filter((s) => !subtreeIds.has(s.folderId));
    db.forms = db.forms.filter((fm) => !subtreeIds.has(fm.folderId));

    await deleteRecordsBatch(deletes, db);
    res.json({ deletedFolderIds: Array.from(subtreeIds) });
  });

  // Students CRUD inside folder
  app.post('/api/students', async (req, res) => {
    const {
      folderId,
      studentCode,
      name,
      className,
      phone,
      email,
      additionalNote,
      promisedDeliveryAt,
      groupName,
      groupMembers,
    } = req.body ?? {};

    const db = await loadDatabase();
    const folder = db.folders.find((f) => f.id === folderId);
    if (!folder) {
      res.status(404).json({ error: 'Target folder not found.' });
      return;
    }

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanClass = typeof className === 'string' ? className.trim() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    const cleanNote = typeof additionalNote === 'string' ? additionalNote.trim() : '';
    const cleanPromised =
      typeof promisedDeliveryAt === 'string' ? promisedDeliveryAt.trim() : '';
    const cleanCode =
      typeof studentCode === 'string' ? studentCode.trim().toUpperCase() : '';
    const cleanGroupName =
      typeof groupName === 'string' ? groupName.trim().slice(0, 120) : '';
    const cleanGroupMembers = sanitizeGroupMembers(groupMembers);

    if (!cleanName || !cleanClass || !cleanPhone || !cleanEmail) {
      res.status(400).json({ error: 'Name, Class, Phone No, and Gmail are required.' });
      return;
    }

    if (cleanPromised) {
      const check = validatePromisedDeliveryBeforeDeadline(
        cleanPromised,
        folder.deadline
      );
      if (!check.valid) {
        res.status(400).json({ error: check.reason });
        return;
      }
    }

    const newStudent: StudentEntry = {
      id: makeId('stu'),
      folderId: folder.id,
      formId: null,
      studentCode: cleanCode || undefined,
      name: cleanName.slice(0, 120),
      className: cleanClass.slice(0, 60),
      phone: cleanPhone.slice(0, 40),
      email: cleanEmail.slice(0, 140),
      additionalNote: cleanNote.slice(0, 500),
      promisedDeliveryAt: cleanPromised,
      groupName: cleanGroupName || undefined,
      groupMembers: cleanGroupMembers.length > 0 ? cleanGroupMembers : undefined,
      source: 'manual',
      submittedAt: new Date().toISOString(),
    };

    db.students.unshift(newStudent);
    await saveRecord('students', newStudent.id, { ...newStudent }, db);
    res.status(201).json(newStudent);
  });

  app.patch('/api/students/:id', async (req, res) => {
    const { id } = req.params;
    const db = await loadDatabase();
    const student = db.students.find((s) => s.id === id);
    if (!student) {
      res.status(404).json({ error: 'Student entry not found.' });
      return;
    }
    const folder = db.folders.find((f) => f.id === student.folderId);
    const {
      studentCode,
      name,
      className,
      phone,
      email,
      additionalNote,
      promisedDeliveryAt,
      groupName,
      groupMembers,
    } = req.body ?? {};

    if (typeof studentCode === 'string') {
      student.studentCode = studentCode.trim().toUpperCase() || undefined;
    }
    if (typeof name === 'string' && name.trim()) student.name = name.trim().slice(0, 120);
    if (typeof className === 'string' && className.trim()) {
      student.className = className.trim().slice(0, 60);
    }
    if (typeof phone === 'string' && phone.trim()) student.phone = phone.trim().slice(0, 40);
    if (typeof email === 'string' && email.trim()) student.email = email.trim().slice(0, 140);
    if (typeof additionalNote === 'string') {
      student.additionalNote = additionalNote.trim().slice(0, 500);
    }
    if (typeof groupName === 'string') {
      student.groupName = groupName.trim().slice(0, 120) || undefined;
    }
    if (groupMembers !== undefined) {
      const cleaned = sanitizeGroupMembers(groupMembers);
      student.groupMembers = cleaned.length > 0 ? cleaned : undefined;
    }
    if (typeof promisedDeliveryAt === 'string') {
      const trimmed = promisedDeliveryAt.trim();
      if (trimmed) {
        const check = validatePromisedDeliveryBeforeDeadline(
          trimmed,
          folder?.deadline ?? null
        );
        if (!check.valid) {
          res.status(400).json({ error: check.reason });
          return;
        }
      }
      student.promisedDeliveryAt = trimmed;
    }

    await saveRecord('students', student.id, { ...student }, db);
    res.json(student);
  });

  app.delete('/api/students/:id', async (req, res) => {
    const { id } = req.params;
    const db = await loadDatabase();
    const before = db.students.length;
    db.students = db.students.filter((s) => s.id !== id);
    if (db.students.length === before) {
      res.status(404).json({ error: 'Student entry not found.' });
      return;
    }
    await deleteRecord('students', id, db);
    res.json({ deleted: id });
  });

  // Student ID Profiles ("Create ID" with NCSCIENC... + QR)
  app.post('/api/student-profiles', async (req, res) => {
    const { name, className, examYear, phone, email } = req.body ?? {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanClass = typeof className === 'string' ? className.trim() : '';
    const cleanYear = typeof examYear === 'string' ? examYear.trim() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim() : '';

    if (!cleanName || !cleanClass || !cleanYear || !cleanPhone || !cleanEmail) {
      res
        .status(400)
        .json({ error: 'Name, Class, Exam Year, Phone No, and Gmail are required.' });
      return;
    }

    const db = await loadDatabase();
    const existingCodes = db.studentProfiles.map((p) => p.studentCode);
    const studentCode = generateUniqueStudentCode(cleanYear, existingCodes);

    const newProfile: StudentProfile = {
      id: makeId('prof'),
      studentCode,
      name: cleanName.slice(0, 120),
      className: cleanClass.slice(0, 60),
      examYear: cleanYear.slice(0, 20),
      phone: cleanPhone.slice(0, 40),
      email: cleanEmail.slice(0, 140),
      source: 'coordinator',
      createdAt: new Date().toISOString(),
    };

    db.studentProfiles.unshift(newProfile);
    await saveRecord('studentProfiles', newProfile.id, { ...newProfile }, db);
    res.status(201).json(newProfile);
  });

  app.patch('/api/student-profiles/:id', async (req, res) => {
    const { id } = req.params;
    const { name, className, examYear, phone, email } = req.body ?? {};
    const db = await loadDatabase();
    const profile = db.studentProfiles.find((p) => p.id === id);
    if (!profile) {
      res.status(404).json({ error: 'Student ID profile not found.' });
      return;
    }

    if (typeof name === 'string' && name.trim()) {
      profile.name = name.trim().slice(0, 120);
    }
    if (typeof className === 'string' && className.trim()) {
      profile.className = className.trim().slice(0, 60);
    }
    if (typeof examYear === 'string' && examYear.trim()) {
      profile.examYear = examYear.trim().slice(0, 20);
    }
    if (typeof phone === 'string' && phone.trim()) {
      profile.phone = phone.trim().slice(0, 40);
    }
    if (typeof email === 'string') {
      const cleanEmail = email.trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid Gmail / email address.' });
        return;
      }
      profile.email = cleanEmail.slice(0, 140);
    }

    await saveRecord('studentProfiles', profile.id, { ...profile }, db);
    res.json(profile);
  });

  app.delete('/api/student-profiles/:id', async (req, res) => {
    const { id } = req.params;
    const db = await loadDatabase();
    const before = db.studentProfiles.length;
    db.studentProfiles = db.studentProfiles.filter((p) => p.id !== id);
    if (db.studentProfiles.length === before) {
      res.status(404).json({ error: 'Student ID profile not found.' });
      return;
    }
    await deleteRecord('studentProfiles', id, db);
    res.json({ deleted: id });
  });

  // One-Time Student ID Registration Links (Create ID -> Shareable Link)
  app.post('/api/id-invites', async (req, res) => {
    const { label, createdBy } = req.body ?? {};
    const db = await loadDatabase();
    const token = crypto.randomBytes(6).toString('hex');
    const invite: StudentIdInviteLink = {
      id: makeId('inv'),
      token,
      label: typeof label === 'string' ? label.trim().slice(0, 100) : '',
      status: 'active',
      createdBy:
        typeof createdBy === 'string' && createdBy.trim()
          ? createdBy.trim().slice(0, 80)
          : 'Coordinator',
      createdAt: new Date().toISOString(),
      usedAt: null,
      studentProfileId: null,
      studentCode: null,
      submittedName: null,
    };

    db.idInviteLinks.unshift(invite);
    await saveRecord('idInviteLinks', invite.id, { ...invite }, db);
    res.status(201).json(invite);
  });

  app.delete('/api/id-invites/:id', async (req, res) => {
    const { id } = req.params;
    const db = await loadDatabase();
    const before = db.idInviteLinks.length;
    db.idInviteLinks = db.idInviteLinks.filter((inv) => inv.id !== id);
    if (db.idInviteLinks.length === before) {
      res.status(404).json({ error: 'Invite link not found.' });
      return;
    }
    await deleteRecord('idInviteLinks', id, db);
    res.json({ deleted: id });
  });

  app.get('/api/public/id-invites/:token', async (req, res) => {
    const token = (req.params.token || '').trim().toLowerCase();
    const db = await loadDatabase();
    const invite = db.idInviteLinks.find(
      (inv) => inv.token.trim().toLowerCase() === token
    );
    if (!invite) {
      res.status(404).json({ error: 'Student ID registration link not found.' });
      return;
    }
    if (!canUseIdInviteLink(invite)) {
      res.json({
        status: 'used',
        usedAt: invite.usedAt,
      });
      return;
    }
    res.json({
      status: 'active',
      token: invite.token,
      label: invite.label,
      createdAt: invite.createdAt,
    });
  });

  app.post('/api/public/id-invites/:token/submit', async (req, res) => {
    const token = (req.params.token || '').trim().toLowerCase();
    if (!token) {
      res.status(400).json({ error: 'Invalid registration token.' });
      return;
    }
    if (submittingInviteTokens.has(token)) {
      res.status(409).json({ error: 'Registration is already being processed.' });
      return;
    }

    submittingInviteTokens.add(token);
    try {
      const db = await loadDatabase();
      const invite = db.idInviteLinks.find(
        (inv) => inv.token.trim().toLowerCase() === token
      );
      if (!invite) {
        res.status(404).json({ error: 'Student ID registration link not found.' });
        return;
      }
      if (!canUseIdInviteLink(invite)) {
        res.status(410).json({
          error:
            'This one-time registration link has already been submitted and cannot be used again.',
        });
        return;
      }

      const { name, className, examYear, phone, email } = req.body ?? {};
      const cleanName = typeof name === 'string' ? name.trim() : '';
      const cleanClass = typeof className === 'string' ? className.trim() : '';
      const cleanYear = typeof examYear === 'string' ? examYear.trim() : '';
      const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
      const cleanEmail = typeof email === 'string' ? email.trim() : '';

      if (!cleanName || !cleanClass || !cleanYear || !cleanPhone || !cleanEmail) {
        res
          .status(400)
          .json({ error: 'Name, Class, Exam Year, Phone No, and Gmail are required.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid Gmail / email address.' });
        return;
      }

      const existingCodes = db.studentProfiles.map((p) => p.studentCode);
      const studentCode = generateUniqueStudentCode(cleanYear, existingCodes);
      const nowIso = new Date().toISOString();

      const newProfile: StudentProfile = {
        id: makeId('prof'),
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
      invite.studentProfileId = newProfile.id;
      invite.studentCode = newProfile.studentCode;
      invite.submittedName = newProfile.name;

      db.studentProfiles.unshift(newProfile);
      await saveRecord('studentProfiles', newProfile.id, { ...newProfile }, db);
      await saveRecord('idInviteLinks', invite.id, { ...invite }, db);

      res.status(201).json({
        profile: newProfile,
        invite,
      });
    } finally {
      submittingInviteTokens.delete(token);
    }
  });

  app.get('/api/public/student-lookup/:code', async (req, res) => {
    const code = (req.params.code || '').trim().toUpperCase();
    const db = await loadDatabase();
    const profile = db.studentProfiles.find(
      (p) => p.studentCode.trim().toUpperCase() === code
    );
    if (!profile) {
      res.status(404).json({ error: 'Student ID not found.' });
      return;
    }
    res.json(profile);
  });

  // New Competitions Posts ("Available Competitions" for Students)
  app.post('/api/competition-posts', async (req, res) => {
    const {
      title,
      category,
      description,
      imageUrl,
      rulesUrl,
      registrationFormUrl,
      startDate,
      deadline,
      isActive,
    } = req.body ?? {};
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanCategory = typeof category === 'string' ? category.trim() : '';
    const cleanDesc = typeof description === 'string' ? description.trim() : '';

    if (!cleanTitle || !cleanCategory) {
      res.status(400).json({ error: 'Competition title and category are required.' });
      return;
    }

    const cleanRulesUrl =
      typeof rulesUrl === 'string' && rulesUrl.trim()
        ? sanitizeExternalUrl(rulesUrl)
        : '';
    if (typeof rulesUrl === 'string' && rulesUrl.trim() && !cleanRulesUrl) {
      res.status(400).json({ error: 'Please enter a valid http/https Rules URL.' });
      return;
    }

    const cleanFormUrl =
      typeof registrationFormUrl === 'string' && registrationFormUrl.trim()
        ? sanitizeCompetitionFormLink(registrationFormUrl)
        : '';
    if (
      typeof registrationFormUrl === 'string' &&
      registrationFormUrl.trim() &&
      !cleanFormUrl
    ) {
      res.status(400).json({ error: 'Please enter a valid Competition Form link.' });
      return;
    }

    const imgCheck = validateImagePayload(imageUrl);
    if (!imgCheck.valid) {
      res.status(400).json({ error: imgCheck.error });
      return;
    }

    const nowIso = new Date().toISOString();
    const post: CompetitionPost = {
      id: makeId('post'),
      title: cleanTitle.slice(0, 140),
      category: cleanCategory.slice(0, 80),
      description: cleanDesc.slice(0, 1000),
      imageUrl: imgCheck.value,
      rulesUrl: cleanRulesUrl,
      registrationFormUrl: cleanFormUrl,
      startDate:
        typeof startDate === 'string' && startDate.trim() ? startDate.trim() : null,
      deadline:
        typeof deadline === 'string' && deadline.trim() ? deadline.trim() : null,
      isActive: isActive !== false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const db = await loadDatabase();
    db.competitionPosts.unshift(post);
    await saveRecord('competitionPosts', post.id, { ...post }, db);
    res.status(201).json(post);
  });

  app.patch('/api/competition-posts/:id', async (req, res) => {
    const { id } = req.params;
    const {
      title,
      category,
      description,
      imageUrl,
      rulesUrl,
      registrationFormUrl,
      startDate,
      deadline,
      isActive,
    } = req.body ?? {};
    const db = await loadDatabase();
    const post = db.competitionPosts.find((p) => p.id === id);
    if (!post) {
      res.status(404).json({ error: 'Competition post not found.' });
      return;
    }

    if (typeof title === 'string' && title.trim()) {
      post.title = title.trim().slice(0, 140);
    }
    if (typeof category === 'string' && category.trim()) {
      post.category = category.trim().slice(0, 80);
    }
    if (typeof description === 'string') {
      post.description = description.trim().slice(0, 1000);
    }
    if (imageUrl !== undefined) {
      const imgCheck = validateImagePayload(imageUrl);
      if (!imgCheck.valid) {
        res.status(400).json({ error: imgCheck.error });
        return;
      }
      post.imageUrl = imgCheck.value;
    }
    if (rulesUrl !== undefined) {
      const cleanRules =
        typeof rulesUrl === 'string' && rulesUrl.trim()
          ? sanitizeExternalUrl(rulesUrl)
          : '';
      if (typeof rulesUrl === 'string' && rulesUrl.trim() && !cleanRules) {
        res.status(400).json({ error: 'Please enter a valid http/https Rules URL.' });
        return;
      }
      post.rulesUrl = cleanRules;
    }
    if (registrationFormUrl !== undefined) {
      const cleanForm =
        typeof registrationFormUrl === 'string' && registrationFormUrl.trim()
          ? sanitizeCompetitionFormLink(registrationFormUrl)
          : '';
      if (
        typeof registrationFormUrl === 'string' &&
        registrationFormUrl.trim() &&
        !cleanForm
      ) {
        res.status(400).json({ error: 'Please enter a valid Competition Form link.' });
        return;
      }
      post.registrationFormUrl = cleanForm;
    }
    if (startDate !== undefined) {
      post.startDate =
        typeof startDate === 'string' && startDate.trim() ? startDate.trim() : null;
    }
    if (deadline !== undefined) {
      post.deadline =
        typeof deadline === 'string' && deadline.trim() ? deadline.trim() : null;
    }
    if (typeof isActive === 'boolean') {
      post.isActive = isActive;
    }

    post.updatedAt = new Date().toISOString();
    await saveRecord('competitionPosts', post.id, { ...post }, db);
    res.json(post);
  });

  app.delete('/api/competition-posts/:id', async (req, res) => {
    const { id } = req.params;
    const db = await loadDatabase();
    const before = db.competitionPosts.length;
    db.competitionPosts = db.competitionPosts.filter((p) => p.id !== id);
    if (db.competitionPosts.length === before) {
      res.status(404).json({ error: 'Competition post not found.' });
      return;
    }
    await deleteRecord('competitionPosts', id, db);
    res.json({ deleted: id });
  });

  // Home Slideshow Management (WebP / URL slides persisted in Firestore)
  app.post('/api/home-slides', async (req, res) => {
    const { title, subtitle, imageUrl, order, isActive } = req.body ?? {};
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanSubtitle = typeof subtitle === 'string' ? subtitle.trim() : '';
    const imgCheck = validateImagePayload(imageUrl);
    if (!imgCheck.valid || !imgCheck.value) {
      res.status(400).json({ error: imgCheck.error || 'Slide image (WebP or URL) is required.' });
      return;
    }
    if (!cleanTitle) {
      res.status(400).json({ error: 'Slide title is required.' });
      return;
    }

    const db = await loadDatabase();
    const nowIso = new Date().toISOString();
    const numericOrder =
      typeof order === 'number' && Number.isFinite(order)
        ? Math.round(order)
        : db.homeSlides.length + 1;

    const slide: HomeSlide = {
      id: makeId('slide'),
      title: cleanTitle.slice(0, 120),
      subtitle: cleanSubtitle.slice(0, 220),
      imageUrl: imgCheck.value,
      order: numericOrder,
      isActive: isActive !== false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.homeSlides.push(slide);
    await saveRecord('homeSlides', slide.id, { ...slide }, db);
    res.status(201).json(slide);
  });

  app.patch('/api/home-slides/:id', async (req, res) => {
    const { id } = req.params;
    const { title, subtitle, imageUrl, order, isActive } = req.body ?? {};
    const db = await loadDatabase();
    const slide = db.homeSlides.find((s) => s.id === id);
    if (!slide) {
      res.status(404).json({ error: 'Home slide not found.' });
      return;
    }

    if (typeof title === 'string' && title.trim()) {
      slide.title = title.trim().slice(0, 120);
    }
    if (typeof subtitle === 'string') {
      slide.subtitle = subtitle.trim().slice(0, 220);
    }
    if (imageUrl !== undefined) {
      const imgCheck = validateImagePayload(imageUrl);
      if (!imgCheck.valid || !imgCheck.value) {
        res.status(400).json({ error: imgCheck.error || 'Slide image is invalid.' });
        return;
      }
      slide.imageUrl = imgCheck.value;
    }
    if (typeof order === 'number' && Number.isFinite(order)) {
      slide.order = Math.round(order);
    }
    if (typeof isActive === 'boolean') {
      slide.isActive = isActive;
    }

    slide.updatedAt = new Date().toISOString();
    await saveRecord('homeSlides', slide.id, { ...slide }, db);
    res.json(slide);
  });

  app.delete('/api/home-slides/:id', async (req, res) => {
    const { id } = req.params;
    const db = await loadDatabase();
    const before = db.homeSlides.length;
    db.homeSlides = db.homeSlides.filter((s) => s.id !== id);
    if (db.homeSlides.length === before) {
      res.status(404).json({ error: 'Home slide not found.' });
      return;
    }
    await deleteRecord('homeSlides', id, db);
    res.json({ deleted: id });
  });

  // Forms CRUD
  app.post('/api/forms', async (req, res) => {
    const { folderId, title, description, rulesUrl, allowGroup, isActive } =
      req.body ?? {};
    const db = await loadDatabase();
    const folder = db.folders.find((f) => f.id === folderId);
    if (!folder) {
      res.status(404).json({ error: 'Selected folder not found.' });
      return;
    }

    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (!cleanTitle || cleanTitle.length > 140) {
      res.status(400).json({ error: 'Form title is required (max 140 chars).' });
      return;
    }

    const baseSlug = slugifyFormTitle(cleanTitle);
    let uniqueSlug = baseSlug;
    let suffix = 2;
    while (db.forms.some((f) => f.slug === uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const cleanRulesUrl =
      typeof rulesUrl === 'string' && rulesUrl.trim()
        ? sanitizeExternalUrl(rulesUrl)
        : '';
    if (typeof rulesUrl === 'string' && rulesUrl.trim() && !cleanRulesUrl) {
      res.status(400).json({ error: 'Please enter a valid http/https Rules URL.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const newForm: CompetitionForm = {
      id: makeId('form'),
      slug: uniqueSlug,
      folderId: folder.id,
      title: cleanTitle,
      description:
        typeof description === 'string' ? description.trim().slice(0, 400) : '',
      rulesUrl: cleanRulesUrl,
      allowGroup: Boolean(allowGroup),
      isActive: isActive !== false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.forms.unshift(newForm);
    await saveRecord('forms', newForm.id, { ...newForm }, db);
    res.status(201).json(newForm);
  });

  app.patch('/api/forms/:id', async (req, res) => {
    const { id } = req.params;
    const { folderId, title, description, rulesUrl, allowGroup, isActive } =
      req.body ?? {};
    const db = await loadDatabase();
    const form = db.forms.find((f) => f.id === id);
    if (!form) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    if (folderId !== undefined) {
      if (!db.folders.some((f) => f.id === folderId)) {
        res.status(404).json({ error: 'Target folder not found.' });
        return;
      }
      form.folderId = folderId;
    }
    if (typeof title === 'string' && title.trim()) {
      form.title = title.trim().slice(0, 140);
    }
    if (typeof description === 'string') {
      form.description = description.trim().slice(0, 400);
    }
    if (rulesUrl !== undefined) {
      const cleanRulesUrl =
        typeof rulesUrl === 'string' && rulesUrl.trim()
          ? sanitizeExternalUrl(rulesUrl)
          : '';
      if (typeof rulesUrl === 'string' && rulesUrl.trim() && !cleanRulesUrl) {
        res.status(400).json({ error: 'Please enter a valid http/https Rules URL.' });
        return;
      }
      form.rulesUrl = cleanRulesUrl;
    }
    if (typeof allowGroup === 'boolean') {
      form.allowGroup = allowGroup;
    }
    if (typeof isActive === 'boolean') {
      form.isActive = isActive;
    }

    form.updatedAt = new Date().toISOString();
    await saveRecord('forms', form.id, { ...form }, db);
    res.json(form);
  });

  app.delete('/api/forms/:id', async (req, res) => {
    const { id } = req.params;
    const db = await loadDatabase();
    const before = db.forms.length;
    db.forms = db.forms.filter((f) => f.id !== id);
    if (db.forms.length === before) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }
    await deleteRecord('forms', id, db);
    res.json({ deleted: id });
  });

  // Public Student Form Endpoints
  app.get('/api/public/forms/:slug', async (req, res) => {
    const slug = (req.params.slug || '').trim().toLowerCase();
    const db = await loadDatabase();
    const form = db.forms.find((f) => f.slug.trim().toLowerCase() === slug);
    if (!form) {
      res.status(404).json({ error: 'Registration form not found.' });
      return;
    }
    const folder = db.folders.find((f) => f.id === form.folderId);
    if (!folder) {
      res.status(404).json({ error: 'Competition folder no longer exists.' });
      return;
    }

    res.json({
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
    });
  });

  app.post('/api/public/forms/:slug/submit', async (req, res) => {
    const slug = (req.params.slug || '').trim().toLowerCase();
    const {
      studentCode,
      name,
      className,
      phone,
      email,
      additionalNote,
      promisedDeliveryAt,
      groupName,
      groupMembers,
    } = req.body ?? {};

    const db = await loadDatabase();
    const form = db.forms.find((f) => f.slug.trim().toLowerCase() === slug);
    if (!form) {
      res.status(404).json({ error: 'Registration form not found.' });
      return;
    }
    if (!form.isActive) {
      res.status(403).json({ error: 'This registration form is currently closed.' });
      return;
    }

    const folder = db.folders.find((f) => f.id === form.folderId);
    if (!folder) {
      res.status(404).json({ error: 'Target folder not found.' });
      return;
    }

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanClass = typeof className === 'string' ? className.trim() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    const cleanNote = typeof additionalNote === 'string' ? additionalNote.trim() : '';
    const cleanPromised =
      typeof promisedDeliveryAt === 'string' ? promisedDeliveryAt.trim() : '';
    const cleanCode =
      typeof studentCode === 'string' ? studentCode.trim().toUpperCase() : '';
    const cleanGroupName =
      form.allowGroup && typeof groupName === 'string'
        ? groupName.trim().slice(0, 120)
        : '';
    const cleanGroupMembers = form.allowGroup
      ? sanitizeGroupMembers(groupMembers)
      : [];

    if (!cleanName || !cleanClass || !cleanPhone || !cleanEmail) {
      res
        .status(400)
        .json({ error: 'Name, Class, Phone No, and Gmail are all required.' });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid Gmail / email address.' });
      return;
    }

    const deadlineCheck = validatePromisedDeliveryBeforeDeadline(
      cleanPromised,
      folder.deadline
    );
    if (!deadlineCheck.valid) {
      res.status(400).json({ error: deadlineCheck.reason });
      return;
    }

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
      res.status(409).json({
        error:
          'You have already submitted this registration form. Only one submission per student is allowed.',
      });
      return;
    }

    const newStudent: StudentEntry = {
      id: makeId('stu'),
      folderId: folder.id,
      formId: form.id,
      studentCode: cleanCode || undefined,
      name: cleanName.slice(0, 120),
      className: cleanClass.slice(0, 60),
      phone: cleanPhone.slice(0, 40),
      email: cleanEmail.slice(0, 140),
      additionalNote: cleanNote.slice(0, 500),
      promisedDeliveryAt: cleanPromised,
      groupName: cleanGroupName || undefined,
      groupMembers: cleanGroupMembers.length > 0 ? cleanGroupMembers : undefined,
      source: 'form',
      submittedAt: new Date().toISOString(),
    };

    db.students.unshift(newStudent);
    await saveRecord('students', newStudent.id, { ...newStudent }, db);
    res.status(201).json({
      success: true,
      submissionId: newStudent.id,
      folderName: folder.name,
      categoryPath: getFolderCategoryPath(db.folders, folder.id),
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
