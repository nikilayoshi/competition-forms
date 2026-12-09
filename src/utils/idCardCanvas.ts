import QRCode from 'qrcode';
import type { StudentProfile } from '../types.ts';

export type StudentCardProfile = Pick<
  StudentProfile,
  'studentCode' | 'name' | 'className' | 'examYear' | 'phone' | 'email'
>;

export interface IdCardLayoutSpec {
  width: number;
  height: number;
  kickerText: string;
  codeText: string;
  nameText: string;
  metaText: string;
  phoneText: string;
  emailText: string;
}

export function buildIdCardLayoutSpec(profile: StudentCardProfile): IdCardLayoutSpec {
  return {
    width: 1120,
    height: 396,
    kickerText: 'YOUR PERSONAL STUDENT ID',
    codeText: (profile.studentCode || '').trim().toUpperCase(),
    nameText: (profile.name || '').trim(),
    metaText: `${(profile.className || '').trim()} · Exam Year ${(profile.examYear || '').trim()}`,
    phoneText: (profile.phone || '').trim(),
    emailText: (profile.email || '').trim(),
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawEllipsisText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
): void {
  if (!text) return;
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  ctx.fillText(`${clipped}…`, x, y);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load QR code image for card export.'));
    img.src = src;
  });
}

export async function generateStudentIdCardDataUrl(
  profile: StudentCardProfile,
  qrDataUrl?: string
): Promise<string> {
  const spec = buildIdCardLayoutSpec(profile);
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available.');
  }

  // Transparent outer margin + crisp white pass card matching reference mockup
  ctx.clearRect(0, 0, spec.width, spec.height);

  const cardX = 8;
  const cardY = 8;
  const cardW = spec.width - 16;
  const cardH = spec.height - 16;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  // Left QR Box container
  const qrBoxSize = 292;
  const qrBoxX = cardX + 44;
  const qrBoxY = cardY + Math.round((cardH - qrBoxSize) / 2);

  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  let resolvedQrUrl = qrDataUrl;
  if (!resolvedQrUrl) {
    const targetUrl = `${window.location.origin}/student?id=${encodeURIComponent(
      spec.codeText
    )}`;
    resolvedQrUrl = await QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 1,
      color: { dark: '#111318', light: '#FFFFFF' },
    });
  }

  const qrImg = await loadImage(resolvedQrUrl);
  const qrPadding = 18;
  ctx.drawImage(
    qrImg,
    qrBoxX + qrPadding,
    qrBoxY + qrPadding,
    qrBoxSize - qrPadding * 2,
    qrBoxSize - qrPadding * 2
  );

  // Right text column matching reference typography & colors
  const textX = qrBoxX + qrBoxSize + 52;
  const maxTextWidth = cardX + cardW - textX - 44;

  // 1. Kicker: YOUR PERSONAL STUDENT ID
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 20px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
  drawEllipsisText(ctx, spec.kickerText, textX, qrBoxY + 12, maxTextWidth);

  // 2. Red Student Code (e.g. NCSCIENC2008)
  ctx.fillStyle = '#DC2626';
  const codeFontSize = spec.codeText.length > 14 ? 42 : 48;
  ctx.font = `800 ${codeFontSize}px "JetBrains Mono", ui-monospace, monospace`;
  drawEllipsisText(ctx, spec.codeText, textX, qrBoxY + 46, maxTextWidth);

  // 3. Bold Dark Name
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  drawEllipsisText(ctx, spec.nameText, textX, qrBoxY + 122, maxTextWidth);

  // 4. Class & Exam Year
  ctx.fillStyle = '#475569';
  ctx.font = '500 24px "DM Sans", system-ui, sans-serif';
  drawEllipsisText(ctx, spec.metaText, textX, qrBoxY + 168, maxTextWidth);

  // 5. Phone & Email
  ctx.fillStyle = '#475569';
  ctx.font = '500 22px "JetBrains Mono", "DM Sans", monospace';
  drawEllipsisText(ctx, spec.phoneText, textX, qrBoxY + 216, maxTextWidth);

  ctx.font = '500 22px "DM Sans", system-ui, sans-serif';
  drawEllipsisText(ctx, spec.emailText, textX, qrBoxY + 250, maxTextWidth);

  return canvas.toDataURL('image/png');
}

export async function downloadStudentIdCard(
  profile: StudentCardProfile,
  qrDataUrl?: string
): Promise<string> {
  const dataUrl = await generateStudentIdCardDataUrl(profile, qrDataUrl);
  const link = document.createElement('a');
  const safeCode = (profile.studentCode || 'student').trim().toUpperCase();
  link.href = dataUrl;
  link.download = `${safeCode}-id-card.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return dataUrl;
}
