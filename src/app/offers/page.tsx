import { Star } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function OffersPage() {
  return (
    <div className="container mx-auto max-w-5xl py-8 px-4">
      <div className="flex items-center gap-4 mb-8">
        <Star className="h-10 w-10 text-primary" />
        <h1 className="text-3xl font-bold text-primary/90">آفرها و تخفیف‌ها</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>بهترین پیشنهادها برای شما</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            در این بخش، آفرها و تخفیف‌های ویژه برای خرید یا سرمایه‌گذاری نمایش داده می‌شود. این قابلیت در حال حاضر در دست توسعه است.
            در آینده، یک پنل مدیریتی اختصاصی برای تعریف و مدیریت این پیشنهادها ایجاد خواهد شد.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
