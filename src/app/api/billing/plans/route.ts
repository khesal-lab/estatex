import { NextRequest, NextResponse } from 'next/server';
import { listBillingPlans, upsertBillingPlan } from '@/lib/billing/service';
import { requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    // 1. Verify if the user is an admin
    await requireAdmin(request);
    
    // 2. Fetch plans from Firestore
    const plans = await listBillingPlans();
    
    return NextResponse.json({ ok: true, plans });
  } catch (error: any) {
    console.error('[API Billing Plans GET Error]:', error);
    
    // Check if the error is due to missing credentials
    if (error?.message?.includes('access token') || error?.message?.includes('metadata')) {
      return NextResponse.json({ 
        error: 'SERVER_AUTH_ERROR', 
        message: 'The server is not properly authenticated with Firebase. Please ensure FIREBASE_SERVICE_ACCOUNT_KEY is set in your environment secrets.' 
      }, { status: 500 });
    }

    const status = error?.message === 'UNAUTHORIZED' ? 401 : error?.message === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: error?.message || 'Cannot list plans.' }, { status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAdmin(request);
    const body = await request.json();
    const planId = String(body?.planId || '').trim();
    if (!planId) return NextResponse.json({ error: 'planId is required.' }, { status: 400 });

    await upsertBillingPlan({
      planId,
      name: String(body?.name || '').trim(),
      durationMonths: Number(body?.durationMonths || 3),
      monthlyIncludedCredits: Number(body?.monthlyIncludedCredits || 0),
      priceCents: Number(body?.priceCents || 0),
      currency: 'USD',
      lemonVariantId: String(body?.lemonVariantId || '').trim(),
      active: Boolean(body?.active),
      updatedBy: user.uid,
    });

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('[API Billing Plans POST Error]:', error);
    const status = error?.message === 'UNAUTHORIZED' ? 401 : error?.message === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: error?.message || 'Cannot save plan.' }, { status });
  }
}
