import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  CalendarClock,
  CalendarDays,
  Check,
  Copy,
  Download,
  ExternalLink,
  Folder,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  CompetitionForm,
  FolderNode,
  GroupMember,
  StudentEntry,
  StudentProfile,
} from '../types.ts';
import {
  countStudentsRecursive,
  formatCountdownLabel,
  getDescendantFolderIds,
  getFolderBreadcrumbs,
  getFormShareUrl,
  validatePromisedDeliveryBeforeDeadline,
} from '../utils/competitionLogic.ts';
import { Modal } from './Modal.tsx';

interface CompetitionsViewProps {
  folders: FolderNode[];
  students: StudentEntry[];
  forms: CompetitionForm[];
  studentProfiles: StudentProfile[];
  currentFolderId: string | null;
  onNavigate: (to: string) => void;
  onCreateFolder: (payload: {
    name: string;
    parentId: string | null;
    startDate: string | null;
    deadline: string | null;
    description?: string;
  }) => Promise<FolderNode>;
  onUpdateFolder: (
    id: string,
    payload: {
      name?: string;
      startDate?: string | null;
      deadline?: string | null;
      description?: string;
    }
  ) => Promise<void>;
  onDeleteFolder: (id: string) => Promise<void>;
  onCreateStudent: (payload: {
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
  }) => Promise<void>;
  onUpdateStudent: (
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
  ) => Promise<void>;
  onDeleteStudent: (id: string) => Promise<void>;
  onCreateFormForFolder: (folder: FolderNode) => void;
}

