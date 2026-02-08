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
import { useUser, useFirestore, useStorage } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import Link from 'next/link';
import { z } from 'zod';
import { collection, addDoc, updateDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ref, uploadString, getDownloadURL, deleteObject } from 'firebase/storage';
import { expertPropertyAnalysis } from '@/ai/flows/expert-property-analysis';
import { generateEmbedding } from '@/ai/flows/generate-embedding';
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

function SubmitButton({ isSubmitting, submissionStep, isEditMode, t }: { isSubmitting: boolean, submissionStep: SubmissionStep, isEditMode: boolean, t: (key: string) => string }) {
  const message = 
    submissionStep === 'analyzing' ? t('add_property_form.analyzing') :
    submissionStep === 'saving' ? (isEditMode ? t('add_property_form.updating') : t('add_property_form.saving')) :
    (isEditMode ? t('add_property_form.submit_edit') : t('add_property_form.submit_create'));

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


const normalizeDigitsToEN = (str: string): string => {
  if (typeof str !== 'string') return '';
  const digitMap: { [key: string]: string } = {
    '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
    '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  };
  let normalized = str.replace(/[۰-۹٠-٩]/g, d => digitMap[d] || d);
  return normalized.replace(/[^0-9]/g, '');
};

const createFormSchema = (t: (key: string) => string) => z.object({
  title: z.string().min(3, { message: t('add_property_form.error_title_min') }),
  price: z.preprocess(
    (val) => {
        if (typeof val !== 'string' || val.trim() === '') return NaN;
        const normalized = normalizeDigitsToEN(val);
        return normalized === '' ? NaN : Number(normalized);
    },
    z.number({invalid_type_error: t('add_property_form.error_price_invalid')})
     .positive({ message: t('add_property_form.error_price_positive') })
  ),
  description: z.string().optional(),
});

const normalizeLocalizedString = (value: Partial<Record<'fa' | 'en' | 'ar' | 'tr' | 'ru', string>> | undefined | null) => ({
  fa: value?.fa ?? '',
  en: value?.en ?? '',
  ar: value?.ar ?? '',
  tr: value?.tr ?? '',
  ru: value?.ru ?? '',
});

const normalizeLocalizedStringArray = (value: Partial<Record<'fa' | 'en' | 'ar' | 'tr' | 'ru', string[]>> | undefined | null) => ({
  fa: value?.fa ?? [],
  en: value?.en ?? [],
  ar: value?.ar ?? [],
  tr: value?.tr ?? [],
  ru: value?.ru ?? [],
});

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const removeUndefinedDeep = (input: unknown): unknown => {
  if (input === undefined) return undefined;
  if (input === null) return null;

  if (Array.isArray(input)) {
    return input
      .map(item => removeUndefinedDeep(item))
      .filter(item => item !== undefined);
  }

  if (isPlainObject(input)) {
    const entries = Object.entries(input)
      .map(([key, value]) => [key, removeUndefinedDeep(value)] as const)
      .filter(([, value]) => value !== undefined);
    return Object.fromEntries(entries);
  }

  // Do not traverse non-plain objects (e.g., Firestore FieldValue sentinels)
  return input;
};

export default function AddPropertyForm({ propertyToEdit }: PropertyFormProps) {
  const isEditMode = !!propertyToEdit;
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const storage = useStorage();
  const { toast } = useToast();
  const router = useRouter();
  const { t } = useLanguage();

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
      setImagePreviews(propertyToEdit.imageUrls || []);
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
            title: t('add_property_form.error_max_images_title'),
            description: t('add_property_form.error_max_images_desc'),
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
      toast({ variant: 'destructive', title: t('add_property_form.error_speech_unsupported_title'), description: t('add_property_form.error_speech_unsupported_desc') });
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
      toast({ variant: 'destructive', title: t('add_property_form.error_speech_title'), description: t('add_property_form.error_speech_desc').replace('{error}', event.error) });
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
            title: t('add_property_form.success_geocoding_title'),
            description: t('add_property_form.success_geocoding_desc'),
        });
      } else {
         toast({
            title: t('add_property_form.info_geocoding_not_found_title'),
            description: t('add_property_form.info_geocoding_not_found_desc'),
        });
      }
    } catch (error) {
      console.error("Geocoding failed:", error);
      toast({
        variant: "destructive",
        title: t('add_property_form.error_geocoding_title'),
        description: t('add_property_form.error_geocoding_desc'),
      });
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
        toast({ variant: "destructive", title: t('add_property_form.error_unauthorized_title'), description: t('add_property_form.error_unauthorized_desc') });
        return;
    }
    
    const FormSchema = createFormSchema(t);
    const validatedFields = FormSchema.safeParse({ title, price, description });

    if (!validatedFields.success) {
        const firstError = Object.values(validatedFields.error.flatten().fieldErrors)[0]?.[0];
        toast({
            variant: "destructive",
            title: t('add_property_form.error_validation_title'),
            description: firstError || t('add_property_form.error_validation_desc'),
        });
        return;
    }

    setIsSubmitting(true);
    
    try {
      const { price, description } = validatedFields.data;
      const persianTitle = validatedFields.data.title;
      
      const propertyId = isEditMode ? propertyToEdit.id : doc(collection(firestore, 'properties')).id;
      setSubmissionStep('saving');

      // 1. Upload new images (if any)
      const newImagesBase64 = imagePreviews.filter(p => p.startsWith('data:'));
      const uploadPromises = newImagesBase64.map((base64, index) => {
          const imagePath = `properties/${propertyId}/image_${Date.now()}_${index}.jpg`;
          const storageRef = ref(storage, imagePath);
          return uploadString(storageRef, base64, 'data_url').then(() => getDownloadURL(storageRef));
      });
      const newImageUrls = await Promise.all(uploadPromises);

      // 2. Combine with existing images
      const existingImageUrls = imagePreviews.filter(p => p.startsWith('https://'));
      const finalImageUrls = [...existingImageUrls, ...newImageUrls];

      // 3. Delete removed images (in edit mode)
      if (isEditMode && propertyToEdit.imageUrls) {
          const originalUrls = propertyToEdit.imageUrls;
          const urlsToDelete = originalUrls.filter(url => !finalImageUrls.includes(url));
          const deletePromises = urlsToDelete.map(url => {
              try {
                  const imageRef = ref(storage, url);
                  return deleteObject(imageRef);
              } catch (e) {
                  console.warn(`Could not create ref to delete image: ${url}`, e);
                  return Promise.resolve(); // Don't fail the whole submission
              }
          });
          await Promise.all(deletePromises);
      }

      if (isEditMode) {
          // --- EDIT LOGIC ---
          console.log('Edit mode: propertyToEdit =', propertyToEdit);
          const newTextToEmbed = `${persianTitle}\n${description || ''}`;
          console.log('Generating embedding for:', newTextToEmbed);
          const embedding = await generateEmbedding(newTextToEmbed);
          console.log('Embedding generated:', embedding?.length, 'dimensions');
          
          // We can't re-translate without the AI flow. So we just update the 'fa' field.
          const updatedTitle = propertyToEdit.title ? { ...propertyToEdit.title, fa: persianTitle } : { fa: persianTitle, en: '', ar: '', tr: '', ru: '' };
          const updatedDescription = propertyToEdit.description ? { ...propertyToEdit.description, fa: description || '' } : { fa: description || '', en: '', ar: '', tr: '', ru: '' };
          console.log('Updated title:', updatedTitle);
          console.log('Updated description:', updatedDescription);

          const docRef = doc(firestore, 'properties', propertyToEdit.id);
          await updateDoc(docRef, {
              title: updatedTitle,
              price: validatedFields.data.price,
              description: updatedDescription,
              imageUrls: finalImageUrls,
              location: markerLocation,
              embedding: embedding,
          });
          toast({ title: t('add_property_form.success_update_title'), description: t('add_property_form.success_update_desc') });
          router.push('/profile');

      } else {
          // --- CREATE LOGIC ---
          setSubmissionStep('analyzing');
          console.log('Calling expertPropertyAnalysis with:', { title: persianTitle, price, description, imageCount: newImagesBase64.length });
          const analysisResult = await expertPropertyAnalysis({
              title: persianTitle,
              price,
              description: description || '',
              photoDataUris: newImagesBase64.length > 0 ? newImagesBase64 : undefined,
          });
          console.log('Analysis result received:', analysisResult);

          if (!analysisResult || !analysisResult.title || !analysisResult.description || 
              !analysisResult.title.fa || !analysisResult.description.fa) {
            console.error('Invalid AI analysis result:', analysisResult);
            throw new Error(t('add_property_form.error_ai_response'));
          }

          const textToEmbed = `${analysisResult.title.fa}\n${analysisResult.description.fa}`;
          console.log('Text to embed:', textToEmbed, 'Length:', textToEmbed.length);
          
          if (!textToEmbed || textToEmbed.trim().length === 0) {
            throw new Error('Cannot generate embedding: text is empty');
          }
          
          console.log('Calling generateEmbedding...');
          const embedding = await generateEmbedding(textToEmbed);
          
          if (!embedding || !Array.isArray(embedding) || embedding.length === 0) {
            throw new Error('Embedding generation returned invalid data');
          }
          
          console.log('Embedding generated successfully:', embedding.length, 'dimensions');
          
          setSubmissionStep('saving');
          
          // Build propertyData without undefined values (Firestore doesn't accept undefined)
          console.log('Step 1: Raw analysis result:', JSON.parse(JSON.stringify(analysisResult)));
          
          const normalizedTitle = normalizeLocalizedString(analysisResult.title);
          console.log('Step 2: Normalized title:', normalizedTitle);
          
          const normalizedDescription = normalizeLocalizedString(analysisResult.description);
          console.log('Step 3: Normalized description:', normalizedDescription);
          
          const normalizedFeatures = normalizeLocalizedStringArray(analysisResult.suggestedFeatures);
          console.log('Step 4: Normalized features:', normalizedFeatures);
          
          const normalizedSummary = normalizeLocalizedString(analysisResult.summary);
          console.log('Step 5: Normalized summary:', normalizedSummary);
          
            const propertyData: any = {
              userId: user.uid,
              createdAt: serverTimestamp(),
              price,
              imageUrls: finalImageUrls,
              title: normalizedTitle,
              description: normalizedDescription,
              features: normalizedFeatures,
              aiSummary: normalizedSummary,
              embedding: embedding,
          };
          
          console.log('Step 6: Property data before aiAnalysis:', JSON.parse(JSON.stringify(propertyData, (k, v) => v === undefined ? null : v)));
          
          // Add optional fields only if they exist
            if (analysisResult.analysis) {
              console.log('Step 7: Adding aiAnalysis:', analysisResult.analysis);
              propertyData.aiAnalysis = analysisResult.analysis;
            }
          if (markerLocation) {
              propertyData.location = markerLocation;
          }
          
          console.log('Step 8: Property data before sanitize (keys):', Object.keys(propertyData));
          
            const sanitizedPropertyData = removeUndefinedDeep(propertyData) as typeof propertyData;
            console.log('Step 9: Sanitized property data (keys):', Object.keys(sanitizedPropertyData));
          
          const docRef = doc(firestore, 'properties', propertyId);
            
          console.log('About to save with setDoc:', {
            docRef: docRef.path,
            dataKeys: Object.keys(sanitizedPropertyData),
            dataValues: Object.entries(sanitizedPropertyData).map(([k, v]) => `${k}: ${typeof v} = ${v instanceof Object ? JSON.stringify(v).substring(0, 50) : v}`),
          });
          
            await setDoc(docRef, sanitizedPropertyData);
          
          setIsSuccess(true);
          toast({ title: t('add_property_form.success_create_title'), description: t('add_property_form.success_create_desc') });
      }

    } catch (e: any) {
        console.error("Submission error full:", {
          message: e.message,
          code: e.code,
          stack: e.stack,
          toString: e.toString(),
        });
         toast({
          variant: 'destructive',
          title: t('add_property_form.error_submission_title'),
          description: `${e.message || t('add_property_form.error_submission_desc')} [Code: ${e.code || 'UNKNOWN'}]`,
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
                <CardTitle className="mt-4">{t('add_property_form.unauthorized_card_title')}</CardTitle>
            </CardHeader>
            <CardContent>
                <p>{t('add_property_form.unauthorized_card_desc')}</p>
            </CardContent>
            <CardFooter>
                <Button asChild className="w-full">
                    <Link href="/profile">{t('add_property_form.unauthorized_card_go_to_login')}</Link>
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
                <CardTitle className="text-2xl mt-4">{t('add_property_form.success_card_title')}</CardTitle>
            </CardHeader>
            <CardContent>
                 <p className="text-center text-muted-foreground">
                    {t('add_property_form.success_card_desc')}
                </p>
            </CardContent>
            <CardFooter className='flex-col gap-4'>
                <Button onClick={handleReset} className="w-full">{t('add_property_form.success_card_add_new')}</Button>
                <Button variant="outline" className="w-full" asChild><Link href="/">{t('add_property_form.success_card_back_home')}</Link></Button>
            </CardFooter>
        </Card>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">{t('add_property_form.label_title')}</Label>
            <Input id="title" name="title" placeholder={t('add_property_form.placeholder_title')} required value={title} onChange={e => setTitle(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="price">{t('add_property_form.label_price')}</Label>
            <Input id="price" name="price" placeholder={t('add_property_form.placeholder_price')} required type="text" inputMode='numeric' value={price} onChange={e => setPrice(e.target.value)} />
          </div>
          
          <div className="space-y-2">
            <div className="flex justify-between items-center">
                <Label htmlFor="description">{t('add_property_form.label_description')}</Label>
                <Button type="button" variant="ghost" size="icon" onClick={handleToggleRecording} className="h-9 w-9">
                    {isRecording ? <Square className="h-5 w-5 text-red-500 fill-current" /> : <Mic className="h-5 w-5" />}
                    <span className="sr-only">{t('add_property_form.label_voice_record')}</span>
                </Button>
            </div>
            <Textarea 
                id="description" 
                name="description" 
                placeholder={t('add_property_form.placeholder_description')} 
                rows={5} 
                value={description} 
                onChange={(e) => setDescription(e.target.value)}
                onBlur={handleDescriptionBlur}
            />
            {isRecording && <p className="text-sm text-primary/80 animate-pulse text-center">{t('add_property_form.recording_status')}</p>}
            {isGeocoding && <p className="text-sm text-primary/80 animate-pulse text-center">{t('add_property_form.geocoding_status')}</p>}
           </div>

           <div className="space-y-2">
            <Label htmlFor="image">{t('add_property_form.label_images')}</Label>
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
                {imagePreviews.length > 0 ? t('add_property_form.button_change_images').replace('{count}', imagePreviews.length.toString()) : t('add_property_form.button_select_images')}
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
                                    <span className="sr-only">{t('add_property_form.label_remove_image')}</span>
                                </Button>
                             </div>
                        </div>
                    ))}
                </div>
            )}
           </div>

            <div className="space-y-2">
              <Label>{t('add_property_form.label_map_location')}</Label>
              {!mapboxToken ? (
                <p className="text-sm text-destructive text-center p-4 bg-destructive/10 rounded-md">
                  {t('add_property_form.error_mapbox_token')}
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
               <p className="text-xs text-muted-foreground text-center">{t('add_property_form.info_map_click')}</p>
            </div>

        </CardContent>
        <CardFooter>
            <SubmitButton isSubmitting={isSubmitting} submissionStep={submissionStep} isEditMode={isEditMode} t={t} />
        </CardFooter>
      </Card>
      <AlertDialog open={isLocationConflictDialogOpen} onOpenChange={setIsLocationConflictDialogOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>{t('add_property_form.dialog_conflict_title')}</AlertDialogTitle>
                <AlertDialogDescription>
                    {t('add_property_form.dialog_conflict_desc')}
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="flex-col-reverse gap-2 pt-2 sm:flex-row-reverse">
                <AlertDialogCancel>{t('add_property_form.dialog_conflict_cancel')}</AlertDialogCancel>
                <AlertDialogAction onClick={() => handleResolveConflict('user')}>
                    {t('add_property_form.dialog_conflict_confirm_user')}
                </AlertDialogAction>
                <Button variant="secondary" onClick={() => handleResolveConflict('ai')}>
                    {t('add_property_form.dialog_conflict_confirm_ai')}
                </Button>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </form>
  );
}
