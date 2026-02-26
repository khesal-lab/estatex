'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useUser, useFirestore } from '@/firebase/provider';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { collection, query, where, orderBy, addDoc, serverTimestamp, doc, setDoc } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, PlusCircle, ChevronRight, MessageSquare, Ticket } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { enUS, ar, tr, ru } from 'date-fns/locale';
import { faIR } from 'date-fns/locale/fa-IR';
import type { Locale } from 'date-fns';

type SupportTicket = {
  id: string;
  subject: string;
  status: 'open' | 'closed';
  lastUpdatedAt: { toDate: () => Date };
};

const dateLocales: Record<string, Locale> = {
  fa: faIR,
  en: enUS,
  ar: ar,
  tr: tr,
  ru: ru,
};

function NewTicketDialog({ onTicketCreated }: { onTicketCreated: () => void }) {
  const { t } = useLanguage();
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const handleCreateTicket = async () => {
    // Subject must be between 3 and 200 chars and message must be non-empty per security rules.
    if (!user || subject.trim().length < 3 || subject.trim().length > 200 || !message.trim()) return;

    setIsCreating(true);
    try {
      const now = serverTimestamp();

      // 1. Create the main ticket document first.
      // Sequential creation is necessary because the subcollection message rule
      // uses get() to check the parent's userId, and get() reads the committed state.
      const ticketCollectionRef = collection(firestore, 'supportTickets');
      const newTicketRef = doc(ticketCollectionRef);
      
      await setDoc(newTicketRef, {
        userId: user.uid,
        userEmail: user.email,
        userDisplayName: user.displayName,
        subject: subject.trim(),
        status: 'open',
        createdAt: now,
        lastUpdatedAt: now,
        lastMessage: message.trim().substring(0, 50),
      });

      // 2. Now that the parent ticket document is committed, create the first message.
      // This ensures the security rule's get() check on the parent document succeeds.
      const messagesRef = collection(newTicketRef, 'messages');
      await addDoc(messagesRef, {
        senderId: user.uid,
        text: message.trim(),
        createdAt: now,
      });

      toast({ title: t('support.create_ticket_success') });
      setSubject('');
      setMessage('');
      onTicketCreated();
      setIsOpen(false);
    } catch (error: any) {
      console.error('Error creating ticket:', error);
      toast({ 
        variant: 'destructive', 
        title: t('support.create_ticket_error'),
        description: error.message || 'An unexpected error occurred.'
      });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusCircle className="ms-2 h-4 w-4" />
          {t('support.new_ticket')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('support.new_ticket_dialog_title')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="subject">{t('support.subject')}</Label>
            <Input 
              id="subject" 
              value={subject} 
              onChange={(e) => setSubject(e.target.value)} 
              placeholder={t('support.subject_placeholder')}
            />
            {subject.trim().length > 0 && subject.trim().length < 3 && (
              <p className="text-xs text-destructive">{t('support.error_subject_min')}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="message">{t('support.message')}</Label>
            <Textarea id="message" value={message} onChange={(e) => setMessage(e.target.value)} rows={5} />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{t('profile.cancel')}</Button>
          </DialogClose>
          <Button onClick={handleCreateTicket} disabled={isCreating || subject.trim().length < 3 || !message.trim()}>
            {isCreating && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
            {t('support.send')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function UserSupportPage() {
  const { user } = useUser();
  const firestore = useFirestore();
  const { t, language } = useLanguage();

  const ticketsQuery = useMemo(() => {
    if (!user) return null;
    return query(
      collection(firestore, 'supportTickets'),
      where('userId', '==', user.uid),
      orderBy('lastUpdatedAt', 'desc')
    );
  }, [user, firestore]);

  const { data: tickets, isLoading, refetch } = useCollection<SupportTicket>(ticketsQuery);

  return (
    <div className="container mx-auto max-w-2xl py-8 px-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>{t('support.page_title')}</CardTitle>
            <CardDescription>{t('support.page_description')}</CardDescription>
          </div>
          <NewTicketDialog onTicketCreated={refetch} />
        </CardHeader>
        <CardContent>
          {isLoading && <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>}
          
          {!isLoading && (!tickets || tickets.length === 0) && (
            <div className="text-center py-12 text-muted-foreground flex flex-col items-center gap-4">
                <MessageSquare className="h-16 w-16" />
                <p>{t('support.no_tickets')}</p>
            </div>
          )}

          {tickets && tickets.length > 0 && (
            <div className="flex flex-col gap-3">
              {tickets.map((ticket) => (
                <Link key={ticket.id} href={`/profile/support/${ticket.id}`} className="block">
                  <div className="flex items-center justify-between rounded-lg border bg-card p-4 transition-all hover:bg-muted/50">
                    <div className="flex items-center gap-4">
                        <Ticket className="h-6 w-6 text-muted-foreground" />
                        <div>
                            <p className="font-semibold">{ticket.subject}</p>
                            <p className="text-sm text-muted-foreground">
                                {ticket.lastUpdatedAt ? format(ticket.lastUpdatedAt.toDate(), 'PPP', { locale: dateLocales[language] }) : '---'}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Badge variant={ticket.status === 'open' ? 'destructive' : 'secondary'}>{t(`support.status_${ticket.status}`)}</Badge>
                        <ChevronRight className="h-5 w-5 text-muted-foreground" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
