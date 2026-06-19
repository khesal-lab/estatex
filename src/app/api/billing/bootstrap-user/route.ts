import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server-auth';
import { bootstrapUserBilling } from '@/lib/billing/service';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireAuth(request);
    const body = await request.json();

    if (!body?.email || authUser.uid !== body.uid) {
      return NextResponse.json({ error: 'Invalid bootstrap request.' }, { status: 400 });
    }

    await bootstrapUserBilling({
      uid: authUser.uid,
      displayName: body.displayName || { fa: '', en: '', ar: '', tr: '', ru: '', de: '', uk: '' },
      email: body.email,
      photoURL: body.photoURL || '',
      bio: body.bio || { fa: '', en: '', ar: '', tr: '', ru: '', de: '', uk: '' },
      phoneNumber: body.phoneNumber || undefined,
    });

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    const status = error?.message === 'UNAUTHORIZED' ? 401 : 500;
    return NextResponse.json({ error: error?.message || 'Bootstrap failed.' }, { status });
  }
}
