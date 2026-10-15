import { NextRequest, NextResponse } from 'next/server';
import { verifySubtitle, loadSubtitle } from '../../../lib/subtitle-proxy';

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token');
  if (!token) return NextResponse.json({ error: 'Missing subtitle link.' }, { status: 400 });
  if (!process.env.SUBTITLE_SIGNING_KEY) return NextResponse.json({ error: 'Subtitles are not configured.' }, { status: 503 });
  let data;
  try { data = await verifySubtitle(token); }
  catch { return NextResponse.json({ error: 'Subtitle link is invalid or expired. Refresh sources.' }, { status: 403 }); }
  try {
    const body = await loadSubtitle(data);
    return new NextResponse(body, { headers: { 'Content-Type': 'text/vtt; charset=utf-8', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) {
    if (error instanceof Error && error.message === 'Subtitle provider blocked the download') {
      return NextResponse.json({ error: 'This subtitle provider is blocking downloads. Choose another playback source in Settings.' }, { status: 502 });
    }
    return NextResponse.json({ error: 'The provider could not load this subtitle file. Try another source or language.' }, { status: 502 });
  }
}
