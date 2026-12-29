import {NextRequest,NextResponse} from 'next/server';
export async function GET(request:NextRequest){
const token=process.env.TMDB_READ_ACCESS_TOKEN;if(!token)return NextResponse.json({setup:true},{status:503});
const p=request.nextUrl.searchParams,id=p.get('id'),season=p.get('season'),q=(p.get('q')||'').slice(0,150);
if((id&&!/^\d+$/.test(id))||(season&&!/^\d+$/.test(season)))return NextResponse.json({error:'Invalid request'},{status:400});
const path=id?`tv/${id}${season?`/season/${season}`:''}`:q?'search/tv':'discover/tv';const params=new URLSearchParams({language:'en-US',include_adult:'false'});
if(id&&!season)params.set('append_to_response','credits');
if(!id){if(q)params.set('query',q);else{const genre=p.get('genre');params.set('with_genres',genre&&/^[0-9]{1,9}$/.test(genre)?genre+',16':'16');params.set('with_original_language','ja');params.set('vote_count.gte','50');const sort=p.get('sort')||'popularity.desc';params.set('sort_by',['popularity.desc','vote_average.desc','first_air_date.desc'].includes(sort)?sort:'popularity.desc');params.set('first_air_date.lte',new Date().toISOString().slice(0,10));}}
const isApiKey=/^[a-f0-9]{32}$/i.test(token.trim());if(isApiKey)params.set('api_key',token.trim());
try{const r=await fetch(`https://api.themoviedb.org/3/${path}?${params}`,{headers:isApiKey?{accept:'application/json'}:{Authorization:`Bearer ${token.trim()}`},signal:AbortSignal.timeout(10000)});if(!r.ok)return NextResponse.json({error:'TMDB request failed. Check your token or try again.'},{status:502});const data=await r.json() as {results:{original_language:string;genre_ids:number[]}[]};if(q)data.results=data.results.filter((a:{original_language:string;genre_ids:number[]})=>a.original_language==='ja'&&a.genre_ids.includes(16));return NextResponse.json(data)}catch{return NextResponse.json({error:'Catalog temporarily unavailable.'},{status:502})}}


