export function subtitleLanguage(value: string) {
  const name = value.trim().toLowerCase();
  const codes: Record<string, string> = { eng:'en', por:'pt', pob:'pt-BR', spa:'es', fre:'fr', fra:'fr', ger:'de', deu:'de', ita:'it', ara:'ar', tur:'tr', kor:'ko', alb:'sq', cat:'ca', hrv:'hr', dan:'da', swe:'sv', jpn:'ja', dut:'nl', rum:'ro', chi:'zh', cze:'cs', gre:'el', per:'fa', scc:'sr', slo:'sk' };
  const names: Record<string, string> = { english:'en', portuguese:'pt', spanish:'es', french:'fr', japanese:'ja', german:'de', arabic:'ar' };
  return codes[name] || names[name.split(/[ (]/)[0]] || (/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(name) ? name : 'und');
}
export function subtitleLabel(language: string) {
  try { return new Intl.DisplayNames(['en'], { type:'language' }).of(language) || language; } catch { return language; }
}
