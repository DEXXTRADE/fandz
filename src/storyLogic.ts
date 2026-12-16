export interface StoryPhotos {
  welcome: string;
  story: string;
  childhoodMe: string;
  childhoodPartner: string;
}

export interface GiftItem {
  id: string;
  label: string;
  stageTitle: string;
  instruction: string;
  tapsRequired: number;
  title: string;
  message: string;
  image: string;
  nextButtonText: string;
  hasBoxContents: boolean;
  isGrandFinale: boolean;
  items: string[];
  closingNote: string;
}

export interface StoryConfig {
  pin: string;
  bgImage: string;
  welcomeKicker: string;
  welcomeTitle: string;
  welcomeCaption: string;
  startBtnText: string;
  storyTitle: string;
  storyPhotoLabel: string;
  childhoodMeLabel: string;
  childhoodPartnerLabel: string;
  storyMessage: string;
  nextBtnText: string;
  typeSpeedMs: number;
  photos: StoryPhotos;
  gifts: GiftItem[];
  audioDataUrl: string;
  audioName: string;
  audioInIdb: boolean;
}

export const GIFTS_DATA: GiftItem[] = [
  {
    id: 'gift-1',
    label: 'Gift #1',
    stageTitle: 'Kejutan Pertama Untukmu',
    instruction: 'Tap kotak kado untuk membuka Gift #1',
    tapsRequired: 1,
    title: 'Heating Pad Portable',
    message:
      'Biar kalau lagi nggak nyaman atau nyeri pas datang bulan, ada yang bantu nenangin dan ngangetin kamu.',
    image: '/src/assets/images/gift_heating_pad_1797383204326.jpg',
    nextButtonText: 'Lanjut ke Gift #2',
    hasBoxContents: false,
    isGrandFinale: false,
    items: [],
    closingNote: '',
  },
  {
    id: 'gift-2',
    label: 'Gift #2',
    stageTitle: 'Kejutan Kedua: Box Spesial Sophia',
    instruction: 'Tap kotak kado untuk membuka Gift #2',
    tapsRequired: 1,
    title: 'Hampers Sophia',
    message: 'Hadiah kedua yang dirangkai khusus buat kamu—coba lihat isinya satu per satu ya.',
    image: '/src/assets/images/gift_hampers_sophia_1797383206551.jpg',
    nextButtonText: 'Lanjut ke Gift #3',
    hasBoxContents: true,
    isGrandFinale: false,
    items: ['Boneka Kecil', 'Tumbler', 'Dompet'],
    closingNote:
      'Ini adalah isi di dalam box spesial Sophia—semoga setiap hal kecil di dalamnya selalu bikin kamu tersenyum.',
  },
  {
    id: 'gift-3',
    label: 'Gift #3',
    stageTitle: 'Kejutan Terakhir Untukmu',
    instruction: 'Tap 3 kali untuk membuka kejutan terakhir',
    tapsRequired: 3,
    title: 'Gelang Spesial',
    message: 'Simbol kecil yang spesial buat nemenin kamu ke mana aja—hadiah penutup teristimewa untukmu.',
    image: '/src/assets/images/gift_special_bracelet_1797383205453.jpg',
    nextButtonText: '',
    hasBoxContents: false,
    isGrandFinale: true,
    items: [],
    closingNote: '',
  },
];

export const DEFAULT_STORY_CONFIG: StoryConfig = {
  pin: '1234',
  bgImage: '',
  welcomeKicker: 'Untukmu, di Hari Spesial Ini',
  welcomeTitle: 'Sebuah Cerita Kecil untuk Kita',
  welcomeCaption: 'Langkah yang selalu ingin kuulang bersamamu',
  startBtnText: 'Start',
  storyTitle: 'Catatan dari Hati',
  storyPhotoLabel: 'Kenangan Favoritku',
  childhoodMeLabel: 'Aku Kecil',
  childhoodPartnerLabel: 'Kamu Kecil',
  storyMessage: 'Terima kasih sudah hadir.',
  nextBtnText: 'Selanjutnya',
  typeSpeedMs: 36,
  photos: {
    welcome: '/src/assets/images/welcome_couple_portrait_1797381255397.jpg',
    story: '/src/assets/images/memory_couple_moment_1797381255318.jpg',
    childhoodMe: '/src/assets/images/childhood_boy_vintage_1797383204812.jpg',
    childhoodPartner: '/src/assets/images/childhood_girl_vintage_1797383204868.jpg',
  },
  gifts: GIFTS_DATA,
  audioDataUrl: '',
  audioName: '',
  audioInIdb: false,
};

