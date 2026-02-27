'use client';

import { useRef, useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { CheckCircle, Loader2, AlertTriangle, Mic, Square, Trash2, UploadCloud, MapPin, Info, HelpCircle, LifeBuoy } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import Link from 'next/link';
import { z } from 'zod';
import { collection, addDoc, updateDoc, doc, serverTimestamp, setDoc, query, where, writeBatch, increment } from 'firebase/firestore';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
import { Switch } from './ui/switch';
import { Tooltip, TooltipProvider, TooltipContent, TooltipTrigger } from './ui/tooltip';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useCollection } from '@/firebase/firestore/use-collection';
import type { UserProfile } from '@/app/profile/page';
import { useR2Upload } from '@/hooks/use-r2-upload';
import { Progress } from './ui/progress';


type SubmissionStep = '' | 'analyzing' | 'uploading' | 'saving';
type PropertyFormProps = {
  propertyToEdit?: Property;
};

type ImageFile = {
  file: File;
  preview: string;
}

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

function SubmitButton({ isSubmitting, submissionStep, isEditMode, t, uploadProgress }: { isSubmitting: boolean, submissionStep: SubmissionStep, isEditMode: boolean, t: (key: string) => string, uploadProgress: number | null }) {
  const message =
    submissionStep === 'analyzing' ? t('add_property_form.analyzing') :
    submissionStep === 'uploading' ? `${t('add_property_form.uploading')} ${uploadProgress ? `(${Math.round(uploadProgress)}%)` : ''}` :
    submissionStep === 'saving' ? (isEditMode ? t('add_property_form.updating') : t('add_property_form.saving')) :
    (isEditMode ? t('add_property_form.submit_edit') : t('add_property_form.submit_create'));

  return (
    <div className="flex flex-col gap-2">
      <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
        {isSubmitting && submissionStep !== 'uploading' ? (
          <>
            <Loader2 className="ms-2 h-4 w-4 animate-spin" />
            {message}
          </>
        ) : (
          message
        )}
      </Button>
      {isSubmitting && submissionStep === 'uploading' && uploadProgress !== null && (
        <Progress value={uploadProgress} className="h-2" />
      )}
    </div>
  );
}


const normalizeDigitsToEN = (str: string): string => {
  if (typeof str !== 'string') return '';
  const digitMap: { [key: string]: string } = {
    '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
    '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    '٥': '5', '٦': '6', '۷': '7', '۸': '8', '٩': '9',
  };
  let normalized = str.replace(/[۰-۹٠-٩]/g, d => digitMap[d] || d);
  return normalized.replace(/[^0-9]/g, '');
};

const createFormSchema = (t: (key: string) => string, transactionType: 'sale' | 'rent') => {
    const baseSchema = {
        title: z.string().min(3, { message: t('add_property_form.error_title_min') }),
        description: z.string().optional(),
        size: z.preprocess(val => Number(String(val).trim() || '0'), z.number().positive({ message: t('add_property_form.error_size_positive') })),
        bedrooms: z.preprocess(val => Number(String(val).trim() || '0'), z.number().min(0)),
        bathrooms: z.preprocess(val => Number(String(val).trim() || '0'), z.number().min(0)),
    };

    if (transactionType === 'sale') {
        return z.object({
            ...baseSchema,
            price: z.preprocess(
                (val) => Number(normalizeDigitsToEN(String(val))),
                z.number({ invalid_type_error: t('add_property_form.error_price_invalid') })
                 .positive({ message: t('add_property_form.error_price_positive') })
            ),
        });
    } else { // rent
        return z.object({
            ...baseSchema,
            rentPrice: z.preprocess(
                (val) => Number(normalizeDigitsToEN(String(val))),
                z.number({ invalid_type_error: t('add_property_form.error_rent_price_invalid') })
                 .positive({ message: t('add_property_form.error_rent_price_positive') })
            ),
            deposit: z.preprocess(
                (val) => Number(normalizeDigitsToEN(String(val))),
                z.number().min(0, { message: t('add_property_form.error_deposit_negative') }).optional()
            ),
        });
    }
};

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

