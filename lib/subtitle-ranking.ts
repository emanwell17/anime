type Candidate = { release?: string; group?: string; label: string; language: string };
export function rankSubtitles<T extends Candidate>(tracks: T[], release: string): T[] {
  const words = (text: string) => new Set(text.toLowerCase().replace(/web[ ._-]?dl/g, 'webdl').replace(/blu[ ._-]?ray/g, 'bluray').split(/[^a-z0-9]+/).filter(word => word.length > 2));
  const source = words(release);
  const score = (track: T) => {
    const candidate = words(`${track.release || ''} ${track.group || ''}`);
    let result = 0;
    for (const word of candidate) if (source.has(word)) result += /^(webdl|webrip|bluray|720p|1080p|2160p)$/.test(word) ? 4 : 1;
    if (track.group && release.toLowerCase().includes(track.group.toLowerCase())) result += 8;
    return result;
  };
  return [...tracks].sort((a, b) => Number(b.language === 'en') - Number(a.language === 'en') || score(b) - score(a));
}