function formatDeadlineDisplay(iso: string | null): string {
  if (!iso) return 'No deadline set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnlyDisplay(iso: string | null): string {
  if (!iso) return 'Not set';
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(iso.trim())
    ? new Date(`${iso.trim()}T00:00:00`)
    : new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso.slice(0, 10);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function CompetitionsView({
  folders,
  students,
  forms,
  studentProfiles,
  currentFolderId,
  onNavigate,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onCreateStudent,
  onUpdateStudent,
  onDeleteStudent,
  onCreateFormForFolder,
}: CompetitionsViewProps) {
  const currentFolder = useMemo(
    () => folders.find((f) => f.id === currentFolderId) ?? null,
    [folders, currentFolderId]
  );

  const breadcrumbs = useMemo(
    () => getFolderBreadcrumbs(folders, currentFolderId),
    [folders, currentFolderId]
  );

  const childFolders = useMemo(
    () =>
      folders
        .filter((f) => f.parentId === (currentFolder ? currentFolder.id : null))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [folders, currentFolder]
  );

  const [includeSubfolders, setIncludeSubfolders] = useState(false);
  const [studentQuery, setStudentQuery] = useState('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Folder Create/Edit/Delete Modal States
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<FolderNode | null>(null);
  const [folderName, setFolderName] = useState('');
  const [folderStartDate, setFolderStartDate] = useState('');
  const [folderDeadline, setFolderDeadline] = useState('');
  const [folderDesc, setFolderDesc] = useState('');
  const [folderError, setFolderError] = useState('');
  const [folderSaving, setFolderSaving] = useState(false);

  const [deleteTargetFolder, setDeleteTargetFolder] = useState<FolderNode | null>(
    null
  );

  // Student Add/Edit Modal States
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentEntry | null>(null);
  const [stuCode, setStuCode] = useState('');
  const [stuName, setStuName] = useState('');
  const [stuClass, setStuClass] = useState('');
  const [stuPhone, setStuPhone] = useState('');
  const [stuEmail, setStuEmail] = useState('');
  const [stuPromised, setStuPromised] = useState('');
  const [stuNote, setStuNote] = useState('');
  const [stuGroupName, setStuGroupName] = useState('');
  const [stuGroupMembers, setStuGroupMembers] = useState<GroupMember[]>([]);
  const [stuError, setStuError] = useState('');
  const [stuSaving, setStuSaving] = useState(false);

  const folderForm = useMemo(
    () =>
      currentFolder
        ? forms.find((f) => f.folderId === currentFolder.id) ?? null
        : null,
    [forms, currentFolder]
  );

  const visibleStudents = useMemo(() => {
    if (!currentFolder) return [];
    const scopeIds = includeSubfolders
      ? new Set(getDescendantFolderIds(folders, currentFolder.id))
      : new Set([currentFolder.id]);
    const q = studentQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (!scopeIds.has(s.folderId)) return false;
      if (!q) return true;
      const memberMatch =
        Array.isArray(s.groupMembers) &&
        s.groupMembers.some(
          (m) =>
            m.studentCode.toLowerCase().includes(q) ||
            m.name.toLowerCase().includes(q)
        );
      return (
        s.name.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.studentCode ?? '').toLowerCase().includes(q) ||
        (s.groupName ?? '').toLowerCase().includes(q) ||
        memberMatch ||
        s.additionalNote.toLowerCase().includes(q)
      );
    });
  }, [currentFolder, includeSubfolders, folders, students, studentQuery]);

  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of folders) map.set(f.id, f.name);
    return map;
  }, [folders]);

  const isEditingOrCreatingRootFolder = editingFolder
    ? editingFolder.parentId === null
    : currentFolder === null;

  const openCreateFolderModal = () => {
    setEditingFolder(null);
    setFolderName('');
    setFolderStartDate('');
    setFolderDeadline('');
    setFolderDesc('');
    setFolderError('');
    setFolderModalOpen(true);
  };

  const openEditFolderModal = (folder: FolderNode) => {
    setEditingFolder(folder);
    setFolderName(folder.name);
    setFolderStartDate(toDateInputValue(folder.startDate));
    setFolderDeadline(
      folder.parentId === null ? '' : toDatetimeLocalValue(folder.deadline)
    );
    setFolderDesc(folder.description ?? '');
    setFolderError('');
    setFolderModalOpen(true);
  };

  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) {
      setFolderError('Please enter a folder name.');
      return;
    }
    setFolderSaving(true);
    setFolderError('');
    try {
      if (editingFolder) {
        const isRoot = editingFolder.parentId === null;
        await onUpdateFolder(editingFolder.id, {
          name: folderName.trim(),
          startDate: folderStartDate.trim() || null,
          deadline: isRoot ? null : folderDeadline.trim() || null,
          description: folderDesc.trim(),
        });
      } else {
        const isRoot = currentFolder === null;
        await onCreateFolder({
          name: folderName.trim(),
          parentId: currentFolder ? currentFolder.id : null,
          startDate: folderStartDate.trim() || null,
          deadline: isRoot ? null : folderDeadline.trim() || null,
          description: folderDesc.trim(),
        });
      }
      setFolderModalOpen(false);
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : 'Failed to save folder');
    } finally {
      setFolderSaving(false);
    }
  };

  const handleConfirmDeleteFolder = async () => {
    if (!deleteTargetFolder) return;
    const deletedId = deleteTargetFolder.id;
    const parentId = deleteTargetFolder.parentId;
    await onDeleteFolder(deletedId);
    setDeleteTargetFolder(null);
    if (currentFolder?.id === deletedId) {
      onNavigate(parentId ? `/competitions/${parentId}` : '/competitions');
    }
  };

  const openAddStudentModal = () => {
    setEditingStudent(null);
    setStuCode('');
    setStuName('');
    setStuClass('');
    setStuPhone('');
    setStuEmail('');
    setStuPromised('');
    setStuNote('');
    setStuGroupName('');
    setStuGroupMembers([]);
    setStuError('');
    setStudentModalOpen(true);
  };

  const openEditStudentModal = (stu: StudentEntry) => {
    setEditingStudent(stu);
    setStuCode(stu.studentCode ?? '');
    setStuName(stu.name);
    setStuClass(stu.className);
    setStuPhone(stu.phone);
    setStuEmail(stu.email);
    setStuPromised(toDatetimeLocalValue(stu.promisedDeliveryAt));
    setStuNote(stu.additionalNote);
    setStuGroupName(stu.groupName ?? '');
    setStuGroupMembers(stu.groupMembers ? [...stu.groupMembers] : []);
    setStuError('');
    setStudentModalOpen(true);
  };

  const handleStudentCodeChange = (rawCode: string) => {
    const upper = rawCode.toUpperCase();
    setStuCode(upper);
    const match = studentProfiles.find(
      (p) => p.studentCode.trim().toUpperCase() === upper.trim()
    );
    if (match) {
      setStuName(match.name);
      setStuClass(match.className);
      setStuPhone(match.phone);
      setStuEmail(match.email);
    }
  };

  const handleManualGroupMemberCodeChange = (idx: number, rawCode: string) => {
    const upper = rawCode.toUpperCase();
    const match = studentProfiles.find(
      (p) => p.studentCode.trim().toUpperCase() === upper.trim()
    );
    setStuGroupMembers((prev) =>
      prev.map((m, i) =>
        i === idx
          ? {
              studentCode: upper,
              name: match ? match.name : m.name,
            }
          : m
      )
    );
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentFolder) return;
    if (!stuName.trim() || !stuClass.trim() || !stuPhone.trim() || !stuEmail.trim()) {
      setStuError('Name, Class, Phone No, and Gmail are required.');
      return;
    }
    if (stuPromised.trim()) {
      const check = validatePromisedDeliveryBeforeDeadline(
        stuPromised,
        currentFolder.deadline
      );
      if (!check.valid) {
        setStuError(check.reason ?? 'Invalid delivery date.');
        return;
      }
    }

    const cleanedGroupMembers = stuGroupMembers
      .map((m) => ({
        studentCode: m.studentCode.trim().toUpperCase(),
        name: m.name.trim(),
      }))
      .filter((m) => m.studentCode || m.name);

    setStuSaving(true);
    setStuError('');
    try {
      if (editingStudent) {
        await onUpdateStudent(editingStudent.id, {
          studentCode: stuCode.trim().toUpperCase() || undefined,
          name: stuName.trim(),
          className: stuClass.trim(),
          phone: stuPhone.trim(),
          email: stuEmail.trim(),
          promisedDeliveryAt: stuPromised.trim(),
          additionalNote: stuNote.trim(),
          groupName: stuGroupName.trim() || undefined,
          groupMembers: cleanedGroupMembers,
        });
      } else {
        await onCreateStudent({
          folderId: currentFolder.id,
          studentCode: stuCode.trim().toUpperCase() || undefined,
          name: stuName.trim(),
          className: stuClass.trim(),
          phone: stuPhone.trim(),
          email: stuEmail.trim(),
          promisedDeliveryAt: stuPromised.trim(),
          additionalNote: stuNote.trim(),
          groupName: stuGroupName.trim() || undefined,
          groupMembers: cleanedGroupMembers.length > 0 ? cleanedGroupMembers : undefined,
        });
      }
      setStudentModalOpen(false);
    } catch (err) {
      setStuError(err instanceof Error ? err.message : 'Failed to save student');
    } finally {
      setStuSaving(false);
    }
  };

  const handleCopyFormLink = async (form: CompetitionForm) => {
    const url = getFormShareUrl(window.location.origin, form);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(form.slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      setCopiedSlug(form.slug);
    }
  };

  const handleExportCsv = () => {
    if (!currentFolder || visibleStudents.length === 0) return;
    const headers = [
      'Student ID',
      'Name',
      'Group Name',
      'Team Members',
      'Class',
      'Phone No',
      'Gmail',
      'Delivery Before',
      'Additional Note',
      'Folder',
      'Source',
    ];
    const rows = visibleStudents.map((s) => [
      s.studentCode ?? '',
      s.name,
      s.groupName ?? '',
      (s.groupMembers ?? [])
        .map((m) => [m.studentCode, m.name].filter(Boolean).join(' - '))
        .join(' | '),
      s.className,
      s.phone,
      s.email,
      s.promisedDeliveryAt,
      s.additionalNote,
      folderNameById.get(s.folderId) ?? '',
      s.source,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${currentFolder.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-students.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (currentFolderId && !currentFolder) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#14171F]">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Folder not found
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          This competition folder may have been deleted or moved.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/competitions')}
          className="mt-4 rounded-full bg-[#111318] px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
        >
          Back to Competitions
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Folder Controls */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-[#14171F]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => onNavigate('/competitions')}
              className="font-medium hover:text-slate-900 dark:hover:text-white"
            >
              Competitions
            </button>
            {breadcrumbs.map((crumb) => (
              <React.Fragment key={crumb.id}>
                <span>/</span>
                <button
                  type="button"
                  onClick={() => onNavigate(`/competitions/${crumb.id}`)}
                  className={`font-medium hover:text-slate-900 dark:hover:text-white ${
                    crumb.id === currentFolder?.id
                      ? 'text-slate-900 dark:text-white'
                      : ''
                  }`}
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          <h1 className="font-display mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {currentFolder ? currentFolder.name : 'Competition Folders'}
          </h1>

          <div className="mt-2 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
            {currentFolder ? (
              <>
                {currentFolder.description && (
                  <p className="leading-relaxed">{currentFolder.description}</p>
                )}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {currentFolder.startDate && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <CalendarDays className="h-3.5 w-3.5 text-indigo-500" />
                      Start Date: {formatDateOnlyDisplay(currentFolder.startDate)}
                    </span>
                  )}

                  {currentFolder.parentId !== null && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <CalendarClock className="h-3.5 w-3.5 text-emerald-600" />
                      Deadline: {formatDeadlineDisplay(currentFolder.deadline)}
                      {currentFolder.deadline && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                            {formatCountdownLabel(
                              Date.parse(currentFolder.deadline) - Date.now()
                            )}
                          </span>
                        </>
                      )}
                    </span>
                  )}

                  {currentFolder.parentId === null && !currentFolder.startDate && (
                    <span>
                      Main competition folder — open to manage sub-folders and deadlines.
                    </span>
                  )}
                </div>
              </>
            ) : (
              <p>
                Organize senior school competitions into unlimited nested folders and track junior participants.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {currentFolder && (
            <>
              {folderForm ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopyFormLink(folderForm)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    {copiedSlug === folderForm.slug ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied Form Link
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Form Link
                      </>
                    )}
                  </button>
                  <a
                    href={`/apply/${folderForm.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open student registration form"
                    className="inline-flex items-center justify-center rounded-full border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onCreateFormForFolder(currentFolder)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Share2 className="h-3.5 w-3.5 text-indigo-500" />
                  Create Student Form
                </button>
              )}

              <button
                type="button"
                onClick={() => openEditFolderModal(currentFolder)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Pencil className="h-3.5 w-3.5" />
                {currentFolder.parentId === null
                  ? 'Rename / Start Date'
                  : 'Rename / Dates'}
              </button>
              <button
                type="button"
                onClick={() => setDeleteTargetFolder(currentFolder)}
                aria-label={`Delete '${currentFolder.name}'`}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </>
          )}

          <button
            type="button"
            onClick={openCreateFolderModal}
            className="inline-flex items-center gap-2 rounded-full bg-[#111318] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            <FolderPlus className="h-4 w-4 text-[#C3F44D] dark:text-emerald-600" />
            {currentFolder ? 'New Sub-Folder' : 'New Competition Folder'}
          </button>
        </div>
      </div>

      {/* Sub-Folders Grid */}
      <section aria-label="Folders list" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {currentFolder ? 'Sub-Folders Inside This Folder' : 'Root Competition Folders'}
            <span className="ml-2 text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              ({childFolders.length})
            </span>
          </h2>
        </div>

        {childFolders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white/70 p-8 text-center dark:border-slate-800 dark:bg-[#14171F]/60">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {currentFolder
                ? 'No sub-folders created inside this folder yet.'
                : 'No competition folders yet.'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Create sub-folders with start dates and deadlines to organize categories to any depth.
            </p>
            <button
              type="button"
              onClick={openCreateFolderModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#111318] px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" />
              {currentFolder ? 'Add Sub-Folder' : 'Create First Competition'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {childFolders.map((folder) => {
              const directChildrenCount = folders.filter(
                (f) => f.parentId === folder.id
              ).length;
              const totalStudentsCount = countStudentsRecursive(
                folders,
                students,
                folder.id
              );
              const isRootCard = folder.parentId === null;

              return (
                <div
                  key={folder.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#14171F] dark:hover:border-slate-700"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/competitions/${folder.id}`)}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                          <Folder className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-display truncate text-base font-bold text-slate-900 hover:underline dark:text-white">
                            {folder.name}
                          </h3>
                          <div className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                            {directChildrenCount}{' '}
                            {directChildrenCount === 1 ? 'sub-folder' : 'sub-folders'} ·{' '}
                            {totalStudentsCount}{' '}
                            {totalStudentsCount === 1 ? 'student' : 'students'}
                          </div>
                        </div>
                      </button>
                    </div>

                    <div className="mt-4 space-y-1.5 rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-900/70">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">
                          Start Date
                        </span>
                        <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200">
                          {formatDateOnlyDisplay(folder.startDate)}
                        </span>
                      </div>

                      {!isRootCard && (
                        <>
                          <div className="flex items-center justify-between gap-2 border-t border-slate-200/60 pt-1.5 dark:border-slate-800">
                            <span className="text-slate-500 dark:text-slate-400">
                              Deadline
                            </span>
                            {folder.deadline ? (
                              <span className="font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                                {formatCountdownLabel(
                                  Date.parse(folder.deadline) - Date.now()
                                )}
                              </span>
                            ) : (
                              <span className="text-slate-400">Not set</span>
                            )}
                          </div>
                          {folder.deadline && (
                            <div className="font-mono-tabular text-[11px] font-medium text-slate-700 dark:text-slate-300">
                              {formatDeadlineDisplay(folder.deadline)}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/competitions/${folder.id}`)}
                      className="rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                    >
                      Open Folder
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditFolderModal(folder)}
                        aria-label={`Rename or edit '${folder.name}'`}
                        className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetFolder(folder)}
                        aria-label={`Delete '${folder.name}'`}
                        className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Students Table Inside Opened Folder */}
      {currentFolder && (
        <section
          aria-label="Registered students in folder"
          className="rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#14171F]"
        >
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Student Entries in {currentFolder.name}
                <span className="ml-2 text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  ({visibleStudents.length})
                </span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Link a Student ID (NCSCIENC...) so the competition appears automatically in that student&apos;s portal.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={includeSubfolders}
                  onChange={(e) => setIncludeSubfolders(e.target.checked)}
                  className="rounded accent-emerald-600"
                />
                Include sub-folders
              </label>

              {visibleStudents.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              )}

              <button
                type="button"
                onClick={openAddStudentModal}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add Student
              </button>
            </div>
          </div>

          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900/60">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={studentQuery}
              onChange={(e) => setStudentQuery(e.target.value)}
              placeholder="Filter students by ID, name, class, phone, or Gmail..."
              className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
            />
          </div>

          {visibleStudents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No student records in this folder yet.
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Add a student manually or create a shareable registration form for students to submit directly.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 pr-4">Name / Student ID</th>
                    <th className="py-3 pr-4">Class</th>
                    <th className="py-3 pr-4">Phone No</th>
                    <th className="py-3 pr-4">Gmail</th>
                    <th className="py-3 pr-4">Delivery Before</th>
                    <th className="py-3 pr-4">Additional Note</th>
                    <th className="py-3 pr-4">Source</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {visibleStudents.map((stu) => (
                    <tr
                      key={stu.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900/40"
                    >
                      <td className="py-3.5 pr-4 font-semibold text-slate-900 dark:text-white">
                        <div>{stu.name}</div>
                        {stu.studentCode && (
                          <div className="mt-0.5 inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <BadgeCheck className="h-3 w-3" />
                            {stu.studentCode}
                          </div>
                        )}
                        {stu.groupName && (
                          <div className="mt-1 space-y-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                            <div className="inline-flex items-center gap-1 font-semibold">
                              <Users className="h-3 w-3 shrink-0" />
                              Group: {stu.groupName}
                            </div>
                            {stu.groupMembers && stu.groupMembers.length > 0 && (
                              <div className="space-y-0.5 pl-4 font-normal text-slate-600 dark:text-slate-400">
                                {stu.groupMembers.map((m, idx) => (
                                  <div key={idx}>
                                    {m.studentCode && (
                                      <span className="mr-1.5 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                                        {m.studentCode}
                                      </span>
                                    )}
                                    <span>{m.name}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        {includeSubfolders && stu.folderId !== currentFolder.id && (
                          <div className="text-[11px] font-normal text-slate-500">
                            {folderNameById.get(stu.folderId)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-slate-700 dark:text-slate-300">
                        {stu.className}
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                        {stu.phone}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-300">
                        {stu.email}
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                        {stu.promisedDeliveryAt
                          ? formatDeadlineDisplay(stu.promisedDeliveryAt)
                          : '—'}
                      </td>
                      <td className="max-w-[220px] py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-400">
                        <span className="line-clamp-2">
                          {stu.additionalNote || '—'}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {stu.source === 'form' ? 'Form Link' : 'Manual'}
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditStudentModal(stu)}
                          aria-label={`Edit '${stu.name}'`}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteStudent(stu.id)}
                          aria-label={`Delete '${stu.name}'`}
                          className="ml-1 rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Create / Edit Folder Modal */}
      <Modal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title={
          editingFolder
            ? `Edit "${editingFolder.name}"`
            : currentFolder
            ? `New Sub-Folder in "${currentFolder.name}"`
            : 'New Competition Folder'
        }
        subtitle={
          isEditingOrCreatingRootFolder
            ? 'Set a competition folder name and start date. Deadlines are configured inside sub-folders.'
            : 'Set a sub-folder name, start date, and competition deadline (date & time).'
        }
      >
        <form onSubmit={handleSaveFolder} className="space-y-4">
          {folderError && (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {folderError}
            </div>
          )}
          <div>
            <label
              htmlFor="folder-name-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Folder Name
            </label>
            <input
              id="folder-name-input"
              type="text"
              required
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="e.g. Under-15 Web Design"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-slate-400"
            />
          </div>

          <div>
            <label
              htmlFor="folder-start-date-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Start Date
            </label>
            <input
              id="folder-start-date-input"
              type="date"
              value={folderStartDate}
              onChange={(e) => setFolderStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-slate-400"
            />
          </div>

          {!isEditingOrCreatingRootFolder && (
            <div>
              <label
                htmlFor="folder-deadline-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Deadline (Date & Time)
              </label>
              <input
                id="folder-deadline-input"
                type="datetime-local"
                value={folderDeadline}
                onChange={(e) => setFolderDeadline(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-slate-400"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Setting a deadline enables automatic 10, 7, 3, and 1-day reminders and constrains student forms.
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="folder-desc-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Description (Optional)
            </label>
            <textarea
              id="folder-desc-input"
              rows={2}
              value={folderDesc}
              onChange={(e) => setFolderDesc(e.target.value)}
              placeholder="Category notes, age limit, or round instructions..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFolderModalOpen(false)}
              className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={folderSaving}
              className="rounded-full bg-[#111318] px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
            >
              {folderSaving
                ? 'Saving...'
                : editingFolder
                ? 'Save Changes'
                : 'Create Folder'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Folder Confirmation Modal */}
      <Modal
        open={Boolean(deleteTargetFolder)}
        onClose={() => setDeleteTargetFolder(null)}
        title={`Delete "${deleteTargetFolder?.name ?? ''}"?`}
        subtitle="This will permanently remove the folder along with any nested sub-folders, student entries, and linked forms inside it."
      >
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setDeleteTargetFolder(null)}
            className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmDeleteFolder}
            className="rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700"
          >
            Delete Folder
          </button>
        </div>
      </Modal>

      {/* Add / Edit Student Modal */}
      <Modal
        open={studentModalOpen}
        onClose={() => setStudentModalOpen(false)}
        title={editingStudent ? 'Edit Student Entry' : 'Add Student to Folder'}
        subtitle={
          currentFolder?.deadline
            ? `Folder deadline: ${formatDeadlineDisplay(currentFolder.deadline)}`
            : 'Record junior student details and link their NCSCIENC ID.'
        }
      >
        <form onSubmit={handleSaveStudent} className="space-y-3.5">
          {stuError && (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {stuError}
            </div>
          )}

          <div>
            <label
              htmlFor="stu-code"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Student ID (Optional — e.g. NCSCIENC2008)
            </label>
            <input
              id="stu-code"
              type="text"
              list="student-profiles-list"
              value={stuCode}
              onChange={(e) => handleStudentCodeChange(e.target.value)}
              placeholder="Select or type NCSCIENC ID to autofill"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono-tabular text-sm uppercase text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <datalist id="student-profiles-list">
              {studentProfiles.map((p) => (
                <option key={p.id} value={p.studentCode}>
                  {p.name} ({p.className})
                </option>
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="stu-name"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Student Name
              </label>
              <input
                id="stu-name"
                type="text"
                required
                value={stuName}
                onChange={(e) => setStuName(e.target.value)}
                placeholder="e.g. Kavindu Perera"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="stu-class"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Class
              </label>
              <input
                id="stu-class"
                type="text"
                required
                value={stuClass}
                onChange={(e) => setStuClass(e.target.value)}
                placeholder="e.g. Grade 9-B"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="stu-phone"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Phone No
              </label>
              <input
                id="stu-phone"
                type="tel"
                required
                value={stuPhone}
                onChange={(e) => setStuPhone(e.target.value)}
                placeholder="077 123 4567"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="stu-email"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Gmail
              </label>
              <input
                id="stu-email"
                type="email"
                required
                value={stuEmail}
                onChange={(e) => setStuEmail(e.target.value)}
                placeholder="student@gmail.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="stu-promised"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Can Submit / Deliver Before (Date & Time)
            </label>
            <input
              id="stu-promised"
              type="datetime-local"
              max={toDatetimeLocalValue(currentFolder?.deadline ?? null) || undefined}
              value={stuPromised}
              onChange={(e) => setStuPromised(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="stu-group-name"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Group Name (Optional)
              </label>
              <button
                type="button"
                onClick={() =>
                  setStuGroupMembers((prev) => [
                    ...prev,
                    { studentCode: '', name: '' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-white dark:text-slate-950"
              >
                <Plus className="h-3 w-3" />
                Add Member
              </button>
            </div>
            <input
              id="stu-group-name"
              type="text"
              value={stuGroupName}
              onChange={(e) => setStuGroupName(e.target.value)}
              placeholder="e.g. Nalanda Robotics Alpha"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            {stuGroupMembers.length > 0 && (
              <div className="space-y-2">
                {stuGroupMembers.map((member, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr_auto] sm:items-center"
                  >
                    <input
                      type="text"
                      list="student-profiles-list"
                      aria-label={`Team Member ${idx + 1} Register No`}
                      value={member.studentCode}
                      onChange={(e) =>
                        handleManualGroupMemberCodeChange(idx, e.target.value)
                      }
                      placeholder="NCSCIENC2008"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono-tabular text-xs uppercase text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      aria-label={`Team Member ${idx + 1} Name`}
                      value={member.name}
                      onChange={(e) =>
                        setStuGroupMembers((prev) =>
                          prev.map((m, i) =>
                            i === idx ? { ...m, name: e.target.value } : m
                          )
                        )
                      }
                      placeholder="Member Full Name"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setStuGroupMembers((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      aria-label={`Remove team member ${idx + 1}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="stu-note"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Additional Note
            </label>
            <textarea
              id="stu-note"
              rows={2}
              value={stuNote}
              onChange={(e) => setStuNote(e.target.value)}
              placeholder="Project topic, equipment needed, or extra remarks..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStudentModalOpen(false)}
              className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={stuSaving}
              className="rounded-full bg-[#111318] px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
            >
              {stuSaving
                ? 'Saving...'
                : editingStudent
                ? 'Save Student'
                : 'Add Student'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