// Helper function to get image source for next/image (supports data URI, ObjectURL and HTTP URLs)
const getImageSource = (src: string): string => {
  return src;
};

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
  const { user, isUserLoading: isUserAuthLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();
  const { t } = useLanguage();
  const { uploadFile, progress: uploadProgress } = useR2Upload();


  // Data fetching
  const userDocRef = useMemo(() => user ? doc(firestore, 'users', user.uid) : null, [user, firestore]);
  const { data: userProfile, isLoading: isLoadingProfile } = useDoc<UserProfile>(userDocRef);

  // Form fields state
  const [transactionType, setTransactionType] = useState<'sale' | 'rent'>('sale');
  const [propertyType, setPropertyType] = useState('apartment');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [rentPrice, setRentPrice] = useState('');
  const [deposit, setDeposit] = useState('');
  const [currency, setCurrency] = useState('toman');
  const [size, setSize] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [bathrooms, setBathrooms] = useState('');
  const [isFurnished, setIsFurnished] = useState(false);
  const [deedStatus, setDeedStatus] = useState('ready');
  const [suitableForCitizenship, setSuitableForCitizenship] = useState(false);
  const [reraPermitNumber, setReraPermitNumber] = useState('');
  const [description, setDescription] = useState('');
  
  const [newImages, setNewImages] = useState<ImageFile[]>([]);
  const [existingImageUrls, setExistingImageUrls] = useState<string[]>([]);

  // Location state
  const [markerLocation, setMarkerLocation] = useState<({ lat: number; lng: number }) | null>(null);
  const [aiSuggestedLocation, setAiSuggestedLocation] = useState<({ lat: number; lng: number; }) | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isLocationConflictDialogOpen, setIsLocationConflictDialogOpen] = useState(false);
  const [conflictLocations, setConflictLocations] = useState<{ user: { lat: number; lng: number; }; ai: { lat: number; lng: number; }; } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionStep, setSubmissionStep] = useState<SubmissionStep>('');
  const [isSuccess, setIsSuccess] = useState(false);
  
  const [isRecording, setIsRecording] = useState(false);
  const speechRecognitionRef = useRef<SpeechRecognition | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const mapRef = useRef<MapRef>(null);

  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  
  useEffect(() => {
    if (propertyToEdit) {
      setTitle(propertyToEdit.title.fa);
      setTransactionType(propertyToEdit.transactionType || 'sale');
      setPropertyType(propertyToEdit.propertyType || 'apartment');
      setPrice(propertyToEdit.price?.toString() || '');
      setRentPrice(propertyToEdit.rentPrice?.toString() || '');
      setDeposit(propertyToEdit.deposit?.toString() || '');
      setCurrency(propertyToEdit.currency || 'toman');
      setSize(propertyToEdit.size?.toString() || '');
      setBedrooms(propertyToEdit.bedrooms?.toString() || '');
      setBathrooms(propertyToEdit.bathrooms?.toString() || '');
      setIsFurnished(propertyToEdit.isFurnished || false);
      setDeedStatus(propertyToEdit.deedStatus || 'ready');
      setSuitableForCitizenship(propertyToEdit.suitableForCitizenship || false);
      setReraPermitNumber(propertyToEdit.reraPermitNumber || '');
      setDescription(propertyToEdit.description?.fa || '');
      setExistingImageUrls(propertyToEdit.imageUrls || []);
      if(propertyToEdit.location) {
        setMarkerLocation(propertyToEdit.location);
      }
    }
     return () => {
      speechRecognitionRef.current?.stop();
      // Cleanup Object URLs to prevent memory leaks
      newImages.forEach(img => URL.revokeObjectURL(img.preview));
    };
  }, [propertyToEdit]);

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const selectedFiles = Array.from(files);
    const currentTotal = existingImageUrls.length + newImages.length;

    if (currentTotal + selectedFiles.length > 6) {
        toast({
            variant: "destructive",
            title: t('add_property_form.error_max_images_title'),
            description: t('add_property_form.error_max_images_desc'),
        });
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
    }

    // Use URL.createObjectURL instead of FileReader for much better performance on mobile
    const filePreviews: ImageFile[] = selectedFiles.map(file => ({
      file: file,
      preview: URL.createObjectURL(file)
    }));

    setNewImages(prev => [...prev, ...filePreviews]);

    if (fileInputRef.current) {
        fileInputRef.current.value = '';
    }
  };

  const handleRemoveNewImage = (indexToRemove: number) => {
    setNewImages(prev => {
      const imgToRemove = prev[indexToRemove];
      if (imgToRemove) {
        URL.revokeObjectURL(imgToRemove.preview); // Memory cleanup
      }
      return prev.filter((_, index) => index !== indexToRemove);
    });
  };
  
  const handleRemoveExistingImage = (urlToRemove: string) => {
    setExistingImageUrls(prev => prev.filter(url => url !== urlToRemove));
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

  const handleMapLoad = (e: any) => {
    // If we have a location (from AI or existing property), fly to it on load
    if (markerLocation) {
        e.target.flyTo({ center: [markerLocation.lng, markerLocation.lat], zoom: 14, duration: 0 });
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
    
    if (!user || !userDocRef) {
        toast({ variant: "destructive", title: t('add_property_form.error_unauthorized_title'), description: t('add_property_form.error_unauthorized_desc') });
        return;
    }
    
    const FormSchema = createFormSchema(t, transactionType);
    const dataToValidate = {
        title, description, size, bedrooms, bathrooms,
        ...(transactionType === 'sale' ? { price } : { rentPrice, deposit })
    };
    const validatedFields = FormSchema.safeParse(dataToValidate);


    if (!validatedFields.success) {
        const firstError = Object.values(validatedFields.error.flatten().fieldErrors)[0]?.[0];
        toast({
            variant: "destructive",
            title: t('add_property_form.error_validation_title'),
            description: firstError || t('add_property_form.error_validation_desc'),
        });
        return;
    }

    if (!isEditMode && (userProfile?.listingCredits ?? 0) < 1) {
         toast({ variant: "destructive", title: t('add_property_form.limit_reached_title'), description: t('add_property_form.limit_reached_desc_short') });
        return;
    }

    setIsSubmitting(true);
    
    try {
      const { description } = validatedFields.data;
      const persianTitle = validatedFields.data.title;
      
      setSubmissionStep('uploading');
      
      // 1. Upload new images to R2
      const uploadPromises = newImages.map(image => uploadFile(image.file));
      const newImageUrls = await Promise.all(uploadPromises);

      // 2. Combine with existing images
      const finalImageUrls = [...existingImageUrls, ...newImageUrls];

      if (isEditMode) {
          // --- EDIT LOGIC (Doesn't consume credit) ---
          setSubmissionStep('saving');
          const updatedTitle = propertyToEdit.title ? { ...propertyToEdit.title, fa: persianTitle } : { fa: persianTitle, en: '', ar: '', tr: '', ru: '' };
          const updatedDescription = propertyToEdit.description ? { ...propertyToEdit.description, fa: description || '' } : { fa: description || '', en: '', ar: '', tr: '', ru: '' };
          
          const textToEmbed = `${persianTitle} - ${description || ''}`;
          const embedding = await generateEmbedding(textToEmbed);

          const docRef = doc(firestore, 'properties', propertyToEdit.id);
          const dataToUpdate = {
              title: updatedTitle,
              description: updatedDescription,
              imageUrls: finalImageUrls,
              location: markerLocation,
              embedding: embedding,
              transactionType,
              propertyType,
              size: validatedFields.data.size,
              bedrooms: validatedFields.data.bedrooms,
              bathrooms: validatedFields.data.bathrooms,
              isFurnished,
              deedStatus,
              suitableForCitizenship,
              reraPermitNumber,
              currency,
              price: transactionType === 'sale' ? (validatedFields.data as any).price : 0,
              rentPrice: transactionType === 'rent' ? (validatedFields.data as any).rentPrice : 0,
              deposit: transactionType === 'rent' ? (validatedFields.data as any).deposit || 0 : 0,
          };

          await updateDoc(docRef, dataToUpdate);
          toast({ title: t('add_property_form.success_update_title'), description: t('add_property_form.success_update_desc') });
          router.push('/profile');

      } else {
          // --- CREATE LOGIC (Consumes credit) ---
          setSubmissionStep('analyzing');
          
          // Generate base64 data URIs for AI analysis only when submitting to save memory during selection
          const base64Promises = newImages.map(img => new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(img.file);
          }));
          const photoDataUris = await Promise.all(base64Promises);

          // Pass ALL data including images and LOCATION to AI for better analysis
          const analysisResult = await expertPropertyAnalysis({
              title: persianTitle,
              price: transactionType === 'sale' ? (validatedFields.data as any).price : (validatedFields.data as any).rentPrice,
              currency: t(`currencies.${currency}`),
              description: description || '',
              propertyType,
              size: validatedFields.data.size,
              bedrooms: validatedFields.data.bedrooms,
              bathrooms: validatedFields.data.bathrooms,
              isFurnished,
              location: markerLocation || undefined,
              photoDataUris: photoDataUris,
          });

          if (!analysisResult || !analysisResult.title || !analysisResult.description || 
              !analysisResult.title.fa || !analysisResult.description.fa) {
            console.error('Invalid AI analysis result:', analysisResult);
            throw new Error(t('add_property_form.error_ai_response'));
          }
          
          const textToEmbed = `${analysisResult.title.fa} - ${analysisResult.description.fa}`;
          const embedding = await generateEmbedding(textToEmbed);

          setSubmissionStep('saving');
          
          const normalizedTitle = normalizeLocalizedString(analysisResult.title);
          const normalizedDescription = normalizeLocalizedString(analysisResult.description);
          const normalizedFeatures = normalizeLocalizedStringArray(analysisResult.suggestedFeatures);
          const normalizedSummary = normalizeLocalizedString(analysisResult.summary);
          
            const propertyData: any = {
              userId: user.uid,
              createdAt: serverTimestamp(),
              imageUrls: finalImageUrls,
              title: normalizedTitle,
              description: normalizedDescription,
              features: normalizedFeatures,
              aiSummary: normalizedSummary,
              embedding: embedding,
              transactionType,
              propertyType,
              size: validatedFields.data.size,
              bedrooms: validatedFields.data.bedrooms,
              bathrooms: validatedFields.data.bathrooms,
              isFurnished,
              deedStatus,
              suitableForCitizenship,
              reraPermitNumber,
              currency,
              price: transactionType === 'sale' ? (validatedFields.data as any).price : 0,
              rentPrice: transactionType === 'rent' ? (validatedFields.data as any).rentPrice : 0,
              deposit: transactionType === 'rent' ? (validatedFields.data as any).deposit || 0 : 0,
          };
          
          if (analysisResult.analysis) {
              propertyData.aiAnalysis = analysisResult.analysis;
            }
          if (markerLocation) {
              propertyData.location = markerLocation;
          }
          
          const sanitizedPropertyData = removeUndefinedDeep(propertyData) as typeof propertyData;
          
          const propDocRef = doc(collection(firestore, 'properties'));
          
          // Batch write to create property and decrement credits
          const batch = writeBatch(firestore);
          batch.set(propDocRef, sanitizedPropertyData);
          batch.update(userDocRef, { listingCredits: increment(-1) });
          await batch.commit();
          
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

  const isLoading = isUserAuthLoading || isLoadingProfile;

  if (isLoading) {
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
    // Revoke object URLs on reset
    newImages.forEach(img => URL.revokeObjectURL(img.preview));
    
    setIsSuccess(false);
    setTitle('');
    setPrice('');
    setCurrency('toman');
    setDescription('');
    setNewImages([]);
    setExistingImageUrls([]);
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

  if ((userProfile?.listingCredits ?? 0) < 1 && !isEditMode) {
    return (
        <Card className="w-full text-center">
            <CardHeader>
                <LifeBuoy className="mx-auto h-12 w-12 text-destructive" />
                <CardTitle className="mt-4">{t('add_property_form.limit_reached_title')}</CardTitle>
            </CardHeader>
            <CardContent>
                <p>{t('add_property_form.limit_reached_desc')}</p>
            </CardContent>
            <CardFooter>
                <Button asChild className="w-full">
                    <Link href="/profile">{t('add_property_form.limit_reached_contact')}</Link>
                </Button>
            </CardFooter>
        </Card>
    );
  }

  const allImagePreviews = [...existingImageUrls, ...newImages.map(i => i.preview)];


  return (
    <TooltipProvider>
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardHeader>
            <CardTitle>{t('add_property_form.section_title_basic')}</CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
          
          <div className="space-y-2">
            <Label>{t('add_property_form.label_transaction_type')}</Label>
            <RadioGroup value={transactionType} onValueChange={(v) => setTransactionType(v as any)} className="flex gap-4">
                <div className="flex items-center space-x-2">
                    <RadioGroupItem value="sale" id="sale" />
                    <Label htmlFor="sale">{t('add_property_form.label_sale')}</Label>
                </div>
                <div className="flex items-center space-x-2">
                    <RadioGroupItem value="rent" id="rent" />
                    <Label htmlFor="rent">{t('add_property_form.label_rent')}</Label>
                </div>
            </RadioGroup>
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="propertyType">{t('add_property_form.label_property_type')}</Label>
            <Select value={propertyType} onValueChange={(v) => setPropertyType(v)} required>
                <SelectTrigger id="propertyType"><SelectValue/></SelectTrigger>
                <SelectContent>
                    <SelectItem value="apartment">{t('property_types.apartment')}</SelectItem>
                    <SelectItem value="villa">{t('property_types.villa')}</SelectItem>
                    <SelectItem value="office">{t('property_types.office')}</SelectItem>
                    <SelectItem value="shop">{t('property_types.shop')}</SelectItem>
                    <SelectItem value="land">{t('property_types.land')}</SelectItem>
                </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="title">{t('add_property_form.label_title')}</Label>
            <Input id="title" name="title" placeholder={t('add_property_form.placeholder_title')} required value={title} onChange={e => setTitle(e.target.value)} />
          </div>

        </CardContent>
      </Card>
      
      <Card>
         <CardHeader>
            <CardTitle>{t('add_property_form.section_title_pricing')}</CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
            {transactionType === 'sale' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="price">{t('add_property_form.label_price_sale')}</Label>
                        <Input id="price" name="price" placeholder={t('add_property_form.placeholder_price')} required type="text" inputMode='numeric' value={price} onChange={e => setPrice(e.target.value)} />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="currency">{t('currency_label')}</Label>
                        <Select value={currency} onValueChange={(value) => setCurrency(value as any)} required>
                            <SelectTrigger id="currency"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="toman">{t('currencies.toman')}</SelectItem>
                                <SelectItem value="lira">{t('currencies.lira')}</SelectItem>
                                <SelectItem value="usd">{t('currencies.usd')}</SelectItem>
                                <SelectItem value="eur">{t('currencies.eur')}</SelectItem>
                                <SelectItem value="aed">{t('currencies.aed')}</SelectItem>
                                <SelectItem value="rub">{t('currencies.rub')}</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>
            ) : (
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     <div className="space-y-2">
                        <Label htmlFor="rentPrice">{t('add_property_form.label_price_rent')}</Label>
                        <Input id="rentPrice" name="rentPrice" placeholder={t('add_property_form.placeholder_price_rent')} required type="text" inputMode='numeric' value={rentPrice} onChange={e => setRentPrice(e.target.value)} />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="deposit">{t('add_property_form.label_deposit')}</Label>
                        <Input id="deposit" name="deposit" placeholder={t('add_property_form.placeholder_deposit')} type="text" inputMode='numeric' value={deposit} onChange={e => setDeposit(e.target.value)} />
                    </div>
                     <div className="space-y-2 sm:col-span-2">
                        <Label htmlFor="currency_rent">{t('currency_label')}</Label>
                        <Select value={currency} onValueChange={(value) => setCurrency(value as any)} required>
                            <SelectTrigger id="currency_rent"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="toman">{t('currencies.toman')}</SelectItem>
                                <SelectItem value="lira">{t('currencies.lira')}</SelectItem>
                                <SelectItem value="usd">{t('currencies.usd')}</SelectItem>
                                <SelectItem value="eur">{t('currencies.eur')}</SelectItem>
                                <SelectItem value="aed">{t('currencies.aed')}</SelectItem>
                                <SelectItem value="rub">{t('currencies.rub')}</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>
            )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
            <CardTitle>{t('add_property_form.section_title_details')}</CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                 <div className="space-y-2">
                    <Label htmlFor="size">{t('add_property_form.label_size')}</Label>
                    <Input id="size" name="size" type="number" placeholder="120" required value={size} onChange={e => setSize(e.target.value)} />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="bedrooms">{t('add_property_form.label_bedrooms')}</Label>
                    <Input id="bedrooms" name="bedrooms" type="number" placeholder="2" required value={bedrooms} onChange={e => setBedrooms(e.target.value)} />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="bathrooms">{t('add_property_form.label_bathrooms')}</Label>
                    <Input id="bathrooms" name="bathrooms" type="number" placeholder="1" required value={bathrooms} onChange={e => setBathrooms(e.target.value)} />
                </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3 shadow-sm">
                <div className="space-y-0.5">
                    <Label htmlFor="isFurnished">{t('add_property_form.label_is_furnished')}</Label>
                </div>
                <Switch id="isFurnished" checked={isFurnished} onCheckedChange={setIsFurnished} />
            </div>

            <div className="space-y-2">
                <div className="flex items-center gap-2">
                    <Label htmlFor="deedStatus">{t('add_property_form.label_deed_status')}</Label>
                    <Tooltip>
                        <TooltipTrigger type="button"><HelpCircle className="w-4 h-4 text-muted-foreground" /></TooltipTrigger>
                        <TooltipContent><p>{t('add_property_form.tooltip_deed_status')}</p></TooltipContent>
                    </Tooltip>
                </div>
                <Select value={deedStatus} onValueChange={(v) => setDeedStatus(v)} required>
                    <SelectTrigger id="deedStatus"><SelectValue/></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="ready">{t('deed_statuses.ready')}</SelectItem>
                        <SelectItem value="under_construction">{t('deed_statuses.under_construction')}</SelectItem>
                        <SelectItem value="not_applicable">{t('deed_statuses.not_applicable')}</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            
             <div className="flex items-center justify-between rounded-lg border p-3 shadow-sm">
                <div className="flex items-center gap-2">
                    <Label htmlFor="suitableForCitizenship">{t('add_property_form.label_suitable_for_citizenship')}</Label>
                     <Tooltip>
                        <TooltipTrigger type="button"><HelpCircle className="w-4 h-4 text-muted-foreground" /></TooltipTrigger>
                        <TooltipContent><p>{t('add_property_form.tooltip_suitable_for_citizenship')}</p></TooltipContent>
                    </Tooltip>
                </div>
                <Switch id="suitableForCitizenship" checked={suitableForCitizenship} onCheckedChange={setSuitableForCitizenship} />
            </div>

            <div className="space-y-2">
                 <div className="flex items-center gap-2">
                    <Label htmlFor="reraPermitNumber">{t('add_property_form.label_rera')}</Label>
                     <Tooltip>
                        <TooltipTrigger type="button"><HelpCircle className="w-4 h-4 text-muted-foreground" /></TooltipTrigger>
                        <TooltipContent><p>{t('add_property_form.tooltip_rera')}</p></TooltipContent>
                    </Tooltip>
                </div>
                <Input id="reraPermitNumber" name="reraPermitNumber" value={reraPermitNumber} onChange={e => setReraPermitNumber(e.target.value)} />
            </div>

        </CardContent>
      </Card>
      
      <Card>
          <CardHeader>
            <CardTitle>{t('add_property_form.section_title_desc_photos')}</CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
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
                disabled={allImagePreviews.length >= 6}
            />
             <Button 
                type="button" 
                variant="outline" 
                onClick={() => fileInputRef.current?.click()}
                disabled={allImagePreviews.length >= 6}
                className="w-full"
            >
                <UploadCloud className="ms-2 h-5 w-5" />
                {allImagePreviews.length > 0 ? t('add_property_form.button_change_images').replace('{count}', allImagePreviews.length.toString()) : t('add_property_form.button_select_images')}
            </Button>
            {allImagePreviews.length > 0 && (
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {allImagePreviews.map((preview, index) => (
                        <div key={index} className="relative aspect-video rounded-md overflow-hidden group">
                             <Image 
                                src={getImageSource(preview)} 
                                alt={`Preview ${index + 1}`} 
                                fill 
                                className="object-cover"
                                unoptimized={preview.startsWith('data:') || preview.startsWith('blob:')}
                             />
                             <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <Button
                                    type="button"
                                    variant="destructive"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => {
                                      if (index < existingImageUrls.length) {
                                        handleRemoveExistingImage(existingImageUrls[index]);
                                      } else {
                                        handleRemoveNewImage(index - existingImageUrls.length);
                                      }
                                    }}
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
              {!mapboxToken || mapboxToken === 'YOUR_MAPBOX_TOKEN_HERE' || mapboxToken === '' ? (
                <div className="text-sm text-center p-4 bg-muted/50 rounded-md border border-dashed">
                  <p className="text-muted-foreground">{t('map.unavailable_short_description')}</p>
                </div>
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
                      onLoad={handleMapLoad}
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
      </Card>
      
      <div className="px-6">
        <SubmitButton isSubmitting={isSubmitting} submissionStep={submissionStep} isEditMode={isEditMode} t={t} uploadProgress={uploadProgress} />
      </div>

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
    </TooltipProvider>
  );
}
