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
} from './storyLogic';

test('mergeStoryConfig preserves childhood photos, bgImage, and 3 sequential gifts', () => {
  const merged = mergeStoryConfig({
    bgImage: 'data:image/jpeg;base64,bgtest',
    typeSpeedMs: 5,
    pin: '12',
    photos: { childhoodMe: 'data:image/jpeg;base64,me' },
    gifts: [{ title: 'Heating Pad Custom' }],
  });

  assert.equal(merged.bgImage, 'data:image/jpeg;base64,bgtest');
  assert.equal(merged.typeSpeedMs, 15);
  assert.equal(merged.pin, '1234');
  assert.equal(merged.photos.childhoodMe, 'data:image/jpeg;base64,me');
  assert.equal(merged.photos.childhoodPartner, DEFAULT_STORY_CONFIG.photos.childhoodPartner);
  assert.equal(merged.gifts.length, 3);
  assert.equal(merged.gifts[0].title, 'Heating Pad Custom');
  assert.equal(merged.gifts[1].title, 'Gelang Spesial');
  assert.deepEqual(merged.gifts[2].items, ['Boneka Kecil', 'Tumbler', 'Dompet']);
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

  // Advance to Gift #2
  state = advanceToNextGift(state, GIFTS_DATA);
  assert.deepEqual(state, { giftIndex: 1, taps: 0, revealed: false });
  state = tapCurrentGift(state, GIFTS_DATA);
  assert.deepEqual(state, { giftIndex: 1, taps: 1, revealed: true });

  // Advance to Gift #3 (requires 3 taps)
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

test('index.html includes GIFTS_DATA, childhood photos, zero emojis, and GSAP + Lenis CDNs', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.match(html, /const GIFTS_DATA = \[/);
  assert.match(html, /Heating Pad Portable/);
  assert.match(html, /Gelang Spesial/);
  assert.match(html, /Hampers Sophia/);
  assert.match(html, /childhood-me-photo/);
  assert.match(html, /childhood-partner-photo/);
  assert.match(html, /input-bg-image/);
  assert.match(html, /gsap@3\.12\.5\/dist\/gsap\.min\.js/);
  assert.match(html, /lenis@1\.1\.18\/dist\/lenis\.min\.js/);
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(emojiRegex.test(html), false, 'index.html must not contain standard keyboard emojis');
});
