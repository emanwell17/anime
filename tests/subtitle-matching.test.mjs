import test from 'node:test';
import assert from 'node:assert/strict';
import {rankSubtitles} from '../lib/subtitle-ranking.ts';
import {syncSubtitleCues} from '../lib/subtitle-sync.ts';
import {openSubtitles} from '../lib/opensubtitles.ts';
process.env.SUBTITLE_SIGNING_KEY = 'test-only-key';
test('keeps alternate candidates and prefers matching release metadata', () => {
  const tracks = [{label:'disc',language:'en',release:'BluRay 720p',group:'A'}, {label:'web',language:'en',release:'WEB-DL 1080p',group:'B'}];
  assert.deepEqual(rankSubtitles(tracks,'Episode WEB-DL 1080p B').map(t=>t.label), ['web','disc']);
  assert.equal(tracks[0].label,'disc');
});
test('delay can move both directions, reset without drift and clamp at start', () => {
  const cue = {startTime:2,endTime:4};
  syncSubtitleCues([cue],1.5); assert.deepEqual(cue,{startTime:3.5,endTime:5.5});
  syncSubtitleCues([cue],-3); assert.deepEqual(cue,{startTime:0,endTime:1});
  syncSubtitleCues([cue],0); assert.deepEqual(cue,{startTime:2,endTime:4});
});
test('movie lookup uses IMDb ID without season or episode', async () => {
  await openSubtitles('tt36983905',async url=>{assert.match(url,/movie\/tt36983905.json$/);return Response.json({subtitles:[]});});
});
