// Subtitle helpers used by the player. Self-contained copies of the two tiny
// utilities the Yoru site uses, so the kit can be copied to another project.

// Keep original times so repeated adjustments never accumulate rounding or drift.
const originalTimes = new WeakMap<TextTrackCue, [number, number]>();

/** Shift every cue by `delay` seconds. Positive values show subtitles later. */
export function syncSubtitleCues(cues: TextTrackCueList | TextTrackCue[] | null, delay: number) {
  if (!cues) return;
  for (const cue of Array.from(cues)) {
    let original = originalTimes.get(cue);
    if (!original) {
      original = [cue.startTime, cue.endTime];
      originalTimes.set(cue, original);
    }
    cue.startTime = Math.max(0, original[0] + delay);
    cue.endTime = Math.max(0.001, original[1] + delay);
  }
}

/** Normalise a subtitle language tag to something like "en" or "pt-BR". */
export function subtitleLanguage(value: string) {
  const name = value.trim().toLowerCase();
  const codes: Record<string, string> = {
    eng: "en", por: "pt", pob: "pt-BR", spa: "es", fre: "fr", fra: "fr", ger: "de", deu: "de", ita: "it", ara: "ar",
    tur: "tr", kor: "ko", alb: "sq", cat: "ca", hrv: "hr", dan: "da", swe: "sv", jpn: "ja", dut: "nl", rum: "ro",
    chi: "zh", cze: "cs", gre: "el", per: "fa", scc: "sr", slo: "sk",
  };
  const names: Record<string, string> = { english: "en", portuguese: "pt", spanish: "es", french: "fr", japanese: "ja", german: "de", arabic: "ar" };
  return codes[name] || names[name.split(/[ (]/)[0]] || (/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(name) ? name : "und");
}

/** "en" -> "English" (falls back to the raw code). */
export function subtitleLabel(language: string) {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(language) || language;
  } catch {
    return language;
  }
}

/**
 * Turn a subtitle file response into a WebVTT blob URL. SRT payloads are
 * converted (timestamps + header) so the browser can always display them.
 */
export function toVttBlobUrl(text: string) {
  const clean = text.replace(/^\uFEFF/, "").trimStart();
  const vtt = /^WEBVTT/.test(clean) ? clean : srtToVtt(clean);
  return URL.createObjectURL(new Blob([vtt], { type: "text/vtt" }));
}

function srtToVtt(srt: string) {
  return (
    "WEBVTT\n\n" +
    srt
      .replace(/\r\n/g, "\n")
      .replace(/^\d+\n/gm, "")
      .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
  );
}
