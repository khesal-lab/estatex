'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { createProperty, type State } from '@/app/add/actions';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import Image from 'next/image';
import { CheckCircle, ImagePlus, Loader2, Sparkles, AlertTriangle } from 'lucide-react';
import { Badge } from './ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/firebase';
import Link from 'next/link';

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className="w-full" size="lg">
      {pending ? (
        <>
          <Loader2 className="ms-2 h-5 w-5 animate-spin" />
          در حال تحلیل و ثبت...
        </>
      ) : (
        <>
          <Sparkles className="ms-2 h-5 w-5" />
          ثبت و تحلیل هوشمند
        </>
      )}
    </Button>
  );
}

const fileToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
};

const MAX_IMAGES = 6;
const MAX_IMAGE_SIZE_MB = 4;
const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

export default function AddPropertyForm() {
  const { user, isUserLoading } = useUser();
  const initialState: State = { message: null, errors: {} };
  const [state, dispatch] = useActionState(createProperty, initialState);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [imagesDataUrl, setImagesDataUrl] = useState<string[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!state?.message) return;

    if (state.errors) { // Zod validation errors
        toast({
            variant: "destructive",
            title: "خطا در اطلاعات ورودی",
            description: state.message,
        });
    } else if (state.features) { // Success
        // On success, we show the success card, so no toast is needed.
        // We just reset the form state.
        formRef.current?.reset();
        setImagePreviews([]);
        setImagesDataUrl([]);
    } else { // Other server-side errors from the catch block
        toast({
            variant: "destructive",
            title: "خطا در هنگام ثبت",
            description: state.message,
        });
    }
  }, [state, toast]);

  // Effect to clean up Object URLs to prevent memory leaks
  useEffect(() => {
    return () => {
        imagePreviews.forEach(url => {
          if (url.startsWith('blob:')) {
            URL.revokeObjectURL(url);
          }
        });
    };
  }, [imagePreviews]);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const fileArray = Array.from(files);
    
    // Clear previous state before validation
    imagePreviews.forEach(url => {
        if (url.startsWith('blob:')) {
            URL.revokeObjectURL(url);
        }
    });
    setImagePreviews([]);
    setImagesDataUrl([]);
    if(fileInputRef.current) fileInputRef.current.value = "";

    // Validation for file count
    if (fileArray.length > MAX_IMAGES) {
      toast({
          variant: "destructive",
          title: "تعداد تصاویر زیاد است",
          description: `شما می‌توانید حداکثر ${MAX_IMAGES} تصویر آپلود کنید.`,
      });
      return;
    }
    
    // Validation for file size
    for (const file of fileArray) {
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        toast({
          variant: "destructive",
          title: "حجم فایل زیاد است",
          description: `فایل "${file.name}" بزرگتر از ${MAX_IMAGE_SIZE_MB} مگابایت است.`,
        });
        return;
      }
    }
    
    const newPreviews = fileArray.map(file => URL.createObjectURL(file));
    setImagePreviews(newPreviews);

    const dataUrls = await Promise.all(fileArray.map(fileToDataUrl));
    setImagesDataUrl(dataUrls);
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

  if (state.features && state.features.length > 0) {
    return (
        <Card className="w-full">
            <CardHeader className="text-center">
                <CheckCircle className="mx-auto h-12 w-12 text-green-500" />
                <CardTitle className="text-2xl mt-4">آگهی با موفقیت ثبت شد!</CardTitle>
            </CardHeader>
            <CardContent>
                <p className="text-center text-muted-foreground mb-4">
                    ویژگی‌های پیشنهادی هوش مصنوعی برای اولین عکس آگهی شما:
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                    {state.features.map((feature, index) => (
                        <Badge key={index} variant="secondary" className="text-base px-3 py-1">{feature}</Badge>
                    ))}
                </div>
            </CardContent>
            <CardFooter className='flex-col gap-4'>
                <Button onClick={() => window.location.reload()} className="w-full">ثبت آگهی جدید</Button>
                <Button variant="outline" className="w-full" onClick={() => window.location.href='/'}>بازگشت به صفحه اصلی</Button>
            </CardFooter>
        </Card>
    );
  }

  return (
    <form ref={formRef} action={dispatch} className="space-y-6">
      <input type="hidden" name="userId" value={user.uid} />
      <input type="hidden" name="imagesDataUrl" value={JSON.stringify(imagesDataUrl)} />
      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">عنوان</Label>
            <Input id="title" name="title" placeholder="مثلا: آپارتمان دوخوابه در سعادت آباد" required />
            {state.errors?.title && <p className="text-sm text-destructive">{state.errors.title}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="price">قیمت</Label>
            <Input id="price" name="price" placeholder="مثلا: ۲٬۵۰۰٬۰۰۰٬۰۰۰ تومان" required />
             {state.errors?.price && <p className="text-sm text-destructive">{state.errors.price}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">توضیحات</Label>
            <Textarea id="description" name="description" placeholder="توضیحاتی در مورد ملک بنویسید... مثلا امکانات، دسترسی محلی، ویژگی‌های خاص و غیره" rows={4} />
             {state.errors?.description && <p className="text-sm text-destructive">{state.errors.description}</p>}
          </div>

          <div className="space-y-2">
            <Label>تصاویر ملک (حداکثر ۶ عدد)</Label>
            <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-dashed rounded-md">
              <div className="space-y-1 text-center w-full">
                {imagePreviews.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
                        {imagePreviews.map((src, index) => (
                            <div key={index} className="relative aspect-video group">
                                <Image src={src} alt={`Preview ${index + 1}`} fill className="rounded-md object-cover" />
                            </div>
                        ))}
                    </div>
                ) : (
                  <ImagePlus className="mx-auto h-12 w-12 text-muted-foreground" />
                )}
                <div className="flex text-sm text-muted-foreground justify-center items-center pt-4">
                    <Button
                        type="button"
                        variant="link"
                        className="p-0 h-auto font-medium"
                        onClick={() => fileInputRef.current?.click()}>
                        آپلود فایل‌ها
                    </Button>
                    <input ref={fileInputRef} id="images" name="images" type="file" className="sr-only" accept="image/*" onChange={handleImageChange} multiple/>
                  <p className="ps-1">یا فایل‌ها را اینجا بکشید</p>
                </div>
                <p className="text-xs text-muted-foreground">PNG, JPG, تا ${MAX_IMAGE_SIZE_MB}MB</p>
              </div>
            </div>
             {state.errors?.images && <p className="text-sm text-destructive">{state.errors.images}</p>}
          </div>
        </CardContent>
        <CardFooter>
            <SubmitButton />
        </CardFooter>
      </Card>
    </form>
  );
}
