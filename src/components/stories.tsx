'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import placeholderData from '@/lib/placeholder-images.json';
import { Dispatch, SetStateAction } from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '@/context/language-context';

interface StoriesProps {
  isExpanded: boolean;
  setIsExpanded: Dispatch<SetStateAction<boolean>>;
}

export function Stories({ isExpanded, setIsExpanded }: StoriesProps) {
  const { stories } = placeholderData;
  const { t } = useLanguage();

  // Take the first few stories for the stacked view
  const stackedStories = stories.slice(0, 4);

  return (
    <div className="fixed top-20 right-4 z-50">
      {isExpanded ? (
        // Expanded View: Horizontal scrollable list
        <div className="w-[calc(100vw-2rem)] max-w-lg p-2 rounded-xl border bg-card/80 backdrop-blur-sm shadow-lg animate-in fade-in-0 zoom-in-95">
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
              className="absolute top-0 right-0 z-10 p-1 bg-muted/50 rounded-full hover:bg-muted"
            >
              <X className="h-4 w-4 text-muted-foreground"/>
              <span className="sr-only">Close Stories</span>
            </button>
          </div>
        </div>
      ) : (
        // Collapsed View: Stacked avatars
        <button 
          onClick={() => setIsExpanded(true)}
          className="h-12 w-auto px-2 flex items-center justify-center rounded-full bg-card/80 backdrop-blur-sm border shadow-lg hover:shadow-xl transition-shadow focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
          aria-label="Open Stories"
        >
          <div className="flex -space-x-4 rtl:space-x-reverse">
             {stackedStories.map((story) => (
                <Avatar key={story.id} className="h-10 w-10 border-2 border-background">
                    <AvatarImage src={story.avatarUrl} alt={story.username} />
                    <AvatarFallback>{story.username.charAt(0)}</AvatarFallback>
                </Avatar>
             ))}
             {stories.length > stackedStories.length && (
                <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-background bg-muted text-xs font-medium text-muted-foreground">
                    +{stories.length - stackedStories.length}
                </div>
             )}
          </div>
        </button>
      )}
    </div>
  );
}
