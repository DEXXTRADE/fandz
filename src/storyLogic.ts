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
    isGrandFinale: false,
    items: [],
    closingNote: '',
  },
  {
    id: 'gift-2',
    label: 'Gift #2',
    stageTitle: 'Kejutan Kedua Untukmu',
    instruction: 'Tap kotak kado untuk membuka Gift #2',
    tapsRequired: 1,
    title: 'Gelang Spesial',
    message: 'Simbol kecil yang spesial buat nemenin kamu ke mana aja.',
    image: '/src/assets/images/gift_special_bracelet_1797383205453.jpg',
    nextButtonText: 'Lanjut ke Gift #3',
    isGrandFinale: false,
    items: [],
    closingNote: '',
  },
  {
    id: 'gift-3',
    label: 'Gift #3',
    stageTitle: 'Kejutan Terakhir: Kotak Spesial',
    instruction: 'Tap 3 kali untuk membuka kejutan terakhir',
    tapsRequired: 3,
    title: 'Hampers Sophia',
    message: 'Hadiah penutup yang dirangkai khusus buat kamu—coba lihat isinya satu per satu ya.',
    image: '/src/assets/images/gift_hampers_sophia_1797383206551.jpg',
    nextButtonText: '',
    isGrandFinale: true,
    items: ['Boneka Kecil', 'Tumbler', 'Dompet'],
    closingNote:
      'Ini adalah hadiah terakhir di dalam box spesial Sophia—semoga setiap hal kecil di dalamnya selalu bikin kamu tersenyum.',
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
    return {
      ...defGift,
      ...incoming,
      image: incoming.image || defGift.image,
      items: Array.isArray(incoming.items) ? incoming.items : defGift.items,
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
