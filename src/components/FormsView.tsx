import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FilePlus2,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { CompetitionForm, FolderNode, StudentEntry } from '../types.ts';
import {
  getFolderCategoryPath,
  getFormShareUrl,
} from '../utils/competitionLogic.ts';
import { Modal } from './Modal.tsx';

interface FormsViewProps {
  folders: FolderNode[];
  forms: CompetitionForm[];
  students: StudentEntry[];
  preselectedFolderId: string | null;
  onClearPreselectedFolder: () => void;
  onCreateForm: (payload: {
    folderId: string;
    title: string;
    description: string;
    rulesUrl: string;
    allowGroup: boolean;
    isActive: boolean;
  }) => Promise<CompetitionForm>;
  onUpdateForm: (
    id: string,
    payload: Partial<{
      folderId: string;
      title: string;
      description: string;
      rulesUrl: string;
      allowGroup: boolean;
      isActive: boolean;
    }>
  ) => Promise<void>;
  onDeleteForm: (id: string) => Promise<void>;
  onNavigate: (to: string) => void;
}

function formatDeadline(iso: string | null): string {
  if (!iso) return 'No deadline set';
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

export function FormsView({
  folders,
  forms,
  students,
  preselectedFolderId,
  onClearPreselectedFolder,
  onCreateForm,
  onUpdateForm,
  onDeleteForm,
  onNavigate,
}: FormsViewProps) {
  const folderOptions = useMemo(() => {
    return folders
      .map((f) => ({
        folder: f,
        path: getFolderCategoryPath(folders, f.id),
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }, [folders]);

  const [modalOpen, setModalOpen] = useState(Boolean(preselectedFolderId));
  const [editingForm, setEditingForm] = useState<CompetitionForm | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string>(
    preselectedFolderId || folderOptions[0]?.folder.id || ''
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [rulesUrl, setRulesUrl] = useState('');
  const [allowGroup, setAllowGroup] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  React.useEffect(() => {
    if (preselectedFolderId) {
      const target = folders.find((f) => f.id === preselectedFolderId);
      setEditingForm(null);
      setSelectedFolderId(preselectedFolderId);
      setTitle(target ? `${target.name} Registration` : '');
      setDescription(
        'Enter your details and choose when you can submit before the folder deadline.'
      );
      setRulesUrl('');
      setAllowGroup(false);
      setIsActive(true);
      setError('');
      setModalOpen(true);
      onClearPreselectedFolder();
    }
  }, [preselectedFolderId, folders, onClearPreselectedFolder]);

  const openNewFormModal = () => {
    setEditingForm(null);
    const defaultFolder = folderOptions[0]?.folder;
    setSelectedFolderId(defaultFolder?.id ?? '');
    setTitle('');
    setDescription(
      'Enter your details and choose when you can submit before the folder deadline.'
    );
    setRulesUrl('');
    setAllowGroup(false);
    setIsActive(true);
    setError('');
    setModalOpen(true);
  };

  const openEditFormModal = (form: CompetitionForm) => {
    setEditingForm(form);
    setSelectedFolderId(form.folderId);
    setTitle(form.title);
    setDescription(form.description);
    setRulesUrl(form.rulesUrl);
    setAllowGroup(Boolean(form.allowGroup));
    setIsActive(form.isActive);
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFolderId) {
      setError('Please select a target competition folder.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a form title.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      if (editingForm) {
        await onUpdateForm(editingForm.id, {
          folderId: selectedFolderId,
          title: title.trim(),
          description: description.trim(),
          rulesUrl: rulesUrl.trim(),
          allowGroup,
          isActive,
        });
      } else {
        await onCreateForm({
          folderId: selectedFolderId,
          title: title.trim(),
          description: description.trim(),
          rulesUrl: rulesUrl.trim(),
          allowGroup,
          isActive,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save form');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async (form: CompetitionForm) => {
    const shareUrl = getFormShareUrl(window.location.origin, form);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(form.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(form.id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Student Registration Forms
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create shareable single-submission links with Rules attachments and folder deadline guards.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewFormModal}
          className="inline-flex items-center gap-2 rounded-full bg-[#111318] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap self-start sm:self-auto dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
        >
          <FilePlus2 className="h-4 w-4 text-[#C3F44D] dark:text-emerald-600" />
          Create New Form
        </button>
      </div>

      {/* Included Fields Summary Banner */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#14171F]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Standard Student Form Fields & Protections
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Name · Class · Phone No · Gmail · Delivery Date & Time (strictly before folder deadline) · Additional Note · Rules Link · One submission per student
            </p>
          </div>
        </div>
      </div>

      {forms.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#14171F]">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            No registration forms created yet
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create a form for any competition folder to get a shareable link for students.
          </p>
          <button
            type="button"
            onClick={openNewFormModal}
            className="mt-4 rounded-full bg-[#111318] px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
          >
            Create First Form
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {forms.map((form) => {
            const targetFolder = folders.find((f) => f.id === form.folderId);
            const categoryPath = targetFolder
              ? getFolderCategoryPath(folders, targetFolder.id)
              : 'Deleted Folder';
            const submissionCount = students.filter(
              (s) => s.formId === form.id
            ).length;
            const shareUrl = getFormShareUrl(window.location.origin, form);

            return (
              <div
                key={form.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#14171F]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            form.isActive
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {form.isActive ? 'Accepting Responses' : 'Closed'}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span className="font-medium text-slate-500 tabular-nums dark:text-slate-400">
                          {submissionCount} submissions
                        </span>
                        {form.allowGroup && (
                          <>
                            <span aria-hidden="true" className="text-slate-400">
                              ·
                            </span>
                            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                              Group Registration Enabled
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="font-display mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                        {form.title}
                      </h3>

                      <button
                        type="button"
                        onClick={() =>
                          targetFolder &&
                          onNavigate(`/competitions/${targetFolder.id}`)
                        }
                        className="mt-1 text-left text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Folder: {categoryPath}
                      </button>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditFormModal(form)}
                        aria-label={`Edit '${form.title}'`}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteForm(form.id)}
                        aria-label={`Delete '${form.title}'`}
                        className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {form.description && (
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {form.description}
                    </p>
                  )}

                  <div className="mt-4 space-y-2 rounded-2xl bg-slate-50 p-3.5 text-xs dark:bg-slate-900/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">
                        Folder Deadline
                      </span>
                      <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200">
                        {formatDeadline(targetFolder?.deadline ?? null)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">
                        Rules Link
                      </span>
                      {form.rulesUrl ? (
                        <a
                          href={form.rulesUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Open Rules
                        </a>
                      ) : (
                        <span className="text-slate-400">Not attached</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                  <div className="min-w-0 flex-1 truncate rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono-tabular text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                    {shareUrl}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyLink(form)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#111318] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
                    >
                      {copiedId === form.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#C3F44D] dark:text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Link
                        </>
                      )}
                    </button>

                    <a
                      href={`/apply/${form.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/apply/${form.slug}`);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Form
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Form Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingForm ? 'Edit Student Form' : 'Create Student Registration Form'}
        subtitle="Submissions automatically save into the selected folder and allow only one entry per student."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="form-folder-select"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Destination Folder / Sub-Folder
            </label>
            <select
              id="form-folder-select"
              required
              value={selectedFolderId}
              onChange={(e) => setSelectedFolderId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {folderOptions.map(({ folder, path }) => (
                <option key={folder.id} value={folder.id}>
                  {path} {folder.deadline ? `(Due: ${formatDeadline(folder.deadline)})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="form-title-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Form Title
            </label>
            <input
              id="form-title-input"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Under-15 Web Design Registration"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="form-rules-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Competition Rules Link (URL)
            </label>
            <input
              id="form-rules-input"
              type="url"
              value={rulesUrl}
              onChange={(e) => setRulesUrl(e.target.value)}
              placeholder="https://example.com/competition-rules.pdf"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Students will see a Rules button that opens this link directly.
            </p>
          </div>

          <div>
            <label
              htmlFor="form-desc-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Instructions for Students
            </label>
            <textarea
              id="form-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <input
                id="form-allow-group"
                type="checkbox"
                checked={allowGroup}
                onChange={(e) => setAllowGroup(e.target.checked)}
                className="mt-0.5 rounded accent-indigo-600"
              />
              <span>
                Enable Group Name &amp; Team Member Registration
                <span className="mt-0.5 block font-normal text-slate-500 dark:text-slate-400">
                  Students can enter a Group Name and add teammates using each member&apos;s Register No (NCSCIENC...) and Name.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 border-t border-slate-200/80 pt-2.5 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded accent-emerald-600"
              />
              Form is active and accepting responses
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-[#111318] px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
            >
              {saving
                ? 'Saving...'
                : editingForm
                ? 'Save Form Changes'
                : 'Save & Generate Link'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
