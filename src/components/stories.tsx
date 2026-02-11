'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import placeholderData from '@/lib/placeholder-images.json';
import {
  Dialog,
  DialogContent,
  DialogTrigger,
} from '@/components/ui/dialog';

export function Stories() {
  const { stories } = placeholderData;
  const stackedStories = stories.slice(0, 4);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <div
          className="h-10 w-auto px-2 flex items-center justify-center cursor-pointer hover:bg-muted/50 rounded-full"
          aria-label="Open Stories"
          role="button"
        >
          <div className="flex -space-x-4 rtl:space-x-reverse">
            {stackedStories.map((story) => (
              <Avatar key={story.id} className="h-8 w-8 border-2 border-background">
                <AvatarImage src={story.avatarUrl} alt={story.username} />
                <AvatarFallback>{story.username.charAt(0)}</AvatarFallback>
              </Avatar>
            ))}
            {stories.length > stackedStories.length && (
              <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-background bg-muted text-xs font-medium text-muted-foreground">
                +{stories.length - stackedStories.length}
              </div>
            )}
          </div>
        </div>
      </DialogTrigger>
      
      {/* 
        By default DialogContent is centered. We override the styles to place it at the top.
        We also remove the default padding, border, and background to make our custom panel seamless.
        The DialogOverlay (the blurred background) is rendered automatically by DialogContent.
      */}
      <DialogContent className="max-w-xl p-0 top-[5.5rem] translate-y-0 bg-transparent border-none shadow-none">
          <div className="relative bg-card w-full rounded-2xl shadow-lg p-4 animate-in fade-in-0 zoom-in-95">
            <ScrollArea className="w-full whitespace-nowrap">
                <div className="flex w-max gap-6 p-4">
                {stories.map(story => (
                    <div key={story.id} className="flex flex-col items-center space-y-2">
                    <button className="focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded-full">
                        <Avatar className="h-14 w-14 border-2 border-pink-500 p-0.5">
                        <AvatarImage src={story.avatarUrl} alt={story.username} />
                        <AvatarFallback>{story.username.charAt(0)}</AvatarFallback>
                        </Avatar>
                    </button>
                    <span className="text-sm text-muted-foreground">{story.username}</span>
                    </div>
                ))}
                </div>
                <ScrollBar orientation="horizontal" className="h-2" />
            </ScrollArea>
          </div>
      </DialogContent>
    </Dialog>
  );
}
