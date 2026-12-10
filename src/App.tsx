import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api/client.ts';
import { AppShell } from './components/AppShell.tsx';
import { CompetitionsView } from './components/CompetitionsView.tsx';
import { CreateIdView } from './components/CreateIdView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { FormsView } from './components/FormsView.tsx';
import { HomeSlidesModal } from './components/HomeSlidesModal.tsx';
import { LoginView } from './components/LoginView.tsx';
import { Modal } from './components/Modal.tsx';
import { NewCompetitionsView } from './components/NewCompetitionsView.tsx';
import { PublicFormView } from './components/PublicFormView.tsx';
import { PublicIdRegisterView } from './components/PublicIdRegisterView.tsx';
import { RemindersView } from './components/RemindersView.tsx';
import { StudentDatabaseView } from './components/StudentDatabaseView.tsx';
import { StudentPortalView } from './components/StudentPortalView.tsx';
import { useRouter } from './hooks/useRouter.ts';
import { subscribeFirestoreCollections } from './lib/firebase.ts';
import type { AppDatabase, FolderNode, StudentProfile } from './types.ts';
import {
  getFolderBreadcrumbs,
  getFolderReminders,
  validateAdminAccessId,
} from './utils/competitionLogic.ts';

const ADMIN_SESSION_KEY = 'nexuscomp_admin_id';
const STUDENT_SESSION_KEY = 'nexuscomp_student_code';

