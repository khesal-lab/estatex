import { Landmark } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function SpecialProjectsPage() {
  return (
    <div className="container mx-auto max-w-5xl py-8 px-4">
      <div className="flex items-center gap-4 mb-8">
        <Landmark className="h-10 w-10 text-primary" />
        <h1 className="text-3xl font-bold text-primary/90">پروژه‌های ویژه</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>فرصت‌های انحصاری سرمایه‌گذاری و سکونت</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            لیست پروژه‌های ساختمانی ویژه و انحصاری شرکت در این بخش قرار می‌گیرد. این قابلیت در حال حاضر در دست توسعه است.
            در آینده، یک پنل مدیریتی اختصاصی برای تعریف و مدیریت این پروژه‌ها و ثبت‌نام کاربران علاقه‌مند ایجاد خواهد شد.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
