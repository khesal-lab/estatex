'use client';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/language-context';
import { Label } from './ui/label';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
import { Separator } from './ui/separator';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

export function FilterSheet({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const transactionType = searchParams.get('transactionType') || 'all';

  const createQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value === 'all') {
        params.delete(name);
      } else {
        params.set(name, value);
      }
      return params.toString();
    },
    [searchParams]
  );

  const handleTransactionTypeChange = (value: string) => {
    const queryString = createQueryString('transactionType', value);
    router.push(pathname + '?' + queryString);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-lg">
        <SheetHeader>
          <SheetTitle>{t('nav.filter')}</SheetTitle>
          <SheetDescription>{t('filter.description')}</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 py-4">
            <div className='space-y-2'>
                <Label>{t('add_property_form.label_transaction_type')}</Label>
                <RadioGroup 
                  value={transactionType} 
                  onValueChange={handleTransactionTypeChange} 
                  className="flex gap-4"
                >
                    <div className="flex items-center space-x-2 rtl:space-x-reverse">
                        <RadioGroupItem value="all" id="all" />
                        <Label htmlFor="all">{t('filter.all')}</Label>
                    </div>
                    <div className="flex items-center space-x-2 rtl:space-x-reverse">
                        <RadioGroupItem value="sale" id="sale" />
                        <Label htmlFor="sale">{t('add_property_form.label_sale')}</Label>
                    </div>
                    <div className="flex items-center space-x-2 rtl:space-x-reverse">
                        <RadioGroupItem value="rent" id="rent" />
                        <Label htmlFor="rent">{t('add_property_form.label_rent')}</Label>
                    </div>
                </RadioGroup>
            </div>
            <Separator />
            {/* Placeholder for more filters */}
             <div className="text-center text-muted-foreground p-4">
                <p>{t('filter.more_filters_soon')}</p>
            </div>
        </div>
        <SheetFooter>
          <SheetClose asChild>
            <Button type="button" className='w-full'>{t('filter.apply_filters')}</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
