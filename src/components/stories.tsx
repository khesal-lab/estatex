'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import placeholderData from '@/lib/placeholder-images.json';

export function Stories() {
  const { stories } = placeholderData;

  return (
    <div className="w-full pt-4">
      <ScrollArea className="w-full whitespace-nowrap">
        <div className="flex w-max gap-4 px-4">
          {stories.map(story => (
            <div key={story.id} className="flex flex-col items-center space-y-2">
              <button className="focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded-full">
                <Avatar className="h-16 w-16 border-2 border-pink-500 p-0.5">
                  <AvatarImage src={story.avatarUrl} alt={story.username} />
                  <AvatarFallback>{story.username.charAt(0)}</AvatarFallback>
                </Avatar>
              </button>
              <span className="text-xs text-muted-foreground">{story.username}</span>
            </div>
          ))}
        </div>
        <ScrollBar orientation="horizontal" className="h-0"/>
      </ScrollArea>
    </div>
  );
}
