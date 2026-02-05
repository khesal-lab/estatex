import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import placeholderData from '@/lib/placeholder-images.json';
import { Building, Info } from 'lucide-react';

export default function AboutPage() {
  const { agencies } = placeholderData;

  return (
    <div className="container mx-auto max-w-4xl py-8 px-4">
      <h1 className="text-3xl font-bold mb-6 text-center text-primary/80 flex items-center justify-center gap-2">
        <Info className="h-8 w-8" />
        درباره ما
      </h1>
      
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>شرکت ساختمانی اسمارت استیت</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground leading-relaxed">
            شرکت ساختمانی اسمارت استیت با بیش از دو دهه تجربه در صنعت ساخت و ساز، به عنوان یکی از پیشگامان در ارائه راهکارهای نوین ساختمانی و سرمایه‌گذاری در املاک و مستغلات شناخته می‌شود. ما با بهره‌گیری از تیمی متخصص و متعهد و با استفاده از آخرین فناوری‌های روز دنیا، در تلاشیم تا پروژه‌هایی با بالاترین استاندارد کیفیت و طراحی را به مشتریان خود ارائه دهیم. ماموریت ما، خلق فضاهایی برای زندگی و کار است که نه تنها زیبا و کاربردی باشند، بلکه به عنوان یک سرمایه‌گذاری مطمئن و پایدار برای آینده شما عمل کنند. از مشارکت در ساخت تا پروژه‌های پیش‌فروش و فرصت‌های ویژه سرمایه‌گذاری، ما همواره در کنار شما هستیم تا بهترین انتخاب را داشته باشید.
          </p>
        </CardContent>
      </Card>

      <div className="mt-12">
        <h2 className="text-2xl font-bold mb-6 text-center text-primary/80 flex items-center justify-center gap-2">
            <Building className="h-7 w-7" />
            بنگاه‌های همکار ما
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 items-center">
            {agencies.map(agency => (
                <div key={agency.id} className="p-4 bg-card rounded-lg flex justify-center items-center h-24 shadow-sm hover:shadow-md transition-shadow">
                    <div className="relative w-full h-full">
                         <Image 
                            src={agency.logoUrl}
                            alt={agency.name}
                            fill
                            sizes="150px"
                            className="object-contain"
                        />
                    </div>
                </div>
            ))}
        </div>
      </div>
    </div>
  );
}
