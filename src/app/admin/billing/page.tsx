'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/firebase/provider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Loader2, Save } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type BillingPlan = {
  id: string;
  name: string;
  durationMonths: number;
  monthlyIncludedCredits: number;
  priceCents: number;
  currency: 'USD';
  lemonVariantId: string;
  active: boolean;
};

export default function AdminBillingPlansPage() {
  const auth = useAuth();
  const { toast } = useToast();
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState<string | null>(null);

  const loadPlans = async () => {
    setIsLoading(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Unauthorized');
      const response = await fetch('/api/billing/plans', {
        headers: { Authorization: 'Bearer ' + idToken },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Failed to load plans');
      setPlans(data.plans || []);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to load billing plans', description: error?.message });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updatePlan = (id: string, patch: Partial<BillingPlan>) => {
    setPlans(prev => prev.map(plan => (plan.id === id ? { ...plan, ...patch } : plan)));
  };

  const savePlan = async (plan: BillingPlan) => {
    setIsSaving(plan.id);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Unauthorized');
      
      // Ensure we explicitly send planId which the API expects
      const payload = {
        ...plan,
        planId: plan.id
      };

      const response = await fetch('/api/billing/plans', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Failed to save plan');
      toast({ title: `${plan.name} saved` });
      await loadPlans();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to save plan', description: error?.message });
    } finally {
      setIsSaving(null);
    }
  };

  if (isLoading) {
    return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Billing Plans</h1>
      <p className="text-muted-foreground">Manage Lemon Squeezy mapping, price, quotas, and activation state.</p>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {plans.map(plan => (
          <Card key={plan.id}>
            <CardHeader>
              <CardTitle>{plan.name} <span className="text-xs text-muted-foreground">({plan.id})</span></CardTitle>
              <CardDescription>Versioned updates are stored in plan history.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2">
                <Label>Name</Label>
                <Input value={plan.name} onChange={e => updatePlan(plan.id, { name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>Price (cents)</Label>
                  <Input
                    type="number"
                    value={plan.priceCents}
                    onChange={e => updatePlan(plan.id, { priceCents: Number(e.target.value) })}
                  />
                </div>
                <div className="grid gap-2">
                  <Label>Monthly Credits</Label>
                  <Input
                    type="number"
                    value={plan.monthlyIncludedCredits}
                    onChange={e => updatePlan(plan.id, { monthlyIncludedCredits: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>Duration (months)</Label>
                  <Input
                    type="number"
                    value={plan.durationMonths}
                    onChange={e => updatePlan(plan.id, { durationMonths: Number(e.target.value) })}
                  />
                </div>
                <div className="grid gap-2">
                  <Label>Lemon Variant ID</Label>
                  <Input
                    value={plan.lemonVariantId}
                    onChange={e => updatePlan(plan.id, { lemonVariantId: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label>Active</Label>
                <Switch checked={plan.active} onCheckedChange={checked => updatePlan(plan.id, { active: checked })} />
              </div>
              <Button onClick={() => savePlan(plan)} disabled={isSaving === plan.id} className="w-full">
                {isSaving === plan.id ? <Loader2 className="h-4 w-4 animate-spin me-2" /> : <Save className="h-4 w-4 me-2" />}
                Save plan
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
