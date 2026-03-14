'use client';

import { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { CheckCircle, Loader2, AlertTriangle, Mic, Square, Trash2, UploadCloud, MapPin, Info, HelpCircle, LifeBuoy, Clock, Sparkles, FileText, ShieldCheck, Landmark, Globe } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import Link from 'next/link';
import { z } from 'zod';
import { collection, addDoc, updateDoc, doc, serverTimestamp, setDoc, query, where, writeBatch, increment } from 'firebase/firestore';
import { expertPropertyAnalysis } from '@/ai/flows/expert-property-analysis';
import { generateEmbedding } from '@/ai/flows/generate-embedding';
import { estimatePropertyPrice, type PriceEstimationOutput } from '@/ai/flows/estimate-property-price';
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

const TURKEY_ROOM_LAYOUTS = [
  "1+0", "1+1", "2+1", "3+1", "3+2", "4+1", "4+2", "5+1", "5+2", "6+1"
];

const REGION_CENTERS = {
  iran: { lng: 51.3890, lat: 35.6892, zoom: 10 },
  turkey: { lng: 32.8597, lat: 39.9334, zoom: 6 },
  uae: { lng: 55.2708, lat: 25.2048, zoom: 10 },
  other: { lng: 0, lat: 0, zoom: 2 }
};

function getDistance(coord1: { lat: number; lng: number }, coord2: { lat: number; lng: number }) {
  if (!coord1 || !coord2) return Infinity;
  const R = 6371; 
  const dLat = (coord2.lat - coord1.lat) * (Math.PI / 180);
  const dLon = (coord2.lng - coord1.lng) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(coord1.lat * (Math.PI / 180)) * Math.cos(coord2.lat * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; 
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

export default function AddPropertyForm({ propertyToEdit }: PropertyFormProps) {
  const isEditMode = !!propertyToEdit;
  const { user, isUserLoading: isUserAuthLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();
  const { t, language, locale } = useLanguage();
  const { uploadFile, progress: uploadProgress } = useR2Upload();


  const userDocRef = useMemo(() => user ? doc(firestore, 'users', user.uid) : null, [user, firestore]);
  const { data: userProfile, isLoading: isLoadingProfile } = useDoc<UserProfile>(userDocRef);

  const [regionSelection, setRegionSelection] = useState<string>('');
  const [transactionType, setTransactionType] = useState<'sale' | 'rent'>('sale');
  const [propertyType, setPropertyType] = useState('apartment');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [rentPrice, setRentPrice] = useState('');
  const [deposit, setDeposit] = useState('');
  const [currency, setCurrency] = useState('toman');
  const [size, setSize] = useState('');
  const [netSize, setNetSize] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [roomLayout, setRoomLayout] = useState('');
  const [bathrooms, setBathrooms] = useState('');
  const [isFurnished, setIsFurnished] = useState(false);
  const [deedStatus, setDeedStatus] = useState('ready');
  const [suitableForCitizenship, setSuitableForCitizenship] = useState(false);
  const [reraPermitNumber, setReraPermitNumber] = useState('');
  const [floorLevel, setFloorLevel] = useState('');
  const [totalFloors, setTotalFloors] = useState('');
  const [heatingSystem, setHeatingSystem] = useState('');
  const [monthlyFee, setMonthlyFee] = useState('');
  const [occupancyStatus, setOccupancyStatus] = useState('');
  const [description, setDescription] = useState('');
  
  const [newImages, setNewImages] = useState<ImageFile[]>([]);
  const [existingImageUrls, setExistingImageUrls] = useState<string[]>([]);

  const [markerLocation, setMarkerLocation] = useState<({ lat: number; lng: number }) | null>(null);
  const [aiSuggestedLocation, setAiSuggestedLocation] = useState<({ lat: number; lng: number; }) | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isLocationConflictDialogOpen, setIsLocationConflictDialogOpen] = useState(false);
  const [conflictLocations, setConflictLocations] = useState<{ user: { lat: number; lng: number; }; ai: { lat: number; lng: number; }; } | null>(null);

  const [isEstimatingPrice, setIsEstimatingPrice] = useState(false);
  const [suggestedPrice, setSuggestedPrice] = useState<PriceEstimationOutput | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionStep, setSubmissionStep] = useState<SubmissionStep>('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [isPendingModeration, setIsPendingModeration] = useState(false);
  
  const [isRecording, setIsRecording] = useState(false);
  const speechRecognitionRef = useRef<any>(null);
  const baseDescriptionRef = useRef<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const mapRef = useRef<MapRef>(null);

  // Ref to track last estimated values to prevent redundant calls
  const lastEstimatedRef = useRef<{
    lat: number;
    lng: number;
    size: string;
    bedrooms: string;
    transactionType: string;
  } | null>(null);

  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

  // Region detection based on coordinates or manual selection
  const detectedRegion = useMemo(() => {
    if (regionSelection) return regionSelection;
    if (!markerLocation) return null;
    const { lat, lng } = markerLocation;
    // Turkey approx range
    if (lat >= 35.8 && lat <= 42.2 && lng >= 25.5 && lng <= 44.8) return 'turkey';
    // UAE/Dubai approx range
    if (lat >= 22.5 && lat <= 26.5 && lng >= 51.5 && lng <= 56.5) return 'uae';
    // Iran approx range
    if (lat >= 24.5 && lat <= 40.0 && lng >= 43.5 && lng <= 63.5) return 'iran';
    return 'other';
  }, [markerLocation, regionSelection]);

  // Handle region manual selection
  const handleRegionChange = (value: string) => {
    setRegionSelection(value);
    const center = REGION_CENTERS[value as keyof typeof REGION_CENTERS];
    if (center && mapRef.current) {
      mapRef.current.flyTo({ center: [center.lng, center.lat], zoom: center.zoom });
    }
  };

  // Auto-set currency based on detected region
  useEffect(() => {
    if (detectedRegion) {
      let autoCurrency: any = 'usd';
      switch (detectedRegion) {
        case 'iran': autoCurrency = 'toman'; break;
        case 'turkey': autoCurrency = 'lira'; break;
        case 'uae': autoCurrency = 'aed'; break;
      }
      setCurrency(autoCurrency);
    }
  }, [detectedRegion]);
  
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
      setNetSize(propertyToEdit.netSize?.toString() || '');
      setBedrooms(propertyToEdit.bedrooms?.toString() || '');
      setRoomLayout(propertyToEdit.roomLayout || '');
      setBathrooms(propertyToEdit.bathrooms?.toString() || '');
      setIsFurnished(propertyToEdit.isFurnished || false);
      setDeedStatus(propertyToEdit.deedStatus || 'ready');
      setSuitableForCitizenship(propertyToEdit.suitableForCitizenship || false);
      setReraPermitNumber(propertyToEdit.reraPermitNumber || '');
      setFloorLevel(propertyToEdit.floorLevel || '');
      setTotalFloors(propertyToEdit.totalFloors?.toString() || '');
      setHeatingSystem(propertyToEdit.heatingSystem || '');
      setMonthlyFee(propertyToEdit.monthlyFee?.toString() || '');
      setOccupancyStatus(propertyToEdit.occupancyStatus || '');
      setDescription(propertyToEdit.description?.fa || '');
      setExistingImageUrls(propertyToEdit.imageUrls || []);
      if(propertyToEdit.location) {
        setMarkerLocation(propertyToEdit.location);
      }
    }
     return () => {
      speechRecognitionRef.current?.stop();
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
        URL.revokeObjectURL(imgToRemove.preview);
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
    
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast({ variant: 'destructive', title: t('add_property_form.error_speech_unsupported_title'), description: t('add_property_form.error_speech_unsupported_desc') });
      return;
    }

    baseDescriptionRef.current = description;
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
    recognition.onerror = (event: any) => {
      console.error('Speech recognition error', event.error);
      toast({ variant: 'destructive', title: t('add_property_form.error_speech_title'), description: t('add_property_form.error_speech_desc').replace('{error}', event.error) });
      setIsRecording(false);
    };

    recognition.onresult = (event: any) => {
      let sessionFinal = '';
      let sessionInterim = '';
      
      // Iterate through all results from index 0 to avoid repetition issues in some browsers
      for (let i = 0; i < event.results.length; ++i) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          sessionFinal += transcript + ' ';
        } else {
          sessionInterim += transcript;
        }
      }
      
      setDescription(baseDescriptionRef.current + (baseDescriptionRef.current && !baseDescriptionRef.current.endsWith(' ') ? ' ' : '') + sessionFinal + sessionInterim);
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
        if (!markerLocation) {
          setMarkerLocation(result.location);
        }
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

    if (aiSuggestedLocation && getDistance(userClickLocation, aiSuggestedLocation) > 0.5) { 
        setConflictLocations({ user: userClickLocation, ai: aiSuggestedLocation });
        setIsLocationConflictDialogOpen(true);
    } else {
        setMarkerLocation(userClickLocation);
        setAiSuggestedLocation(null); 
    }
  };

  const handleMapLoad = (e: any) => {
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
    setAiSuggestedLocation(null); 
    setIsLocationConflictDialogOpen(false);
    setConflictLocations(null);
  };

  const handleEstimatePrice = useCallback(async () => {
    if (!size || !title || !markerLocation || isEstimatingPrice) {
        return;
    }

    // Check if key inputs actually changed since last estimate to prevent redundant loops
    const last = lastEstimatedRef.current;
    if (last && 
        last.lat === markerLocation.lat && 
        last.lng === markerLocation.lng && 
        last.size === size && 
        last.bedrooms === bedrooms && 
        last.transactionType === transactionType) {
      return;
    }

    setIsEstimatingPrice(true);
    try {
        const base64Promises = newImages.map(img => new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(img.file);
        }));
        const photoDataUris = await Promise.all(base64Promises);

        const result = await estimatePropertyPrice({
            title,
            description,
            propertyType,
            transactionType,
            size: Number(size),
            bedrooms: Number(bedrooms || 0),
            location: markerLocation,
            photoDataUris: photoDataUris.length > 0 ? photoDataUris : undefined
        });
        
        setSuggestedPrice(result);
        
        // Update ref after successful estimate
        lastEstimatedRef.current = {
          lat: markerLocation.lat,
          lng: markerLocation.lng,
          size,
          bedrooms,
          transactionType
        };
    } catch (error) {
        console.error("Price estimation failed:", error);
    } finally {
        setIsEstimatingPrice(false);
    }
  }, [size, title, markerLocation, newImages, description, propertyType, transactionType, bedrooms, isEstimatingPrice]);

  // Automated trigger for price estimation only on specific key changes
  // Note: We only depend on the primitive values to avoid re-triggering on identity changes of the callback
  useEffect(() => {
    if (!markerLocation || !size || !title) return;

    const timer = setTimeout(() => {
      handleEstimatePrice();
    }, 1500); // 1.5 second debounce
    
    return () => clearTimeout(timer);
  }, [markerLocation?.lat, markerLocation?.lng, size, bedrooms, transactionType, handleEstimatePrice, title]);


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
      
      const uploadPromises = newImages.map(image => uploadFile(image.file));
      const newImageUrls = await Promise.all(uploadPromises);

      const finalImageUrls = [...existingImageUrls, ...newImageUrls];

      setSubmissionStep('analyzing');
      const base64Promises = newImages.map(img => new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(img.file);
      }));
      const photoDataUris = await Promise.all(base64Promises);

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
        throw new Error(t('add_property_form.error_ai_response'));
      }
      
      const textToEmbed = `${analysisResult.title.fa} - ${analysisResult.description.fa}`;
      const embedding = await generateEmbedding(textToEmbed);

      setSubmissionStep('saving');
      
      const normalizedTitle = normalizeLocalizedString(analysisResult.title);
      const normalizedDescription = normalizeLocalizedString(analysisResult.description);
      const normalizedFeatures = normalizeLocalizedStringArray(analysisResult.suggestedFeatures);
      const normalizedSummary = normalizeLocalizedString(analysisResult.summary);
      
      const status = analysisResult.moderation?.isApproved ? 'published' : 'pending';
      const moderationReason = analysisResult.moderation?.reason || null;

      const propertyData: any = {
          userId: user.uid,
          createdAt: isEditMode ? propertyToEdit?.createdAt : serverTimestamp(),
          imageUrls: finalImageUrls,
          title: normalizedTitle,
          description: normalizedDescription,
          features: normalizedFeatures,
          aiSummary: normalizedSummary,
          embedding: embedding,
          transactionType,
          propertyType,
          size: validatedFields.data.size,
          netSize: Number(netSize) || 0,
          roomLayout: roomLayout || null,
          bedrooms: validatedFields.data.bedrooms,
          bathrooms: validatedFields.data.bathrooms,
          isFurnished,
          deedStatus,
          suitableForCitizenship,
          reraPermitNumber,
          floorLevel,
          totalFloors: Number(totalFloors) || null,
          heatingSystem,
          monthlyFee: Number(monthlyFee) || null,
          occupancyStatus,
          currency,
          price: transactionType === 'sale' ? (validatedFields.data as any).price : 0,
          rentPrice: transactionType === 'rent' ? (validatedFields.data as any).rentPrice : 0,
          deposit: transactionType === 'rent' ? (validatedFields.data as any).deposit || 0 : 0,
          status,
          moderationReason,
      };
      
      if (analysisResult.analysis) {
          propertyData.aiAnalysis = analysisResult.analysis;
      }
      if (markerLocation) {
          propertyData.location = markerLocation;
      }
      
      const sanitizedPropertyData = Object.entries(propertyData).reduce((acc, [key, value]) => {
        if (value !== undefined) {
          acc[key] = value;
        }
        return acc;
      }, {} as any);
      
      if (isEditMode) {
          const { userId, createdAt, ...updateData } = sanitizedPropertyData;
          await updateDoc(doc(firestore, 'properties', propertyToEdit.id), updateData);
          toast({ title: t('add_property_form.success_update_title'), description: status === 'published' ? t('add_property_form.success_update_desc') : t('add_property_form.success_pending_desc') });
          router.push('/profile');
      } else {
          const propDocRef = doc(collection(firestore, 'properties'));
          const batch = writeBatch(firestore);
          batch.set(propDocRef, sanitizedPropertyData);
          batch.update(userDocRef, { listingCredits: increment(-1) });
          await batch.commit();
          
          setIsPendingModeration(status === 'pending');
          setIsSuccess(true);
          toast({ title: status === 'published' ? t('add_property_form.success_create_title') : t('add_property_form.success_pending_title') });
      }

    } catch (e: any) {
        console.error("Submission error:", e);
         toast({
          variant: 'destructive',
          title: t('add_property_form.error_submission_title'),
          description: e.message || t('add_property_form.error_submission_desc'),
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
    newImages.forEach(img => URL.revokeObjectURL(img.preview));
    setIsSuccess(false);
    setIsPendingModeration(false);
    setTitle('');
    setPrice('');
    setCurrency('toman');
    setDescription('');
    setNewImages([]);
    setExistingImageUrls([]);
    setMarkerLocation(null);
    setAiSuggestedLocation(null);
    setSuggestedPrice(null);
    setNetSize('');
    setRoomLayout('');
    setFloorLevel('');
    setTotalFloors('');
    setHeatingSystem('');
    setMonthlyFee('');
    setOccupancyStatus('');
    setRegionSelection('');
    lastEstimatedRef.current = null;
    formRef.current?.reset();
  }

  if (isSuccess) {
    return (
        <Card className="w-full">
            <CardHeader className="text-center">
                {isPendingModeration ? (
                    <Clock className="mx-auto h-12 w-12 text-amber-500" />
                ) : (
                    <CheckCircle className="mx-auto h-12 w-12 text-green-500" />
                )}
                <CardTitle className="text-2xl mt-4">
                    {isPendingModeration ? t('add_property_form.success_pending_title') : t('add_property_form.success_card_title')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                 <p className="text-center text-muted-foreground">
                    {isPendingModeration ? t('add_property_form.success_pending_desc') : t('add_property_form.success_card_desc')}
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
      {/* 0. Region Selection (Step 1) */}
      <Card className="border-primary/20 shadow-lg">
        <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-primary" />
              {t('add_property_form.section_title_region')}
            </CardTitle>
            <CardDescription>{t('add_property_form.section_desc_region')}</CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          <div className="space-y-4">
            <Label htmlFor="regionSelection">{t('add_property_form.label_region')}</Label>
            <Select value={regionSelection} onValueChange={handleRegionChange} required>
                <SelectTrigger id="regionSelection" className="h-12 text-lg"><SelectValue placeholder="..." /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="iran">{t('add_property_form.regions.iran')}</SelectItem>
                    <SelectItem value="turkey">{t('add_property_form.regions.turkey')}</SelectItem>
                    <SelectItem value="uae">{t('add_property_form.regions.uae')}</SelectItem>
                    <SelectItem value="other">{t('add_property_form.regions.other')}</SelectItem>
                </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* 1. Basic Information */}
      <Card className={!detectedRegion ? 'opacity-50 pointer-events-none' : ''}>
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
                    <SelectItem value="garden">{t('property_types.garden')}</SelectItem>
                    <SelectItem value="farm">{t('property_types.farm')}</SelectItem>
                    <SelectItem value="warehouse">{t('property_types.warehouse')}</SelectItem>
                </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="title">{t('add_property_form.label_title')}</Label>
            <Input id="title" name="title" placeholder={t('add_property_form.placeholder_title')} required value={title} onChange={e => setTitle(e.target.value)} />
          </div>

        </CardContent>
      </Card>
      
      {/* 2. Property Details */}
      <Card className={!detectedRegion ? 'opacity-50 pointer-events-none' : ''}>
        <CardHeader>
            <CardTitle>{t('add_property_form.section_title_details')}</CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                 <div className="space-y-2">
                    <Label htmlFor="size">{t('add_property_form.label_size')}</Label>
                    <Input id="size" name="size" type="number" placeholder="120" required value={size} onChange={e => setSize(e.target.value)} />
                </div>
                {detectedRegion === 'turkey' && (
                  <div className="space-y-2 animate-in fade-in slide-in-from-left-2">
                      <Label htmlFor="netSize">{t('add_property_form.label_net_size')}</Label>
                      <Input id="netSize" name="netSize" type="number" placeholder="105" value={netSize} onChange={e => setNetSize(e.target.value)} />
                  </div>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                 <div className="space-y-2">
                    <Label htmlFor="bedrooms">{detectedRegion === 'turkey' ? t('add_property_form.label_room_layout') : t('add_property_form.label_bedrooms')}</Label>
                    {detectedRegion === 'turkey' ? (
                      <Select value={roomLayout} onValueChange={setRoomLayout}>
                        <SelectTrigger id="bedrooms"><SelectValue placeholder="2+1" /></SelectTrigger>
                        <SelectContent>
                          {TURKEY_ROOM_LAYOUTS.map(layout => (
                            <SelectItem key={layout} value={layout}>{layout}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input id="bedrooms" name="bedrooms" type="number" placeholder="2" required value={bedrooms} onChange={e => setBedrooms(e.target.value)} />
                    )}
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="bathrooms">{t('add_property_form.label_bathrooms')}</Label>
                    <Input id="bathrooms" name="bathrooms" type="number" placeholder="1" required value={bathrooms} onChange={e => setBathrooms(e.target.value)} />
                </div>
            </div>

            {detectedRegion === 'turkey' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-dashed animate-in fade-in duration-500">
                  <div className="space-y-2">
                      <Label htmlFor="floorLevel">{t('add_property_form.label_floor_level')}</Label>
                      <Input id="floorLevel" value={floorLevel} onChange={e => setFloorLevel(e.target.value)} placeholder="3" />
                  </div>
                  <div className="space-y-2">
                      <Label htmlFor="totalFloors">{t('add_property_form.label_total_floors')}</Label>
                      <Input id="totalFloors" type="number" value={totalFloors} onChange={e => setTotalFloors(e.target.value)} placeholder="10" />
                  </div>
                  <div className="space-y-2">
                      <Label htmlFor="heatingSystem">{t('add_property_form.label_heating_system')}</Label>
                      <Select value={heatingSystem} onValueChange={setHeatingSystem}>
                        <SelectTrigger id="heatingSystem"><SelectValue placeholder="..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Yok</SelectItem>
                          <SelectItem value="kombi">Kombi (Doğalgaz)</SelectItem>
                          <SelectItem value="central">Merkezi</SelectItem>
                          <SelectItem value="underfloor">Yerden Isıtma</SelectItem>
                          <SelectItem value="aircon">Klima</SelectItem>
                        </SelectContent>
                      </Select>
                  </div>
                  <div className="space-y-2">
                      <Label htmlFor="occupancyStatus">{t('add_property_form.label_occupancy_status')}</Label>
                      <Select value={occupancyStatus} onValueChange={setOccupancyStatus}>
                        <SelectTrigger id="occupancyStatus"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="vacant">{t('occupancy_statuses.vacant')}</SelectItem>
                          <SelectItem value="tenanted">{t('occupancy_statuses.tenanted')}</SelectItem>
                          <SelectItem value="owner_occupied">{t('occupancy_statuses.owner_occupied')}</SelectItem>
                        </SelectContent>
                      </Select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="monthlyFee">{t('add_property_form.label_monthly_fee')}</Label>
                      <Input id="monthlyFee" type="number" value={monthlyFee} onChange={e => setMonthlyFee(e.target.value)} placeholder="500" />
                  </div>
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg border p-3 shadow-sm">
                <div className="space-y-0.5">
                    <Label htmlFor="isFurnished">{t('add_property_form.label_is_furnished')}</Label>
                </div>
                <Switch id="isFurnished" checked={isFurnished} onCheckedChange={setIsFurnished} />
            </div>
        </CardContent>
      </Card>
      
      {/* 3. Description & Photos */}
      <Card className={!detectedRegion ? 'opacity-50 pointer-events-none' : ''}>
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
                                src={preview} 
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
        </CardContent>
      </Card>

      {/* 4. Map Location */}
      <Card className={!detectedRegion ? 'opacity-50 pointer-events-none' : ''}>
        <CardHeader>
            <CardTitle>{t('add_property_form.label_map_location')}</CardTitle>
        </CardHeader>
        <CardContent className="p-6">
            <div className="space-y-2">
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

      {/* 5. Legal & Investment Details (Proportional to Location) */}
      {markerLocation && (
        <Card className="animate-in fade-in slide-in-from-top-4 duration-500">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Landmark className="h-5 w-5 text-primary" />
              {t('property_detail.investment_title')}
            </CardTitle>
            <CardDescription>
              {t('add_property_form.section_desc_legal')}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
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
            
            {(detectedRegion === 'turkey' || detectedRegion === 'uae') && (
              <div className="flex items-center justify-between rounded-lg border p-3 shadow-sm bg-accent/5">
                  <div className="flex items-center gap-2">
                      <Label htmlFor="suitableForCitizenship">{t('add_property_form.label_suitable_for_citizenship')}</Label>
                      <Tooltip>
                          <TooltipTrigger type="button"><HelpCircle className="w-4 h-4 text-muted-foreground" /></TooltipTrigger>
                          <TooltipContent><p>{t('add_property_form.tooltip_suitable_for_citizenship')}</p></TooltipContent>
                      </Tooltip>
                  </div>
                  <Switch id="suitableForCitizenship" checked={suitableForCitizenship} onCheckedChange={setSuitableForCitizenship} />
              </div>
            )}

            {detectedRegion === 'uae' && (
              <div className="space-y-2">
                  <div className="flex items-center gap-2">
                      <Label htmlFor="reraPermitNumber">{t('add_property_form.label_rera')}</Label>
                      <Tooltip>
                          <TooltipTrigger type="button"><HelpCircle className="w-4 h-4 text-muted-foreground" /></TooltipTrigger>
                          <TooltipContent><p>{t('add_property_form.tooltip_rera')}</p></TooltipContent>
                      </Tooltip>
                  </div>
                  <Input 
                    id="reraPermitNumber" 
                    name="reraPermitNumber" 
                    placeholder="e.g. 1234567890"
                    value={reraPermitNumber} 
                    onChange={e => setReraPermitNumber(e.target.value)} 
                  />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 6. Pricing (Automatic AI Estimation) */}
      <Card className={!detectedRegion ? 'opacity-50 pointer-events-none' : ''}>
         <CardHeader>
            <CardTitle>{t('add_property_form.section_title_pricing')}</CardTitle>
            <CardDescription>{t('add_property_form.section_desc_pricing')}</CardDescription>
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

            {/* Smart Price Guide Section (Automatic) */}
            <div className="pt-4 border-t border-dashed">
                {isEstimatingPrice && (
                    <div className="flex items-center justify-center gap-2 p-4 bg-muted/30 rounded-lg animate-pulse">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        <span className="text-sm text-muted-foreground">{t('add_property_form.analyzing')}</span>
                    </div>
                )}
                
                {suggestedPrice && !isEstimatingPrice && (
                    <div className="mt-2 p-4 bg-primary/5 rounded-lg border border-primary/10 animate-in fade-in slide-in-from-top-2">
                        <div className="flex items-center gap-2 mb-2">
                            <Sparkles className="h-4 w-4 text-primary" />
                            <h4 className="font-bold text-sm text-primary">{t('add_property_form.estimate_result_title')}</h4>
                        </div>
                        <p className="text-lg font-black text-primary">
                            {new Intl.NumberFormat(locale).format(suggestedPrice.suggestedMin)} - {new Intl.NumberFormat(locale).format(suggestedPrice.suggestedMax)} {t(`currencies.${currency}`)}
                        </p>
                        <p className="text-xs text-muted-foreground mt-2 leading-relaxed italic">
                            {suggestedPrice.reasoning[language] || suggestedPrice.reasoning.fa}
                        </p>
                    </div>
                )}
                
                {!markerLocation && !isEstimatingPrice && (
                    <p className="text-[10px] text-muted-foreground text-center mt-2">
                        {t('add_property_form.estimate_price_location_required')}
                    </p>
                )}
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
