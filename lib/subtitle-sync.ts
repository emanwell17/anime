// Keep original times so repeated adjustments never accumulate rounding or drift.
const originalTimes = new WeakMap<TextTrackCue, [number, number]>();
export function syncSubtitleCues(cues: TextTrackCueList | null, delay: number) {
  if (!cues) return;
  for (const cue of Array.from(cues)) {
    let original = originalTimes.get(cue);
    if (!original) { original = [cue.startTime, cue.endTime]; originalTimes.set(cue, original); }
    cue.startTime = Math.max(0, original[0] + delay);
    cue.endTime = Math.max(0.001, original[1] + delay);
  }
}
