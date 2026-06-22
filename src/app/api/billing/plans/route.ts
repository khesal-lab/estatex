import { NextRequest, NextResponse } from 'next/server';
import { listBillingPlans, upsertBillingPlan } from '@/lib/billing/service';
import { requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    // PUBLIC ACCESS: Allow everyone to see the plans for the pricing page
    // 1. Fetch plans from Firestore (this also initializes defaults if empty)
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

    return NextResponse.json({ error: error?.message || 'Cannot list plans.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    // ADMIN ONLY: Only admins can create or update plans
    const user = await requireAdmin(request);
    const body = await request.json();
    
    // Support both 'planId' and 'id' for robustness between different client versions
    const planId = String(body?.planId || body?.id || '').trim();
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
