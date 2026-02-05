'use client';

import { useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckCircle, Loader2, AlertTriangle, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore } from '@/firebase';
import Link from 'next/link';
import { z } from 'zod';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import placeholderData from '@/lib/placeholder-images.json';


function SubmitButton({ isSubmitting }: { isSubmitting: boolean }) {
  return (
    <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
      {isSubmitting ? (
        <>
          <Loader2 className="ms-2 h-5 w-5 animate-spin" />
          در حال ثبت آگهی...
        </>
      ) : (
        'ثبت آگهی'
      )}
    </Button>
  );
}


const persianToArabic = (str: string) => str.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString());

const FormSchema = z.object({
  title: z.string().min(3, { message: 'عنوان باید حداقل ۳ کاراکتر باشد.' }),
  price: z.preprocess(
    (val) => {
        if (typeof val !== 'string') return NaN;
        const cleaned = val.replace(/,|٬|تومان/g, '').trim();
        if (cleaned === '') return NaN;
        const arabicNumerals = persianToArabic(cleaned);
        return Number(arabicNumerals);
    },
    z.number({invalid_type_error: 'لطفا قیمت را به صورت عددی وارد کنید.'}).min(0, { message: 'قیمت نمی‌تواند منفی باشد.' })
  ),
  description: z.string().optional(),
});


export default function AddPropertyForm() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);


 const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    
    if (!user) {
        toast({ variant: "destructive", title: "خطا", description: "برای ثبت آگهی باید ابتدا وارد شوید." });
        return;
    }

    const formData = new FormData(event.currentTarget);
    const validatedFields = FormSchema.safeParse({
        title: formData.get('title'),
        price: formData.get('price'),
        description: formData.get('description'),
    });

    if (!validatedFields.success) {
        const firstError = Object.values(validatedFields.error.flatten().fieldErrors)[0]?.[0];
        toast({
            variant: "destructive",
            title: "خطا در اطلاعات ورودی",
            description: firstError || "لطفا اطلاعات فرم را به درستی وارد کنید.",
        });
        return;
    }
    
    setIsSubmitting(true);

    try {
        const { title, price, description } = validatedFields.data;
        
        // Pick a random placeholder image
        const randomProperty = placeholderData.properties[Math.floor(Math.random() * placeholderData.properties.length)];
        
        const propertyData = {
            userId: user.uid,
            title,
            price,
            description,
            imageUrls: [randomProperty.imageUrl],
            features: [],
            location: {
                lat: 35.6892 + (Math.random() - 0.5) * 0.2,
                lng: 51.3890 + (Math.random() - 0.5) * 0.2,
            },
            createdAt: serverTimestamp(),
        };

        await addDoc(collection(firestore, 'properties'), propertyData);
        
        setIsSuccess(true);

    } catch (e: any) {
         toast({
          variant: 'destructive',
          title: 'خطا در ثبت آگهی',
          description: "یک خطای پیش‌بینی نشده رخ داد. لطفا اینترنت خود را بررسی کرده و دوباره تلاش کنید. اگر مشکل ادامه داشت، ممکن است سرویس ذخیره‌سازی فایل (Storage) در پروژه فایربیس شما فعال نباشد.",
        });
    } finally {
        setIsSubmitting(false);
    }
};


  if (isUserLoading) {
     return <div className="flex justify-center items-center h-48"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  if (!user) {
    return (
        <Card className="w-full text-center">
            <CardHeader>
                <AlertTriangle className="mx-auto h-12 w-12 text-destructive" />
                <CardTitle className="mt-4">دسترسی غیرمجاز</CardTitle>
            </CardHeader>
            <CardContent>
                <p>برای ثبت آگهی، لطفا ابتدا وارد حساب کاربری خود شوید.</p>
            </CardContent>
            <CardFooter>
                <Button asChild className="w-full">
                    <Link href="/profile">رفتن به صفحه ورود</Link>
                </Button>
            </CardFooter>
        </Card>
    );
  }
  
  const handleReset = () => {
    setIsSuccess(false);
    formRef.current?.reset();
  }

  if (isSuccess) {
    return (
        <Card className="w-full">
            <CardHeader className="text-center">
                <CheckCircle className="mx-auto h-12 w-12 text-green-500" />
                <CardTitle className="text-2xl mt-4">آگهی با موفقیت ثبت شد!</CardTitle>
            </CardHeader>
            <CardContent>
                 <p className="text-center text-muted-foreground">
                    آگهی شما با موفقیت در سیستم ثبت گردید.
                </p>
            </CardContent>
            <CardFooter className='flex-col gap-4'>
                <Button onClick={handleReset} className="w-full">ثبت آگهی جدید</Button>
                <Button variant="outline" className="w-full" asChild><Link href="/">بازگشت به صفحه اصلی</Link></Button>
            </CardFooter>
        </Card>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">عنوان</Label>
            <Input id="title" name="title" placeholder="مثلا: آپارتمان دوخوابه در سعادت آباد" required />
          </div>

          <div className="space-y-2">
            <Label htmlFor="price">قیمت (به تومان)</Label>
            <Input id="price" name="price" placeholder="مثلا: ۲۵۰۰۰۰۰۰۰۰" required />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">توضیحات</Label>
            <Textarea id="description" name="description" placeholder="توضیحاتی در مورد ملک بنویسید... مثلا امکانات، دسترسی محلی، ویژگی‌های خاص و غیره" rows={4} />
          </div>
          
           <div className="space-y-2">
            <Label>تصاویر</Label>
             <div
                className="flex flex-col items-center justify-center w-full p-6 border-2 border-dashed rounded-lg cursor-not-allowed bg-muted/50">
                <div className="text-center">
                    <Upload className="mx-auto h-10 w-10 text-muted-foreground"/>
                    <p className="mt-2 text-sm text-muted-foreground">
                        در حال حاضر امکان آپلود تصویر وجود ندارد.
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                        یک تصویر پیش‌فرض برای آگهی شما انتخاب خواهد شد.
                    </p>
                </div>
            </div>
           </div>

        </CardContent>
        <CardFooter>
            <SubmitButton isSubmitting={isSubmitting} />
        </CardFooter>
      </Card>
    </form>
  );
}
