import { NextRequest, NextResponse } from 'next/server';
import { handleWhatsAppWebhook } from '@/lib/whatsapp-intake';

export const runtime = 'nodejs';

const VERIFY_TOKEN = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get('hub.mode');
  const token = request.nextUrl.searchParams.get('hub.verify_token');
  const challenge = request.nextUrl.searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token && VERIFY_TOKEN && token === VERIFY_TOKEN) {
    return new NextResponse(challenge || '', { status: 200 });
  }

  return NextResponse.json({ error: 'Webhook verification failed.' }, { status: 403 });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // لاگ ورودی دقیقاً همین‌جا می‌ماند
    console.log(' [WHATSAPP-ENTRY] PING FROM META! Body:', JSON.stringify(body));

    // پردازش در پس‌زمینه (بدون await)
    handleWhatsAppWebhook(body).catch((error) => {
      console.error('[whatsapp-webhook] background processing error:', error);
    });

    // بازگرداندن فوری پاسخ ۲۰۰ به متا
    return NextResponse.json({ ok: true });
    
  } catch (error: any) {
    console.error('[whatsapp-webhook] intake error:', error);
    return NextResponse.json({ ok: false, error: error?.message || 'Webhook error' }, { status: 500 });
  }
}