export function mergeStoryConfig(raw: unknown): StoryConfig {
  const base: StoryConfig = JSON.parse(JSON.stringify(DEFAULT_STORY_CONFIG));
  if (!raw || typeof raw !== 'object') return base;
  const input = raw as Partial<StoryConfig>;

  const merged: StoryConfig = {
    ...base,
    ...input,
    photos: {
      ...base.photos,
      ...(input.photos && typeof input.photos === 'object' ? input.photos : {}),
    },
  };

  if (!merged.photos.welcome) merged.photos.welcome = base.photos.welcome;
  if (!merged.photos.story) merged.photos.story = base.photos.story;
  if (!merged.photos.childhoodMe) merged.photos.childhoodMe = base.photos.childhoodMe;
  if (!merged.photos.childhoodPartner) merged.photos.childhoodPartner = base.photos.childhoodPartner;

  const rawGifts = Array.isArray(input.gifts) ? input.gifts : [];
  merged.gifts = base.gifts.map((defGift, idx) => {
    const incoming = rawGifts[idx];
    if (!incoming || typeof incoming !== 'object') return defGift;
    const hasBox = defGift.hasBoxContents;
    const rawStageTitle = typeof incoming.stageTitle === 'string' ? incoming.stageTitle : defGift.stageTitle;
    const cleanStageTitle =
      idx === 2 && rawStageTitle === 'Kejutan Terakhir: Kotak Spesial'
        ? defGift.stageTitle
        : rawStageTitle;

    return {
      ...defGift,
      ...incoming,
      stageTitle: cleanStageTitle,
      hasBoxContents: hasBox,
      isGrandFinale: defGift.isGrandFinale,
      image: incoming.image || defGift.image,
      items: hasBox
        ? Array.isArray(incoming.items) && incoming.items.length > 0
          ? incoming.items
          : defGift.items
        : [],
      closingNote: hasBox
        ? typeof incoming.closingNote === 'string' && incoming.closingNote.trim()
          ? incoming.closingNote
          : defGift.closingNote
        : '',
    };
  });

  if (!merged.pin || String(merged.pin).trim().length < 4) merged.pin = '1234';

  const speed = Number(merged.typeSpeedMs);
  merged.typeSpeedMs = Number.isFinite(speed) ? Math.min(90, Math.max(15, speed)) : 36;
  return merged;
}

export function verifyAdminPin(enteredPin: string, storedPin: string): boolean {
  return enteredPin.trim() === String(storedPin).trim();
}

export interface GiftSequenceState {
  giftIndex: number;
  taps: number;
  revealed: boolean;
}

export function tapCurrentGift(state: GiftSequenceState, gifts: GiftItem[] = GIFTS_DATA): GiftSequenceState {
  if (state.revealed) return state;
  const active = gifts[state.giftIndex] || gifts[0];
  const needed = active.tapsRequired || 1;
  const nextTaps = Math.min(needed, state.taps + 1);
  return {
    giftIndex: state.giftIndex,
    taps: nextTaps,
    revealed: nextTaps >= needed,
  };
}

export function advanceToNextGift(state: GiftSequenceState, gifts: GiftItem[] = GIFTS_DATA): GiftSequenceState {
  if (!state.revealed || state.giftIndex >= gifts.length - 1) return state;
  return {
    giftIndex: state.giftIndex + 1,
    taps: 0,
    revealed: false,
  };
}

export function registerSecretTapTimestamps(
  timestamps: number[],
  nowMs: number,
  windowMs = 3500,
  requiredTaps = 5
): { triggered: boolean; timestamps: number[] } {
  const recent = timestamps.filter((t) => nowMs - t <= windowMs);
  recent.push(nowMs);
  if (recent.length >= requiredTaps) {
    return { triggered: true, timestamps: [] };
  }
  return { triggered: false, timestamps: recent };
}

export const IMAGE_MEDIA_SLOT_IDS = [
  'bgImage',
  'welcome',
  'story',
  'childhoodMe',
  'childhoodPartner',
  'gift-0',
  'gift-1',
  'gift-2',
] as const;

export const MEDIA_SLOT_IDS = [...IMAGE_MEDIA_SLOT_IDS, 'audio'] as const;

export type MediaSlotId = (typeof MEDIA_SLOT_IDS)[number];

