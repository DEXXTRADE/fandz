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
  FIRESTORE_DOC_MAX_BYTES,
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
      { title: 'Gelang Special', items: ['Boneka Kecil', 'Tumbler', 'Dompet'], closingNote: 'legacy note' },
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

test('splitConfigForFirestore and combineFirestoreStory round-trip custom media safely under 1MB cap', () => {
  const oversizedAudio = 'data:audio/mp3;base64,' + 'A'.repeat(FIRESTORE_DOC_MAX_BYTES + 100);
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
    audioDataUrl: oversizedAudio,
    audioName: 'lagu-panjang.mp3',
  });

  const split = splitConfigForFirestore(customCfg, DEFAULT_STORY_CONFIG);
  assert.equal(split.mainDoc.welcomeTitle, 'Cerita Firebase Kita');
  assert.equal(split.mediaDocs.bgImage, 'data:image/jpeg;base64,custombg');
  assert.equal(split.mediaDocs.childhoodMe, 'data:image/jpeg;base64,me_child');
  assert.equal(split.mediaDocs['gift-0'], 'data:image/jpeg;base64,gift1img');
  assert.equal(split.mediaDocs.welcome, null);
  assert.equal(split.mediaDocs.audio, null);
  assert.deepEqual(split.oversizedSlots, ['audio']);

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
});

test('formatFirebaseSyncError produces clear Indonesian messages for permission, service-disabled, and offline errors', () => {
  const disabled = formatFirebaseSyncError(new Error('Permission denied on the service.'));
  assert.match(disabled, /belum diaktifkan/i);
  assert.match(disabled, /fandz-63248/);

  const perm = formatFirebaseSyncError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' });
  assert.match(perm, /permission-denied/);
  assert.match(perm, /fandz-63248/);

  const offline = formatFirebaseSyncError(new Error('Failed to get document because the client is offline.'));
  assert.match(offline, /tidak merespons/i);
  assert.match(offline, /fandz-63248/);
});

test('index.html includes GIFTS_DATA, childhood photos, firebaseSync module, zero emojis, and GSAP + Lenis CDNs', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.match(html, /const GIFTS_DATA = \[/);
  assert.match(html, /Heating Pad Portable/);
  assert.match(html, /Gelang Spesial/);
  assert.match(html, /Hampers Sophia/);
  assert.match(html, /childhood-me-photo/);
  assert.match(html, /childhood-partner-photo/);
  assert.match(html, /input-bg-image/);
  assert.match(html, /src="\/src\/firebaseSync\.ts"/);
  assert.match(html, /gsap@3\.12\.5\/dist\/gsap\.min\.js/);
  assert.match(html, /lenis@1\.1\.18\/dist\/lenis\.min\.js/);
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(emojiRegex.test(html), false, 'index.html must not contain standard keyboard emojis');
});
