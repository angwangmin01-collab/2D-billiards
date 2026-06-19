import { NextResponse } from 'next/server';

const GAS_URL = 'https://script.google.com/macros/s/AKfycbw_SoYM0a7CyBn-0QXVKLeOZse6n55ChtIbN2-4dQ0juKrwJiKJK2hZB7IuTwzvL5t8/exec';

export async function GET() {
  try {
    const res = await fetch(GAS_URL, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'Accept': 'application/json, text/plain, */*',
      },
      cache: 'no-store',
    });

    const text = await res.text();
    console.log('[GET] Status:', res.status, '| Body:', text.slice(0, 300));

    // Google Apps Script가 JSON이 아닌 HTML을 반환하면 빈 배열로 처리
    try {
      const data = JSON.parse(text);
      return NextResponse.json(Array.isArray(data) ? data : []);
    } catch {
      console.warn('[GET] Response is not JSON (HTML page?), returning empty array');
      return NextResponse.json([]);
    }
  } catch (error: any) {
    console.error('[GET] Fetch error:', error);
    return NextResponse.json([], { status: 200 }); // 실패해도 앱은 동작하도록 빈 배열 반환
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    console.log('[POST] Sending to GAS:', JSON.stringify(body));

    const res = await fetch(GAS_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain', // GAS는 text/plain으로 POST를 받아야 e.postData.contents가 채워짐
      },
      body: JSON.stringify(body),
    });

    const text = await res.text();
    console.log('[POST] Status:', res.status, '| Body:', text.slice(0, 300));

    try {
      const data = JSON.parse(text);
      return NextResponse.json(data);
    } catch {
      return NextResponse.json({ result: 'success', raw: text });
    }
  } catch (error: any) {
    console.error('[POST] Fetch error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
