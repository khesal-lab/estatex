'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/language-context';
import { Loader2, PlusCircle, Trash2, RefreshCcw, Camera } from 'lucide-react';
import { Card, CardContent } from './ui/card';
import Image from 'next/image';

// This is a placeholder component. The full functionality will be implemented in a future step.

export default function MyStoriesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLanguage();

  // Placeholder data
  const stories = [
    { id: '1', url: 'https://picsum.photos/seed/s_story1/270/480', expires: '12 hours left' },
    { id: '2', url: 'https://picsum.photos/seed/s_story2/270/480', expires: '2 hours left' },
  ];
  const canUpload = stories.length < 3;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('profile.my_stories')}</DialogTitle>
          <DialogDescription>{t('profile.stories_description')}</DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
            <h3 className="text-sm font-medium text-muted-foreground">{t('profile.active_stories')} ({stories.length}/3)</h3>
            {stories.length > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                    {stories.map(story => (
                        <div key={story.id} className="relative group aspect-[9/16] rounded-md overflow-hidden">
                             <Image src={story.url} alt="Story" fill className="object-cover" />
                             <div className="absolute inset-0 bg-black/40 flex flex-col justify-between p-1">
                                 <div className="flex justify-end gap-1">
                                     <Button variant="destructive" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100">
                                         <Trash2 className="h-3 w-3"/>
                                     </Button>
                                     <Button variant="secondary" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100">
                                         <RefreshCcw className="h-3 w-3"/>
                                     </Button>
                                 </div>
                                 <p className="text-white text-[10px] bg-black/50 px-1 py-0.5 rounded-sm self-center">{story.expires}</p>
                             </div>
                        </div>
                    ))}
                </div>
            ) : (
                <Card className="flex items-center justify-center h-24 border-dashed">
                    <p className="text-sm text-muted-foreground">{t('profile.no_active_stories')}</p>
                </Card>
            )}

            <Button className="w-full" disabled={!canUpload}>
                <PlusCircle className="ms-2 h-4 w-4" />
                {t('profile.upload_story')}
            </Button>
            {!canUpload && <p className="text-xs text-center text-muted-foreground">{t('profile.story_limit_reached')}</p>}

        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('profile.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
