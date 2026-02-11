'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import placeholderData from '@/lib/placeholder-images.json';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { ChevronDown, ChevronUp } from 'lucide-react';

export function Stories() {
  const { stories } = placeholderData;
  const [isExpanded, setIsExpanded] = useState(false);

  // Add a placeholder for subtitle for the expanded view, mimicking a chat list
  const storiesWithDetails = stories.map((story, index) => ({
      ...story,
      lastMessage: `Check out the latest from ${story.username}`,
      timestamp: `10:${20 + index} PM`
  }));

  return (
    <div className="w-full pt-4 px-2 sm:px-4">
        <div 
            className={cn(
                "rounded-xl border bg-card/80 backdrop-blur-sm transition-all duration-300 ease-in-out",
                isExpanded ? "p-2" : "p-0 h-32 cursor-pointer"
            )}
            onClick={() => !isExpanded && setIsExpanded(true)}
        >
            {isExpanded ? (
                // Expanded View
                <div>
                    <button 
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsExpanded(false);
                        }}
                        className="w-full flex items-center justify-between text-sm font-medium text-muted-foreground p-2 rounded-lg hover:bg-muted"
                    >
                        <span>Stories</span>
                        <ChevronUp className="h-5 w-5" />
                    </button>
                    <div className="flex flex-col gap-1 mt-1 max-h-96 overflow-y-auto">
                        {storiesWithDetails.map(story => (
                            <button key={story.id} className="w-full text-left p-2 rounded-lg hover:bg-muted flex items-center gap-3">
                                <Avatar className="h-14 w-14 border-2 border-pink-500 p-0.5">
                                    <AvatarImage src={story.avatarUrl} alt={story.username} />
                                    <AvatarFallback>{story.username.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div className="flex-grow overflow-hidden">
                                    <p className="font-semibold truncate">{story.username}</p>
                                    <p className="text-sm text-muted-foreground truncate">{story.lastMessage}</p>
                                </div>
                                <div className="text-xs text-muted-foreground self-start">{story.timestamp}</div>
                            </button>
                        ))}
                    </div>
                </div>
            ) : (
                // Collapsed View
                <div className="relative h-full w-full">
                     <ScrollArea className="w-full h-full whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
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
                    <div 
                        className="absolute inset-x-0 bottom-0 h-6 flex justify-center items-end bg-gradient-to-t from-card/80 to-transparent pointer-events-none"
                    >
                        <ChevronDown className="h-5 w-5 text-muted-foreground/70" />
                    </div>
                </div>
            )}
        </div>
    </div>
  );
}
