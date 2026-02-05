import { Building2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function PreSalePage() {
  return (
    <div className="container mx-auto max-w-5xl py-8 px-4">
      <div className="flex items-center gap-4 mb-8">
        <Building2 className="h-10 w-10 text-primary" />
        <h1 className="text-3xl font-bold text-primary/90">پیش فروش</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>سرمایه‌گذاری هوشمند در آینده</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
           در این بخش، واحدهای مسکونی و تجاری که به صورت پیش‌فروش عرضه می‌شوند، لیست خواهند شد. این قابلیت در حال حاضر در دست توسعه است.
           در آینده، یک پنل مدیریتی اختصاصی برای تعریف و مدیریت این پروژه‌ها و ثبت‌نام کاربران علاقه‌مند ایجاد خواهد شد.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
