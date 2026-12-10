import React, { useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  ImagePlus,
  Link2,
  Megaphone,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { CompetitionForm, CompetitionPost } from '../types.ts';
import { getFormShareUrl } from '../utils/competitionLogic.ts';
import { Modal } from './Modal.tsx';

interface NewCompetitionsViewProps {
  posts: CompetitionPost[];
  forms: CompetitionForm[];
  onCreatePost: (payload: {
    title: string;
    category: string;
    description: string;
    imageUrl: string;
    rulesUrl: string;
    registrationFormUrl?: string;
    startDate: string | null;
    deadline: string | null;
    isActive: boolean;
  }) => Promise<CompetitionPost>;
  onUpdatePost: (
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
  ) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
  onOpenStudentAvailable: () => void;
}

function formatDateOnly(iso: string | null): string {
  if (!iso) return 'Not set';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso.trim())
    ? new Date(`${iso.trim()}T00:00:00`)
    : new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDeadline(iso: string | null): string {
  if (!iso) return 'Not set';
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

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function estimateDataUrlKb(dataUrl: string): number {
  if (!dataUrl.startsWith('data:')) return 0;
  const base64 = dataUrl.split(',')[1] ?? '';
  return Math.max(1, Math.round((base64.length * 0.75) / 1024));
}

async function convertImageFileToWebp(file: File): Promise<{
  dataUrl: string;
  sizeKb: number;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const tryEncode = (maxWidth: number, quality: number) => {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Could not initialize image canvas.');
          }
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/webp', quality);
          return {
            dataUrl,
            sizeKb: estimateDataUrlKb(dataUrl),
            width,
            height,
          };
        };

        try {
          const attempts: [number, number][] = [
            [1080, 0.84],
            [960, 0.75],
            [800, 0.68],
            [680, 0.56],
          ];
          let best = tryEncode(1080, 0.84);
          for (const [w, q] of attempts) {
            best = tryEncode(w, q);
            if (best.sizeKb <= 280) break;
          }
          resolve(best);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Could not read uploaded image file.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to load image file.'));
    reader.readAsDataURL(file);
  });
}

