'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import { useFirestore, useUser } from '@/firebase/provider';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { collection, doc, query, orderBy, addDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, Send } from 'lucide-react';
import { ScrollArea } from '../ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';

type Message = {
  id: string;
  senderId: string;
  text: string;
  createdAt: { toDate: () => Date };
};

type ChatInterfaceProps = {
  ticketId: string;
  adminAvatarUrl?: string | null;
  userAvatarUrl?: string | null;
};

export default function ChatInterface({ ticketId, adminAvatarUrl, userAvatarUrl }: ChatInterfaceProps) {
  const { user } = useUser();
  const firestore = useFirestore();
  const { t } = useLanguage();
  const { toast } = useToast();
  const [newMessage, setNewMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  const messagesQuery = useMemo(() => {
    return query(
      collection(firestore, 'supportTickets', ticketId, 'messages'),
      orderBy('createdAt', 'asc')
    );
  }, [firestore, ticketId]);

  const { data: messages, isLoading } = useCollection<Message>(messagesQuery);

  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user) return;

    setIsSending(true);
    try {
      const ticketRef = doc(firestore, 'supportTickets', ticketId);
      const messagesRef = collection(ticketRef, 'messages');

      await addDoc(messagesRef, {
        senderId: user.uid,
        text: newMessage,
        createdAt: serverTimestamp(),
      });
      
      await updateDoc(ticketRef, {
        lastMessage: newMessage.substring(0, 50),
        lastUpdatedAt: serverTimestamp(),
        status: 'open',
      });

      setNewMessage('');
    } catch (error) {
      console.error('Error sending message:', error);
      toast({ variant: 'destructive', title: t('support.send_message_error') });
    } finally {
      setIsSending(false);
    }
  };

  if (isLoading) {
    return <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  
  return (
    <div className="flex flex-col h-full">
      <ScrollArea className="flex-1 p-4" ref={scrollAreaRef}>
        <div className="space-y-4">
          {messages?.map((message) => {
            const isSender = message.senderId === user?.uid;
            const avatarUrl = isSender ? userAvatarUrl : adminAvatarUrl;

            return (
              <div key={message.id} className={`flex items-end gap-2 ${isSender ? 'justify-end' : 'justify-start'}`}>
                 {!isSender && (
                    <Avatar className="h-8 w-8">
                        <AvatarImage src={avatarUrl || undefined} />
                        <AvatarFallback>A</AvatarFallback>
                    </Avatar>
                 )}
                <div
                  className={`max-w-xs md:max-w-md lg:max-w-lg rounded-lg px-4 py-2 ${
                    isSender ? 'bg-primary text-primary-foreground rounded-br-none' : 'bg-muted rounded-bl-none'
                  }`}
                >
                  <p className="text-sm">{message.text}</p>
                </div>
                 {isSender && (
                    <Avatar className="h-8 w-8">
                        <AvatarImage src={avatarUrl || undefined} />
                        <AvatarFallback>U</AvatarFallback>
                    </Avatar>
                 )}
              </div>
            );
          })}
        </div>
      </ScrollArea>
      <div className="p-4 border-t">
        <form onSubmit={handleSendMessage} className="flex items-center gap-2">
          <Input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder={t('property_chat.placeholder')}
            disabled={isSending}
            autoComplete='off'
          />
          <Button type="submit" size="icon" disabled={isSending || !newMessage.trim()}>
            {isSending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
          </Button>
        </form>
      </div>
    </div>
  );
}
