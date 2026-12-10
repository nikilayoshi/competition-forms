import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoordinatorWhatsAppMessage,
  buildCoordinatorWhatsAppUrl,
  buildStudentDatabaseRecords,
  canUseIdInviteLink,
  classifyReminderTier,
  COORDINATOR_CONTACTS,
  countStudentsRecursive,
  DEFAULT_BRAND_LOGO_URL,
  DEFAULT_HOME_SLIDES,
  exportStudentDatabaseCsv,
  extractInternalFormSlug,
  generateUniqueStudentCode,
  getDescendantFolderIds,
  getFolderBreadcrumbs,
  getFolderReminders,
  getIdInviteShareUrl,
  getOrderedActiveHomeSlides,
  getStudentRegisteredCompetitions,
  getUpcomingStudentDeliveryAlerts,
  hasDuplicateStudentSubmission,
  HOME_SLIDE_INTERVAL_MS,
  NALANDA_SOCIETY_INFO,
  NCSS_INFORMATION,
  resolveActiveBrandSetting,
  sanitizeCompetitionFormLink,
  sanitizeExternalUrl,
  sanitizeGroupMembers,
  validateAdminAccessId,
  validatePromisedDeliveryBeforeDeadline,
} from './competitionLogic.ts';
import { buildIdCardLayoutSpec } from './idCardCanvas.ts';
import { parsePath } from '../hooks/useRouter.ts';
import type {
  CompetitionForm,
  CompetitionPost,
  FolderNode,
  HomeSlide,
  StudentEntry,
  StudentIdInviteLink,
  StudentProfile,
} from '../types.ts';

