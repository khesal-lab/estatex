'use client';

import { useState } from 'react';
import { useFirestore } from '@/firebase/provider';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Loader2, Ticket } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';

export default function CreateVoucherForm({ onVoucherCreated }: { onVoucherCreated: () => void }) {
    const firestore = useFirestore();
    const { toast } = useToast();
    const { t } = useLanguage();
    const [credits, setCredits] = useState<number>(10);
    const [code, setCode] = useState<string>(uuidv4().substring(0, 8).toUpperCase());
    const [isCreating, setIsCreating] = useState(false);

    const generateNewCode = () => {
        setCode(uuidv4().substring(0, 8).toUpperCase());
    }

    const handleCreate = async () => {
        if (!code || credits <= 0) {
            toast({ variant: 'destructive', title: t('admin.vouchers.invalid_input') });
            return;
        }

        setIsCreating(true);
        try {
            const voucherRef = doc(firestore, 'voucherCodes', code);
            await setDoc(voucherRef, {
                credits: credits,
                isUsed: false,
                usedBy: null,
                createdAt: serverTimestamp()
            });
            toast({ title: t('admin.vouchers.create_success') });
            generateNewCode();
            setCredits(10);
            onVoucherCreated();
        } catch (error) {
            toast({ variant: 'destructive', title: t('admin.vouchers.create_error') });
            console.error(error);
        } finally {
            setIsCreating(false);
        }
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('admin.vouchers.create_title')}</CardTitle>
                <CardDescription>{t('admin.vouchers.create_desc')}</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className='sm:col-span-2 space-y-2'>
                        <Label htmlFor="code">{t('admin.vouchers.code')}</Label>
                        <div className='flex gap-2'>
                            <Input id="code" value={code} onChange={e => setCode(e.target.value)} className="font-mono"/>
                            <Button variant="outline" onClick={generateNewCode}>{t('admin.vouchers.generate_new')}</Button>
                        </div>
                    </div>
                     <div className='space-y-2'>
                        <Label htmlFor="credits">{t('admin.vouchers.credits')}</Label>
                        <Input id="credits" type="number" value={credits} onChange={e => setCredits(Number(e.target.value))} />
                    </div>
                </div>
            </CardContent>
            <CardFooter>
                 <Button onClick={handleCreate} disabled={isCreating}>
                    {isCreating ? <Loader2 className='ms-2 h-4 w-4 animate-spin' /> : <Ticket className='ms-2 h-4 w-4' />}
                    {t('admin.vouchers.create_button')}
                </Button>
            </CardFooter>
        </Card>
    )
}