export function NewCompetitionsView({
  posts,
  forms,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
  onOpenStudentAvailable,
}: NewCompetitionsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<CompetitionPost | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [webpMeta, setWebpMeta] = useState('');
  const [convertingImage, setConvertingImage] = useState(false);
  const [rulesUrl, setRulesUrl] = useState('');
  const [registrationFormUrl, setRegistrationFormUrl] = useState('');
  const [startDate, setStartDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const openCreateModal = () => {
    setEditingPost(null);
    setTitle('');
    setCategory('');
    setDescription('');
    setImageUrl('');
    setWebpMeta('');
    setRulesUrl('');
    setRegistrationFormUrl('');
    setStartDate('');
    setDeadline('');
    setIsActive(true);
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (post: CompetitionPost) => {
    setEditingPost(post);
    setTitle(post.title);
    setCategory(post.category);
    setDescription(post.description);
    setImageUrl(post.imageUrl || '');
    setWebpMeta(
      post.imageUrl?.startsWith('data:image/webp')
        ? `WebP (${estimateDataUrlKb(post.imageUrl)} KB)`
        : ''
    );
    setRulesUrl(post.rulesUrl);
    setRegistrationFormUrl(post.registrationFormUrl || '');
    setStartDate(post.startDate ? post.startDate.slice(0, 10) : '');
    setDeadline(toDatetimeLocalValue(post.deadline));
    setIsActive(post.isActive);
    setError('');
    setModalOpen(true);
  };

  const processFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP, etc.).');
      return;
    }
    setConvertingImage(true);
    setError('');
    try {
      const converted = await convertImageFileToWebp(file);
      setImageUrl(converted.dataUrl);
      setWebpMeta(
        `Converted to WebP · ${converted.width}×${converted.height} · ${converted.sizeKb} KB`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image conversion failed.');
    } finally {
      setConvertingImage(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !category.trim()) {
      setError('Competition Title and Category are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editingPost) {
        await onUpdatePost(editingPost.id, {
          title: title.trim(),
          category: category.trim(),
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          rulesUrl: rulesUrl.trim(),
          registrationFormUrl: registrationFormUrl.trim(),
          startDate: startDate.trim() || null,
          deadline: deadline.trim() || null,
          isActive,
        });
      } else {
        await onCreatePost({
          title: title.trim(),
          category: category.trim(),
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          rulesUrl: rulesUrl.trim(),
          registrationFormUrl: registrationFormUrl.trim(),
          startDate: startDate.trim() || null,
          deadline: deadline.trim() || null,
          isActive,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save competition post.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            New Competitions (Student Feed)
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Publish competitions with WebP-converted images, categories, and rules links to Firebase. Students apply via WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenStudentAvailable}
            className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <Eye className="h-4 w-4" />
            Preview Available Feed
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-full bg-[#111318] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950"
          >
            <Plus className="h-4 w-4 text-[#C3F44D] dark:text-emerald-600" />
            Publish New Competition
          </button>
        </div>
      </div>

      {posts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#14171F]">
          <Megaphone className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="font-display mt-3 text-lg font-bold text-slate-900 dark:text-white">
            No competitions published yet
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Upload a competition banner (automatically converted to WebP), set category and rules link, and publish.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 rounded-full bg-[#111318] px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
          >
            Publish First Competition
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {posts.map((post) => (
            <article
              key={post.id}
              className="flex flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-[#14171F]"
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
                {post.imageUrl ? (
                  <img
                    src={post.imageUrl}
                    alt={post.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 to-slate-700 text-xs font-medium text-slate-300">
                    {post.category}
                  </div>
                )}
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      post.isActive
                        ? 'bg-[#C3F44D] text-slate-950'
                        : 'bg-slate-900/80 text-white'
                    }`}
                  >
                    {post.isActive ? 'Visible to Students' : 'Hidden'}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="text-xs font-bold text-red-600 dark:text-red-400">
                    {post.category}
                  </div>
                  <h2 className="font-display mt-1 text-lg font-bold text-slate-900 dark:text-white">
                    {post.title}
                  </h2>
                  {post.description && (
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {post.description}
                    </p>
                  )}

                  <div className="mt-4 space-y-1.5 rounded-2xl bg-slate-50 p-3 text-xs dark:bg-slate-900/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <CalendarDays className="h-3.5 w-3.5" />
                        Start Date
                      </span>
                      <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200">
                        {formatDateOnly(post.startDate)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <CalendarClock className="h-3.5 w-3.5" />
                        Deadline
                      </span>
                      <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200">
                        {formatDeadline(post.deadline)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-3">
                    {post.rulesUrl ? (
                      <a
                        href={post.rulesUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Rules Link
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">No rules link</span>
                    )}

                    {post.registrationFormUrl && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        Form Attached
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(post)}
                      aria-label={`Edit '${post.title}'`}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePost(post.id)}
                      aria-label={`Delete '${post.title}'`}
                      className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / Edit Competition Post Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPost ? 'Edit Competition Post' : 'Publish New Competition'}
        subtitle="Uploaded images automatically convert to WebP and save directly to the database."
      >
        <form onSubmit={handleSave} className="max-h-[75vh] space-y-3.5 overflow-y-auto pr-1">
          {error && (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="post-title"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Competition Title *
            </label>
            <input
              id="post-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. All-Island Robotics Innovation Challenge"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="post-category"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Competition Category * (Sent in student WhatsApp message)
            </label>
            <input
              id="post-category"
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Robotics & Embedded Systems"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          {/* Image Upload -> WebP Converter */}
          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Competition Banner Image (Auto-converts to WebP)
            </span>

            {imageUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 dark:border-slate-700">
                <img
                  src={imageUrl}
                  alt="Competition banner preview"
                  className="aspect-[16/9] w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setWebpMeta('');
                  }}
                  aria-label="Remove banner image"
                  className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-600"
                >
                  <X className="h-3 w-3" />
                  Remove
                </button>
                {webpMeta && (
                  <div className="flex items-center gap-1.5 bg-slate-950/85 px-3 py-1.5 text-[11px] font-semibold text-[#C3F44D]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{webpMeta}</span>
                  </div>
                )}
              </div>
            ) : (
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition-colors hover:border-slate-900 hover:bg-slate-100/70 dark:border-slate-700 dark:bg-slate-900/50 dark:hover:border-slate-500"
              >
                <ImagePlus className="h-7 w-7 text-slate-400" />
                <span className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {convertingImage
                    ? 'Converting image to WebP...'
                    : 'Click to upload or drag & drop image'}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  PNG, JPG, or WebP — automatically converted to WebP for database storage
                </span>
                <input
                  id="post-image-file"
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            )}

            <div className="mt-2">
              <input
                id="post-image-url"
                type="text"
                value={imageUrl.startsWith('data:') ? '' : imageUrl}
                onChange={(e) => {
                  setImageUrl(e.target.value);
                  setWebpMeta('');
                }}
                placeholder="Or paste an external image URL (https://...)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="post-rules-url"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Rules Link (URL)
            </label>
            <input
              id="post-rules-url"
              type="url"
              value={rulesUrl}
              onChange={(e) => setRulesUrl(e.target.value)}
              placeholder="https://example.com/competition-rules"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-2 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 dark:border-indigo-900/50 dark:bg-indigo-950/20">
            <label
              htmlFor="post-form-url"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              <Link2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Competition Registration Form Link (Optional)
            </label>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Pick one of your competition forms or paste a form link. Students clicking Apply Now can open &amp; submit this form directly inside the portal or contact coordinators via WhatsApp.
            </p>

            {forms.length > 0 && (
              <select
                aria-label="Choose existing competition form"
                value=""
                onChange={(e) => {
                  const selectedSlug = e.target.value;
                  const matched = forms.find((f) => f.slug === selectedSlug);
                  if (matched && typeof window !== 'undefined') {
                    setRegistrationFormUrl(
                      getFormShareUrl(window.location.origin, matched)
                    );
                  }
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="">Quick-select a created competition form...</option>
                {forms.map((f) => (
                  <option key={f.id} value={f.slug}>
                    {f.title} (/apply/{f.slug})
                  </option>
                ))}
              </select>
            )}

            <input
              id="post-form-url"
              type="text"
              value={registrationFormUrl}
              onChange={(e) => setRegistrationFormUrl(e.target.value)}
              placeholder="Paste /apply/... link or external Google Form URL"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="post-start-date"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Start Date
              </label>
              <input
                id="post-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="post-deadline"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Apply Deadline
              </label>
              <input
                id="post-deadline"
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="post-desc"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Description
            </label>
            <textarea
              id="post-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Eligibility, competition rounds, team rules, and details..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded accent-emerald-600"
            />
            Show in Student &quot;Available Competitions&quot;
          </label>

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
              disabled={saving || convertingImage}
              className="rounded-full bg-[#111318] px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
            >
              {saving
                ? 'Saving...'
                : editingPost
                ? 'Save Changes'
                : 'Publish Competition'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
