'use client';

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useFirestore, useUser } from '@/firebase/provider';
import { doc } from 'firebase/firestore';
import { Loader2, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import ChatInterface from '@/components/support/chat-interface';
import { useLanguage } from '@/context/language-context';

type SupportTicket = {
  id: string;
  subject: string;
  status: 'open' | 'closed';
  userId: string;
};

// A simple placeholder for the admin avatar
const ADMIN_AVATAR_URL = "https://picsum.photos/seed/admin/100/100";


export default function UserTicketDetailsPage() {
  const params = useParams();
  const { user } = useUser();
  const { ticketId } = params;
  const firestore = useFirestore();
  const { t } = useLanguage();

  const ticketRef = useMemo(() => doc(firestore, 'supportTickets', ticketId as string), [firestore, ticketId]);
  const { data: ticket, isLoading } = useDoc<SupportTicket>(ticketRef);

  if (isLoading) {
    return <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  // Security check: Make sure the user viewing this ticket is the one who created it.
  if (!ticket || ticket.userId !== user?.uid) {
    return (
      <div className="text-center py-8">
        <p>Ticket not found or you do not have permission to view it.</p>
        <Button asChild variant="link"><Link href="/profile/support">Back to My Tickets</Link></Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-2xl py-8 px-4">
        <div className="flex flex-col h-[calc(100vh-8rem)] bg-background border rounded-lg overflow-hidden">
             <div className="p-4 border-b">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Button variant="outline" size="icon" className="h-8 w-8" asChild>
                            <Link href="/profile/support"><ArrowLeft className="h-4 w-4" /></Link>
                        </Button>
                        <div>
                            <h1 className="text-lg font-semibold">{ticket.subject}</h1>
                        </div>
                        <Badge variant={ticket.status === 'open' ? 'destructive' : 'secondary'}>
                            {t(`support.status_${ticket.status}`)}
                        </Badge>
                    </div>
                </div>
            </div>
            <div className="flex-1">
                <ChatInterface ticketId={ticketId as string} userAvatarUrl={user?.photoURL} adminAvatarUrl={ADMIN_AVATAR_URL} />
            </div>
        </div>
    </div>
  );
}
