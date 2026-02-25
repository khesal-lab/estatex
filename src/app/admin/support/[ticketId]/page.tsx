'use client';

import { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useFirestore } from '@/firebase/provider';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { Loader2, ArrowLeft, CheckCircle, RotateCcw } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import ChatInterface from '@/components/support/chat-interface';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

type SupportTicket = {
  id: string;
  userEmail: string;
  userDisplayName: string;
  subject: string;
  status: 'open' | 'closed';
};

export default function AdminTicketDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { ticketId } = params;
  const firestore = useFirestore();
  const { toast } = useToast();
  const { t } = useLanguage();
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const ticketRef = useMemo(() => doc(firestore, 'supportTickets', ticketId as string), [firestore, ticketId]);
  const { data: ticket, isLoading } = useDoc<SupportTicket>(ticketRef);

  const handleStatusChange = async (newStatus: 'open' | 'closed') => {
    setIsUpdatingStatus(true);
    try {
      await updateDoc(ticketRef, {
        status: newStatus,
        lastUpdatedAt: serverTimestamp(),
      });
      toast({ title: t('admin.support.status_update_success') });
    } catch (error) {
      toast({ variant: 'destructive', title: t('admin.support.status_update_error') });
      console.error(error);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  if (isLoading) {
    return <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  if (!ticket) {
    return (
      <div className="text-center py-8">
        <p>{t('support.not_found')}</p>
        <Button asChild variant="link"><Link href="/admin/support">{t('admin.support.back_to_inbox')}</Link></Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-muted/40">
        <div className="p-4 border-b bg-background">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                     <Button variant="outline" size="icon" className="h-8 w-8" asChild>
                        <Link href="/admin/support"><ArrowLeft className="h-4 w-4" /></Link>
                    </Button>
                    <div>
                        <h1 className="text-lg font-semibold">{ticket.subject}</h1>
                        <p className="text-sm text-muted-foreground">
                            {t('admin.support.chat_title', { user: ticket.userDisplayName || ticket.userEmail })}
                        </p>
                    </div>
                     <Badge variant={ticket.status === 'open' ? 'destructive' : 'secondary'}>
                        {t(`support.status_${ticket.status}`)}
                    </Badge>
                </div>
                {ticket.status === 'open' ? (
                     <Button onClick={() => handleStatusChange('closed')} disabled={isUpdatingStatus} size="sm">
                        {isUpdatingStatus ? <Loader2 className="ms-2 h-4 w-4 animate-spin" /> : <CheckCircle className="ms-2 h-4 w-4" />}
                        {t('admin.support.resolve_ticket_button')}
                    </Button>
                ) : (
                    <Button onClick={() => handleStatusChange('open')} disabled={isUpdatingStatus} size="sm" variant="secondary">
                        {isUpdatingStatus ? <Loader2 className="ms-2 h-4 w-4 animate-spin" /> : <RotateCcw className="ms-2 h-4 w-4" />}
                        {t('admin.support.reopen_ticket_button')}
                    </Button>
                )}
            </div>
        </div>
        <div className="flex-1">
             <ChatInterface ticketId={ticketId as string} />
        </div>
    </div>
  );
}