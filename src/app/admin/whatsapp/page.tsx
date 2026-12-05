'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth, useFirestore, useUser } from '@/firebase/provider';
import { collection, doc, setDoc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useLanguage } from '@/context/language-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Loader2, Link2 } from 'lucide-react';

type WhatsappIntakeSettings = {
  managerPhoneNumber?: string;
  enabled?: boolean;
  updatedAt?: any;
  updatedBy?: string;
};

type WhatsappWhitelistEntry = {
  phoneNumber: string;
  active: boolean;
  userId?: string;
  contactName?: string | null;
};

type AdminUser = {
  uid?: string;
  email?: string;
  displayName?: Record<string, string>;
};

export default function AdminWhatsappSettingsPage() {
  const firestore = useFirestore();
  const auth = useAuth();
  const { user } = useUser();
  const { t, language } = useLanguage();
  const { toast } = useToast();

  const settingsRef = useMemo(() => doc(firestore, 'systemSettings', 'whatsappIntake'), [firestore]);
  const { data, isLoading } = useDoc<WhatsappIntakeSettings>(settingsRef);
  const whitelistRef = useMemo(() => collection(firestore, 'whatsappWhitelist'), [firestore]);
  const usersRef = useMemo(() => collection(firestore, 'users'), [firestore]);
  const { data: whitelist, isLoading: isWhitelistLoading, refetch: refetchWhitelist } =
    useCollection<WhatsappWhitelistEntry>(whitelistRef);
  const { data: users } = useCollection<AdminUser>(usersRef);

  const [managerPhoneNumber, setManagerPhoneNumber] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<Record<string, string>>({});
  const [linkingPhone, setLinkingPhone] = useState<string | null>(null);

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

  const handleLinkAccount = async (entry: WhatsappWhitelistEntry & { id: string }) => {
    const userId = selectedUsers[entry.id];
    if (!userId) return;

    setLinkingPhone(entry.id);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Please sign in again.');

      const response = await fetch('/api/billing/admin-link-whatsapp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({ phone: entry.phoneNumber, userId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error || 'Unable to link account.');

      toast({ title: t('admin.whatsapp.whitelist_linked') });
      setSelectedUsers(current => ({ ...current, [entry.id]: '' }));
      refetchWhitelist();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: t('admin.whatsapp.error_title'),
        description: error?.message || 'Unable to link account.',
      });
    } finally {
      setLinkingPhone(null);
    }
  };

  const activeLinkedUserIds = new Set(
    (whitelist || [])
      .filter(entry => entry.active && entry.userId)
      .map(entry => entry.userId as string)
  );

  return (
    <div className="space-y-6">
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

      <Card>
        <CardHeader>
          <CardTitle>{t('admin.whatsapp.whitelist_title')}</CardTitle>
          <CardDescription>{t('admin.whatsapp.whitelist_description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {isWhitelistLoading && <Loader2 className="h-6 w-6 animate-spin" />}
          {!isWhitelistLoading && (!whitelist || whitelist.length === 0) && (
            <p className="text-sm text-muted-foreground">{t('admin.whatsapp.whitelist_empty')}</p>
          )}
          {whitelist?.map(entry => {
            const linkedUser = entry.userId
              ? users?.find(candidate => (candidate.uid || candidate.id) === entry.userId)
              : undefined;
            const canLink = entry.active && !entry.userId;
            return (
              <div key={entry.id} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm" dir="ltr">{entry.phoneNumber}</p>
                  {entry.contactName && (
                    <p className="truncate text-xs text-muted-foreground">{entry.contactName}</p>
                  )}
                </div>
                <Badge variant={entry.active ? 'default' : 'outline'}>
                  {entry.active ? t('profile.whatsapp_status_active') : t('admin.whatsapp.whitelist_inactive')}
                </Badge>
                <div className="min-w-0 flex-1 text-sm">
                  {linkedUser
                    ? `${linkedUser.displayName?.[language] || linkedUser.displayName?.fa || linkedUser.email || entry.userId}`
                    : entry.userId || t('admin.whatsapp.whitelist_unlinked')}
                </div>
                {canLink && users && (
                  <div className="flex min-w-[250px] gap-2">
                    <select
                      className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"
                      value={selectedUsers[entry.id] || ''}
                      onChange={e => setSelectedUsers(current => ({ ...current, [entry.id]: e.target.value }))}
                    >
                      <option value="">{t('admin.whatsapp.whitelist_select_user')}</option>
                      {users
                        .filter(candidate => !activeLinkedUserIds.has(candidate.uid || candidate.id))
                        .map(candidate => (
                          <option key={candidate.id} value={candidate.uid || candidate.id}>
                            {candidate.displayName?.[language] || candidate.displayName?.fa || candidate.email || candidate.id}
                          </option>
                        ))}
                    </select>
                    <Button
                      type="button"
                      size="icon"
                      aria-label={t('admin.whatsapp.whitelist_link')}
                      disabled={!selectedUsers[entry.id] || linkingPhone === entry.id}
                      onClick={() => handleLinkAccount(entry)}
                    >
                      {linkingPhone === entry.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
