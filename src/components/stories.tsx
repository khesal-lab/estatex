
'use client';

import React from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog } from '@/components/ui/dialog';
import placeholderData from '@/lib/placeholder-images.json';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';

const StoryViewerPlaceholder = () => null;

export function Stories() {
  const { toast } = useToast();
  const { t } = useLanguage();
  const stories = placeholderData.stories.slice(0, 5);

  const handleOpenViewer = () => {
    toast({
      title: t('stories.toast_title'),
      description: t('stories.toast_description'),
    });
  };

  if (stories.length === 0) {
    return null;
  }
  
  const stackedStories = stories.slice(0, 4);

  return (
    <Dialog>
        <div
          className="h-8 w-auto px-2 flex items-center justify-center"
          aria-label={t('profile.my_stories')}
          role="button"
        >
          <div className="flex -space-x-3 rtl:space-x-reverse">
            {stackedStories.map((story, index) => (
              <button key={story.id} onClick={handleOpenViewer} className="focus:outline-none rounded-full focus:ring-2 focus:ring-primary focus:ring-offset-1 transition-transform active:scale-90">
                 <Avatar className="h-6 w-6 border-2 border-background ring-1 ring-pink-500">
                    <AvatarImage src={story.avatarUrl} alt={story.username} />
                    <AvatarFallback className="text-[8px]">{story.username[0]}</AvatarFallback>
                </Avatar>
              </button>
            ))}
            {stories.length > stackedStories.length && (
              <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-bold text-muted-foreground ring-1 ring-gray-400">
                +{stories.length - stackedStories.length}
              </div>
            )}
          </div>
        </div>
      
      <StoryViewerPlaceholder />
    </Dialog>
  );
}
