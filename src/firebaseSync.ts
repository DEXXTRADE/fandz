import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import {
  initializeFirestore,
  doc,
  collection,
  getDocs,
  getDocFromServer,
  setDoc,
  deleteDoc,
  onSnapshot,
  limit,
  query,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  isMediaDocSlot,
  type MediaSlotId,
  type StoryConfig,
  DEFAULT_STORY_CONFIG,
  splitConfigForFirestore,
  combineFirestoreStory,
  formatFirebaseSyncError,
} from './storyLogic';

// User-provided Firebase configuration (fandz-63248)
export const firebaseConfig = {
  apiKey: 'AIzaSyA2C5QS19aMQaBe1xfJSmJdTfhNDEcmRxk',
  authDomain: 'fandz-63248.firebaseapp.com',
  projectId: 'fandz-63248',
  storageBucket: 'fandz-63248.firebasestorage.app',
  messagingSenderId: '398730755949',
  appId: '1:398730755949:web:eb800e2d19b5eea678e464',
  measurementId: 'G-134CGVF1Y6',
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  projectId: string;
}

export interface FirebaseSyncStatus {
  connected: boolean;
  projectId: string;
  message: string;
  isError: boolean;
  lastSyncedAt: string | null;
}

const STORY_COLLECTION = 'stories';
const STORY_DOC_ID = 'main';
const MEDIA_SUBCOLLECTION = 'media';

const app: FirebaseApp = initializeApp(firebaseConfig);
const db: Firestore = initializeFirestore(app, {
  experimentalForceLongPolling: true,
});
let analytics: Analytics | null = null;
const syncedMediaValues = new Map<string, string>();
let knownExistingMediaSlots = new Set<string>();

isAnalyticsSupported()
  .then((supported) => {
    if (supported) {
      analytics = getAnalytics(app);
    }
  })
  .catch(() => {
    analytics = null;
  });

const syncStatus: FirebaseSyncStatus = {
  connected: false,
  projectId: firebaseConfig.projectId,
  message: 'Menghubungkan ke Firebase...',
  isError: false,
  lastSyncedAt: null,
};

const statusListeners = new Set<(status: FirebaseSyncStatus) => void>();

function notifyStatus(patch: Partial<FirebaseSyncStatus>) {
  Object.assign(syncStatus, patch);
  const snapshot = { ...syncStatus };
  statusListeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // ignore subscriber errors
    }
  });
}

