'use client';

import { useRef, useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { CheckCircle, Loader2, AlertTriangle, Mic, MicOff, Square, Trash2, UploadCloud } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore, useFirebaseApp } from '@/firebase';
import Link from 'next/link';
import { z } from 'zod';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { expertPropertyAnalysis } from '@/ai/flows/expert-property-analysis';
import Image from 'next/image';
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';

type SubmissionStep = '' | 'uploading' | 'analyzing' | 'saving';

function SubmitButton({ isSubmitting, submissionStep }: { isSubmitting: boolean, submissionStep: SubmissionStep }) {
  const message = 
    submissionStep === 'uploading' ? "در حال آپلود تصاویر..." :
    submissionStep === 'analyzing' ? "در حال تحلیل ملک..." :
    submissionStep === 'saving' ? "در حال ثبت آگهی..." :
    "ثبت و تحلیل هوشمند آگهی";

  return (
    <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
      {isSubmitting ? (
        <>
          <Loader2 className="ms-2 h-5 w-5 animate-spin" />
          {message}
        </>
      ) : (
        'ثبت و تحلیل هوشمند آگهی'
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
  description: z.string().min(10, { message: 'توضیحات صوتی یا متنی باید حداقل ۱۰ کاراکتر باشد.' }),
});

export default function AddPropertyForm() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const app = useFirebaseApp();
  const storage = getStorage(app);
  const { toast } = useToast();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionStep, setSubmissionStep] = useState<SubmissionStep>('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [description, setDescription] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const speechRecognitionRef = useRef<SpeechRecognition | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const formRef = useRef<HTMLFormElement>(null);
  
  useEffect(() => {
    return () => {
      speechRecognitionRef.current?.stop();
    };
  }, []);

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const newFiles = Array.from(files);
    const totalFiles = imageFiles.length + newFiles.length;

    if (totalFiles > 6) {
        toast({
            variant: "destructive",
            title: "تعداد تصاویر بیش از حد مجاز",
            description: "شما می‌توانید حداکثر ۶ تصویر آپلود کنید.",
        });
        return;
    }

    setImageFiles(prevFiles => [...prevFiles, ...newFiles]);

    newFiles.forEach(file => {
        const reader = new FileReader();
        reader.onloadend = () => {
            setImagePreviews(prevPreviews => [...prevPreviews, reader.result as string]);
        };
        reader.readAsDataURL(file);
    });

    if (fileInputRef.current) {
        fileInputRef.current.value = '';
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setImageFiles(prevFiles => prevFiles.filter((_, index) => index !== indexToRemove));
    setImagePreviews(prevPreviews => prevPreviews.filter((_, index) => index !== indexToRemove));
  };


  const handleToggleRecording = () => {
    if (isRecording) {
      speechRecognitionRef.current?.stop();
      return;
    }
    
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast({ variant: 'destructive', title: 'عدم پشتیبانی', description: 'متاسفانه مرورگر شما از قابلیت تشخیص گفتار پشتیبانی نمی‌کند. لطفا از گوگل کروم استفاده کنید.' });
      return;
    }

    const recognition = new SpeechRecognition();
    speechRecognitionRef.current = recognition;
    recognition.lang = 'fa-IR';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => setIsRecording(true);
    recognition.onend = () => {
      setIsRecording(false);
      speechRecognitionRef.current = null;
    };
    recognition.onerror = (event) => {
      console.error('Speech recognition error', event.error);
      toast({ variant: 'destructive', title: 'خطای گفتار', description: 'مشکلی در تشخیص گفتار رخ داد: ' + event.error });
      setIsRecording(false);
    };

    let finalTranscript = description;
    recognition.onresult = (event) => {
      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript + ' ';
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }
      setDescription(finalTranscript + interimTranscript);
    };

    recognition.start();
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
        description: description,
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

    if (imageFiles.length === 0) {
        toast({ variant: "destructive", title: "تصویر ملک الزامی است", description: "لطفا حداقل یک تصویر برای آگهی خود انتخاب کنید." });
        return;
    }
    
    setIsSubmitting(true);
    
    try {
        const { title, price, description } = validatedFields.data;

        setSubmissionStep('uploading');
        const uploadPromises = imageFiles.map(file => {
            const imagePath = `properties/${user.uid}/${Date.now()}_${file.name}`;
            const fileRef = storageRef(storage, imagePath);
            return uploadBytes(fileRef, file).then(uploadTask => getDownloadURL(uploadTask.ref));
        });
        const imageUrls = await Promise.all(uploadPromises);

        
        setSubmissionStep('analyzing');
        const analysisResult = await expertPropertyAnalysis({
            title,
            price,
            description,
            photoDataUri: imagePreviews[0], // Analyze the first image
        });
        
        setSubmissionStep('saving');
        const propertyData = {
            userId: user.uid,
            title,
            price,
            description,
            imageUrls: imageUrls,
            features: analysisResult.suggestedFeatures,
            aiAnalysis: analysisResult.analysis,
            aiSummary: analysisResult.summary,
            location: {
                lat: 35.6892 + (Math.random() - 0.5) * 0.2,
                lng: 51.3890 + (Math.random() - 0.5) * 0.2,
            },
            createdAt: serverTimestamp(),
        };

        await addDoc(collection(firestore, 'properties'), propertyData);
        
        setIsSuccess(true);
        toast({
            title: "آگهی با موفقیت ثبت و تحلیل شد!",
            description: "می‌توانید آگهی خود را در صفحه اصلی مشاهده کنید.",
        });

    } catch (e: any) {
        console.error("Submission error:", e);
         toast({
          variant: 'destructive',
          title: 'خطا در ثبت یا تحلیل آگهی',
          description: e.message || "یک خطای پیش‌بینی نشده رخ داد. لطفا دوباره تلاش کنید.",
        });
    } finally {
        setIsSubmitting(false);
        setSubmissionStep('');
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
    setImageFiles([]);
    setImagePreviews([]);
    setDescription('');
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
                    آگهی شما پس از تحلیل هوشمند، در سیستم ثبت گردید.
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
            <Input id="price" name="price" placeholder="مثلا: ۲۵۰۰۰۰۰۰۰۰" required type="text" inputMode='numeric' />
          </div>
          
          <div className="space-y-2">
            <div className="flex justify-between items-center">
                <Label htmlFor="description">توضیحات ملک</Label>
                <Button type="button" variant="ghost" size="icon" onClick={handleToggleRecording} className="h-9 w-9">
                    {isRecording ? <Square className="h-5 w-5 text-red-500 fill-current" /> : <Mic className="h-5 w-5" />}
                    <span className="sr-only">ضبط صدا</span>
                </Button>
            </div>
            <Textarea 
                id="description" 
                name="description" 
                placeholder="توضیحاتی در مورد ملک بنویسید یا با دکمه میکروفون بگویید..." 
                rows={5} 
                value={description} 
                onChange={(e) => setDescription(e.target.value)}
            />
            {isRecording && <p className="text-sm text-primary/80 animate-pulse text-center">در حال ضبط صدا...</p>}
           </div>

           <div className="space-y-2">
            <Label htmlFor="image">تصاویر ملک (حداکثر ۶ تصویر)</Label>
            <Input 
                id="image" 
                name="image" 
                type="file" 
                accept="image/*" 
                multiple
                onChange={handleImageChange} 
                className="hidden"
                ref={fileInputRef}
                disabled={imageFiles.length >= 6}
            />
             <Button 
                type="button" 
                variant="outline" 
                onClick={() => fileInputRef.current?.click()}
                disabled={imageFiles.length >= 6}
                className="w-full"
            >
                <UploadCloud className="ms-2 h-5 w-5" />
                {imageFiles.length > 0 ? `تغییر تصاویر (${imageFiles.length}/6)` : "انتخاب تصاویر"}
            </Button>
            {imagePreviews.length > 0 && (
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {imagePreviews.map((preview, index) => (
                        <div key={index} className="relative aspect-video rounded-md overflow-hidden group">
                             <Image src={preview} alt={`پیش‌نمایش تصویر ${index + 1}`} fill className="object-cover" />
                             <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <Button
                                    type="button"
                                    variant="destructive"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => handleRemoveImage(index)}
                                >
                                    <Trash2 className="h-4 w-4" />
                                    <span className="sr-only">حذف تصویر</span>
                                </Button>
                             </div>
                        </div>
                    ))}
                </div>
            )}
           </div>

        </CardContent>
        <CardFooter>
            <SubmitButton isSubmitting={isSubmitting} submissionStep={submissionStep} />
        </CardFooter>
      </Card>
    </form>
  );
}
