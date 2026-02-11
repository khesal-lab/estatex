'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import placeholderData from '@/lib/placeholder-images.json';
import { useState } from 'react';
import { X } from 'lucide-react';
import { SheetPortal } from '@/components/ui/sheet';

export function Stories() {
  const { stories } = placeholderData;
  const [isExpanded, setIsExpanded] = useState(false);

  // Take the first few stories for the stacked view
  const stackedStories = stories.slice(0, 4);

  return (
    <>
      {/* Collapsed View: Stacked avatars button in the header */}
      <div
        onClick={() => setIsExpanded(true)}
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

      {isExpanded && (
        <SheetPortal>
          {/* Expanded View: A full-screen overlay with a centered panel */}
          <div 
            className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4"
            onClick={() => setIsExpanded(false)}
            role="dialog"
            aria-modal="true"
          >
            <div 
              className="absolute inset-0 bg-background/80 backdrop-blur-sm"
              aria-hidden="true"
            ></div>
            <div 
              className="relative bg-card w-full max-w-xl rounded-2xl shadow-lg p-4 animate-in fade-in-0 zoom-in-95"
              onClick={(e) => e.stopPropagation()}
            >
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
              <button 
                onClick={() => setIsExpanded(false)}
                className="absolute top-2 end-2 z-10 p-1 bg-muted/50 rounded-full hover:bg-muted"
                aria-label="Close Stories"
              >
                <X className="h-4 w-4 text-muted-foreground"/>
              </button>
            </div>
          </div>
        </SheetPortal>
      )}
    </>
  );
}