function withTimeout<T>(promise: Promise<T>, ms = 25000, label = 'Operasi Firestore timeout'): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} (timeout)`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function runInSmallBatches<T>(
  items: T[],
  batchSize: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    await Promise.all(slice.map(worker));
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): string {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
    operationType,
    path,
    projectId: firebaseConfig.projectId,
  };
  console.warn('Firestore sync fallback:', JSON.stringify(errInfo));
  const friendly = formatFirebaseSyncError(error);
  notifyStatus({
    connected: false,
    isError: true,
    message: friendly,
  });
  return friendly;
}

async function fetchMediaMap(): Promise<Record<string, string>> {
  const mediaMap: Record<string, string> = {};
  const mediaColRef = collection(db, STORY_COLLECTION, STORY_DOC_ID, MEDIA_SUBCOLLECTION);
  const snap = await withTimeout(getDocs(query(mediaColRef, limit(50))), 35000, 'Memuat media Firebase');
  const foundSlots = new Set<string>();
  syncedMediaValues.clear();

  snap.forEach((docSnap) => {
    const slotId = docSnap.id;
    const data = docSnap.data();
    if (isMediaDocSlot(slotId)) {
      foundSlots.add(slotId);
      if (typeof data?.dataUrl === 'string' && data.dataUrl.length > 0) {
        mediaMap[slotId] = data.dataUrl;
        syncedMediaValues.set(slotId, data.dataUrl);
      }
    }
  });
  knownExistingMediaSlots = foundSlots;
  return mediaMap;
}

export async function loadStoryFromFirestore(): Promise<{
  ok: boolean;
  exists: boolean;
  config?: StoryConfig;
  error?: string;
}> {
  const mainRef = doc(db, STORY_COLLECTION, STORY_DOC_ID);
  try {
    const mainSnap = await withTimeout(getDocFromServer(mainRef), 20000, 'Memuat data Firebase');
    if (!mainSnap.exists()) {
      notifyStatus({
        connected: true,
        isError: false,
        message: `Terhubung ke Firebase (${firebaseConfig.projectId}) · Siap menyimpan`,
      });
      return { ok: true, exists: false };
    }

    const mediaMap = await fetchMediaMap();
    const combined = combineFirestoreStory(mainSnap.data(), mediaMap, DEFAULT_STORY_CONFIG);
    notifyStatus({
      connected: true,
      isError: false,
      message: `Tersinkron dengan Firebase (${firebaseConfig.projectId})`,
      lastSyncedAt: new Date().toISOString(),
    });
    return { ok: true, exists: true, config: combined };
  } catch (error) {
    const friendly = handleFirestoreError(error, OperationType.GET, `${STORY_COLLECTION}/${STORY_DOC_ID}`);
    return { ok: false, exists: false, error: friendly };
  }
}

export async function saveStoryToFirestore(config: StoryConfig): Promise<{
  ok: boolean;
  oversizedSlots: MediaSlotId[];
  error?: string;
}> {
  const { mainDoc, mediaDocs, oversizedSlots } = splitConfigForFirestore(config, DEFAULT_STORY_CONFIG);

  try {
    // 1. Collect only media slots that changed or were cleared
    const ops: Array<{ type: 'set' | 'delete'; slotId: string; val?: string }> = [];
    for (const [slotId, val] of Object.entries(mediaDocs)) {
      if (val) {
        if (syncedMediaValues.get(slotId) !== val) {
          ops.push({ type: 'set', slotId, val });
        }
      } else if (knownExistingMediaSlots.has(slotId)) {
        ops.push({ type: 'delete', slotId });
      }
    }

    if (ops.length > 0) {
      await withTimeout(
        runInSmallBatches(ops, 2, async (op) => {
          const slotRef = doc(db, STORY_COLLECTION, STORY_DOC_ID, MEDIA_SUBCOLLECTION, op.slotId);
          if (op.type === 'set' && op.val) {
            await setDoc(slotRef, {
              slot: op.slotId,
              dataUrl: op.val,
              updatedAt: mainDoc.updatedAt,
            });
            knownExistingMediaSlots.add(op.slotId);
            syncedMediaValues.set(op.slotId, op.val);
          } else {
            await deleteDoc(slotRef).catch(() => {});
            knownExistingMediaSlots.delete(op.slotId);
            syncedMediaValues.delete(op.slotId);
          }
        }),
        45000,
        'Menyimpan media ke Firebase'
      );
    }

    // 2. Commit main lightweight document last so listeners hydrate complete mediaVersion
    const mainRef = doc(db, STORY_COLLECTION, STORY_DOC_ID);
    await withTimeout(setDoc(mainRef, mainDoc), 20000, 'Menyimpan cerita ke Firebase');

    const nowIso = new Date().toISOString();
    notifyStatus({
      connected: true,
      isError: false,
      message: `Tersinkron ke Firebase (${firebaseConfig.projectId})`,
      lastSyncedAt: nowIso,
    });

    return { ok: true, oversizedSlots };
  } catch (error) {
    const friendly = handleFirestoreError(error, OperationType.WRITE, `${STORY_COLLECTION}/${STORY_DOC_ID}`);
    return { ok: false, oversizedSlots, error: friendly };
  }
}

export async function resetStoryInFirestore(): Promise<{ ok: boolean; error?: string }> {
  try {
    const slotsToDelete = Array.from(knownExistingMediaSlots);
    if (slotsToDelete.length > 0) {
      await withTimeout(
        runInSmallBatches(slotsToDelete, 3, async (slotId) => {
          await deleteDoc(doc(db, STORY_COLLECTION, STORY_DOC_ID, MEDIA_SUBCOLLECTION, slotId)).catch(() => {});
          knownExistingMediaSlots.delete(slotId);
          syncedMediaValues.delete(slotId);
        }),
        30000,
        'Menghapus media Firebase'
      );
    }

    const { mainDoc } = splitConfigForFirestore(DEFAULT_STORY_CONFIG, DEFAULT_STORY_CONFIG);
    await withTimeout(setDoc(doc(db, STORY_COLLECTION, STORY_DOC_ID), mainDoc), 20000, 'Reset cerita Firebase');

    notifyStatus({
      connected: true,
      isError: false,
      message: `Reset tersinkron ke Firebase (${firebaseConfig.projectId})`,
      lastSyncedAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (error) {
    const friendly = handleFirestoreError(error, OperationType.DELETE, `${STORY_COLLECTION}/${STORY_DOC_ID}`);
    return { ok: false, error: friendly };
  }
}

export function subscribeToStoryUpdates(onUpdate: (config: StoryConfig) => void): Unsubscribe {
  const mainRef = doc(db, STORY_COLLECTION, STORY_DOC_ID);
  let lastSeenVersion: unknown = null;
  let cachedMedia: Record<string, string> = {};

  return onSnapshot(
    mainRef,
    async (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      const incomingVersion = data?.mediaVersion ?? null;
      if (incomingVersion !== lastSeenVersion) {
        try {
          cachedMedia = await fetchMediaMap();
          lastSeenVersion = incomingVersion;
        } catch (mediaErr) {
          handleFirestoreError(
            mediaErr,
            OperationType.LIST,
            `${STORY_COLLECTION}/${STORY_DOC_ID}/${MEDIA_SUBCOLLECTION}`
          );
        }
      }
      const combined = combineFirestoreStory(data, cachedMedia, DEFAULT_STORY_CONFIG);
      notifyStatus({
        connected: true,
        isError: false,
        message: `Tersinkron real-time dengan Firebase (${firebaseConfig.projectId})`,
        lastSyncedAt: new Date().toISOString(),
      });
      onUpdate(combined);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `${STORY_COLLECTION}/${STORY_DOC_ID}`);
    }
  );
}

export interface FirebaseStorySyncBridge {
  projectId: string;
  analyticsReady: () => boolean;
  loadStory: typeof loadStoryFromFirestore;
  saveStory: typeof saveStoryToFirestore;
  resetStory: typeof resetStoryInFirestore;
  subscribeStory: typeof subscribeToStoryUpdates;
  getStatus: () => FirebaseSyncStatus;
  onStatusChange: (cb: (status: FirebaseSyncStatus) => void) => () => void;
}

declare global {
  interface Window {
    FirebaseStorySync?: FirebaseStorySyncBridge;
  }
}

const bridge: FirebaseStorySyncBridge = {
  projectId: firebaseConfig.projectId,
  analyticsReady: () => analytics !== null,
  loadStory: loadStoryFromFirestore,
  saveStory: saveStoryToFirestore,
  resetStory: resetStoryInFirestore,
  subscribeStory: subscribeToStoryUpdates,
  getStatus: () => ({ ...syncStatus }),
  onStatusChange: (cb) => {
    statusListeners.add(cb);
    cb({ ...syncStatus });
    return () => statusListeners.delete(cb);
  },
};

window.FirebaseStorySync = bridge;
window.dispatchEvent(new CustomEvent('firebase-story-ready', { detail: bridge }));
