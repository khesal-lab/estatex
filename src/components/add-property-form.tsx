'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import Image from 'next/image';
import { CheckCircle, ImagePlus, Loader2, Sparkles, AlertTriangle } from 'lucide-react';
import { Badge } from './ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore, useFirebaseApp } from '@/firebase';
import Link from 'next/link';
import { z } from 'zod';
import { getStorage, ref, uploadString, getDownloadURL, Storage } from 'firebase/storage';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { analyzePropertyImage, AnalyzePropertyImageOutput } from '@/ai/flows/analyze-property-image';

function SubmitButton({ isSubmitting }: { isSubmitting: boolean }) {
  return (
    <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
      {isSubmitting ? (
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

const persianToArabic = (str: string) => str.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString());

const FormSchema = z.object({
  title: z.string().min(3, { message: 'عنوان باید حداقل ۳ کاراکتر باشد.' }),
  price: z.preprocess(
    (val) => {
        if (typeof val !== 'string') return NaN;
        // Remove formatting, convert Persian digits, and convert to number
        const cleaned = val.replace(/,|٬|تومان/g, '').trim();
        const arabicNumerals = persianToArabic(cleaned);
        return arabicNumerals === '' ? NaN : Number(arabicNumerals);
    },
    z.number({invalid_type_error: 'لطفا قیمت را به صورت عددی وارد کنید.'}).min(1, { message: 'قیمت نمی‌تواند صفر باشد.' })
  ),
  description: z.string().optional(),
  images: z
    .array(z.string())
    .min(1, 'لطفا حداقل یک تصویر انتخاب کنید.')
    .max(MAX_IMAGES, `شما می‌توانید حداکثر ${MAX_IMAGES} تصویر آپلود کنید.`),
});

const timeout = (ms: number, message: string) => {
    return new Promise((_, reject) => 
        setTimeout(() => reject(new Error(message)), ms)
    );
};

const uploadImages = async (images: string[], userId: string, storage: Storage): Promise<string[]> => {
    const uploadPromises = images.map((image, index) => {
        const imageRef = ref(storage, `properties/${userId}/${Date.now()}-${index}`);
        return uploadString(imageRef, image, 'data_url').then(snapshot => getDownloadURL(snapshot.ref));
    });
    return Promise.all(uploadPromises);
};

export default function AddPropertyForm() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const storage = useMemo(() => getStorage(firebaseApp), [firebaseApp]);
  const { toast } = useToast();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successState, setSuccessState] = useState<{ features: string[] } | null>(null);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [imagesDataUrl, setImagesDataUrl] = useState<string[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    
    // Revoke previous blob URLs
    imagePreviews.forEach(url => {
        if (url.startsWith('blob:')) {
            URL.revokeObjectURL(url);
        }
    });

    if (fileArray.length > MAX_IMAGES) {
      toast({
          variant: "destructive",
          title: "تعداد تصاویر زیاد است",
          description: `شما می‌توانید حداکثر ${MAX_IMAGES} تصویر آپلود کنید.`,
      });
      if(fileInputRef.current) fileInputRef.current.value = "";
      setImagePreviews([]);
      setImagesDataUrl([]);
      return;
    }
    
    for (const file of fileArray) {
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        toast({
          variant: "destructive",
          title: "حجم فایل زیاد است",
          description: `فایل "${file.name}" بزرگتر از ${MAX_IMAGE_SIZE_MB} مگابایت است.`,
        });
        if(fileInputRef.current) fileInputRef.current.value = "";
        setImagePreviews([]);
        setImagesDataUrl([]);
        return;
      }
    }
    
    const newPreviews = fileArray.map(file => URL.createObjectURL(file));
    setImagePreviews(newPreviews);

    try {
      const dataUrls = await Promise.all(fileArray.map(fileToDataUrl));
      setImagesDataUrl(dataUrls);
    } catch(error) {
      console.error("Error reading file:", error);
      toast({
          variant: "destructive",
          title: "خطا در خواندن فایل",
          description: "مشکلی در هنگام پردازش تصاویر شما رخ داد.",
      });
       if(fileInputRef.current) fileInputRef.current.value = "";
       setImagePreviews([]);
       setImagesDataUrl([]);
    }
  };
  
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
        images: imagesDataUrl,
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
        const { title, price, description, images } = validatedFields.data;

        // Step 1: Upload images with timeout
        const imageUrls = await Promise.race([
            uploadImages(images, user.uid, storage),
            timeout(120000, 'آپلود تصاویر بیش از حد طول کشید. لطفا اینترنت خود را بررسی کرده و دوباره تلاش کنید.')
        ]) as string[];
        
        // Step 2: Analyze the first image with timeout
        const analysisResult = await Promise.race([
            analyzePropertyImage({ photoDataUri: images[0] }),
            timeout(45000, 'تحلیل هوشمند تصویر بیش از حد طول کشید. لطفا دوباره تلاش کنید.')
        ]) as AnalyzePropertyImageOutput;
        
        // Step 3: Prepare property data
        const propertyData = {
            userId: user.uid,
            title,
            price,
            description,
            features: analysisResult.suggestedFeatures,
            imageUrls,
            createdAt: serverTimestamp(),
        };

        // Step 4: Add document to Firestore with timeout
        await Promise.race([
            addDoc(collection(firestore, 'properties'), propertyData),
            timeout(30000, 'ثبت اطلاعات در پایگاه داده بیش از حد طول کشید. لطفا دوباره تلاش کنید.')
        ]);
        
        setSuccessState({ features: analysisResult.suggestedFeatures });

    } catch (e: any) {
        let description = e.message || 'یک خطای پیش‌بینی نشده رخ داد. لطفا دوباره تلاش کنید.';
        if (e.message?.includes('آپلود تصاویر بیش از حد طول کشید')) {
            description += ' همچنین، مطمئن شوید که سرویس Firebase Storage در کنسول فایربیس شما فعال است.';
        }
        toast({
          variant: 'destructive',
          title: 'خطا در ثبت آگهی',
          description: description,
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
    setSuccessState(null);
    formRef.current?.reset();
    imagePreviews.forEach(url => URL.revokeObjectURL(url));
    setImagePreviews([]);
    setImagesDataUrl([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  if (successState) {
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
                    {successState.features.map((feature, index) => (
                        <Badge key={index} variant="secondary" className="text-base px-3 py-1">{feature}</Badge>
                    ))}
                </div>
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
                        className="p-0 h-auto font-medium text-primary"
                        onClick={() => fileInputRef.current?.click()}>
                        آپلود فایل‌ها
                    </Button>
                    <input ref={fileInputRef} id="file-upload" name="file-upload" type="file" className="sr-only" accept="image/*" onChange={handleImageChange} multiple/>
                  <p className="ps-1">یا فایل‌ها را اینجا بکشید</p>
                </div>
                <p className="text-xs text-muted-foreground">PNG, JPG, تا ${MAX_IMAGE_SIZE_MB}MB</p>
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
