import {
  isChapterQuizUnlocked,
  mergeWatchedIntervals,
} from './video-intervals.util';

describe('video-intervals.util', () => {
  describe('mergeWatchedIntervals', () => {
    it('returns zero progress for empty intervals or non-positive duration', () => {
      expect(mergeWatchedIntervals([], 100)).toEqual({
        watchedIntervals: [],
        watchedSec: 0,
        percent: 0,
      });
      expect(mergeWatchedIntervals([[0, 20]], 0)).toEqual({
        watchedIntervals: [],
        watchedSec: 0,
        percent: 0,
      });
    });

    it('clamps to [0, durationSec], sorts, and merges overlapping or adjacent intervals', () => {
      const result = mergeWatchedIntervals(
        [
          [40, 70],
          [-10, 25],
          [20, 40],
          [85, 150],
          [60, 55], // invalid reversed interval -> ignored
        ],
        100,
      );

      expect(result.watchedIntervals).toEqual([
        [0, 70],
        [85, 100],
      ]);
      expect(result.watchedSec).toBe(85);
      expect(result.percent).toBe(85);
    });
  });

  describe('isChapterQuizUnlocked', () => {
    it('returns true when chapter has 0 videos (BR-04)', () => {
      expect(isChapterQuizUnlocked([], [])).toBe(true);
    });

    it('unlocks when unique watched percentage reaches >= 80% and blocks below 80%', () => {
      const videos = [{ id: 'v1', durationSec: 100 }];

      expect(
        isChapterQuizUnlocked(videos, [
          {
            videoId: 'v1',
            durationSec: 100,
            watchedIntervals: [[0, 79]],
            watchedSec: 79,
          },
        ]),
      ).toBe(false);

      expect(
        isChapterQuizUnlocked(videos, [
          {
            videoId: 'v1',
            durationSec: 100,
            watchedIntervals: [[0, 80]],
            watchedSec: 80,
          },
        ]),
      ).toBe(true);
    });

    it('computes unique chapter watched percentage across multiple videos without double counting overlaps', () => {
      const videos = [
        { id: 'v1', durationSec: 100 },
        { id: 'v2', durationSec: 100 },
      ];

      // v1 watched 100s (even with overlapping intervals), v2 watched 50s -> 150/200 = 75% < 80%
      expect(
        isChapterQuizUnlocked(videos, [
          {
            videoId: 'v1',
            durationSec: 100,
            watchedIntervals: [
              [0, 100],
              [0, 100],
            ],
            watchedSec: 200,
          },
          {
            videoId: 'v2',
            durationSec: 100,
            watchedIntervals: [[0, 50]],
            watchedSec: 50,
          },
        ]),
      ).toBe(false);

      // v1 watched 100s, v2 watched 60s -> 160/200 = 80% -> unlocked
      expect(
        isChapterQuizUnlocked(videos, [
          {
            videoId: 'v1',
            durationSec: 100,
            watchedIntervals: [[0, 100]],
            watchedSec: 100,
          },
          {
            videoId: 'v2',
            durationSec: 100,
            watchedIntervals: [[10, 70]],
            watchedSec: 60,
          },
        ]),
      ).toBe(true);
    });
  });
});
