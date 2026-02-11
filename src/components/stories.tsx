'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import placeholderData from '@/lib/placeholder-images.json';
import { useState } from 'react';
import { X } from 'lucide-react';

export function Stories() {
  const { stories } = placeholderData;
  const [isExpanded, setIsExpanded] = useState(false);

  // Take the first few stories for the stacked view
  const stackedStories = stories.slice(0, 4);

  return (
    <div className="relative">
      {isExpanded ? (
        // Expanded View: A fixed panel that overlays content
        <div 
          className="fixed inset-0 z-50"
          onClick={() => setIsExpanded(false)}
        >
          <div 
             className="absolute inset-0 bg-background/80 backdrop-blur-sm"
             aria-hidden="true"
          ></div>
          <div 
            className="fixed top-[4.5rem] left-1/2 -translate-x-1/2 w-[calc(100vw-2rem)] max-w-lg p-2 rounded-xl border bg-card shadow-lg animate-in fade-in-0 zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative">
              <ScrollArea className="w-full whitespace-nowrap">
                <div className="flex w-max gap-4 p-4">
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
                <ScrollBar orientation="horizontal" className="h-2" />
              </ScrollArea>
              <button 
                onClick={() => setIsExpanded(false)}
                className="absolute -top-1 -right-1 z-10 p-1 bg-muted/50 rounded-full hover:bg-muted"
              >
                <X className="h-4 w-4 text-muted-foreground"/>
                <span className="sr-only">Close Stories</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        // Collapsed View: Stacked avatars button
        <button 
          onClick={() => setIsExpanded(true)}
          className="h-10 w-auto px-1.5 flex items-center justify-center rounded-full bg-card/80 backdrop-blur-sm border shadow-sm hover:shadow-md transition-shadow focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
          aria-label="Open Stories"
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
        </button>
      )}
    </div>
  );
}
