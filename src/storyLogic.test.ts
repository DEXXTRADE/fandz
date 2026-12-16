import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_STORY_CONFIG,
  GIFTS_DATA,
  mergeStoryConfig,
  verifyAdminPin,
  tapCurrentGift,
  advanceToNextGift,
  registerSecretTapTimestamps,
  splitConfigForFirestore,
  combineFirestoreStory,
  formatFirebaseSyncError,
  AUDIO_CHUNK_SIZE,
  MAX_AUDIO_CHUNKS,
  isMediaDocSlot,
} from './storyLogic';

test('mergeStoryConfig preserves childhood photos, bgImage, and migrates Box Spesial Sophia to Gift #2 cleanly', () => {
  const merged = mergeStoryConfig({
    bgImage: 'data:image/jpeg;base64,bgtest',
    typeSpeedMs: 5,
    pin: '12',
    photos: { childhoodMe: 'data:image/jpeg;base64,me' },
    gifts: [
      { title: 'Heating Pad Custom' },
      { title: 'Hampers Sophia', items: [] },
      {
        stageTitle: 'Kejutan Terakhir: Kotak Spesial',
        title: 'Gelang Special',
        items: ['Boneka Kecil', 'Tumbler', 'Dompet'],
        closingNote: 'legacy note',
      },
    ],
  });

  assert.equal(merged.bgImage, 'data:image/jpeg;base64,bgtest');
  assert.equal(merged.typeSpeedMs, 15);
  assert.equal(merged.pin, '1234');
  assert.equal(merged.photos.childhoodMe, 'data:image/jpeg;base64,me');
  assert.equal(merged.photos.childhoodPartner, DEFAULT_STORY_CONFIG.photos.childhoodPartner);
  assert.equal(merged.gifts.length, 3);
  assert.equal(merged.gifts[0].title, 'Heating Pad Custom');
  assert.equal(merged.gifts[1].title, 'Hampers Sophia');
  assert.equal(merged.gifts[1].hasBoxContents, true);
  assert.deepEqual(merged.gifts[1].items, ['Boneka Kecil', 'Tumbler', 'Dompet']);
  assert.equal(merged.gifts[2].stageTitle, 'Kejutan Terakhir Untukmu');
  assert.equal(merged.gifts[2].title, 'Gelang Special');
  assert.equal(merged.gifts[2].hasBoxContents, false);
  assert.equal(merged.gifts[2].isGrandFinale, true);
  assert.deepEqual(merged.gifts[2].items, []);
  assert.equal(merged.gifts[2].closingNote, '');
});

test('verifyAdminPin validates trimmed PINs strictly', () => {
  assert.equal(verifyAdminPin('1234', '1234'), true);
  assert.equal(verifyAdminPin(' 1234 ', '1234'), true);
  assert.equal(verifyAdminPin('9999', '1234'), false);
});

test('3-stage gift sequence unlocks Gift #1 -> Gift #2 -> Gift #3 (3 taps)', () => {
  let state = { giftIndex: 0, taps: 0, revealed: false };

  // Gift #1 opens on 1 tap
  state = tapCurrentGift(state, GIFTS_DATA);
  assert.deepEqual(state, { giftIndex: 0, taps: 1, revealed: true });

  // Advance to Gift #2 (Box Spesial Sophia)
  state = advanceToNextGift(state, GIFTS_DATA);
  assert.deepEqual(state, { giftIndex: 1, taps: 0, revealed: false });
  state = tapCurrentGift(state, GIFTS_DATA);
  assert.deepEqual(state, { giftIndex: 1, taps: 1, revealed: true });

  // Advance to Gift #3 (Gelang Spesial, requires 3 taps)
  state = advanceToNextGift(state, GIFTS_DATA);
  assert.deepEqual(state, { giftIndex: 2, taps: 0, revealed: false });
  state = tapCurrentGift(state, GIFTS_DATA);
  assert.equal(state.revealed, false);
  state = tapCurrentGift(state, GIFTS_DATA);
  assert.equal(state.revealed, false);
  state = tapCurrentGift(state, GIFTS_DATA);
  assert.deepEqual(state, { giftIndex: 2, taps: 3, revealed: true });
});

test('registerSecretTapTimestamps opens admin on 5 taps within window', () => {
  let taps: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const res = registerSecretTapTimestamps(taps, 1000 + i * 200);
    assert.equal(res.triggered, false);
    taps = res.timestamps;
  }
  const fifth = registerSecretTapTimestamps(taps, 1800);
  assert.equal(fifth.triggered, true);
  assert.equal(fifth.timestamps.length, 0);
});

