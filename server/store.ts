import fs from 'fs';
import path from 'path';
import {
  fetchFirestoreDatabase,
  removeFirestoreDoc,
  removeFirestoreDocsBatch,
  upsertFirestoreDoc,
  type CollectionKey,
} from '../src/lib/firebase.ts';
import type { AppDatabase, BrandSetting } from '../src/types.ts';
import {
  DEFAULT_BRAND_SETTING,
  DEFAULT_HOME_SLIDES,
} from '../src/utils/competitionLogic.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const LOGO_WEBP_PATH = path.resolve(process.cwd(), 'public', 'assets', 'ncss-logo.webp');

let homeSlidesSeeded = false;
let brandLogoSeeded = false;

function buildWebpBrandSetting(): BrandSetting {
  try {
    if (fs.existsSync(LOGO_WEBP_PATH)) {
      const buf = fs.readFileSync(LOGO_WEBP_PATH);
      return {
        ...DEFAULT_BRAND_SETTING,
        logoUrl: `data:image/webp;base64,${buf.toString('base64')}`,
        updatedAt: new Date().toISOString(),
      };
    }
  } catch {
    // Fall back to static WebP URL
  }
  return { ...DEFAULT_BRAND_SETTING };
}

export function createEmptyDatabase(): AppDatabase {
  return {
    folders: [],
    students: [],
    forms: [],
    studentProfiles: [],
    competitionPosts: [],
    idInviteLinks: [],
    homeSlides: [...DEFAULT_HOME_SLIDES],
    brandSettings: [buildWebpBrandSetting()],
  };
}

function readLocalCache(): AppDatabase {
  if (!fs.existsSync(DB_PATH)) {
    return createEmptyDatabase();
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    return {
      folders: Array.isArray(parsed.folders)
        ? parsed.folders.map((f) => ({
            ...f,
            startDate: f.startDate ?? null,
            deadline: f.deadline ?? null,
          }))
        : [],
      students: Array.isArray(parsed.students) ? parsed.students : [],
      forms: Array.isArray(parsed.forms) ? parsed.forms : [],
      studentProfiles: Array.isArray(parsed.studentProfiles)
        ? parsed.studentProfiles
        : [],
      competitionPosts: Array.isArray(parsed.competitionPosts)
        ? parsed.competitionPosts
        : [],
      idInviteLinks: Array.isArray(parsed.idInviteLinks)
        ? parsed.idInviteLinks
        : [],
      homeSlides:
        Array.isArray(parsed.homeSlides) && parsed.homeSlides.length > 0
          ? parsed.homeSlides
          : [...DEFAULT_HOME_SLIDES],
      brandSettings:
        Array.isArray(parsed.brandSettings) && parsed.brandSettings.length > 0
          ? parsed.brandSettings
          : [buildWebpBrandSetting()],
    };
  } catch {
    return createEmptyDatabase();
  }
}

function writeLocalCache(db: AppDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export async function loadDatabase(): Promise<AppDatabase> {
  try {
    const remote = await fetchFirestoreDatabase();
    if (!homeSlidesSeeded && remote.homeSlides.length === 0) {
      homeSlidesSeeded = true;
      await Promise.all(
        DEFAULT_HOME_SLIDES.map((slide) =>
          upsertFirestoreDoc('homeSlides', slide.id, { ...slide })
        )
      );
      remote.homeSlides = [...DEFAULT_HOME_SLIDES];
    } else if (remote.homeSlides.length > 0) {
      homeSlidesSeeded = true;
    }

    const existingBrand = remote.brandSettings.find((b) => b.id === 'brand');
    if (
      !brandLogoSeeded &&
      (!existingBrand || !existingBrand.logoUrl?.startsWith('data:image/webp'))
    ) {
      brandLogoSeeded = true;
      const seededBrand = buildWebpBrandSetting();
      await upsertFirestoreDoc('brandSettings', seededBrand.id, { ...seededBrand });
      remote.brandSettings = [seededBrand];
    } else if (existingBrand) {
      brandLogoSeeded = true;
    }

    writeLocalCache(remote);
    return remote;
  } catch (err) {
    console.warn('Firestore read fallback to local cache:', err);
    return readLocalCache();
  }
}

export async function saveRecord(
  col: CollectionKey,
  id: string,
  data: Record<string, unknown>,
  dbSnapshot?: AppDatabase
): Promise<void> {
  await upsertFirestoreDoc(col, id, data);
  if (dbSnapshot) {
    writeLocalCache(dbSnapshot);
  }
}

export async function deleteRecord(
  col: CollectionKey,
  id: string,
  dbSnapshot?: AppDatabase
): Promise<void> {
  await removeFirestoreDoc(col, id);
  if (dbSnapshot) {
    writeLocalCache(dbSnapshot);
  }
}

export async function deleteRecordsBatch(
  deletes: { col: CollectionKey; id: string }[],
  dbSnapshot?: AppDatabase
): Promise<void> {
  await removeFirestoreDocsBatch(deletes);
  if (dbSnapshot) {
    writeLocalCache(dbSnapshot);
  }
}
