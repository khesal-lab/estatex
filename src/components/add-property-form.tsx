'use client';

import { useRef, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckCircle, Loader2, AlertTriangle, Mic, Square, Trash2, UploadCloud, MapPin } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore } from '@/firebase';
import Link from 'next/link';
import { z } from 'zod';
import { collection, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { expertPropertyAnalysis } from '@/ai/flows/expert-property-analysis';
import Image from 'next/image';
import { Property } from '@/lib/property-data';
import Map, { Marker, type MapRef } from 'react-map-gl';
import { geocodePropertyDescription } from '@/ai/flows/geocode-property-description';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type SubmissionStep = '' | 'analyzing' | 'saving';
type PropertyFormProps = {
  propertyToEdit?: Property;
};

// Helper function to calculate distance between two coordinates in kilometers
function getDistance(coord1: { lat: number; lng: number }, coord2: { lat: number; lng: number }) {
  if (!coord1 || !coord2) return Infinity;
  const R = 6371; // Radius of the earth in km
  const dLat = (coord2.lat - coord1.lat) * (Math.PI / 180);
  const dLon = (coord2.lng - coord1.lng) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(coord1.lat * (Math.PI / 180)) * Math.cos(coord2.lat * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
}

function SubmitButton({ isSubmitting, submissionStep, isEditMode }: { isSubmitting: boolean, submissionStep: SubmissionStep, isEditMode: boolean }) {
  const message = 
    submissionStep === 'analyzing' ? "در حال تحلیل و ترجمه ملک..." :
    submissionStep === 'saving' ? (isEditMode ? "در حال به‌روزرسانی..." : "در حال ثبت آگهی...") :
    (isEditMode ? "ذخیره تغییرات" : "ثبت و تحلیل هوشمند آگهی");

  return (
    <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
      {isSubmitting ? (
        <>
          <Loader2 className="ms-2 h-5 w-5 animate-spin" />
          {message}
        </>
      ) : (
        message
      )}
    </Button>
  );
}


const persianToArabic = (str: string) => str.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString());

const FormSchema = z.object({
  title: z.string().min(3, { message: 'عنوان باید حداقل ۳ کاراکتر باشد.' }),
  price: z.preprocess(
    (val) => {
        if (typeof val !== 'string') return 0;
        const cleaned = val.replace(/,|٬|تومان/g, '').trim();
        if (cleaned === '') return 0;
        const arabicNumerals = persianToArabic(cleaned);
        return Number(arabicNumerals);
    },
    z.number({invalid_type_error: 'لطفا قیمت را به صورت عددی وارد کنید.'}).min(0, { message: 'قیمت نمی‌تواند منفی باشد.' })
  ),
  description: z.string().optional(),
});

export default function AddPropertyForm({ propertyToEdit }: PropertyFormProps) {
  const isEditMode = !!propertyToEdit;
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [markerLocation, setMarkerLocation] = useState<({ lat: number; lng: number }) | null>(null);
  const [aiSuggestedLocation, setAiSuggestedLocation] = useState<({ lat: number; lng: number; }) | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isLocationConflictDialogOpen, setIsLocationConflictDialogOpen] = useState(false);
  const [conflictLocations, setConflictLocations] = useState<{ user: { lat: number; lng: number; }; ai: { lat: number; lng: number; }; } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionStep, setSubmissionStep] = useState<SubmissionStep>('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  
  const [isRecording, setIsRecording] = useState(false);
  const speechRecognitionRef = useRef<SpeechRecognition | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const mapRef = useRef<MapRef>(null);

  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  
  useEffect(() => {
    if (propertyToEdit) {
      setTitle(propertyToEdit.title.fa);
      setPrice(propertyToEdit.price.toString());
      setDescription(propertyToEdit.description?.fa || '');
      setImagePreviews(propertyToEdit.imageDataUris || []);
      if(propertyToEdit.location) {
        setMarkerLocation(propertyToEdit.location);
      }
    }
     return () => {
      speechRecognitionRef.current?.stop();
    };
  }, [propertyToEdit]);

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const newFiles = Array.from(files);
    const totalFiles = imagePreviews.length + newFiles.length;

    if (totalFiles > 6) {
        toast({
            variant: "destructive",
            title: "تعداد تصاویر بیش از حد مجاز",
            description: "شما می‌توانید حداکثر ۶ تصویر آپلود کنید.",
        });
        return;
    }

    const newPreviews: string[] = [];
    newFiles.forEach(file => {
        const reader = new FileReader();
        reader.onloadend = () => {
           newPreviews.push(reader.result as string);
           if(newPreviews.length === newFiles.length) {
              setImagePreviews(prev => [...prev, ...newPreviews]);
           }
        };
        reader.readAsDataURL(file);
    });

    if (fileInputRef.current) {
        fileInputRef.current.value = '';
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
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

 const handleDescriptionBlur = async () => {
    if (!description.trim() || !mapboxToken) return;
    setIsGeocoding(true);
    try {
      const result = await geocodePropertyDescription({ description });
      if (result.location) {
        setAiSuggestedLocation(result.location);
        // If user hasn't set a location yet, use the AI's suggestion
        if (!markerLocation) {
          setMarkerLocation(result.location);
        }
        // Fly map to location
        mapRef.current?.flyTo({ center: [result.location.lng, result.location.lat], zoom: 14 });
        toast({
            title: "موقعیت مکانی شناسایی شد",
            description: "یک موقعیت از روی توضیحات شما روی نقشه پیشنهاد شد.",
        });
      }
    } catch (error) {
      console.error("Geocoding failed:", error);
      // Do not toast an error, it's not a critical failure
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleMapClick = (e: any) => {
    const userClickLocation = { lat: e.lngLat.lat, lng: e.lngLat.lng };

    // Check for conflict if AI has suggested a location
    if (aiSuggestedLocation && getDistance(userClickLocation, aiSuggestedLocation) > 0.5) { // 500 meters threshold
        setConflictLocations({ user: userClickLocation, ai: aiSuggestedLocation });
        setIsLocationConflictDialogOpen(true);
    } else {
        // No conflict or no AI suggestion, just set the location
        setMarkerLocation(userClickLocation);
        setAiSuggestedLocation(null); // User's choice overrides AI, so clear AI suggestion
    }
  };

  const handleResolveConflict = (choice: 'user' | 'ai') => {
    if (conflictLocations) {
        const newLocation = choice === 'user' ? conflictLocations.user : conflictLocations.ai;
        setMarkerLocation(newLocation);
        mapRef.current?.flyTo({ center: [newLocation.lng, newLocation.lat], zoom: 14 });
    }
    setAiSuggestedLocation(null); // Conflict is resolved, clear AI suggestion state
    setIsLocationConflictDialogOpen(false);
    setConflictLocations(null);
  };


 const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    
    if (!user) {
        toast({ variant: "destructive", title: "خطا", description: "برای ثبت آگهی باید ابتدا وارد شوید." });
        return;
    }

    const validatedFields = FormSchema.safeParse({ title, price, description });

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
        const { price, description } = validatedFields.data;
        const persianTitle = validatedFields.data.title;
        
        setSubmissionStep('analyzing');
        const analysisResult = await expertPropertyAnalysis({
            title: persianTitle,
            price,
            description,
            photoDataUris: imagePreviews.length > 0 ? imagePreviews : undefined,
        });
        
        setSubmissionStep('saving');
        
        const propertyData = {
            price,
            imageDataUris: imagePreviews,
            location: markerLocation,
            title: analysisResult.title,
            description: analysisResult.description,
            features: analysisResult.suggestedFeatures,
            aiAnalysis: analysisResult.analysis,
            aiSummary: analysisResult.summary,
        };

        if (isEditMode) {
            const docRef = doc(firestore, 'properties', propertyToEdit.id);
            await updateDoc(docRef, {
                ...propertyData,
                userId: propertyToEdit.userId, // ensure userId is preserved
                createdAt: propertyToEdit.createdAt // ensure createdAt is preserved
            });
            toast({
                title: "آگهی با موفقیت ویرایش شد!",
                description: "تغییرات شما ذخیره شد.",
            });
            router.push('/profile');
        } else {
            const finalData = {
                ...propertyData,
                userId: user.uid,
                createdAt: serverTimestamp(),
            }
            await addDoc(collection(firestore, 'properties'), finalData);
            setIsSuccess(true);
            toast({
                title: "آگهی با موفقیت ثبت و تحلیل شد!",
                description: "می‌توانید آگهی خود را در صفحه اصلی مشاهده کنید.",
            });
        }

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

  if (!user && !isEditMode) {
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
    setTitle('');
    setPrice('');
    setDescription('');
    setImagePreviews([]);
    setMarkerLocation(null);
    setAiSuggestedLocation(null);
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
                    آگهی شما پس از تحلیل و ترجمه هوشمند، در سیستم ثبت گردید.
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
            <Label htmlFor="title">عنوان (به زبان فارسی)</Label>
            <Input id="title" name="title" placeholder="مثلا: آپارتمان دوخوابه در سعادت آباد" required value={title} onChange={e => setTitle(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="price">قیمت (به تومان)</Label>
            <Input id="price" name="price" placeholder="مثلا: ۲۵۰۰۰۰۰۰۰۰" required type="text" inputMode='numeric' value={price} onChange={e => setPrice(e.target.value)} />
          </div>
          
          <div className="space-y-2">
            <div className="flex justify-between items-center">
                <Label htmlFor="description">توضیحات ملک (به زبان فارسی)</Label>
                <Button type="button" variant="ghost" size="icon" onClick={handleToggleRecording} className="h-9 w-9">
                    {isRecording ? <Square className="h-5 w-5 text-red-500 fill-current" /> : <Mic className="h-5 w-5" />}
                    <span className="sr-only">ضبط صدا</span>
                </Button>
            </div>
            <Textarea 
                id="description" 
                name="description" 
                placeholder="توضیحاتی در مورد ملک بنویسید یا با دکمه میکروفون بگویید... (اختیاری)" 
                rows={5} 
                value={description} 
                onChange={(e) => setDescription(e.target.value)}
                onBlur={handleDescriptionBlur}
            />
            {isRecording && <p className="text-sm text-primary/80 animate-pulse text-center">در حال ضبط صدا...</p>}
            {isGeocoding && <p className="text-sm text-primary/80 animate-pulse text-center">در حال یافتن موقعیت مکانی از روی توضیحات...</p>}
           </div>

           <div className="space-y-2">
            <Label htmlFor="image">تصاویر ملک (اختیاری - حداکثر ۶ تصویر)</Label>
            <Input 
                id="image" 
                name="image" 
                type="file" 
                accept="image/*" 
                multiple
                onChange={handleImageChange} 
                className="hidden"
                ref={fileInputRef}
                disabled={imagePreviews.length >= 6}
            />
             <Button 
                type="button" 
                variant="outline" 
                onClick={() => fileInputRef.current?.click()}
                disabled={imagePreviews.length >= 6}
                className="w-full"
            >
                <UploadCloud className="ms-2 h-5 w-5" />
                {imagePreviews.length > 0 ? `تغییر تصاویر (${imagePreviews.length}/6)` : "انتخاب تصاویر"}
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

            <div className="space-y-2">
              <Label>موقعیت مکانی روی نقشه (اختیاری)</Label>
              {!mapboxToken ? (
                <p className="text-sm text-destructive text-center p-4 bg-destructive/10 rounded-md">
                  برای استفاده از نقشه، لطفا توکن Mapbox خود را در فایل `.env` با کلید `NEXT_PUBLIC_MAPBOX_TOKEN` تنظیم کنید.
                </p>
              ) : (
                <div className="h-64 w-full rounded-md overflow-hidden border">
                   <Map
                      ref={mapRef}
                      mapboxAccessToken={mapboxToken}
                      initialViewState={{
                        longitude: propertyToEdit?.location?.lng || 51.3890,
                        latitude: propertyToEdit?.location?.lat || 35.6892,
                        zoom: 10,
                      }}
                      mapStyle="mapbox://styles/mapbox/streets-v11"
                      style={{ width: '100%', height: '100%' }}
                      onClick={handleMapClick}
                  >
                    {markerLocation && (
                       <Marker longitude={markerLocation.lng} latitude={markerLocation.lat} anchor="bottom" >
                         <MapPin className="w-8 h-8 text-red-500 fill-current" />
                       </Marker>
                    )}
                  </Map>
                </div>
              )}
               <p className="text-xs text-muted-foreground text-center">برای انتخاب یا تغییر موقعیت، روی نقشه کلیک کنید.</p>
            </div>

        </CardContent>
        <CardFooter>
            <SubmitButton isSubmitting={isSubmitting} submissionStep={submissionStep} isEditMode={isEditMode} />
        </CardFooter>
      </Card>
      <AlertDialog open={isLocationConflictDialogOpen} onOpenChange={setIsLocationConflictDialogOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>تفاوت در موقعیت مکانی</AlertDialogTitle>
                <AlertDialogDescription>
                    موقعیت انتخابی شما روی نقشه با موقعیت یافت‌شده توسط هوش مصنوعی تفاوت دارد. کدام یک را می‌خواهید ثبت کنید؟
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="flex-col-reverse gap-2 pt-2 sm:flex-row-reverse">
                <AlertDialogCancel>انصراف</AlertDialogCancel>
                <AlertDialogAction onClick={() => handleResolveConflict('user')}>
                    تایید انتخاب من
                </AlertDialogAction>
                <Button variant="secondary" onClick={() => handleResolveConflict('ai')}>
                    استفاده از پیشنهاد AI
                </Button>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </form>
  );
}