test('splitConfigForFirestore and combineFirestoreStory round-trip chunked audio and reject over-cap audio', () => {
  const chunkableAudio = 'data:audio/mp3;base64,' + 'B'.repeat(AUDIO_CHUNK_SIZE * 2 + 5000);
  const customCfg = mergeStoryConfig({
    welcomeTitle: 'Cerita Firebase Kita',
    bgImage: 'data:image/jpeg;base64,custombg',
    photos: {
      childhoodMe: 'data:image/jpeg;base64,me_child',
    },
    gifts: [
      { title: 'Warm Heating Pad', image: 'data:image/jpeg;base64,gift1img' },
      { title: 'Hampers Sophia Custom', items: ['Boneka', 'Tumbler', 'Dompet'] },
      { title: 'Gelang Emas Spesial' },
    ],
    audioDataUrl: chunkableAudio,
    audioName: 'lagu-romantis.mp3',
  });

  const split = splitConfigForFirestore(customCfg, DEFAULT_STORY_CONFIG);
  assert.equal(split.mainDoc.welcomeTitle, 'Cerita Firebase Kita');
  assert.equal(split.mainDoc.audioChunkCount, 3);
  assert.equal(split.mainDoc.audioName, 'lagu-romantis.mp3');
  assert.equal(split.mediaDocs.bgImage, 'data:image/jpeg;base64,custombg');
  assert.equal(split.mediaDocs.childhoodMe, 'data:image/jpeg;base64,me_child');
  assert.equal(split.mediaDocs['gift-0'], 'data:image/jpeg;base64,gift1img');
  assert.equal(split.mediaDocs.welcome, null);
  assert.equal(split.mediaDocs.audio, null);
  assert.ok(split.mediaDocs['audio-chunk-0']);
  assert.ok(split.mediaDocs['audio-chunk-1']);
  assert.ok(split.mediaDocs['audio-chunk-2']);
  assert.equal(split.mediaDocs['audio-chunk-3'], null);
  assert.deepEqual(split.oversizedSlots, []);
  assert.equal(isMediaDocSlot('audio-chunk-2'), true);

  const recombined = combineFirestoreStory(split.mainDoc, split.mediaDocs, DEFAULT_STORY_CONFIG);
  assert.equal(recombined.welcomeTitle, 'Cerita Firebase Kita');
  assert.equal(recombined.bgImage, 'data:image/jpeg;base64,custombg');
  assert.equal(recombined.photos.childhoodMe, 'data:image/jpeg;base64,me_child');
  assert.equal(recombined.photos.welcome, DEFAULT_STORY_CONFIG.photos.welcome);
  assert.equal(recombined.gifts[0].image, 'data:image/jpeg;base64,gift1img');
  assert.equal(recombined.gifts[1].title, 'Hampers Sophia Custom');
  assert.deepEqual(recombined.gifts[1].items, ['Boneka', 'Tumbler', 'Dompet']);
  assert.equal(recombined.gifts[2].title, 'Gelang Emas Spesial');
  assert.deepEqual(recombined.gifts[2].items, []);
  assert.equal(recombined.audioDataUrl, chunkableAudio);
  assert.equal(recombined.audioName, 'lagu-romantis.mp3');

  const tooLargeAudio = 'data:audio/mp3;base64,' + 'C'.repeat(AUDIO_CHUNK_SIZE * MAX_AUDIO_CHUNKS + 100);
  const splitOversized = splitConfigForFirestore(
    mergeStoryConfig({ audioDataUrl: tooLargeAudio, audioName: 'raksasa.mp3' }),
    DEFAULT_STORY_CONFIG
  );
  assert.deepEqual(splitOversized.oversizedSlots, ['audio']);
  assert.equal(splitOversized.mainDoc.audioChunkCount, 0);
  assert.equal(splitOversized.mainDoc.audioName, '');
});

test('formatFirebaseSyncError produces clear Indonesian messages for permission, service-disabled, and offline/timeout errors', () => {
  const disabled = formatFirebaseSyncError(new Error('Permission denied on the service.'));
  assert.match(disabled, /belum diaktifkan/i);
  assert.match(disabled, /fandz-63248/);

  const perm = formatFirebaseSyncError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' });
  assert.match(perm, /permission-denied/);
  assert.match(perm, /fandz-63248/);

  const offline = formatFirebaseSyncError(new Error('Failed to get document because the client is offline.'));
  assert.match(offline, /lambat atau terputus/i);

  const timeout = formatFirebaseSyncError(new Error('Memuat data Firebase (timeout)'));
  assert.match(timeout, /lambat atau terputus/i);
});

test('index.html includes GIFTS_DATA, childhood photos, firebaseSync module, IndexedDB configStore, zero emojis, and GSAP + Lenis CDNs', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.match(html, /const GIFTS_DATA = \[/);
  assert.match(html, /Heating Pad Portable/);
  assert.match(html, /Gelang Spesial/);
  assert.match(html, /Hampers Sophia/);
  assert.match(html, /childhood-me-photo/);
  assert.match(html, /childhood-partner-photo/);
  assert.match(html, /input-bg-image/);
  assert.match(html, /configStore/);
  assert.match(html, /src="\/src\/firebaseSync\.ts"/);
  assert.match(html, /gsap@3\.12\.5\/dist\/gsap\.min\.js/);
  assert.match(html, /lenis@1\.1\.18\/dist\/lenis\.min\.js/);
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(emojiRegex.test(html), false, 'index.html must not contain standard keyboard emojis');
});
