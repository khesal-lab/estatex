import { Handshake } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function CoConstructionPage() {
  return (
    <div className="container mx-auto max-w-5xl py-8 px-4">
      <div className="flex items-center gap-4 mb-8">
        <Handshake className="h-10 w-10 text-primary" />
        <h1 className="text-3xl font-bold text-primary/90">مشارکت در ساخت</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>فرصت‌های ویژه برای سازندگان و مالکین</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            در این بخش، پروژه‌های تعریف‌شده برای مشارکت در ساخت نمایش داده می‌شوند. این قابلیت در حال حاضر در دست توسعه است.
            در آینده، یک پنل مدیریتی اختصاصی برای تعریف و مدیریت این پروژه‌ها و ثبت‌نام کاربران علاقه‌مند ایجاد خواهد شد.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