export const FIRESTORE_DOC_MAX_BYTES = 780_000;
export const AUDIO_CHUNK_SIZE = 550_000;
export const MAX_AUDIO_CHUNKS = 8;

export function isMediaDocSlot(id: string): boolean {
  if ((MEDIA_SLOT_IDS as readonly string[]).includes(id)) return true;
  return /^audio-chunk-\d+$/.test(id);
}

export interface FirestoreSplitResult {
  mainDoc: Record<string, unknown>;
  mediaDocs: Record<string, string | null>;
  oversizedSlots: MediaSlotId[];
}

export function splitConfigForFirestore(
  config: StoryConfig,
  defaultConfig: StoryConfig = DEFAULT_STORY_CONFIG,
  maxBytes: number = FIRESTORE_DOC_MAX_BYTES
): FirestoreSplitResult {
  const normalized = mergeStoryConfig(config);
  const mediaDocs: Record<string, string | null> = {
    bgImage: null,
    welcome: null,
    story: null,
    childhoodMe: null,
    childhoodPartner: null,
    'gift-0': null,
    'gift-1': null,
    'gift-2': null,
    audio: null,
  };
  for (let i = 0; i < MAX_AUDIO_CHUNKS; i += 1) {
    mediaDocs[`audio-chunk-${i}`] = null;
  }

  const oversizedSlots: MediaSlotId[] = [];
  const customMediaSlots: string[] = [];

  const checkSlot = (slot: MediaSlotId, val: string | undefined, defaultVal: string | undefined) => {
    if (!val || val === defaultVal) {
      mediaDocs[slot] = null;
      return;
    }
    if (val.length > maxBytes) {
      oversizedSlots.push(slot);
      mediaDocs[slot] = null;
      return;
    }
    mediaDocs[slot] = val;
    customMediaSlots.push(slot);
  };

  checkSlot('bgImage', normalized.bgImage, defaultConfig.bgImage);
  checkSlot('welcome', normalized.photos.welcome, defaultConfig.photos.welcome);
  checkSlot('story', normalized.photos.story, defaultConfig.photos.story);
  checkSlot('childhoodMe', normalized.photos.childhoodMe, defaultConfig.photos.childhoodMe);
  checkSlot('childhoodPartner', normalized.photos.childhoodPartner, defaultConfig.photos.childhoodPartner);

  [0, 1, 2].forEach((idx) => {
    const slot = `gift-${idx}` as MediaSlotId;
    checkSlot(slot, normalized.gifts[idx]?.image, defaultConfig.gifts[idx]?.image);
  });

  let audioChunkCount = 0;
  let hasCloudAudio = false;
  if (normalized.audioDataUrl) {
    const maxChunkTotal =
      maxBytes < FIRESTORE_DOC_MAX_BYTES ? maxBytes : AUDIO_CHUNK_SIZE * MAX_AUDIO_CHUNKS;
    if (normalized.audioDataUrl.length <= Math.min(maxBytes, AUDIO_CHUNK_SIZE)) {
      mediaDocs.audio = normalized.audioDataUrl;
      customMediaSlots.push('audio');
      hasCloudAudio = true;
    } else if (normalized.audioDataUrl.length <= maxChunkTotal) {
      const totalChunks = Math.ceil(normalized.audioDataUrl.length / AUDIO_CHUNK_SIZE);
      audioChunkCount = totalChunks;
      for (let i = 0; i < totalChunks; i += 1) {
        const chunkKey = `audio-chunk-${i}`;
        mediaDocs[chunkKey] = normalized.audioDataUrl.slice(i * AUDIO_CHUNK_SIZE, (i + 1) * AUDIO_CHUNK_SIZE);
        customMediaSlots.push(chunkKey);
      }
      hasCloudAudio = true;
    } else {
      oversizedSlots.push('audio');
    }
  }

  const lightGifts = normalized.gifts.map((g, idx) => ({
    id: g.id,
    label: g.label,
    stageTitle: g.stageTitle,
    instruction: g.instruction,
    tapsRequired: g.tapsRequired,
    title: g.title,
    message: g.message,
    image: defaultConfig.gifts[idx]?.image || '',
    nextButtonText: g.nextButtonText,
    hasBoxContents: g.hasBoxContents,
    isGrandFinale: g.isGrandFinale,
    items: g.items,
    closingNote: g.closingNote,
  }));

  const mainDoc: Record<string, unknown> = {
    pin: normalized.pin,
    welcomeKicker: normalized.welcomeKicker,
    welcomeTitle: normalized.welcomeTitle,
    welcomeCaption: normalized.welcomeCaption,
    startBtnText: normalized.startBtnText,
    storyTitle: normalized.storyTitle,
    storyPhotoLabel: normalized.storyPhotoLabel,
    childhoodMeLabel: normalized.childhoodMeLabel,
    childhoodPartnerLabel: normalized.childhoodPartnerLabel,
    storyMessage: normalized.storyMessage,
    nextBtnText: normalized.nextBtnText,
    typeSpeedMs: normalized.typeSpeedMs,
    audioName: hasCloudAudio ? normalized.audioName : '',
    audioChunkCount,
    gifts: lightGifts,
    customMediaSlots,
    mediaVersion: Date.now(),
    updatedAt: new Date().toISOString(),
  };

  return { mainDoc, mediaDocs, oversizedSlots };
}

