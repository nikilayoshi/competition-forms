import { getAnalytics, isSupported } from 'firebase/analytics';
import { initializeApp } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import type {
  AppDatabase,
  BrandSetting,
  CompetitionForm,
  CompetitionPost,
  FolderNode,
  HomeSlide,
  StudentEntry,
  StudentIdInviteLink,
  StudentProfile,
} from '../types.ts';

const firebaseConfig = {
  apiKey: 'AIzaSyB3ODGYohpLGfaiccBwiuG2BUwS6CAhjeg',
  authDomain: 'competition-manage.firebaseapp.com',
  projectId: 'competition-manage',
  storageBucket: 'competition-manage.firebasestorage.app',
  messagingSenderId: '105087082536',
  appId: '1:105087082536:web:c8679d1bd96aba954d551d',
  measurementId: 'G-YJ6T0WKGHW',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const firestoreDb = getFirestore(firebaseApp);

if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) => {
      if (supported) {
        getAnalytics(firebaseApp);
      }
    })
    .catch(() => {
      // Analytics unsupported in headless/restricted contexts
    });
}

export type CollectionKey = keyof AppDatabase;

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

export async function fetchFirestoreDatabase(): Promise<AppDatabase> {
  const [
    foldersSnap,
    studentsSnap,
    formsSnap,
    profilesSnap,
    postsSnap,
    invitesSnap,
    slidesSnap,
    brandSnap,
  ] = await Promise.all([
    getDocs(collection(firestoreDb, 'folders')),
    getDocs(collection(firestoreDb, 'students')),
    getDocs(collection(firestoreDb, 'forms')),
    getDocs(collection(firestoreDb, 'studentProfiles')),
    getDocs(collection(firestoreDb, 'competitionPosts')),
    getDocs(collection(firestoreDb, 'idInviteLinks')),
    getDocs(collection(firestoreDb, 'homeSlides')),
    getDocs(collection(firestoreDb, 'brandSettings')),
  ]);

  return {
    folders: foldersSnap.docs.map((d) => ({
      ...(d.data() as FolderNode),
      startDate: (d.data() as FolderNode).startDate ?? null,
      deadline: (d.data() as FolderNode).deadline ?? null,
    })),
    students: studentsSnap.docs.map((d) => d.data() as StudentEntry),
    forms: formsSnap.docs.map((d) => d.data() as CompetitionForm),
    studentProfiles: profilesSnap.docs.map((d) => d.data() as StudentProfile),
    competitionPosts: postsSnap.docs.map((d) => d.data() as CompetitionPost),
    idInviteLinks: invitesSnap.docs.map((d) => d.data() as StudentIdInviteLink),
    homeSlides: slidesSnap.docs.map((d) => d.data() as HomeSlide),
    brandSettings: brandSnap.docs.map((d) => d.data() as BrandSetting),
  };
}

export async function upsertFirestoreDoc(
  col: CollectionKey,
  id: string,
  data: Record<string, unknown>
): Promise<void> {
  await setDoc(doc(firestoreDb, col, id), stripUndefined(data), { merge: true });
}

export async function removeFirestoreDoc(
  col: CollectionKey,
  id: string
): Promise<void> {
  await deleteDoc(doc(firestoreDb, col, id));
}

export async function removeFirestoreDocsBatch(
  deletes: { col: CollectionKey; id: string }[]
): Promise<void> {
  if (deletes.length === 0) return;
  const chunkSize = 400;
  for (let i = 0; i < deletes.length; i += chunkSize) {
    const chunk = deletes.slice(i, i + chunkSize);
    const batch = writeBatch(firestoreDb);
    for (const item of chunk) {
      batch.delete(doc(firestoreDb, item.col, item.id));
    }
    await batch.commit();
  }
}

export function subscribeFirestoreCollections(
  onUpdate: (partial: Partial<AppDatabase>) => void,
  onStatus?: (connected: boolean) => void
): () => void {
  const unsubscribers: (() => void)[] = [];
  let active = true;

  const listen = <T>(key: CollectionKey) => {
    const unsub = onSnapshot(
      collection(firestoreDb, key),
      (snap) => {
        if (!active) return;
        onStatus?.(true);
        const items = snap.docs.map((d) => d.data() as T);
        onUpdate({ [key]: items } as Partial<AppDatabase>);
      },
      (err) => {
        console.warn(`Firestore listener warning (${key}):`, err.message);
        onStatus?.(false);
      }
    );
    unsubscribers.push(unsub);
  };

  listen<FolderNode>('folders');
  listen<StudentEntry>('students');
  listen<CompetitionForm>('forms');
  listen<StudentProfile>('studentProfiles');
  listen<CompetitionPost>('competitionPosts');
  listen<StudentIdInviteLink>('idInviteLinks');
  listen<HomeSlide>('homeSlides');
  listen<BrandSetting>('brandSettings');

  return () => {
    active = false;
    for (const unsub of unsubscribers) unsub();
  };
}
