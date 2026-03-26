'use client';

import { useRef, useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Mic, Square, Trash2, UploadCloud, MapPin, Sparkles, CheckCircle2, ChevronRight, AlertTriangle, Edit3, Globe, Coins, BadgeCheck, Play, Layers, Tags, X, PlusCircle, Save, Undo2, Headphones, Ticket, RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore, useAnalytics } from '@/firebase/provider';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useLanguage } from '@/context/language-context';
import { logCustomEvent } from '@/firebase/analytics';
import Link from 'next/link';
import { collection, doc, serverTimestamp, writeBatch, increment } from 'firebase/firestore';
import { expertPropertyAnalysis, type ExpertAnalysisOutput } from '@/ai/flows/expert-property-analysis';
import { generateEmbedding } from '@/ai/flows/generate-embedding';
import { syncPropertyTranslations } from '@/ai/flows/sync-property-translations';
import Image from 'next/image';
import Map, { Marker } from 'react-map-gl';
import { useR2Upload } from '@/hooks/use-r2-upload';
import { Progress } from './ui/progress';
import { generateAIThumbnail } from '@/lib/image-optimizer';
import { Badge } from './ui/badge';
import { Separator } from './ui/separator';
import { Input } from './ui/input';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { Property, LocalizedString } from '@/lib/property-data';

type ImageFile = {
  file: File;
  preview: string;
}

const ROOM_LAYOUTS = ['1+0', '1+1', '2+1', '2+2', '3+1', '3+2', '4+1', '4+2', '5+1', '5+2', '6+1', '6+2', '7+1', '7+2'];
const HEATING_SYSTEMS = ['kombi', 'merkezi', 'yerden_isitma', 'klima', 'dogalgaz_sobasi', 'gunes_enerjisi', 'isi_pompasi'];
const OCCUPANCY_STATUSES = ['bos', 'kiracili', 'mulk_sahibi'];
const DEED_STATUSES = ['kat_mulkiyeti', 'kat_irtifaki', 'arsa_tapulu', 'hisseli_tapu', 'mustakil_tapu'];
const CURRENCIES = ['toman', 'lira', 'usd', 'eur', 'aed', 'rub'];

const PROPERTY_SUB_TYPES: Record<string, string[]> = {
  konut: ['daire', 'rezidans', 'villa', 'mustakil_ev', 'yali', 'ciftlik_evi', 'prefabrik_ev', 'koy_evi'],
  is_yeri: ['ofis', 'dukkan', 'komple_bina', 'fabrika', 'depo', 'akaryakit_istasyonu', 'turistik_tesis'],
  arsa: ['konut_imarli', 'ticari_imarli', 'tarla', 'bahce', 'sanayi_imarli']
};

const DEFAULT_MAP_CENTER = { lat: 41.0082, lng: 28.9784 }; // Istanbul
const MANUAL_LOCATION_TOKEN = '@@MANUAL_LOCATION@@';