const NOW = Date.parse('2026-12-10T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

const sampleFolders: FolderNode[] = [
  {
    id: 'f-root',
    name: 'All-Island ICT Olympiad',
    parentId: null,
    startDate: '2026-12-01',
    deadline: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'f-junior',
    name: 'Junior Division',
    parentId: 'f-root',
    startDate: '2026-12-02',
    deadline: new Date(NOW + 7 * DAY).toISOString(),
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'f-web',
    name: 'Web Design Sub-Folder',
    parentId: 'f-junior',
    startDate: '2026-12-04',
    deadline: new Date(NOW + 3 * DAY).toISOString(),
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'f-deep',
    name: 'Round 2 Finals',
    parentId: 'f-web',
    startDate: '2026-12-05',
    deadline: new Date(NOW + 1 * DAY).toISOString(),
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

const sampleStudents: StudentEntry[] = [
  {
    id: 's-1',
    folderId: 'f-deep',
    formId: 'form-1',
    studentCode: 'NCSCIENC2008',
    name: 'Kavindu Perera',
    className: 'Grade 9-B',
    phone: '077 123 4567',
    email: 'kavindu@gmail.com',
    additionalNote: 'Submitting React prototype',
    promisedDeliveryAt: new Date(NOW + 12 * 60 * 60 * 1000).toISOString(),
    source: 'form',
    submittedAt: '2026-12-09T09:00:00Z',
  },
  {
    id: 's-2',
    folderId: 'f-web',
    formId: 'form-2',
    name: 'Nethmi Silva',
    className: 'Grade 10-A',
    phone: '0719876543',
    email: 'nethmi@gmail.com',
    additionalNote: 'UI slides ready',
    promisedDeliveryAt: new Date(NOW + 2 * DAY).toISOString(),
    source: 'manual',
    submittedAt: '2026-12-09T09:00:00Z',
  },
];

test('validateAdminAccessId accepts only Nikila2008326@ and Kalanagimhan2008@', () => {
  assert.equal(validateAdminAccessId('Nikila2008326@').valid, true);
  assert.equal(validateAdminAccessId('Kalanagimhan2008@').valid, true);
  assert.equal(validateAdminAccessId('nikila2008326@').valid, false);
  assert.equal(validateAdminAccessId('random123').valid, false);
});

test('generateUniqueStudentCode creates NCSCIENC prefixed unique codes', () => {
  const first = generateUniqueStudentCode('2008', []);
  assert.equal(first, 'NCSCIENC2008');
  const second = generateUniqueStudentCode('2008', ['NCSCIENC2008']);
  assert.equal(second, 'NCSCIENC2008-2');
  const third = generateUniqueStudentCode('2008', ['NCSCIENC2008', 'NCSCIENC2008-2']);
  assert.equal(third, 'NCSCIENC2008-3');
});

test('getStudentRegisteredCompetitions links entries by studentCode, email, or phone and attaches rules', () => {
  const profile: StudentProfile = {
    id: 'p-1',
    studentCode: 'NCSCIENC2008',
    name: 'Kavindu Perera',
    className: 'Grade 9-B',
    examYear: '2008',
    phone: '077 123 4567',
    email: 'kavindu@gmail.com',
    createdAt: '2026-12-01T00:00:00Z',
  };
  const forms: CompetitionForm[] = [
    {
      id: 'form-1',
      slug: 'round-2',
      folderId: 'f-deep',
      title: 'Round 2 Form',
      description: '',
      rulesUrl: 'https://school.lk/rules',
      isActive: true,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];
  const matched = getStudentRegisteredCompetitions(
    profile,
    sampleFolders,
    sampleStudents,
    forms,
    NOW
  );
  assert.equal(matched.length, 1);
  assert.equal(matched[0].folder.id, 'f-deep');
  assert.equal(matched[0].rulesUrl, 'https://school.lk/rules');
  assert.equal(matched[0].tier, '1d');
});

test('buildCoordinatorWhatsAppUrl encodes post title, category, and student details', () => {
  const post: CompetitionPost = {
    id: 'post-1',
    title: 'National Robotics Challenge',
    category: 'Autonomous Robotics',
    description: 'Build an autonomous line follower.',
    imageUrl: '',
    rulesUrl: 'https://robotics.lk/rules',
    startDate: '2026-12-12',
    deadline: '2026-12-20T17:00',
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
  const profile: StudentProfile = {
    id: 'p-1',
    studentCode: 'NCSCIENC2008',
    name: 'Kavindu Perera',
    className: 'Grade 9-B',
    examYear: '2008',
    phone: '077 123 4567',
    email: 'kavindu@gmail.com',
    createdAt: '2026-12-01T00:00:00Z',
  };
  const msg = buildCoordinatorWhatsAppMessage(post, profile);
  assert.ok(msg.includes('National Robotics Challenge'));
  assert.ok(msg.includes('Autonomous Robotics'));
  assert.ok(msg.includes('Kavindu Perera'));
  assert.ok(msg.includes('Grade 9-B'));
  assert.ok(msg.includes('NCSCIENC2008'));

  const url1 = buildCoordinatorWhatsAppUrl(COORDINATOR_CONTACTS[0], post, profile);
  const url2 = buildCoordinatorWhatsAppUrl(COORDINATOR_CONTACTS[1], post, profile);
  assert.ok(url1.startsWith('https://wa.me/94762266917?text='));
  assert.ok(url2.startsWith('https://wa.me/94716213967?text='));
});

test('getFolderBreadcrumbs returns root-to-leaf path for deeply nested folders', () => {
  const trail = getFolderBreadcrumbs(sampleFolders, 'f-deep');
  assert.deepEqual(
    trail.map((f) => f.id),
    ['f-root', 'f-junior', 'f-web', 'f-deep']
  );
});

test('getDescendantFolderIds and countStudentsRecursive aggregate across unlimited nesting', () => {
  const ids = getDescendantFolderIds(sampleFolders, 'f-root');
  assert.equal(ids.length, 4);
  assert.equal(countStudentsRecursive(sampleFolders, sampleStudents, 'f-root'), 2);
  assert.equal(countStudentsRecursive(sampleFolders, sampleStudents, 'f-deep'), 1);
});

test('classifyReminderTier maps 10, 7, 3, 1 day windows and overdue accurately', () => {
  assert.equal(classifyReminderTier(-1000), 'overdue');
  assert.equal(classifyReminderTier(12 * 60 * 60 * 1000), '1d');
  assert.equal(classifyReminderTier(1 * DAY), '1d');
  assert.equal(classifyReminderTier(3 * DAY), '3d');
  assert.equal(classifyReminderTier(7 * DAY), '7d');
  assert.equal(classifyReminderTier(10 * DAY), '10d');
  assert.equal(classifyReminderTier(15 * DAY), 'upcoming');
});

test('getFolderReminders sorts by closest deadline with category path', () => {
  const reminders = getFolderReminders(sampleFolders, sampleStudents, NOW);
  assert.equal(reminders.length, 3);
  assert.equal(reminders[0].folder.id, 'f-deep');
  assert.equal(reminders[0].tier, '1d');
  assert.equal(
    reminders[0].categoryPath,
    'All-Island ICT Olympiad / Junior Division / Web Design Sub-Folder / Round 2 Finals'
  );
});

test('getUpcomingStudentDeliveryAlerts flags students approaching promised delivery', () => {
  const alerts = getUpcomingStudentDeliveryAlerts(sampleFolders, sampleStudents, NOW, 10);
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].student.name, 'Kavindu Perera');
});

test('validatePromisedDeliveryBeforeDeadline enforces promised time strictly before folder deadline', () => {
  const folderDeadline = new Date(NOW + 5 * DAY).toISOString();
  const validPick = new Date(NOW + 3 * DAY).toISOString();
  const equalPick = folderDeadline;
  const afterPick = new Date(NOW + 6 * DAY).toISOString();
  const pastPick = new Date(NOW - 1 * DAY).toISOString();

  assert.equal(
    validatePromisedDeliveryBeforeDeadline(validPick, folderDeadline, NOW).valid,
    true
  );
  assert.equal(
    validatePromisedDeliveryBeforeDeadline(equalPick, folderDeadline, NOW).valid,
    false
  );
  assert.equal(
    validatePromisedDeliveryBeforeDeadline(afterPick, folderDeadline, NOW).valid,
    false
  );
  assert.equal(
    validatePromisedDeliveryBeforeDeadline(pastPick, folderDeadline, NOW).valid,
    false
  );
});

test('hasDuplicateStudentSubmission blocks repeat submissions by email, phone, or studentCode', () => {
  assert.equal(
    hasDuplicateStudentSubmission(
      sampleStudents,
      'f-deep',
      'form-1',
      'KAVINDU@gmail.com',
      '0700000000'
    ),
    true
  );
  assert.equal(
    hasDuplicateStudentSubmission(
      sampleStudents,
      'f-deep',
      'form-1',
      'other@gmail.com',
      '0700000000',
      'ncscienc2008'
    ),
    true
  );
  assert.equal(
    hasDuplicateStudentSubmission(
      sampleStudents,
      'f-deep',
      'form-1',
      'sithum@gmail.com',
      '0765554444'
    ),
    false
  );
});

test('sanitizeExternalUrl blocks javascript: URLs and normalizes domains', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('rules.school.lk/ict'), 'https://rules.school.lk/ict');
});

test('canUseIdInviteLink permits active invite links and permanently blocks used links', () => {
  const activeInvite: StudentIdInviteLink = {
    id: 'inv-1',
    token: 'abc123',
    label: '2026 O/L Batch',
    status: 'active',
    createdBy: 'Nikila Yoshitha',
    createdAt: '2026-12-09T10:00:00Z',
    usedAt: null,
    studentProfileId: null,
    studentCode: null,
    submittedName: null,
  };
  const usedInvite: StudentIdInviteLink = {
    ...activeInvite,
    status: 'used',
    usedAt: '2026-12-09T10:05:00Z',
    studentProfileId: 'prof-1',
    studentCode: 'NCSCIENC2008',
    submittedName: 'Kavindu Perera',
  };

  assert.equal(canUseIdInviteLink(activeInvite), true);
  assert.equal(canUseIdInviteLink(usedInvite), false);
  assert.equal(canUseIdInviteLink(undefined), false);
  assert.equal(
    getIdInviteShareUrl('https://example.com/', activeInvite),
    'https://example.com/register-id/abc123'
  );
});

test('buildStudentDatabaseRecords joins profiles with competition entries and exports CSV', () => {
  const profiles: StudentProfile[] = [
    {
      id: 'p-1',
      studentCode: 'NCSCIENC2008',
      name: 'Kavindu Perera',
      className: 'Grade 9-B',
      examYear: '2008',
      phone: '077 123 4567',
      email: 'kavindu@gmail.com',
      source: 'invite-link',
      createdAt: '2026-12-09T10:05:00Z',
    },
  ];
  const records = buildStudentDatabaseRecords(profiles, sampleStudents, sampleFolders);
  assert.equal(records.length, 1);
  assert.equal(records[0].entries.length, 1);
  assert.equal(records[0].entries[0].folderName, 'Round 2 Finals');

  const csv = exportStudentDatabaseCsv(records);
  assert.ok(csv.includes('"NCSCIENC2008"'));
  assert.ok(csv.includes('"Kavindu Perera"'));
  assert.ok(csv.includes('"Self-Registered Link"'));
});

test('sanitizeGroupMembers normalizes register numbers and matches group teammates in portal & database', () => {
  const cleaned = sanitizeGroupMembers([
    { studentCode: ' ncscienc2027 ', name: ' Nikila Yoshitha ' },
    { studentCode: ' ', name: '' },
    { studentCode: 'ncscienc2028', name: 'Kalana Gimhan' },
  ]);
  assert.deepEqual(cleaned, [
    { studentCode: 'NCSCIENC2027', name: 'Nikila Yoshitha' },
    { studentCode: 'NCSCIENC2028', name: 'Kalana Gimhan' },
  ]);

  const groupEntry: StudentEntry = {
    id: 's-group',
    folderId: 'f-deep',
    formId: 'form-1',
    studentCode: 'NCSCIENC2028',
    name: 'Kalana Gimhan',
    className: 'Grade 11-A',
    phone: '0716213967',
    email: 'kalana@gmail.com',
    additionalNote: 'Team submission',
    promisedDeliveryAt: new Date(NOW + 10 * 60 * 60 * 1000).toISOString(),
    groupName: 'Nalanda Robotics Alpha',
    groupMembers: cleaned,
    source: 'form',
    submittedAt: '2026-12-09T10:00:00Z',
  };

  const teammateProfile: StudentProfile = {
    id: 'p-mate',
    studentCode: 'NCSCIENC2027',
    name: 'Nikila Yoshitha',
    className: 'Grade 11-B',
    examYear: '2027',
    phone: '0762266917',
    email: 'nikila@gmail.com',
    createdAt: '2026-12-01T00:00:00Z',
  };

  const portalItems = getStudentRegisteredCompetitions(
    teammateProfile,
    sampleFolders,
    [groupEntry],
    [],
    NOW
  );
  assert.equal(portalItems.length, 1);
  assert.equal(portalItems[0].entry.groupName, 'Nalanda Robotics Alpha');

  const dbRecords = buildStudentDatabaseRecords(
    [teammateProfile],
    [groupEntry],
    sampleFolders
  );
  assert.equal(dbRecords[0].entries.length, 1);

  assert.equal(
    hasDuplicateStudentSubmission(
      [groupEntry],
      'f-deep',
      'form-1',
      'different@gmail.com',
      '0701112222',
      'NCSCIENC2027'
    ),
    true
  );
});

test('getOrderedActiveHomeSlides filters inactive slides, sorts by order, and falls back to 3 WebP defaults', () => {
  const fallback = getOrderedActiveHomeSlides([]);
  assert.equal(fallback.length, 3);
  assert.ok(fallback.every((s) => s.imageUrl.endsWith('.webp')));

  const customSlides: HomeSlide[] = [
    {
      id: 's-2',
      title: 'Second',
      subtitle: 'Sub 2',
      imageUrl: '/assets/slides/slide-2.webp',
      order: 2,
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 's-hidden',
      title: 'Hidden',
      subtitle: '',
      imageUrl: '/assets/slides/slide-3.webp',
      order: 0,
      isActive: false,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 's-1',
      title: 'First',
      subtitle: 'Sub 1',
      imageUrl: '/assets/slides/slide-1.webp',
      order: 1,
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
  ];
  const ordered = getOrderedActiveHomeSlides(customSlides);
  assert.deepEqual(
    ordered.map((s) => s.id),
    ['s-1', 's-2']
  );
  assert.equal(DEFAULT_HOME_SLIDES[0].order, 1);
});

test('buildIdCardLayoutSpec formats personal student ID card fields cleanly', () => {
  const spec = buildIdCardLayoutSpec({
    studentCode: ' ncscienc2008 ',
    name: ' niki ',
    className: '12',
    examYear: '2008',
    phone: '0762266917',
    email: 'dg.edits65@gmail.com',
  });
  assert.equal(spec.kickerText, 'YOUR PERSONAL STUDENT ID');
  assert.equal(spec.codeText, 'NCSCIENC2008');
  assert.equal(spec.nameText, 'niki');
  assert.equal(spec.metaText, '12 · Exam Year 2008');
  assert.equal(spec.phoneText, '0762266917');
  assert.equal(spec.emailText, 'dg.edits65@gmail.com');
});

test('Nalanda College Science Society details and 5-second auto-slide interval are configured', () => {
  assert.equal(HOME_SLIDE_INTERVAL_MS, 5000);
  assert.equal(NALANDA_SOCIETY_INFO.founded, '1925');
  assert.ok(NALANDA_SOCIETY_INFO.societyName.includes('Nalanda College Science Society'));
  assert.ok(NALANDA_SOCIETY_INFO.location.includes('Colombo 10'));
  assert.ok(NALANDA_SOCIETY_INFO.mottoEnglish.includes('Character Illumines Wisdom'));
  assert.equal(NCSS_INFORMATION.presidentName, 'Senuda Hansira');
  assert.equal(NCSS_INFORMATION.presidentPhone, '0775903489');
  assert.equal(NCSS_INFORMATION.ticName, 'Mrs. Thilini Thilakarathna');
  assert.equal(NCSS_INFORMATION.ticPhone, '+94 76 453 0327');
  assert.equal(NCSS_INFORMATION.compEmail, 'ncsciencesociety.1956@gmail.com');
});

test('sanitizeCompetitionFormLink and extractInternalFormSlug handle internal and external URLs safely', () => {
  assert.equal(sanitizeCompetitionFormLink('/apply/robotics-2026'), '/apply/robotics-2026');
  assert.equal(
    sanitizeCompetitionFormLink('forms.gle/abc123'),
    'https://forms.gle/abc123'
  );
  assert.equal(sanitizeCompetitionFormLink('javascript:alert(1)'), '');

  const sampleForms: Pick<CompetitionForm, 'slug'>[] = [{ slug: 'robotics-2026' }];
  assert.equal(extractInternalFormSlug('/apply/robotics-2026', sampleForms), 'robotics-2026');
  assert.equal(
    extractInternalFormSlug('https://ncss.web.app/apply/robotics-2026', sampleForms),
    'robotics-2026'
  );
  assert.equal(extractInternalFormSlug('https://docs.google.com/forms/d/e/123', sampleForms), null);
});

test('resolveActiveBrandSetting returns database WebP logo or bundled WebP fallback', () => {
  const fallback = resolveActiveBrandSetting([]);
  assert.equal(fallback.logoUrl, DEFAULT_BRAND_LOGO_URL);
  assert.ok(fallback.logoUrl.endsWith('.webp'));

  const dbStored = resolveActiveBrandSetting([
    {
      id: 'brand',
      logoUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4',
      societyName: 'Nalanda College Science Society',
      locationText: 'Siri Dhamma Mawatha, Colombo 10 · Est. 1925',
      updatedAt: '2026-12-10T00:00:00Z',
    },
  ]);
  assert.ok(dbStored.logoUrl.startsWith('data:image/webp;base64,'));
});

test('parsePath resolves public competition form, one-time ID invite, and student portal links cleanly', () => {
  assert.deepEqual(parsePath('/apply/sujatha-registration'), {
    view: 'public-form',
    slug: 'sujatha-registration',
  });
  assert.deepEqual(parsePath('/apply/sujatha-registration/'), {
    view: 'public-form',
    slug: 'sujatha-registration',
  });
  assert.deepEqual(parsePath('/register-id/d29f40436de3'), {
    view: 'public-id-register',
    token: 'd29f40436de3',
  });
  assert.deepEqual(parsePath('/student?id=NCSCIENC2027'), {
    view: 'student-dashboard',
  });
});


