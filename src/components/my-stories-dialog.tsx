'use client';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/language-context';
import { Construction } from 'lucide-react';

export default function MyStoriesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLanguage();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('profile.my_stories')}</DialogTitle>
        </DialogHeader>
        <div className="py-8 flex flex-col items-center justify-center text-center text-muted-foreground space-y-4">
            <Construction className="h-16 w-16" />
            <p>این قابلیت به زودی به برنامه اضافه خواهد شد.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            بستن
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
