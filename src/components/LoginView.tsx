import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api/client.ts';
import type { BrandSetting, HomeSlide, StudentProfile } from '../types.ts';
import {
  DEFAULT_BRAND_LOGO_URL,
  getOrderedActiveHomeSlides,
  HOME_SLIDE_INTERVAL_MS,
  resolveActiveBrandSetting,
  validateAdminAccessId,
} from '../utils/competitionLogic.ts';

interface LoginViewProps {
  hasAdminSession?: boolean;
  studentProfiles: StudentProfile[];
  homeSlides: HomeSlide[];
  brandSettings?: BrandSetting[];
  onStudentLogin: (profile: StudentProfile) => void;
  onAdminLogin: (adminId: string, adminName: string) => void;
  onBackToAdmin?: () => void;
}

export function LoginView({
  hasAdminSession = false,
  studentProfiles,
  homeSlides,
  brandSettings,
  onStudentLogin,
  onAdminLogin,
  onBackToAdmin,
}: LoginViewProps) {
  const [accessInput, setAccessInput] = useState('');
  const [hideInput, setHideInput] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const slides = useMemo(
    () => getOrderedActiveHomeSlides(homeSlides),
    [homeSlides]
  );

  const brand = useMemo(
    () => resolveActiveBrandSetting(brandSettings),
    [brandSettings]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [logoSrc, setLogoSrc] = useState(brand.logoUrl || DEFAULT_BRAND_LOGO_URL);

  useEffect(() => {
    setLogoSrc(brand.logoUrl || DEFAULT_BRAND_LOGO_URL);
  }, [brand.logoUrl]);

  // Preload all slideshow images so 2-second dissolves never stall
  useEffect(() => {
    slides.forEach((slide) => {
      if (!slide.imageUrl) return;
      const img = new Image();
      img.src = slide.imageUrl;
    });
  }, [slides]);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  // Reliably auto-advance background slide every 2 seconds
  useEffect(() => {
    if (slides.length <= 1) return;
    const interval = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, HOME_SLIDE_INTERVAL_MS);

    return () => window.clearInterval(interval);
  }, [slides.length]);

  const markImageFailed = (slideId: string) => {
    setFailedUrls((prev) => ({ ...prev, [slideId]: true }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = accessInput.trim();
    if (!trimmed) {
      setError('Please enter your Student ID or Coordinator Access ID.');
      return;
    }

    setError('');

    const adminCheck = validateAdminAccessId(trimmed);
    if (adminCheck.valid && adminCheck.adminName) {
      onAdminLogin(trimmed, adminCheck.adminName);
      return;
    }

    const cleanedCode = trimmed.toUpperCase();
    setLoading(true);
    try {
      const localMatch = studentProfiles.find(
        (p) => p.studentCode.trim().toUpperCase() === cleanedCode
      );
      if (localMatch) {
        onStudentLogin(localMatch);
        return;
      }

      const remoteProfile = await api.lookupStudentByCode(cleanedCode);
      onStudentLogin(remoteProfile);
    } catch {
      setError(
        'ID not recognized. Enter a valid Student ID (e.g. NCSCIENC2008) or authorized Coordinator Access ID.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-x-hidden bg-[#0D0305] text-white">
      {/* Unified Fullscreen Background Slideshow (auto-cycles every 2s across desktop & mobile) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        {slides.map((slide, idx) => {
          const isCurrent = idx === activeIndex;
          const isBroken = Boolean(failedUrls[slide.id]);
          return (
            <div
              key={slide.id}
              data-slide-active={isCurrent ? 'true' : 'false'}
              className={`absolute inset-0 transition-opacity duration-500 ease-in-out ${
                isCurrent ? 'z-[1] opacity-100' : 'z-0 opacity-0'
              }`}
            >
              {!isBroken ? (
                <img
                  src={slide.imageUrl}
                  alt={slide.title}
                  referrerPolicy="no-referrer"
                  loading="eager"
                  fetchPriority={idx === 0 ? 'high' : 'auto'}
                  decoding="sync"
                  onError={() => markImageFailed(slide.id)}
                  className={`h-full w-full object-cover object-center transition-transform duration-[5000ms] ease-linear ${
                    isCurrent ? 'scale-[1.04]' : 'scale-100'
                  }`}
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#6E0D18] via-[#2C050A] to-[#0D0305]" />
              )}
            </div>
          );
        })}

        {/* Light Cinema Scrim — lets the 2-second campus transition shine clearly behind the glass card */}
        <div className="absolute inset-0 z-[2] bg-gradient-to-b from-[#090204]/60 via-[#090204]/28 to-[#090204]/65" />
      </div>

      {/* Foreground Content Layer */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1380px] flex-1 flex-col px-4 py-5 sm:px-8 sm:py-7">
        {/* Clean Top Brand Bar with NCSS WebP Logo stored in Database */}
        <header className="flex items-center justify-between gap-3">
          <a href="/" className="flex items-center gap-3 min-w-0">
            <img
              src={logoSrc}
              alt="Nalanda College Science Society Logo"
              onError={() => {
                if (logoSrc !== DEFAULT_BRAND_LOGO_URL) {
                  setLogoSrc(DEFAULT_BRAND_LOGO_URL);
                }
              }}
              className="h-11 w-11 shrink-0 rounded-xl border border-white/40 bg-white/95 p-1 object-contain shadow-md backdrop-blur-md"
            />
            <div className="min-w-0">
              <div className="font-display truncate text-sm font-bold tracking-tight text-white drop-shadow-sm sm:text-base">
                {brand.societyName}
              </div>
              <div className="truncate text-[11px] font-medium text-red-100/90 drop-shadow-sm">
                {brand.locationText}
              </div>
            </div>
          </a>

          {hasAdminSession && onBackToAdmin && (
            <button
              type="button"
              onClick={onBackToAdmin}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-xl transition-colors hover:bg-white/22 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to Coordinator Console</span>
              <span className="sm:hidden">Console</span>
            </button>
          )}
        </header>

        {/* Centered Frosted Glassmorphic Sign-In Card (Desktop & Mobile) */}
        <main className="flex flex-1 items-center justify-center py-6">
          <section
            aria-label="Portal Sign In"
            className="w-full max-w-[430px] rounded-[28px] border border-white/30 bg-[#140408]/45 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.62)] ring-1 ring-inset ring-white/15 backdrop-blur-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-red-200 uppercase">
                  NCSS · Portal Access
                </p>
                <h1 className="font-display mt-0.5 text-2xl font-bold tracking-tight text-white">
                  Portal Sign In
                </h1>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/12 text-white backdrop-blur-md">
                <ShieldCheck className="h-5 w-5" />
              </span>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-white/85">
              Enter your Student ID (
              <span className="font-mono-tabular font-semibold text-white">
                NCSCIENC...
              </span>
              ) or Coordinator Access ID to continue.
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl border border-red-300/40 bg-red-950/75 px-3.5 py-2.5 text-xs font-medium text-red-100 backdrop-blur-md"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="unified-portal-id"
                  className="mb-1.5 block text-xs font-semibold text-white/95"
                >
                  Student ID or Access ID
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-white/70">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <input
                    id="unified-portal-id"
                    type={hideInput ? 'password' : 'text'}
                    required
                    autoComplete="off"
                    autoCapitalize="characters"
                    value={accessInput}
                    onChange={(e) => {
                      setAccessInput(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Enter ID (e.g. NCSCIENC2008)"
                    className="min-h-[48px] w-full rounded-2xl border border-white/30 bg-white/14 py-3 pr-11 pl-10 font-mono-tabular text-sm font-semibold text-white placeholder:font-sans placeholder:font-normal placeholder:text-white/60 outline-none backdrop-blur-md transition-colors focus:border-white focus:bg-white/20"
                  />
                  <button
                    type="button"
                    onClick={() => setHideInput((v) => !v)}
                    aria-label={hideInput ? 'Show ID' : 'Hide ID'}
                    className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-white/75 transition-colors hover:bg-white/15 hover:text-white"
                  >
                    {hideInput ? (
                      <Eye className="h-4 w-4" />
                    ) : (
                      <EyeOff className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-[#6E0D18] shadow-lg transition-all hover:bg-red-50 active:scale-[0.99] disabled:opacity-60 whitespace-nowrap"
              >
                {loading ? 'Verifying ID...' : 'Continue to Portal'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </section>
        </main>
      </div>
    </div>
  );
}
