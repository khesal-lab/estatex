import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server-auth';
import { getUserWhatsAppStatus, linkWhatsAppNumberToUser } from '@/lib/whatsapp-whitelist';

export const runtime = 'nodejs';

function getErrorStatus(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (message === 'UNAUTHORIZED') return 401;
  if (message === 'USER_NOT_FOUND') return 404;
  if (message === 'INVALID_PHONE') return 400;
  if (message === 'WHATSAPP_PHONE_ALREADY_LINKED' || message === 'USER_ALREADY_HAS_ACTIVE_WHATSAPP') {
    return 409;
  }
  return 500;
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth(request);
    return NextResponse.json(await getUserWhatsAppStatus(user.uid));
  } catch (error) {
    const status = getErrorStatus(error);
    const message = error instanceof Error ? error.message : 'Unable to load WhatsApp status.';
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth(request);
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    if (typeof body.phoneNumber !== 'string') {
      return NextResponse.json({ error: 'Invalid phone number.' }, { status: 400 });
    }

    return NextResponse.json(await linkWhatsAppNumberToUser(user.uid, body.phoneNumber));
  } catch (error) {
    const status = getErrorStatus(error);
    const message = error instanceof Error ? error.message : 'Unable to update WhatsApp number.';
    return NextResponse.json({ error: message }, { status });
  }
}
