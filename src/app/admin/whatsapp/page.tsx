'use client';

import { useEffect, useMemo, useState } from 'react';
import { useFirestore, useUser } from '@/firebase/provider';
import { doc, setDoc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useLanguage } from '@/context/language-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';

type WhatsappIntakeSettings = {
  managerPhoneNumber?: string;
  enabled?: boolean;
  updatedAt?: any;
  updatedBy?: string;
};

export default function AdminWhatsappSettingsPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const { t } = useLanguage();
  const { toast } = useToast();

  const settingsRef = useMemo(() => doc(firestore, 'systemSettings', 'whatsappIntake'), [firestore]);
  const { data, isLoading } = useDoc<WhatsappIntakeSettings>(settingsRef);

  const [managerPhoneNumber, setManagerPhoneNumber] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (data) {
      setManagerPhoneNumber(data.managerPhoneNumber || '');
      setEnabled(data.enabled ?? true);
    }
  }, [data]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await setDoc(
        settingsRef,
        {
          managerPhoneNumber: managerPhoneNumber.trim(),
          enabled,
          updatedAt: new Date(),
          updatedBy: user?.email || null,
        },
        { merge: true }
      );
      toast({ title: t('admin.whatsapp.saved_title') });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: t('admin.whatsapp.error_title'),
        description: error?.message || 'Save failed',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('admin.whatsapp.title')}</CardTitle>
        <CardDescription>{t('admin.whatsapp.description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading && <Loader2 className="h-6 w-6 animate-spin" />}

        <div className="space-y-2">
          <Label htmlFor="managerPhone">{t('admin.whatsapp.manager_phone_label')}</Label>
          <Input
            id="managerPhone"
            value={managerPhoneNumber}
            onChange={e => setManagerPhoneNumber(e.target.value)}
            placeholder="+905551112233"
          />
          <p className="text-sm text-muted-foreground">{t('admin.whatsapp.manager_phone_hint')}</p>
        </div>

        <div className="flex items-center justify-between rounded-lg border p-3">
          <div>
            <p className="font-medium">{t('admin.whatsapp.enabled_label')}</p>
            <p className="text-sm text-muted-foreground">{t('admin.whatsapp.enabled_hint')}</p>
          </div>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </div>

        <div className="space-y-2 rounded-lg border p-3">
          <p className="font-medium">{t('admin.whatsapp.webhook_path_label')}</p>
          <code className="text-sm break-all">/api/whatsapp/webhook</code>
        </div>

        <Button onClick={handleSave} disabled={isSaving}>
          {isSaving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
          {t('admin.whatsapp.save_button')}
        </Button>
      </CardContent>
    </Card>
  );
}
