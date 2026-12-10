import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { HomeSlide } from '../types.ts';
import { Modal } from './Modal.tsx';

interface HomeSlidesModalProps {
  open: boolean;
  onClose: () => void;
  slides: HomeSlide[];
  onCreateSlide: (payload: {
    title: string;
    subtitle: string;
    imageUrl: string;
    order?: number;
    isActive?: boolean;
  }) => Promise<HomeSlide>;
  onUpdateSlide: (
    id: string,
    payload: Partial<{
      title: string;
      subtitle: string;
      imageUrl: string;
      order: number;
      isActive: boolean;
    }>
  ) => Promise<void>;
  onDeleteSlide: (id: string) => Promise<void>;
}

function estimateDataUrlKb(dataUrl: string): number {
  if (!dataUrl.startsWith('data:')) return 0;
  const base64 = dataUrl.split(',')[1] ?? '';
  return Math.max(1, Math.round((base64.length * 0.75) / 1024));
}

async function convertSlideImageToWebp(file: File): Promise<{
  dataUrl: string;
  sizeKb: number;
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
          if (!ctx) throw new Error('Canvas unavailable.');
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/webp', quality);
          return { dataUrl, sizeKb: estimateDataUrlKb(dataUrl) };
        };

        try {
          let best = tryEncode(1280, 0.8);
          for (const [w, q] of [
            [1280, 0.78],
            [1080, 0.72],
            [860, 0.65],
          ] as [number, number][]) {
            best = tryEncode(w, q);
            if (best.sizeKb <= 260) break;
          }
          resolve(best);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Could not read uploaded image.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to load image file.'));
    reader.readAsDataURL(file);
  });
}

export function HomeSlidesModal({
  open,
  onClose,
  slides,
  onCreateSlide,
  onUpdateSlide,
  onDeleteSlide,
}: HomeSlidesModalProps) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [webpInfo, setWebpInfo] = useState('');
  const [converting, setConverting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Replace / edit state for any existing hero slide
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editWebpInfo, setEditWebpInfo] = useState('');
  const [editConverting, setEditConverting] = useState(false);
  const [editSaving, setEditSaving] = useState(false);

  const sortedSlides = [...slides].sort((a, b) => a.order - b.order);

  const startEditingSlide = (slide: HomeSlide) => {
    setEditingSlideId(slide.id);
    setEditTitle(slide.title);
    setEditSubtitle(slide.subtitle);
    setEditImageUrl(slide.imageUrl);
    setEditWebpInfo('');
    setError('');
  };

  const handleReplaceFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please pick a PNG, JPG, or WebP image file.');
      return;
    }
    setEditConverting(true);
    setError('');
    try {
      const converted = await convertSlideImageToWebp(file);
      setEditImageUrl(converted.dataUrl);
      setEditWebpInfo(`Converted replacement to WebP (${converted.sizeKb} KB)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'WebP conversion failed.');
    } finally {
      setEditConverting(false);
    }
  };

  const handleSaveEditedSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlideId || !editTitle.trim() || !editImageUrl.trim()) {
      setError('Slide title and image are required.');
      return;
    }
    setEditSaving(true);
    setError('');
    try {
      await onUpdateSlide(editingSlideId, {
        title: editTitle.trim(),
        subtitle: editSubtitle.trim(),
        imageUrl: editImageUrl.trim(),
      });
      setEditingSlideId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update slide.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please pick a PNG, JPG, or WebP image file.');
      return;
    }
    setConverting(true);
    setError('');
    try {
      const converted = await convertSlideImageToWebp(file);
      setImageUrl(converted.dataUrl);
      setWebpInfo(`Converted to fast WebP (${converted.sizeKb} KB)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'WebP conversion failed.');
    } finally {
      setConverting(false);
    }
  };

  const handleAddSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !imageUrl.trim()) {
      setError('Slide title and a WebP image or URL are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onCreateSlide({
        title: title.trim(),
        subtitle: subtitle.trim(),
        imageUrl: imageUrl.trim(),
        order: sortedSlides.length + 1,
        isActive: true,
      });
      setTitle('');
      setSubtitle('');
      setImageUrl('');
      setWebpInfo('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save slide.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Home Hero Slideshow (5s Auto-Cycle)"
      subtitle="Upload, replace, hide, or add WebP background photos. Slides automatically change every 5 seconds on Home & Sign In."
      maxWidthClass="max-w-3xl"
    >
      <div className="max-h-[76vh] space-y-5 overflow-y-auto pr-1">
        {error && (
          <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Active & Saved Slides */}
        <div className="space-y-2.5">
          {sortedSlides.map((slide, idx) => {
            const isEditing = editingSlideId === slide.id;
            return (
              <div
                key={slide.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={slide.imageUrl}
                      alt={slide.title}
                      className="h-16 w-28 shrink-0 rounded-xl bg-slate-900 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-[11px] font-bold text-slate-400">
                          0{idx + 1}
                        </span>
                        <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {slide.title}
                        </h3>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {slide.subtitle || slide.imageUrl}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        isEditing ? setEditingSlideId(null) : startEditingSlide(slide)
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Pencil className="h-3 w-3" />
                      {isEditing ? 'Cancel' : 'Change Image'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateSlide(slide.id, { isActive: !slide.isActive })
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
                        slide.isActive
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {slide.isActive ? (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Active
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Hidden
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteSlide(slide.id)}
                      aria-label={`Delete slide ${slide.title}`}
                      className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <form
                    onSubmit={handleSaveEditedSlide}
                    className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-950/50"
                  >
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Slide title"
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={editSubtitle}
                        onChange={(e) => setEditSubtitle(e.target.value)}
                        placeholder="Caption subtitle"
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                        <ImagePlus className="h-4 w-4 text-slate-400" />
                        {editConverting
                          ? 'Converting to WebP...'
                          : 'Upload Replacement Photo (Auto-WebP)'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleReplaceFileChange}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="text"
                        value={editImageUrl.startsWith('data:') ? '' : editImageUrl}
                        onChange={(e) => {
                          setEditImageUrl(e.target.value);
                          setEditWebpInfo('');
                        }}
                        placeholder="Or paste replacement WebP / image URL..."
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    {editWebpInfo && (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {editWebpInfo}
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingSlideId(null)}
                        className="rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={editSaving || editConverting}
                        className="rounded-full bg-[#111318] px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
                      >
                        {editSaving ? 'Saving...' : 'Save Slide Image'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>

        {/* Add Slide Form */}
        <form
          onSubmit={handleAddSlide}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40"
        >
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Add New Hero Slide (Auto-converts to WebP)
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Slide title (e.g. Annual Science Exhibition)"
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Short caption subtitle..."
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          {imageUrl ? (
            <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
              <img
                src={imageUrl}
                alt="New slide preview"
                className="aspect-[16/7] w-full object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setImageUrl('');
                  setWebpInfo('');
                }}
                aria-label="Remove slide preview"
                className="absolute top-2 right-2 rounded-full bg-black/75 p-1.5 text-white hover:bg-red-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              {webpInfo && (
                <div className="flex items-center gap-1.5 bg-slate-950 px-3 py-1 text-[11px] font-semibold text-[#C3F44D]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {webpInfo}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                <ImagePlus className="h-4 w-4 text-slate-400" />
                {converting ? 'Converting to WebP...' : 'Upload Image (Auto-WebP)'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Or paste WebP / image URL..."
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || converting}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111318] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" />
              {saving ? 'Saving Slide...' : 'Add Slide to Database'}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