export function combineFirestoreStory(
  mainDoc: Record<string, unknown> | null | undefined,
  mediaDocs: Record<string, string | null | undefined>,
  defaultConfig: StoryConfig = DEFAULT_STORY_CONFIG
): StoryConfig {
  const baseInput: Record<string, unknown> = mainDoc ? { ...mainDoc } : {};
  const photos: Record<string, string> = {
    welcome: mediaDocs.welcome || defaultConfig.photos.welcome,
    story: mediaDocs.story || defaultConfig.photos.story,
    childhoodMe: mediaDocs.childhoodMe || defaultConfig.photos.childhoodMe,
    childhoodPartner: mediaDocs.childhoodPartner || defaultConfig.photos.childhoodPartner,
  };

  const incomingGifts = Array.isArray(baseInput.gifts) ? baseInput.gifts : [];
  const gifts = defaultConfig.gifts.map((defGift, idx) => {
    const incoming = (incomingGifts[idx] && typeof incomingGifts[idx] === 'object'
      ? incomingGifts[idx]
      : {}) as Partial<GiftItem>;
    const slotKey = `gift-${idx}` as MediaSlotId;
    const rawStageTitle = typeof incoming.stageTitle === 'string' ? incoming.stageTitle : defGift.stageTitle;
    const cleanStageTitle =
      idx === 2 && rawStageTitle === 'Kejutan Terakhir: Kotak Spesial'
        ? defGift.stageTitle
        : rawStageTitle;

    return {
      ...defGift,
      ...incoming,
      stageTitle: cleanStageTitle,
      hasBoxContents: defGift.hasBoxContents,
      isGrandFinale: defGift.isGrandFinale,
      image: mediaDocs[slotKey] || defGift.image,
      items: defGift.hasBoxContents
        ? Array.isArray(incoming.items) && incoming.items.length > 0
          ? incoming.items
          : defGift.items
        : [],
      closingNote: defGift.hasBoxContents
        ? typeof incoming.closingNote === 'string' && incoming.closingNote.trim()
          ? incoming.closingNote
          : defGift.closingNote
        : '',
    };
  });

  let audioDataUrl = mediaDocs.audio || '';
  const chunkCount = Number(baseInput.audioChunkCount) || 0;
  if (!audioDataUrl && chunkCount > 0) {
    const parts: string[] = [];
    let complete = true;
    for (let i = 0; i < chunkCount; i += 1) {
      const chunk = mediaDocs[`audio-chunk-${i}`];
      if (!chunk) {
        complete = false;
        break;
      }
      parts.push(chunk);
    }
    if (complete) {
      audioDataUrl = parts.join('');
    }
  }

  return mergeStoryConfig({
    ...baseInput,
    bgImage: mediaDocs.bgImage || '',
    photos,
    gifts,
    audioDataUrl,
    audioInIdb: false,
  });
}

export function formatFirebaseSyncError(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : String(error || 'Unknown error');
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  const lower = `${code} ${message}`.toLowerCase();
  if (
    lower.includes('permission denied on the service') ||
    lower.includes('api has not been used') ||
    lower.includes('does not exist')
  ) {
    return 'Cloud Firestore belum diaktifkan pada project fandz-63248. Aktifkan Firestore Database di Firebase Console terlebih dahulu.';
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Akses Firestore ditolak (permission-denied). Periksa Firestore Rules di Firebase Console project fandz-63248.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network') || lower.includes('timeout')) {
    return 'Koneksi ke Firestore lambat atau terputus. Coba klik Simpan sekali lagi; data tetap tersimpan di perangkat ini.';
  }
  return `Gagal sinkronisasi Firebase: ${message}`;
}