export default function App() {
  const { route, search, navigate } = useRouter();

  const [db, setDb] = useState<AppDatabase>({
    folders: [],
    students: [],
    forms: [],
    studentProfiles: [],
    competitionPosts: [],
    idInviteLinks: [],
    homeSlides: [],
    brandSettings: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('nexuscomp_theme') === 'dark';
  });

  // Auth sessions
  const [adminSessionId, setAdminSessionId] = useState<string>(
    () => localStorage.getItem(ADMIN_SESSION_KEY) ?? ''
  );
  const [studentSessionCode, setStudentSessionCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const qrId = params.get('id');
    if (qrId && qrId.trim()) {
      return qrId.trim().toUpperCase();
    }
    return localStorage.getItem(STUDENT_SESSION_KEY) ?? '';
  });

  const adminValidation = useMemo(
    () => validateAdminAccessId(adminSessionId),
    [adminSessionId]
  );

  // Quick Create Root Competition Modal from Dashboard (Start Date + Name + Description, NO Deadline on root folder)
  const [newCompOpen, setNewCompOpen] = useState(false);
  const [newCompName, setNewCompName] = useState('');
  const [newCompStartDate, setNewCompStartDate] = useState('');
  const [newCompDesc, setNewCompDesc] = useState('');
  const [newCompSaving, setNewCompSaving] = useState(false);

  // Home Slideshow Manager modal
  const [slidesModalOpen, setSlidesModalOpen] = useState(false);

  // Preselected folder when user clicks "Create Student Form" inside a folder
  const [preselectedFormFolderId, setPreselectedFormFolderId] = useState<
    string | null
  >(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('nexuscomp_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('nexuscomp_theme', 'light');
    }
  }, [darkMode]);

  // Handle QR code ?id=NCSCIENC... query param navigation
  useEffect(() => {
    const params = new URLSearchParams(search);
    const qrId = params.get('id');
    if (qrId && qrId.trim()) {
      const clean = qrId.trim().toUpperCase();
      setStudentSessionCode(clean);
      localStorage.setItem(STUDENT_SESSION_KEY, clean);
    }
  }, [search]);

  const refreshState = useCallback(async () => {
    try {
      const next = await api.getState();
      setDb(next);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshState();

    const unsubFirestore = subscribeFirestoreCollections((partial) => {
      setDb((prev) => ({
        folders: partial.folders ?? prev.folders,
        students: partial.students ?? prev.students,
        forms: partial.forms ?? prev.forms,
        studentProfiles: partial.studentProfiles ?? prev.studentProfiles,
        competitionPosts: partial.competitionPosts ?? prev.competitionPosts,
        idInviteLinks: partial.idInviteLinks ?? prev.idInviteLinks,
        homeSlides: partial.homeSlides ?? prev.homeSlides,
        brandSettings: partial.brandSettings ?? prev.brandSettings,
      }));
    });

    return () => unsubFirestore();
  }, [refreshState]);

  const activeStudentProfile = useMemo(() => {
    if (studentSessionCode) {
      const found = db.studentProfiles.find(
        (p) =>
          p.studentCode.trim().toUpperCase() ===
          studentSessionCode.trim().toUpperCase()
      );
      if (found) return found;
    }
    if (adminValidation.valid && db.studentProfiles.length > 0) {
      return db.studentProfiles[0];
    }
    return null;
  }, [db.studentProfiles, studentSessionCode, adminValidation.valid]);

  const folderReminders = useMemo(
    () => getFolderReminders(db.folders, db.students),
    [db.folders, db.students]
  );

  const urgentReminders = useMemo(
    () => folderReminders.filter((r) => r.tier !== 'upcoming'),
    [folderReminders]
  );

  const breadcrumbItems = useMemo(() => {
    if (route.view === 'dashboard') {
      return [
        { label: 'School Hub', to: '/' },
        { label: 'Command Center' },
      ];
    }
    if (route.view === 'create-id') {
      return [
        { label: 'School Hub', to: '/' },
        { label: 'Create Student ID' },
      ];
    }
    if (route.view === 'student-database') {
      return [
        { label: 'School Hub', to: '/' },
        { label: 'Student Database' },
      ];
    }
    if (route.view === 'new-competitions') {
      return [
        { label: 'School Hub', to: '/' },
        { label: 'New Competitions' },
      ];
    }
    if (route.view === 'forms') {
      return [
        { label: 'School Hub', to: '/' },
        { label: 'Forms & Links' },
      ];
    }
    if (route.view === 'reminders') {
      return [
        { label: 'School Hub', to: '/' },
        { label: 'Reminders' },
      ];
    }
    if (route.view === 'competitions') {
      const trail = getFolderBreadcrumbs(db.folders, route.folderId);
      return [
        { label: 'School Hub', to: '/' },
        { label: 'Competitions', to: '/competitions' },
        ...trail.map((f) => ({
          label: f.name,
          to: `/competitions/${f.id}`,
        })),
      ];
    }
    return [{ label: 'NexusComp' }];
  }, [route, db.folders]);

  const handleStudentLoginSuccess = (profile: StudentProfile) => {
    const clean = profile.studentCode.trim().toUpperCase();
    localStorage.setItem(STUDENT_SESSION_KEY, clean);
    setStudentSessionCode(clean);
    navigate('/student');
  };

  const handleAdminLoginSuccess = (adminId: string) => {
    localStorage.setItem(ADMIN_SESSION_KEY, adminId);
    setAdminSessionId(adminId);
    if (route.view.startsWith('student-')) {
      navigate('/');
    }
  };

  const handleAdminSignOut = () => {
    localStorage.removeItem(ADMIN_SESSION_KEY);
    setAdminSessionId('');
    navigate('/');
  };

  const handleStudentSignOut = () => {
    localStorage.removeItem(STUDENT_SESSION_KEY);
    setStudentSessionCode('');
    navigate('/student');
  };

  // 1. Public Registration Form (/apply/:slug) — accessible without login
  if (route.view === 'public-form') {
    return (
      <PublicFormView
        slug={route.slug}
        onNavigateDashboard={() =>
          navigate(adminValidation.valid ? '/' : '/student')
        }
        onSubmissionSuccess={refreshState}
      />
    );
  }

  // 1b. One-Time Public Student ID Registration Form (/register-id/:token)
  if (route.view === 'public-id-register') {
    return (
      <PublicIdRegisterView
        token={route.token}
        onEnterStudentPortal={(profile) => {
          void refreshState();
          handleStudentLoginSuccess(profile);
        }}
        onGoToStudentLogin={() => navigate('/student')}
      />
    );
  }

  // 2. Student Portal Routes (/student, /student/competitions, /student/available)
  if (
    route.view === 'student-dashboard' ||
    route.view === 'student-competitions' ||
    route.view === 'student-available'
  ) {
    if (loading) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FEF2F2] text-sm font-semibold text-red-700">
          Loading student portal...
        </div>
      );
    }

    if (!activeStudentProfile) {
      return (
        <LoginView
          hasAdminSession={adminValidation.valid}
          studentProfiles={db.studentProfiles}
          homeSlides={db.homeSlides}
          brandSettings={db.brandSettings}
          onStudentLogin={handleStudentLoginSuccess}
          onAdminLogin={(id) => {
            handleAdminLoginSuccess(id);
            navigate('/');
          }}
          onBackToAdmin={() => navigate('/')}
        />
      );
    }

    return (
      <StudentPortalView
        activeView={route.view}
        profile={activeStudentProfile}
        allProfiles={db.studentProfiles}
        isCoordinatorPreview={adminValidation.valid}
        folders={db.folders}
        students={db.students}
        forms={db.forms}
        posts={db.competitionPosts}
        onRefreshState={refreshState}
        onNavigate={navigate}
        onSelectPreviewStudent={(code) => {
          localStorage.setItem(STUDENT_SESSION_KEY, code);
          setStudentSessionCode(code);
        }}
        onBackToAdmin={() => navigate('/')}
        onSignOut={handleStudentSignOut}
      />
    );
  }

  // 3. Coordinator Gate — require Nikila2008326@ or Kalanagimhan2008@ for Admin Main Web
  if (!adminValidation.valid || !adminValidation.adminName) {
    return (
      <LoginView
        studentProfiles={db.studentProfiles}
        homeSlides={db.homeSlides}
        brandSettings={db.brandSettings}
        onStudentLogin={handleStudentLoginSuccess}
        onAdminLogin={handleAdminLoginSuccess}
      />
    );
  }

  const handleQuickCreateCompetition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompName.trim()) return;
    setNewCompSaving(true);
    try {
      const created = await api.createFolder({
        name: newCompName.trim(),
        parentId: null,
        startDate: newCompStartDate.trim() || null,
        deadline: null,
        description: newCompDesc.trim(),
      });
      await refreshState();
      setNewCompOpen(false);
      setNewCompName('');
      setNewCompStartDate('');
      setNewCompDesc('');
      navigate(`/competitions/${created.id}`);
    } finally {
      setNewCompSaving(false);
    }
  };

  return (
    <AppShell
      currentView={route.view}
      breadcrumbItems={breadcrumbItems}
      folders={db.folders}
      students={db.students}
      studentProfiles={db.studentProfiles}
      urgentReminders={urgentReminders}
      totalDeadlineFolders={folderReminders.length}
      adminName={adminValidation.adminName}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((v) => !v)}
      onNavigate={navigate}
      onOpenStudentPreview={() => navigate('/student')}
      onSignOut={handleAdminSignOut}
    >
      {error && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-36 animate-pulse rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#14171F]"
            />
          ))}
        </div>
      ) : route.view === 'dashboard' ? (
        <DashboardView
          folders={db.folders}
          students={db.students}
          forms={db.forms}
          onNavigate={navigate}
          onOpenNewCompetitionModal={() => setNewCompOpen(true)}
          onOpenHomeSlidesModal={() => setSlidesModalOpen(true)}
        />
      ) : route.view === 'create-id' ? (
        <CreateIdView
          profiles={db.studentProfiles}
          idInviteLinks={db.idInviteLinks}
          adminName={adminValidation.adminName}
          onCreateProfile={async (payload) => {
            const created = await api.createStudentProfile(payload);
            await refreshState();
            return created;
          }}
          onDeleteProfile={async (id) => {
            await api.deleteStudentProfile(id);
            await refreshState();
          }}
          onCreateIdInvite={async (payload) => {
            const created = await api.createIdInvite(payload);
            await refreshState();
            return created;
          }}
          onDeleteIdInvite={async (id) => {
            await api.deleteIdInvite(id);
            await refreshState();
          }}
          onPreviewStudent={(code) => {
            localStorage.setItem(STUDENT_SESSION_KEY, code);
            setStudentSessionCode(code);
            navigate('/student');
          }}
          onNavigate={navigate}
        />
      ) : route.view === 'student-database' ? (
        <StudentDatabaseView
          profiles={db.studentProfiles}
          students={db.students}
          folders={db.folders}
          onUpdateProfile={async (id, payload) => {
            await api.updateStudentProfile(id, payload);
            await refreshState();
          }}
          onDeleteProfile={async (id) => {
            await api.deleteStudentProfile(id);
            await refreshState();
          }}
          onPreviewStudent={(code) => {
            localStorage.setItem(STUDENT_SESSION_KEY, code);
            setStudentSessionCode(code);
            navigate('/student');
          }}
          onNavigate={navigate}
        />
      ) : route.view === 'new-competitions' ? (
        <NewCompetitionsView
          posts={db.competitionPosts}
          forms={db.forms}
          onCreatePost={async (payload) => {
            const created = await api.createCompetitionPost(payload);
            await refreshState();
            return created;
          }}
          onUpdatePost={async (id, payload) => {
            await api.updateCompetitionPost(id, payload);
            await refreshState();
          }}
          onDeletePost={async (id) => {
            await api.deleteCompetitionPost(id);
            await refreshState();
          }}
          onOpenStudentAvailable={() => navigate('/student/available')}
        />
      ) : route.view === 'competitions' ? (
        <CompetitionsView
          folders={db.folders}
          students={db.students}
          forms={db.forms}
          studentProfiles={db.studentProfiles}
          currentFolderId={route.folderId}
          onNavigate={navigate}
          onCreateFolder={async (payload) => {
            const created = await api.createFolder(payload);
            await refreshState();
            return created;
          }}
          onUpdateFolder={async (id, payload) => {
            await api.updateFolder(id, payload);
            await refreshState();
          }}
          onDeleteFolder={async (id) => {
            await api.deleteFolder(id);
            await refreshState();
          }}
          onCreateStudent={async (payload) => {
            await api.createStudent(payload);
            await refreshState();
          }}
          onUpdateStudent={async (id, payload) => {
            await api.updateStudent(id, payload);
            await refreshState();
          }}
          onDeleteStudent={async (id) => {
            await api.deleteStudent(id);
            await refreshState();
          }}
          onCreateFormForFolder={(folder: FolderNode) => {
            setPreselectedFormFolderId(folder.id);
            navigate('/forms');
          }}
        />
      ) : route.view === 'forms' ? (
        <FormsView
          folders={db.folders}
          forms={db.forms}
          students={db.students}
          preselectedFolderId={preselectedFormFolderId}
          onClearPreselectedFolder={() => setPreselectedFormFolderId(null)}
          onCreateForm={async (payload) => {
            const created = await api.createForm(payload);
            await refreshState();
            return created;
          }}
          onUpdateForm={async (id, payload) => {
            await api.updateForm(id, payload);
            await refreshState();
          }}
          onDeleteForm={async (id) => {
            await api.deleteForm(id);
            await refreshState();
          }}
          onNavigate={navigate}
        />
      ) : (
        <RemindersView
          folders={db.folders}
          students={db.students}
          onNavigate={navigate}
        />
      )}

      {/* Quick Create Competition Folder Modal (Root folder: Start Date + NO Deadline) */}
      <Modal
        open={newCompOpen}
        onClose={() => setNewCompOpen(false)}
        title="New Competition Folder"
        subtitle="Create a main school competition folder with a start date, then add sub-folders with round deadlines."
      >
        <form onSubmit={handleQuickCreateCompetition} className="space-y-4">
          <div>
            <label
              htmlFor="quick-comp-name"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Competition Folder Name
            </label>
            <input
              id="quick-comp-name"
              type="text"
              required
              value={newCompName}
              onChange={(e) => setNewCompName(e.target.value)}
              placeholder="e.g. All-Island Science Olympiad"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="quick-comp-start-date"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Start Date
            </label>
            <input
              id="quick-comp-start-date"
              type="date"
              value={newCompStartDate}
              onChange={(e) => setNewCompStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="quick-comp-desc"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Description (Optional)
            </label>
            <textarea
              id="quick-comp-desc"
              rows={2}
              value={newCompDesc}
              onChange={(e) => setNewCompDesc(e.target.value)}
              placeholder="Competition overview or organizer details..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewCompOpen(false)}
              className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={newCompSaving}
              className="rounded-full bg-[#111318] px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
            >
              {newCompSaving ? 'Creating...' : 'Create Folder'}
            </button>
          </div>
        </form>
      </Modal>

      <HomeSlidesModal
        open={slidesModalOpen}
        onClose={() => setSlidesModalOpen(false)}
        slides={db.homeSlides}
        onCreateSlide={async (payload) => {
          const created = await api.createHomeSlide(payload);
          await refreshState();
          return created;
        }}
        onUpdateSlide={async (id, payload) => {
          await api.updateHomeSlide(id, payload);
          await refreshState();
        }}
        onDeleteSlide={async (id) => {
          await api.deleteHomeSlide(id);
          await refreshState();
        }}
      />
    </AppShell>
  );
}