export default function AddPropertyForm({ propertyToEdit }: { propertyToEdit?: Property }) {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const analytics = useAnalytics();
  const { toast } = useToast();
  const { t, language } = useLanguage();
  const { uploadFile, progress: uploadProgress } = useR2Upload();

  const userDocRef = useMemo(() => user ? doc(firestore, 'users', user.uid) : null, [user, firestore]);
  const { data: userProfile, isLoading: isProfileLoading } = useDoc<any>(userDocRef);

  const [description, setDescription] = useState(propertyToEdit?.description?.[language as keyof typeof propertyToEdit.description] || propertyToEdit?.description?.fa || '');
  const [newImages, setNewImages] = useState<ImageFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<ExpertAnalysisOutput | null>(null);
  
  const [reviewData, setReviewData] = useState<any>(null);
  const [excludedFeatures, setExcludedFeatures] = useState<Set<string>>(new Set());
  const [showTextDescription, setShowTextDescription] = useState(false);
  
  const [isPublishing, setIsPublishing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const isEdit = !!propertyToEdit;

  useEffect(() => {
    if (isEdit && propertyToEdit) {
      const initialReviewData = {
        transactionType: propertyToEdit.transactionType,
        price: propertyToEdit.price,
        rentPrice: propertyToEdit.rentPrice,
        deposit: propertyToEdit.deposit,
        currency: propertyToEdit.currency || '',
        size: propertyToEdit.size,
        netSize: propertyToEdit.netSize,
        bedrooms: propertyToEdit.bedrooms,
        bathrooms: propertyToEdit.bathrooms,
        yearBuilt: propertyToEdit.yearBuilt,
        roomLayout: propertyToEdit.roomLayout,
        floorLevel: propertyToEdit.floorLevel,
        totalFloors: propertyToEdit.totalFloors,
        isFurnished: propertyToEdit.isFurnished,
        heatingSystem: propertyToEdit.heatingSystem,
        monthlyFee: propertyToEdit.monthlyFee,
        occupancyStatus: propertyToEdit.occupancyStatus,
        deedStatus: propertyToEdit.deedStatus,
        suitableForCitizenship: propertyToEdit.suitableForCitizenship,
        siteInside: propertyToEdit.siteInside,
        loanSuitable: propertyToEdit.loanSuitable,
        tradeInAvailable: propertyToEdit.tradeInAvailable,
        category: {
          main: 'konut',
          sub: propertyToEdit.propertyType,
        },
        location: propertyToEdit.location,
        features: {
          interior: propertyToEdit.interiorFeatures || [],
          exterior: propertyToEdit.exteriorFeatures || [],
          view: propertyToEdit.viewFeatures || [],
        },
        title: propertyToEdit.title,
        description: propertyToEdit.description,
        summary: propertyToEdit.aiSummary || propertyToEdit.title,
        analysis: propertyToEdit.aiAnalysis || { studentSuitability: 5, familySuitability: 5, investmentPotential: 5, luxuryLevel: 5 }
      };

      for (const [main, subs] of Object.entries(PROPERTY_SUB_TYPES)) {
        if (subs.includes(propertyToEdit.propertyType)) {
          initialReviewData.category.main = main;
          break;
        }
      }

      setReviewData(initialReviewData);
      setAnalysisResult({
        title: propertyToEdit.title,
        description: propertyToEdit.description || propertyToEdit.title,
        category: initialReviewData.category as any,
        specs: initialReviewData as any,
        features: initialReviewData.features as any,
        location: propertyToEdit.location as any,
        analysis: initialReviewData.analysis as any,
        summary: initialReviewData.summary as any,
        missingFields: [],
        moderation: { isApproved: true }
      });
    }
  }, [isEdit, propertyToEdit]);

  useEffect(() => {
    if (analysisResult && !isEdit) {
      const location = (analysisResult.location && analysisResult.location.lat !== 0 && analysisResult.location.lng !== 0) 
        ? analysisResult.location 
        : null;

      setReviewData({
        ...analysisResult.specs,
        category: analysisResult.category,
        location: location,
        features: analysisResult.features,
        title: analysisResult.title,
        description: analysisResult.description,
        summary: analysisResult.summary,
        analysis: analysisResult.analysis,
        currency: analysisResult.specs.currency || ''
      });
      setExcludedFeatures(new Set());
    }
  }, [analysisResult, isEdit]);

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;
    const selectedFiles = Array.from(files);
    const existingCount = isEdit ? (propertyToEdit?.imageUrls?.length || 0) : 0;
    if (newImages.length + selectedFiles.length + existingCount > 15) {
        toast({ variant: "destructive", title: t('add_property_form.error_max_images_title') });
        return;
    }
    const filePreviews: ImageFile[] = selectedFiles.map(file => ({ file, preview: URL.createObjectURL(file) }));
    setNewImages(prev => [...prev, ...filePreviews]);
  };

  const handleRemoveImage = (index: number) => {
    setNewImages(prev => {
      URL.revokeObjectURL(prev[index].preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      toast({ variant: 'destructive', title: t('add_property_form.error_speech_unsupported_title') });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const deleteRecording = () => {
    setAudioBlob(null);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
  };

  const handleStartAnalysis = async () => {
    if (!description.trim() && !audioBlob && newImages.length === 0) {
        toast({ variant: "destructive", title: t('add_property_form.error_validation_title'), description: t('add_property_form.error_validation_desc') });
        return;
    }

    setIsAnalyzing(true);
    try {
      const thumbnailPromises = newImages.slice(0, 6).map(img => generateAIThumbnail(img.file));
      const photoDataUris = await Promise.all(thumbnailPromises);

      let audioDataUri = undefined;
      if (audioBlob) {
        const reader = new FileReader();
        audioDataUri = await new Promise<string>((resolve) => {
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(audioBlob);
        });
      }

      const result = await expertPropertyAnalysis({ 
        description: description || undefined, 
        photoDataUris,
        audioDataUri,
        preferredLanguage: language
      });

      setAnalysisResult(result);
      toast({ title: t('add_property_form.success_geocoding_title') });
    } catch (error: any) {
      console.error(error);
      logCustomEvent(analytics, 'error_property_analysis', {
        message: error.message,
        user_id: user?.uid,
        has_audio: !!audioBlob,
        image_count: newImages.length
      });
      toast({ variant: "destructive", title: t('add_property_form.error_submission_title'), description: error.message });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleMapClick = (e: any) => {
    if (!reviewData) return;
    setReviewData({
      ...reviewData,
      location: {
        ...reviewData.location,
        lat: e.lngLat.lat,
        lng: e.lngLat.lng,
        address: MANUAL_LOCATION_TOKEN
      }
    });
  };

  const toggleFeature = (featureFa: string) => {
    const newSet = new Set(excludedFeatures);
    if (newSet.has(featureFa)) {
      newSet.delete(featureFa);
    } else {
      newSet.add(featureFa);
    }
    setExcludedFeatures(newSet);
  };

  const handlePublish = async () => {
    if (!reviewData || !user) return;
    
    if (!isEdit && (userProfile?.listingCredits ?? 0) <= 0) {
      toast({ 
        variant: "destructive", 
        title: t('profile.renew_no_credits_title'), 
        description: t('profile.renew_no_credits_desc') 
      });
      return;
    }

    const priceVal = Number(reviewData.price);
    if (!priceVal || isNaN(priceVal) || priceVal <= 0) {
      toast({ 
        variant: "destructive", 
        title: t('add_property_form.error_validation_title'), 
        description: t('add_property_form.error_price_mandatory') || "Please enter a valid price."
      });
      return;
    }

    setIsPublishing(true);
    try {
      // 1. Sync translations for consistency across all languages
      setSyncStatus('syncing');
      
      const interiorToSync = reviewData.features.interior
        .filter((f: LocalizedString) => !excludedFeatures.has(f.fa))
        .map((f: LocalizedString) => f[language as keyof LocalizedString] || f.fa);
      
      const exteriorToSync = reviewData.features.exterior
        .filter((f: LocalizedString) => !excludedFeatures.has(f.fa))
        .map((f: LocalizedString) => f[language as keyof LocalizedString] || f.fa);
      
      const viewToSync = reviewData.features.view
        .filter((f: LocalizedString) => !excludedFeatures.has(f.fa))
        .map((f: LocalizedString) => f[language as keyof LocalizedString] || f.fa);

      const syncedData = await syncPropertyTranslations({
        title: reviewData.title[language] || reviewData.title.fa || '',
        description: reviewData.description[language] || reviewData.description.fa || '',
        summary: reviewData.summary[language] || reviewData.summary.fa || '',
        interiorFeatures: interiorToSync,
        exteriorFeatures: exteriorToSync,
        viewFeatures: viewToSync,
        sourceLanguage: language,
      });

      // 2. Upload images
      setSyncStatus('uploading');
      const uploadPromises = newImages.map(img => uploadFile(img.file));
      const uploadedUrls = await Promise.all(uploadPromises);
      const imageUrls = isEdit ? [...(propertyToEdit.imageUrls || []), ...uploadedUrls] : uploadedUrls;

      const displayAddress = reviewData.location?.address === MANUAL_LOCATION_TOKEN 
        ? t('add_property_form.manual_location') 
        : (reviewData.location?.address || '');

      // 3. Generate embedding based on synced content
      const embedText = `${syncedData.title.fa} - ${reviewData.category.sub} - ${reviewData.roomLayout || ''} - ${displayAddress}`;
      const embedding = await generateEmbedding(embedText);

      const bedroomsFromLayout = reviewData.roomLayout && typeof reviewData.roomLayout === 'string' && reviewData.roomLayout.includes('+')
        ? parseInt(reviewData.roomLayout.split('+')[0])
        : null;

      const propertyData = {
        userId: isEdit ? propertyToEdit.userId : user.uid, // PRESERVE OWNERSHIP ON EDIT
        createdAt: isEdit ? propertyToEdit.createdAt : serverTimestamp(),
        status: (isEdit ? propertyToEdit.status : (analysisResult?.moderation.isApproved ? 'published' : 'pending')),
        imageUrls,
        title: syncedData.title,
        description: syncedData.description,
        aiSummary: syncedData.summary,
        embedding: embedding.join(','),
        transactionType: reviewData.transactionType,
        propertyType: reviewData.category.sub,
        price: priceVal,
        rentPrice: reviewData.transactionType === 'rent' ? priceVal : 0,
        deposit: Number(reviewData.deposit) || 0,
        currency: reviewData.currency || '',
        size: Number(reviewData.size) || 0,
        netSize: Number(reviewData.netSize) || null,
        bedrooms: bedroomsFromLayout !== null && !isNaN(bedroomsFromLayout) ? bedroomsFromLayout : (Number(reviewData.bedrooms) || 0),
        bathrooms: Number(reviewData.bathrooms) || 0,
        yearBuilt: Number(reviewData.yearBuilt) || null,
        roomLayout: reviewData.roomLayout || null,
        floorLevel: reviewData.floorLevel || null,
        totalFloors: Number(reviewData.totalFloors) || null,
        isFurnished: reviewData.isFurnished || false,
        heatingSystem: reviewData.heatingSystem || null,
        monthlyFee: Number(reviewData.monthlyFee) || null,
        occupancyStatus: reviewData.occupancyStatus || null,
        deedStatus: reviewData.deedStatus || null,
        suitableForCitizenship: reviewData.suitableForCitizenship || false,
        siteInside: reviewData.siteInside || false,
        loanSuitable: reviewData.loanSuitable || false,
        tradeInAvailable: reviewData.tradeInAvailable || false,
        location: reviewData.location ? { 
          lat: reviewData.location.lat, 
          lng: reviewData.location.lng, 
          address: displayAddress 
        } : null,
        region: reviewData.location?.region || 'other',
        aiAnalysis: reviewData.analysis,
        interiorFeatures: syncedData.interiorFeatures,
        exteriorFeatures: syncedData.exteriorFeatures,
        viewFeatures: syncedData.viewFeatures,
      };

      const batch = writeBatch(firestore);
      const propRef = isEdit ? doc(firestore, 'properties', propertyToEdit.id) : doc(collection(firestore, 'properties'));
      
      if (isEdit) {
        batch.update(propRef, propertyData);
      } else {
        batch.set(propRef, propertyData);
        batch.update(doc(firestore, 'users', user.uid), { listingCredits: increment(-1) });
      }
      
      await batch.commit();

      setIsSuccess(true);
      toast({ title: isEdit ? t('add_property_form.success_update_title') : t('add_property_form.success_create_title') });
    } catch (error: any) {
      console.error(error);
      logCustomEvent(analytics, 'error_property_publish', {
        message: error.message,
        user_id: user?.uid,
        is_edit: isEdit
      });
      toast({ variant: "destructive", title: t('add_property_form.error_submission_title'), description: error.message });
    } finally {
      setIsPublishing(false);
      setSyncStatus(null);
    }
  };

  if (isUserLoading || isProfileLoading) return <div className="flex justify-center p-12"><Loader2 className="animate-spin h-8 w-8" /></div>;
  if (!user) return <Card className="text-center p-12"><CardTitle>{t('add_property_form.unauthorized_card_title')}</CardTitle><Link href="/profile"><Button className="mt-4">{t('header.profile.login')}</Button></Link></Card>;

  if (!isEdit && userProfile && (userProfile.listingCredits ?? 0) <= 0) {
    return (
      <Card className="max-w-xl mx-auto text-center p-12 shadow-2xl border-destructive/20 bg-destructive/5">
        <div className="bg-destructive/10 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
          <Ticket className="h-12 w-12 text-destructive" />
        </div>
        <CardTitle className="text-3xl mb-4 font-black">{t('add_property_form.no_credits_title')}</CardTitle>
        <CardDescription className="text-lg mb-8 leading-relaxed">
          {t('add_property_form.no_credits_desc')}
        </CardDescription>
        <div className="flex flex-col sm:flex-row gap-4">
          <Button size="lg" className="flex-1 rounded-2xl font-bold" asChild>
            <Link href="/profile">{t('add_property_form.no_credits_action')}</Link>
          </Button>
          <Button size="lg" variant="outline" className="flex-1 rounded-2xl" asChild>
            <Link href="/">{t('add_property_form.success_card_back_home')}</Link>
          </Button>
        </div>
      </Card>
    );
  }

  if (isSuccess) {
    return (
      <Card className="max-w-xl mx-auto text-center p-12">
        <div className="bg-green-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="h-12 w-12 text-green-600" />
        </div>
        <CardTitle className="text-3xl mb-4">{isEdit ? t('add_property_form.success_update_title') : t('add_property_form.success_card_title')}</CardTitle>
        <CardDescription className="text-lg mb-8">{isEdit ? t('add_property_form.success_update_desc') : t('add_property_form.success_card_desc')}</CardDescription>
        <div className="flex gap-4">
          <Button className="flex-1" onClick={() => window.location.reload()}>{t('add_property_form.success_card_add_new')}</Button>
          <Button variant="outline" className="flex-1" asChild><Link href="/">{t('add_property_form.success_card_back_home')}</Link></Button>
        </div>
      </Card>
    );
  }

  if (analysisResult && reviewData) {
    const isMissingCritical = analysisResult.missingFields.length > 0;
    const isPriceMissing = !reviewData.price || isNaN(Number(reviewData.price)) || Number(reviewData.price) <= 0;
    
    const subTypes = PROPERTY_SUB_TYPES[reviewData.category.main] || [];
    const mapInitialViewState = (reviewData.location && reviewData.location.lat !== 0) 
      ? { longitude: reviewData.location.lng, latitude: reviewData.location.lat, zoom: 13 }
      : { longitude: DEFAULT_MAP_CENTER.lng, latitude: DEFAULT_MAP_CENTER.lat, zoom: 11 };

    const currentAddress = reviewData.location?.address === MANUAL_LOCATION_TOKEN 
      ? t('add_property_form.manual_location') 
      : (reviewData.location?.address || t('add_property_form.info_geocoding_not_found_desc'));

    return (
      <div className="space-y-6 max-w-5xl mx-auto pb-40">
        {(isMissingCritical || isPriceMissing) && (
          <Alert variant="destructive" className="bg-destructive/5 border-destructive/20 sticky top-20 z-30 backdrop-blur-md">
            <AlertTriangle className="h-5 w-5" />
            <AlertTitle className="font-bold">{t('add_property_form.missing_info_alert_title')}</AlertTitle>
            <AlertDescription className="text-xs">
              {isPriceMissing ? (t('add_property_form.error_price_mandatory') || "Price is mandatory. Please fill it below.") : t('add_property_form.missing_info_alert_desc')}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-8">
            {isEdit && (
              <div className="flex items-center justify-between bg-primary/10 p-4 rounded-2xl border border-primary/20">
                <div className="flex items-center gap-3">
                  <Badge className="bg-primary text-white p-2 h-10 w-10 flex items-center justify-center rounded-xl"><Edit3 className="h-5 w-5"/></Badge>
                  <div>
                    <h2 className="font-black text-xl text-primary">{t('edit_property_page_title')}</h2>
                    <p className="text-xs text-muted-foreground">{t('add_property_form.modern_subtitle')}</p>
                  </div>
                </div>
                <Button variant="ghost" className="text-muted-foreground" asChild><Link href="/profile">{t('profile.cancel')}</Link></Button>
              </div>
            )}

            <Card className="shadow-xl border-primary/10">
              <CardHeader className="bg-primary/5 py-4 flex flex-row items-center justify-between">
                <CardTitle className="text-lg flex items-center gap-2"><Tags className="h-5 w-5 text-primary" /> {t('add_property_form.section_title_basic')}</CardTitle>
                <Badge variant="outline" className="uppercase">{t(`add_property_form.regions.${reviewData.category.main || 'konut'}`)}</Badge>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_property_type')}</Label>
                    <Select value={reviewData.category.sub} onValueChange={v => setReviewData({...reviewData, category: {...reviewData.category, sub: v}})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {subTypes.map(type => (
                          <SelectItem key={type} value={type}>{t(`add_property_form.sub_type_options.${type}`)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_transaction_type')}</Label>
                    <Select value={reviewData.transactionType} onValueChange={v => setReviewData({...reviewData, transactionType: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="sale">{t('add_property_form.label_sale')}</SelectItem>
                        <SelectItem value="rent">{t('add_property_form.label_rent')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_title')}</Label>
                  <Input value={reviewData.title[language] || reviewData.title.fa} onChange={e => setReviewData({...reviewData, title: {...reviewData.title, [language]: e.target.value}})} className="font-bold text-lg h-12" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_description')}</Label>
                  <Textarea value={reviewData.description[language] || reviewData.description.fa} onChange={e => setReviewData({...reviewData, description: {...reviewData.description, [language]: e.target.value}})} className="min-h-[120px]" />
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-xl border-primary/10">
              <CardHeader className="bg-primary/5 py-4">
                <CardTitle className="text-lg flex items-center gap-2"><Layers className="h-5 w-5 text-primary" /> {t('add_property_form.section_title_details')}</CardTitle>
              </CardHeader>
              <CardContent className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('size') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.spec_labels.size')} (Brüt m²)</Label>
                  <Input type="number" value={reviewData.size || ''} onChange={e => setReviewData({...reviewData, size: e.target.value})} />
                </div>
                <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('netSize') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_net_size')} (Net m²)</Label>
                  <Input type="number" value={reviewData.netSize || ''} onChange={e => setReviewData({...reviewData, netSize: e.target.value})} />
                </div>
                <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('roomLayout') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_room_layout')}</Label>
                  <Select value={reviewData.roomLayout || ''} onValueChange={v => setReviewData({...reviewData, roomLayout: v})}>
                    <SelectTrigger><SelectValue placeholder={t('add_property_form.select_placeholder')} /></SelectTrigger>
                    <SelectContent>
                      {ROOM_LAYOUTS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('yearBuilt') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_year_built')}</Label>
                  <Input type="number" value={reviewData.yearBuilt || ''} onChange={e => setReviewData({...reviewData, yearBuilt: e.target.value})} />
                </div>
                <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('floorLevel') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_floor_level')}</Label>
                  <Input value={(reviewData.floorLevel === 'unknown' || !reviewData.floorLevel) ? '' : reviewData.floorLevel} onChange={e => setReviewData({...reviewData, floorLevel: e.target.value})} />
                </div>
                <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('totalFloors') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_total_floors')}</Label>
                  <Input type="number" value={reviewData.totalFloors || ''} onChange={e => setReviewData({...reviewData, totalFloors: e.target.value})} />
                </div>
                <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('bathrooms') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_bathrooms')}</Label>
                  <Input type="number" value={reviewData.bathrooms || ''} onChange={e => setReviewData({...reviewData, bathrooms: e.target.value})} />
                </div>
                <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('heatingSystem') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_heating_system')}</Label>
                  <Select value={reviewData.heatingSystem || ''} onValueChange={v => setReviewData({...reviewData, heatingSystem: v})}>
                    <SelectTrigger><SelectValue placeholder={t('add_property_form.select_placeholder')} /></SelectTrigger>
                    <SelectContent>
                      {HEATING_SYSTEMS.map(h => <SelectItem key={h} value={h}>{t(`add_property_form.heating_options.${h}`)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('monthlyFee') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_monthly_fee')}</Label>
                  <Input type="number" value={reviewData.monthlyFee || ''} onChange={e => setReviewData({...reviewData, monthlyFee: e.target.value})} />
                </div>
              </CardContent>
            </Card>

            <Card className={cn("shadow-xl border-primary/10 transition-all", isPriceMissing && "ring-2 ring-destructive/50 border-destructive/50 bg-destructive/5")}>
              <CardHeader className={cn("bg-primary/5 py-4", isPriceMissing && "bg-destructive/10")}>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Coins className={cn("h-5 w-5 text-primary", isPriceMissing && "text-destructive")} /> 
                  {t('add_property_form.section_title_pricing')}
                  {isPriceMissing && <Badge variant="destructive" className="animate-pulse">{t('add_property_form.mandatory_label') || "Mandatory"}</Badge>}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label className={cn("text-xs font-bold text-muted-foreground uppercase", isPriceMissing && "text-destructive")}>
                      {reviewData.transactionType === 'rent' ? t('add_property_form.label_price_rent') : t('add_property_form.label_price_sale')} *
                    </Label>
                    <div className="flex gap-2">
                      <Input 
                        type="number" 
                        value={reviewData.price || ''} 
                        onChange={e => setReviewData({...reviewData, price: e.target.value})} 
                        className={cn("font-black text-primary flex-1", isPriceMissing && "border-destructive focus-visible:ring-destructive")}
                        placeholder="0"
                      />
                      <Select value={reviewData.currency || ''} onValueChange={v => setReviewData({...reviewData, currency: v})}>
                        <SelectTrigger className="w-32"><SelectValue placeholder={t('add_property_form.select_placeholder')} /></SelectTrigger>
                        <SelectContent>
                          {CURRENCIES.map(c => <SelectItem key={c} value={c}>{t(`currencies.${c}`)}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  {reviewData.transactionType === 'rent' && (
                    <div className="space-y-2">
                      <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_deposit')}</Label>
                      <Input type="number" value={reviewData.deposit || ''} onChange={e => setReviewData({...reviewData, deposit: e.target.value})} />
                    </div>
                  )}
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('occupancyStatus') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                    <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_occupancy_status')}</Label>
                    <Select value={reviewData.occupancyStatus || ''} onValueChange={v => setReviewData({...reviewData, occupancyStatus: v})}>
                      <SelectTrigger><SelectValue placeholder={t('add_property_form.select_placeholder')} /></SelectTrigger>
                      <SelectContent>
                        {OCCUPANCY_STATUSES.map(o => <SelectItem key={o} value={o}>{t(`add_property_form.occupancy_options.${o}`)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className={cn("space-y-2", !isEdit && analysisResult.missingFields.includes('deedStatus') && "p-2 rounded-lg border border-destructive/30 bg-destructive/5")}>
                    <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_deed_status')}</Label>
                    <Select value={reviewData.deedStatus || ''} onValueChange={v => setReviewData({...reviewData, deedStatus: v})}>
                      <SelectTrigger><SelectValue placeholder={t('add_property_form.select_placeholder')} /></SelectTrigger>
                      <SelectContent>
                        {DEED_STATUSES.map(d => <SelectItem key={d} value={d}>{t(`add_property_form.deed_options.${d}`)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Separator />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="flex items-center justify-between p-3 bg-muted/20 rounded-xl border">
                    <Label className="text-sm font-bold">{t('add_property_form.label_is_furnished')}</Label>
                    <Switch checked={reviewData.isFurnished} onCheckedChange={v => setReviewData({...reviewData, isFurnished: v})} />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-muted/20 rounded-xl border">
                    <Label className="text-sm font-bold">{t('add_property_form.loan_suitable_label') || "Suitable for Loan"}</Label>
                    <Switch checked={reviewData.loanSuitable} onCheckedChange={v => setReviewData({...reviewData, loanSuitable: v})} />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-muted/20 rounded-xl border">
                    <Label className="text-sm font-bold">{t('add_property_form.trade_in_label') || "Trade-in (Takas)"}</Label>
                    <Switch checked={reviewData.tradeInAvailable} onCheckedChange={v => setReviewData({...reviewData, tradeInAvailable: v})} />
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-4">
              <Label className="text-lg font-bold flex items-center gap-2"><UploadCloud className="h-5 w-5 text-primary" /> {isEdit ? t('add_property_form.button_change_images').replace('{count}', (propertyToEdit?.imageUrls?.length || 0).toString()) : t('add_property_form.photos_label')}</Label>
              <div 
                className="border-2 border-dashed border-primary/20 rounded-2xl p-8 text-center hover:bg-primary/5 transition-colors cursor-pointer group"
                onClick={() => fileInputRef.current?.click()}
              >
                <input type="file" multiple accept="image/*" className="hidden" ref={fileInputRef} onChange={handleImageChange} />
                <div className="bg-primary/10 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
                  <UploadCloud className="h-8 w-8 text-primary" />
                </div>
                <p className="font-bold text-lg">{t('add_property_form.photos_upload_prompt')}</p>
                <p className="text-muted-foreground text-sm">{t('add_property_form.photos_limit_hint')}</p>
              </div>

              {(newImages.length > 0 || (isEdit && propertyToEdit?.imageUrls?.length > 0)) && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 mt-4">
                  {isEdit && propertyToEdit?.imageUrls?.map((url, i) => (
                    <div key={`existing-${i}`} className="relative aspect-square rounded-xl overflow-hidden border shadow-sm group">
                      <Image src={url} alt="existing" fill className="object-cover" />
                      {i === 0 && (
                        <Badge className="absolute top-1 start-1 bg-primary text-white shadow-lg border-primary/20 scale-75 origin-top-left">
                          {t('add_property_form.cover_image')}
                        </Badge>
                      )}
                      <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                        <CheckCircle2 className="text-white h-6 w-6" />
                      </div>
                    </div>
                  ))}
                  {newImages.map((img, i) => {
                    const isCover = !isEdit ? (i === 0) : (propertyToEdit?.imageUrls?.length === 0 && i === 0);
                    return (
                      <div key={`new-${i}`} className="relative aspect-square rounded-xl overflow-hidden group border shadow-sm">
                        <Image src={img.preview} alt="preview" fill className="object-cover" />
                        {isCover && (
                          <Badge className="absolute top-1 start-1 bg-primary text-white shadow-lg border-primary/20 scale-75 origin-top-left">
                            {t('add_property_form.cover_image')}
                          </Badge>
                        )}
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleRemoveImage(i); }}
                          className="absolute top-1 right-1 bg-destructive text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <Card className="shadow-xl border-primary/10">
              <CardHeader className="bg-primary/5 py-4">
                <CardTitle className="text-lg flex items-center gap-2"><BadgeCheck className="h-5 w-5 text-primary" /> {t('add_property_form.review_features_title')}</CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-8">
                {['interior', 'exterior', 'view'].map((type: any) => (
                  <div key={type} className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Label className="text-xs font-black text-primary uppercase tracking-widest">{t(`add_property_form.feature_sections.${type}`)}</Label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {reviewData.features[type].map((f: LocalizedString | string, i: number) => {
                        const featureFa = typeof f === 'string' ? f : f.fa;
                        const isExcluded = excludedFeatures.has(featureFa);
                        const label = typeof f === 'string' ? f : (f[language as keyof LocalizedString] || f.fa);
                        
                        return (
                          <Badge 
                            key={i} 
                            variant={isExcluded ? "outline" : "secondary"} 
                            className={cn(
                              "px-4 py-1.5 cursor-pointer transition-all gap-2 text-sm",
                              isExcluded ? "opacity-50 line-through grayscale" : "bg-background border shadow-sm"
                            )}
                            onClick={() => toggleFeature(featureFa)}
                          >
                            {label}
                            {isExcluded ? <PlusCircle className="h-3 w-3" /> : <X className="h-3 w-3" />}
                          </Badge>
                        );
                      })}
                      {reviewData.features[type].length === 0 && <p className="text-xs text-muted-foreground italic">{t('add_property_form.no_features_found')}</p>}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-4 space-y-8 lg:sticky lg:top-24">
            <Card className="shadow-2xl border-none bg-gradient-to-br from-primary/10 to-accent/10 overflow-hidden">
              <CardHeader className="py-4 bg-white/50 backdrop-blur-sm border-b">
                <CardTitle className="text-lg flex items-center gap-2"><Sparkles className="h-5 w-5 text-primary" /> {isEdit ? t('profile.save_changes') : t('add_property_form.ai_reading')}</CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                <p className="text-sm text-muted-foreground leading-relaxed italic mb-6">"{reviewData.summary[language] || reviewData.summary.fa || reviewData.summary.en}"</p>
                
                <div className="space-y-4">
                  <Button 
                    size="lg" 
                    className="w-full h-auto py-5 text-lg md:text-xl font-black shadow-2xl shadow-primary/40 rounded-3xl group" 
                    onClick={handlePublish} 
                    disabled={isPublishing || isPriceMissing}
                  >
                    {isPublishing ? (
                      <>
                        <Loader2 className="animate-spin me-2 h-6 w-6 md:h-8 md:w-8" />
                        {syncStatus === 'syncing' ? t('add_property_form.ai_reading') : (syncStatus === 'uploading' ? t('add_property_form.review_uploading_hint') : t('add_property_form.ai_reading'))}
                      </>
                    ) : (
                      <>
                        {isEdit ? <Save className="me-2 h-6 w-6 md:h-8 md:w-8" /> : <Globe className="me-2 h-6 w-6 md:h-8 md:w-8 group-hover:scale-110 transition-transform" />}
                        {isEdit ? t('profile.save_changes') : t('add_property_form.review_publish_button')}
                      </>
                    )}
                  </Button>
                  
                  {isPublishing && uploadProgress !== null && syncStatus === 'uploading' && (
                    <div className="space-y-2">
                      <Progress value={uploadProgress} className="h-3 rounded-full" />
                      <p className="text-center text-[10px] font-bold text-primary animate-pulse">{t('add_property_form.review_uploading_hint')}</p>
                    </div>
                  )}
                  
                  {!isEdit && (
                    <Button variant="ghost" className="w-full text-muted-foreground hover:bg-muted/50 rounded-2xl h-12 gap-2" onClick={() => setAnalysisResult(null)}>
                      <Undo2 className="h-4 w-4" />
                      {t('add_property_form.review_edit_description')}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-xl border-primary/10 overflow-hidden">
              <CardHeader className="bg-primary/5 py-4">
                <CardTitle className="text-lg flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" /> {t('add_property_form.label_map_location')}</CardTitle>
              </CardHeader>
              <CardContent className="p-0 h-[300px] relative group">
                {mapboxToken && mapboxToken !== 'YOUR_MAPBOX_TOKEN_HERE' ? (
                  <Map
                    mapboxAccessToken={mapboxToken}
                    initialViewState={mapInitialViewState}
                    mapStyle="mapbox://styles/mapbox/streets-v11"
                    style={{ width: '100%', height: '100%' }}
                    onClick={handleMapClick}
                  >
                    {reviewData.location && reviewData.location.lat !== 0 && (
                      <Marker longitude={reviewData.location.lng} latitude={reviewData.location.lat} anchor="bottom" draggable onDragEnd={(e) => setReviewData({...reviewData, location: {...reviewData.location, lat: e.lngLat.lat, lng: e.lngLat.lng}})}>
                        <MapPin className="w-10 h-10 text-destructive fill-current" />
                      </Marker>
                    )}
                  </Map>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full bg-muted/20 gap-4">
                    <AlertTriangle className="h-12 w-12 text-amber-500 animate-pulse" />
                    <p className="text-sm font-bold text-center px-4">{t('add_property_form.info_geocoding_not_found_title')}</p>
                  </div>
                )}
              </CardContent>
              <CardFooter className="p-4 bg-muted/10 border-t flex flex-col gap-2">
                <Label className="text-[10px] font-bold text-muted-foreground uppercase w-full">{t('add_property_form.address_detected_label') || "Address Detected"}</Label>
                <p className="text-xs font-medium leading-relaxed italic">"{currentAddress}"</p>
              </CardFooter>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
      <div className="text-center space-y-2">
        <h2 className="text-4xl font-black tracking-tight text-primary">
          {isEdit ? t('edit_property_page_title') : t('add_property_form.modern_title')}
        </h2>
        <p className="text-muted-foreground">{t('add_property_form.modern_subtitle')}</p>
      </div>

      <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-sm overflow-hidden">
        <CardContent className="p-0">
          <div className="p-8 space-y-10">
            {/* Voice Hero Section */}
            <div className="flex flex-col items-center justify-center space-y-6">
              <div className="relative">
                {isRecording && (
                  <div className="absolute -inset-4 bg-primary/20 rounded-full animate-ping opacity-75" />
                )}
                <button
                  type="button"
                  onClick={isRecording ? stopRecording : startRecording}
                  className={cn(
                    "relative z-10 w-24 h-24 rounded-full flex items-center justify-center transition-all duration-300 shadow-2xl group",
                    isRecording 
                      ? "bg-destructive text-destructive-foreground scale-110" 
                      : audioUrl 
                        ? "bg-secondary text-secondary-foreground" 
                        : "bg-primary text-primary-foreground hover:scale-105"
                  )}
                >
                  {isRecording ? (
                    <Square className="w-10 h-10 fill-current animate-pulse" />
                  ) : audioUrl ? (
                    <Headphones className="w-10 h-10" />
                  ) : (
                    <Mic className="w-10 h-10 group-hover:scale-110 transition-transform" />
                  )}
                </button>
              </div>
              
              <div className="text-center space-y-2">
                <h3 className="text-xl font-bold">
                  {isRecording 
                    ? t('add_property_form.recording_status') 
                    : audioUrl 
                      ? t('add_property_form.voice_ready') 
                      : t('add_property_form.voice_input_start')}
                </h3>
                <p className="text-sm text-muted-foreground max-w-xs mx-auto">
                  {isRecording 
                    ? t('add_property_form.voice_listening') 
                    : audioUrl 
                      ? t('add_property_form.voice_ready_desc') 
                      : t('add_property_form.placeholder_description')}
                </p>
              </div>

              {audioUrl && !isRecording && (
                <div className="flex gap-3 animate-in zoom-in-95 duration-300">
                  <Button variant="outline" className="rounded-full gap-2 px-6" onClick={() => audioUrl && window.open(audioUrl)}>
                    <Play className="h-4 w-4 fill-current" /> {t('add_property_form.voice_input_recorded')}
                  </Button>
                  <Button variant="destructive" size="icon" className="rounded-full h-10 w-10" onClick={deleteRecording}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

            <Separator className="opacity-50" />

            {/* Text and Photos Section */}
            <div className="space-y-8">
              <div className="space-y-4">
                {!showTextDescription ? (
                  <div className="flex justify-center">
                    <Button 
                      variant="outline" 
                      className="border-primary/20 text-primary hover:bg-primary hover:text-primary-foreground rounded-full gap-2 px-8 h-11 transition-all active:scale-95" 
                      onClick={() => setShowTextDescription(true)}
                    >
                      <Edit3 className="h-4 w-4" />
                      {t('add_property_form.button_write_instead')}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4 animate-in slide-in-from-top-2 duration-300">
                    <div className="flex items-center justify-between">
                      <Label className="text-lg font-bold flex items-center gap-2">
                        <Edit3 className="h-5 w-5 text-primary" /> {t('add_property_form.label_description')}
                      </Label>
                      <Button variant="outline" size="icon" onClick={() => setShowTextDescription(false)} className="h-8 w-8 rounded-full border-muted-foreground/20 text-muted-foreground hover:bg-muted">
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="relative">
                      <Textarea 
                        placeholder={t('add_property_form.placeholder_description')}
                        className="min-h-[150px] text-lg p-6 rounded-2xl bg-muted/30 border-none shadow-inner focus-visible:ring-2 focus-visible:ring-primary/20"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <Label className="text-lg font-bold flex items-center gap-2">
                  <UploadCloud className="h-5 w-5 text-primary" /> {t('add_property_form.photos_label')}
                </Label>
                <div 
                  className="border-2 border-dashed border-primary/20 rounded-2xl p-8 text-center hover:bg-primary/5 transition-colors cursor-pointer group"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input type="file" multiple accept="image/*" className="hidden" ref={fileInputRef} onChange={handleImageChange} />
                  <div className="bg-primary/10 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
                    <UploadCloud className="h-8 w-8 text-primary" />
                  </div>
                  <p className="font-bold text-lg">{t('add_property_form.photos_upload_prompt')}</p>
                  <p className="text-muted-foreground text-sm">{t('add_property_form.photos_limit_hint')}</p>
                </div>

                {newImages.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 mt-4">
                    {newImages.map((img, i) => (
                      <div key={i} className="relative aspect-square rounded-xl overflow-hidden group border shadow-sm">
                        <Image src={img.preview} alt="preview" fill className="object-cover" />
                        {i === 0 && (
                          <Badge className="absolute top-1 start-1 bg-primary text-white shadow-lg border-primary/20 scale-75 origin-top-left">
                            {t('add_property_form.cover_image')}
                          </Badge>
                        )}
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleRemoveImage(i); }}
                          className="absolute top-1 right-1 bg-destructive text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardContent>

        <CardFooter className="p-8 pt-0">
          <Button 
            className="w-full h-auto py-5 text-lg md:text-xl font-black rounded-3xl shadow-2xl shadow-primary/30 group" 
            size="lg" 
            onClick={handleStartAnalysis}
            disabled={isAnalyzing || (!description.trim() && !audioBlob) || (newImages.length === 0 && !isEdit)}
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-6 w-6 md:h-8 md:w-8 animate-spin me-3" />
                {t('add_property_form.ai_reading')}
              </>
            ) : (
              <>
                {t('add_property_form.analyze_button')} <ChevronRight className="ms-2 h-6 w-6 md:h-8 md:w-8 group-hover:translate-x-1 transition-transform" />
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
