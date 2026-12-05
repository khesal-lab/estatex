'use client';

import { useCollection } from '@/firebase/firestore/use-collection';
import { useAuth, useFirestore } from '@/firebase/provider';
import { collection } from 'firebase/firestore';
import { useMemo, useState } from 'react';
import { Loader2, Pencil } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';

type User = {
    id: string;
    uid: string;
    displayName: any;
    email: string;
    photoURL: string;
    listingCredits?: number;
};

function EditCreditsDialog({ user, open, onOpenChange, onUpdate }: { user: User, open: boolean, onOpenChange: (open: boolean) => void, onUpdate: () => void }) {
    const auth = useAuth();
    const { t } = useLanguage();
    const { toast } = useToast();
    const [credits, setCredits] = useState(user.listingCredits ?? 0);
    const [isSaving, setIsSaving] = useState(false);

    const handleSave = async () => {
        const nextCredits = Number(credits);
        const currentCredits = Number(user.listingCredits ?? 0);
        if (!Number.isSafeInteger(nextCredits) || nextCredits < 0) {
            toast({ variant: 'destructive', title: t('admin.users.update_error'), description: 'Credits must be a non-negative whole number.' });
            return;
        }

        const amount = nextCredits - currentCredits;
        if (amount === 0) {
            onOpenChange(false);
            return;
        }

        setIsSaving(true);
        try {
            const idToken = await auth.currentUser?.getIdToken();
            if (!idToken) throw new Error('Unauthorized');

            const response = await fetch('/api/billing/admin-adjust-credits', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + idToken,
                },
                body: JSON.stringify({
                    userId: user.uid || user.id,
                    amount,
                    idempotencyKey: crypto.randomUUID(),
                }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result?.error || 'Credit adjustment failed.');

            toast({ title: t('admin.users.update_success') });
            onUpdate();
            onOpenChange(false);
        } catch (error: any) {
            toast({ variant: 'destructive', title: t('admin.users.update_error'), description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('admin.users.edit_limit_dialog_title').replace('{email}', user.email)}</DialogTitle>
                    <DialogDescription>
                        {t('admin.users.edit_limit_dialog_desc')}
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4">
                    <Label htmlFor="credits">{t('admin.users.edit_limit_new_limit')}</Label>
                    <Input 
                        id="credits" 
                        type="number"
                        min={0}
                        step={1}
                        value={credits}
                        onChange={(e) => setCredits(Number(e.target.value))}
                    />
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('profile.cancel')}</Button>
                    <Button onClick={handleSave} disabled={isSaving}>
                        {isSaving && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                        {t('admin.users.save_button')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export default function AdminUsersPage() {
  const firestore = useFirestore();
  const { language, t } = useLanguage();
  const usersRef = useMemo(() => collection(firestore, 'users'), [firestore]);
  const { data: users, isLoading, refetch } = useCollection<User>(usersRef);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const handleEditClick = (user: User) => {
    setSelectedUser(user);
    setIsDialogOpen(true);
  };

  return (
    <>
    <Card>
      <CardHeader>
        <CardTitle>{t('admin.users.title')}</CardTitle>
        <CardDescription>{t('admin.users.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && <div className="flex justify-center py-8"><Loader2 className="mx-auto h-8 w-8 animate-spin" /></div>}
        {users && (
          <div className="rounded-md border">
            <Table className="min-w-[860px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[80px]">{t('admin.users.avatar_column')}</TableHead>
                  <TableHead>{t('admin.users.name_column')}</TableHead>
                  <TableHead>{t('admin.users.email_column')}</TableHead>
                  <TableHead>{t('admin.users.id_column')}</TableHead>
                  <TableHead>{t('admin.users.limit_column')}</TableHead>
                  <TableHead className="text-right">{t('admin.visits.actions_column')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <Avatar>
                        <AvatarImage src={user.photoURL} alt={user.displayName?.[language] || user.displayName?.['fa']} />
                        <AvatarFallback>{user.displayName?.[language]?.[0] || user.displayName?.['fa']?.[0]}</AvatarFallback>
                      </Avatar>
                    </TableCell>
                    <TableCell className="font-medium">{user.displayName?.[language] || user.displayName?.['fa']}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell className="font-mono text-xs break-all">{user.uid}</TableCell>
                    <TableCell>{user.listingCredits ?? 0}</TableCell>
                    <TableCell className="text-right">
                        <Button variant="outline" size="icon" onClick={() => handleEditClick(user)}>
                            <Pencil className="h-4 w-4" />
                        </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {users && users.length === 0 && !isLoading && (
            <p className="text-center text-muted-foreground py-8">No users found.</p>
        )}
      </CardContent>
    </Card>
    {selectedUser && (
        <EditCreditsDialog
            key={selectedUser.id}
            user={selectedUser}
            open={isDialogOpen}
            onOpenChange={setIsDialogOpen}
            onUpdate={refetch}
        />
    )}
    </>
  );
}