'use client';

import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import Image from 'next/image';
import { CheckCircle, ImagePlus, Loader2, Sparkles, AlertTriangle } from 'lucide-react';
import { Badge } from './ui/badge';
import { useToast } from '@/hooks/use-toast';
import { initializeFirebase, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import Link from 'next/link';
import { z } from 'zod';
import { getStorage, ref, uploadString, getDownloadURL } from 'firebase/storage';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { analyzePropertyImage } from '@/ai/flows/analyze-property-image';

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

const FormSchema = z.object({
  title: z.string().min(3, { message: 'عنوان باید حداقل ۳ کاراکتر باشد.' }),
  price: z.string().min(1, { message: 'لطفا قیمت را وارد کنید.' }),
  description: z.string().optional(),
  images: z
    .array(z.string())
    .min(1, 'لطفا حداقل یک تصویر انتخاب کنید.')
    .max(MAX_IMAGES, `شما می‌توانید حداکثر ${MAX_IMAGES} تصویر آپلود کنید.`),
});

export default function AddPropertyForm() {
  const { user, isUserLoading } = useUser();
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

    // Create a fresh array from the FileList
    const fileArray = Array.from(files);
    
    // Revoke old blob URLs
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
      // Reset the input so the user can select again
      if(fileInputRef.current) fileInputRef.current.value = "";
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
  
  const uploadImages = async (images: string[], userId: string): Promise<string[]> => {
    const { storage } = initializeFirebase();
    
    const uploadPromises = images.map((image, index) => {
        const imageRef = ref(storage, `properties/${userId}/${Date.now()}-${index}`);
        return uploadString(imageRef, image, 'data_url').then(snapshot => getDownloadURL(snapshot.ref));
    });

    return Promise.all(uploadPromises);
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
      const { title, price, description, images } = validatedFields.data;

      try {
          // Step 1: Upload images and run AI analysis in parallel.
          // This part can fail due to network issues or AI service errors.
          const [imageUrls, analysisResult] = await Promise.all([
            uploadImages(images, user.uid),
            analyzePropertyImage({ photoDataUri: images[0] })
          ]);
          
          // Step 2: Prepare the data for Firestore.
          const { firestore } = initializeFirebase();
          const propertyData = {
              userId: user.uid,
              title,
              price,
              description,
              features: analysisResult.suggestedFeatures,
              imageUrls,
              createdAt: serverTimestamp(),
          };
          const propertiesCollection = collection(firestore, 'properties');

          // Step 3: Initiate the Firestore write but DO NOT await it.
          // Handle success and failure in the .then() and .catch() blocks.
          // This prevents the application from "hanging".
          addDoc(propertiesCollection, propertyData)
            .then(() => {
              // Success! Update the UI to show the success state.
              setSuccessState({ features: analysisResult.suggestedFeatures });
              setIsSubmitting(false); // Stop loading indicator
            })
            .catch((firestoreError) => {
              // Failure during Firestore write (e.g., security rules).
              console.error('Firestore write failed:', firestoreError);

              // Create a detailed, structured error for the developer overlay.
              const permissionError = new FirestorePermissionError({
                path: propertiesCollection.path,
                operation: 'create',
                requestResourceData: propertyData,
              });
              errorEmitter.emit('permission-error', permissionError);

              // Show a user-friendly toast message.
              toast({
                variant: 'destructive',
                title: 'خطا در ذخیره‌سازی آگهی',
                description: 'امکان ذخیره اطلاعات در پایگاه داده وجود نداشت. این ممکن است به دلیل قوانین امنیتی باشد.',
              });
              setIsSubmitting(false); // Stop loading indicator
            });

      } catch (e: any) {
          // This `catch` block now only handles errors from Step 1 (image upload/analysis).
          console.error('Error during image upload or analysis:', e);
          let errorMessage = 'یک خطای پیش‌بینی نشده در هنگام آپلود یا تحلیل تصویر رخ داد.';
          if (e instanceof Error) {
            errorMessage = e.message;
          }
          toast({ variant: 'destructive', title: 'خطا در پردازش', description: errorMessage });
          setIsSubmitting(false); // Stop loading indicator on failure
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
            <Label htmlFor="price">قیمت</Label>
            <Input id="price" name="price" placeholder="مثلا: ۲٬۵۰۰٬۰۰۰٬۰۰۰ تومان" required />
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
                        className="p-0 h-auto font-medium"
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
