'use client';

import { useRef, useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Mic, Square, Trash2, UploadCloud, MapPin, Sparkles, CheckCircle2, ChevronRight, AlertTriangle, Edit3, Globe, Coins, BadgeCheck, Play, Layers, Tags, X, PlusCircle, Save, Undo2, Headphones, Ticket, RefreshCw, Zap } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore, useAnalytics } from '@/firebase/provider';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useLanguage } from '@/context/language-context';
import { logCustomEvent } from '@/firebase/analytics';
import Link from 'next/link';
import { doc } from 'firebase/firestore';
import { expertPropertyAnalysis, type ExpertAnalysisOutput } from '@/ai/flows/expert-property-analysis';
import { generateEmbedding } from '@/ai/flows/generate-embedding';
import { syncPropertyTranslations } from '@/ai/flows/sync-property-translations';
import { PricingTable } from '@/components/billing/pricing-table';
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
const CURRENCIES = ['lira', 'toman', 'usd', 'eur', 'aed', 'rub'];

const PROPERTY_SUB_TYPES: Record<string, string[]> = {
  konut: ['daire', 'rezidans', 'villa', 'mustakil_ev', 'yali', 'ciftlik_evi', 'prefabrik_ev', 'koy_evi'],
  is_yeri: ['ofis', 'dukkan', 'komple_bina', 'fabrika', 'depo', 'akaryakit_istasyonu', 'turistik_tesis'],
  arsa: ['konut_imarli', 'ticari_imarli', 'tarla', 'bahce', 'sanayi_imarli']
};

const DEFAULT_MAP_CENTER = { lat: 41.0082, lng: 28.9784 }; 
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
        voice_primer: propertyToEdit.voice_primer || { fa: '', en: '', tr: '', ru: '', ar: '', de: '', uk: '' },
        sales_hooks: propertyToEdit.sales_hooks || [],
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
        summary: propertyToEdit.aiSummary as any,
        voice_primer: (propertyToEdit.voice_primer || initialReviewData.voice_primer) as any,
        sales_hooks: (propertyToEdit.sales_hooks || []) as any,
        search_string: propertyToEdit.search_string || '',
        seo_keywords: (propertyToEdit.seo_keywords || { fa: '', en: '', tr: '', ru: '', ar: '', de: '', uk: '' }) as any,
        category: initialReviewData.category as any,
        specs: initialReviewData as any,
        features: initialReviewData.features as any,
        location: propertyToEdit.location as any,
        analysis: initialReviewData.analysis as any,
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
        voice_primer: analysisResult.voice_primer,
        sales_hooks: analysisResult.sales_hooks,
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
        user_id: user?.uid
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
      toast({ variant: "destructive", title: t('profile.renew_no_credits_title'), description: t('profile.renew_no_credits_desc') });
      return;
    }

    const priceVal = Number(reviewData.price);
    if (!priceVal || isNaN(priceVal) || priceVal <= 0) {
      toast({ variant: "destructive", title: t('add_property_form.error_validation_title'), description: t('add_property_form.error_price_mandatory') });
      return;
    }

    setIsPublishing(true);
    try {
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
        voice_primer: reviewData.voice_primer?.[language] || reviewData.voice_primer?.fa || '',
        interiorFeatures: interiorToSync,
        exteriorFeatures: exteriorToSync,
        viewFeatures: viewToSync,
        sourceLanguage: language,
      });

      setSyncStatus('uploading');
      const uploadPromises = newImages.map(img => uploadFile(img.file));
      const uploadedUrls = await Promise.all(uploadPromises);
      const imageUrls = isEdit ? [...(propertyToEdit.imageUrls || []), ...uploadedUrls] : uploadedUrls;

      const displayAddress = reviewData.location?.address === MANUAL_LOCATION_TOKEN 
        ? t('add_property_form.manual_location') 
        : (reviewData.location?.address || '');

      const search_string = `${syncedData.title.fa} - ${reviewData.category.sub} - ${reviewData.roomLayout || ''} - ${displayAddress} - ${syncedData.seo_keywords.fa}`;
      
      const embeddingValues = await generateEmbedding(search_string);
      
      const rawVector = Array.isArray(embeddingValues) ? embeddingValues.slice(0, 2048) : [];
      const finalVector = rawVector
        .map(value => Number(value))
        .filter(value => Number.isFinite(value));
      if (finalVector.length < 8) {
        throw new Error('Embedding generation returned insufficient vector data.');
      }

      const propertyData: any = {
        userId: isEdit ? propertyToEdit.userId : user.uid,
        createdAt: isEdit ? propertyToEdit.createdAt : undefined,
        status: (isEdit ? propertyToEdit.status : (analysisResult?.moderation.isApproved ? 'published' : 'pending')),
        imageUrls,
        title: syncedData.title,
        description: syncedData.description,
        aiSummary: syncedData.summary,
        voice_primer: syncedData.voice_primer,
        sales_hooks: analysisResult?.sales_hooks || [],
        seo_keywords: syncedData.seo_keywords,
        search_string,
        embedding: finalVector, 
        transactionType: reviewData.transactionType,
        propertyType: reviewData.category.sub,
        price: priceVal,
        rentPrice: reviewData.transactionType === 'rent' ? priceVal : 0,
        deposit: Number(reviewData.deposit) || 0,
        currency: reviewData.currency || '',
        size: Number(reviewData.size) || 0,
        netSize: Number(reviewData.netSize) || null,
        bedrooms: Number(reviewData.bedrooms) || 0,
        bathrooms: Number(reviewData.bathrooms) || 0,
        yearBuilt: Number(reviewData.yearBuilt) || null,
        roomLayout: reviewData.roomLayout || null,
        floorLevel: reviewData.floorLevel || null,
        totalFloors: Number(reviewData.totalFloors) || null,
        isFurnished: reviewData.isFurnished || false,
        heatingSystem: reviewData.heatingSystem || null,
        monthlyFee: Number(reviewData.monthlyFee) || null,
        occupancyStatus: reviewData.occupancyStatus || null,
        deedStatus: reviewData.deedStatus || 'null',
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
        viewCount: isEdit ? (propertyToEdit.viewCount || 0) : 0,
        likeCount: isEdit ? (propertyToEdit.likeCount || 0) : 0,
      };

      const idToken = await user.getIdToken();
      const idempotencyKey = crypto.randomUUID();
      const publishResponse = await fetch('/api/billing/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({
          isEdit,
          propertyId: isEdit ? propertyToEdit.id : null,
          idempotencyKey,
          propertyData,
        }),
      });
      const publishResult = await publishResponse.json();
      if (!publishResponse.ok) {
        if (publishResponse.status === 402) {
          toast({ variant: "destructive", title: t('profile.renew_no_credits_title'), description: t('profile.renew_no_credits_desc') });
          return;
        }
        throw new Error(publishResult?.error || 'Failed to publish property.');
      }

      setIsSuccess(true);
      toast({ title: isEdit ? t('add_property_form.success_update_title') : t('add_property_form.success_create_title') });
    } catch (error: any) {
      console.error(error);
      logCustomEvent(analytics, 'error_property_publish', { message: error.message, user_id: user?.uid });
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
      <div className="max-w-6xl mx-auto space-y-12 animate-in fade-in duration-500">
        <Card className="max-w-3xl mx-auto text-center p-12 shadow-2xl border-destructive/20 bg-destructive/5 rounded-[2rem]">
          <div className="bg-destructive/10 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
            <Zap className="h-12 w-12 text-destructive fill-current" />
          </div>
          <CardTitle className="text-3xl mb-4 font-black">{t('add_property_form.no_credits_title')}</CardTitle>
          <CardDescription className="text-lg mb-8 leading-relaxed">{t('add_property_form.no_credits_desc')}</CardDescription>
        </Card>
        
        <div className="space-y-8">
          <div className="text-center">
            <h3 className="text-2xl font-black text-primary">{t('pricing.page_title')}</h3>
            <p className="text-muted-foreground">{t('pricing.page_description')}</p>
          </div>
          <PricingTable />
        </div>

        <div className="flex justify-center pt-8">
           <Button variant="ghost" asChild><Link href="/">{t('add_property_form.success_card_back_home')}</Link></Button>
        </div>
      </div>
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
    const isMissingCritical = analysisResult.missingFields?.length > 0;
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
              {isPriceMissing ? (t('add_property_form.error_price_mandatory') || "Price is mandatory.") : t('add_property_form.missing_info_alert_desc')}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-8">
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
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.spec_labels.size')} (Brüt m²)</Label>
                  <Input type="number" value={reviewData.size || ''} onChange={e => setReviewData({...reviewData, size: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_net_size')} (Net m²)</Label>
                  <Input type="number" value={reviewData.netSize || ''} onChange={e => setReviewData({...reviewData, netSize: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_room_layout')}</Label>
                  <Select value={reviewData.roomLayout || ''} onValueChange={v => setReviewData({...reviewData, roomLayout: v})}>
                    <SelectTrigger><SelectValue placeholder={t('add_property_form.select_placeholder')} /></SelectTrigger>
                    <SelectContent>
                      {ROOM_LAYOUTS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_year_built')}</Label>
                  <Input type="number" value={reviewData.yearBuilt || ''} onChange={e => setReviewData({...reviewData, yearBuilt: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_bathrooms')}</Label>
                  <Input type="number" value={reviewData.bathrooms || ''} onChange={e => setReviewData({...reviewData, bathrooms: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_deed_status')}</Label>
                  <Select value={reviewData.deedStatus || ''} onValueChange={v => setReviewData({...reviewData, deedStatus: v})}>
                    <SelectTrigger><SelectValue placeholder={t('add_property_form.select_placeholder')} /></SelectTrigger>
                    <SelectContent>
                      {DEED_STATUSES.map(d => <SelectItem key={d} value={d}>{t(`add_property_form.deed_options.${d}`)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card className={cn("shadow-xl border-primary/10", isPriceMissing && "ring-2 ring-destructive/50")}>
              <CardHeader className="bg-primary/5 py-4">
                <CardTitle className="text-lg flex items-center gap-2"><Coins className="h-5 w-5 text-primary" /> {t('add_property_form.section_title_pricing')}</CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-muted-foreground uppercase">{reviewData.transactionType === 'rent' ? t('add_property_form.label_price_rent') : t('add_property_form.label_price_sale')} *</Label>
                    <div className="flex gap-2">
                      <Input type="number" value={reviewData.price || ''} onChange={e => setReviewData({...reviewData, price: e.target.value})} className="font-black text-primary flex-1" />
                      <Select value={reviewData.currency || ''} onValueChange={v => setReviewData({...reviewData, currency: v})}>
                        <SelectTrigger className="w-32"><SelectValue placeholder={t('add_property_form.select_placeholder')} /></SelectTrigger>
                        <SelectContent>
                          {CURRENCIES.map(c => <SelectItem key={c} value={c}>{t(`currencies.${c}`)}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
                
                <Separator />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_occupancy_status')}</Label>
                    <Select value={reviewData.occupancyStatus || ''} onValueChange={v => setReviewData({...reviewData, occupancyStatus: v})}>
                      <SelectTrigger><SelectValue placeholder={t('add_property_form.select_placeholder')} /></SelectTrigger>
                      <SelectContent>
                        {OCCUPANCY_STATUSES.map(o => <SelectItem key={o} value={o}>{t(`add_property_form.occupancy_options.${o}`)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="flex items-center justify-between p-3 bg-muted/20 rounded-xl border">
                    <Label className="text-sm font-bold">{t('add_property_form.label_is_furnished')}</Label>
                    <Switch checked={reviewData.isFurnished} onCheckedChange={v => setReviewData({...reviewData, isFurnished: v})} />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-xl border-primary/10">
              <CardHeader className="bg-primary/5 py-4">
                <CardTitle className="text-lg flex items-center gap-2"><BadgeCheck className="h-5 w-5 text-primary" /> {t('add_property_form.review_features_title')}</CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-8">
                {['interior', 'exterior', 'view'].map((type: any) => (
                  <div key={type} className="space-y-4">
                    <Label className="text-xs font-black text-primary uppercase tracking-widest">{t(`add_property_form.feature_sections.${type}`)}</Label>
                    <div className="flex flex-wrap gap-2">
                      {reviewData.features[type].map((f: LocalizedString, i: number) => {
                        const isExcluded = excludedFeatures.has(f.fa);
                        return (
                          <Badge 
                            key={i} 
                            variant={isExcluded ? "outline" : "secondary"} 
                            className={cn("px-4 py-1.5 cursor-pointer", isExcluded && "opacity-50 line-through")}
                            onClick={() => toggleFeature(f.fa)}
                          >
                            {f[language as keyof LocalizedString] || f.fa}
                            {isExcluded ? <PlusCircle className="ms-2 h-3 w-3" /> : <X className="ms-2 h-3 w-3" />}
                          </Badge>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-4 space-y-8 lg:sticky lg:top-24">
            <Card className="shadow-2xl border-none bg-gradient-to-br from-primary/10 to-accent/10 overflow-hidden">
              <CardHeader className="py-4 bg-white/50 border-b">
                <CardTitle className="text-lg flex items-center gap-2"><Sparkles className="h-5 w-5 text-primary" /> {t('add_property_form.ai_reading')}</CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                <p className="text-sm italic mb-6">"{reviewData.summary[language] || reviewData.summary.fa}"</p>
                <Button size="lg" className="w-full h-14 rounded-3xl font-black" onClick={handlePublish} disabled={isPublishing || isPriceMissing}>
                  {isPublishing ? <Loader2 className="animate-spin h-6 w-6" /> : (isEdit ? <Save className="h-6 w-6 me-2" /> : <Globe className="h-6 w-6 me-2" />)}
                  {isEdit ? t('profile.save_changes') : t('add_property_form.review_publish_button')}
                </Button>
                {isPublishing && syncStatus === 'syncing' && <p className="text-center text-xs mt-2 animate-pulse">{t('add_property_form.ai_reading')}</p>}
                {isPublishing && syncStatus === 'uploading' && <Progress value={uploadProgress} className="mt-4" />}
              </CardContent>
            </Card>

            <Card className="shadow-xl overflow-hidden border-primary/10">
              <CardHeader className="bg-primary/5 py-4"><CardTitle className="text-lg flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" /> {t('add_property_form.label_map_location')}</CardTitle></CardHeader>
              <CardContent className="p-0 h-[300px]">
                {mapboxToken && (
                  <Map mapboxAccessToken={mapboxToken} initialViewState={mapInitialViewState} mapStyle="mapbox://styles/mapbox/streets-v11" onClick={handleMapClick} style={{ width: '100%', height: '100%' }}>
                    {reviewData.location && <Marker longitude={reviewData.location.lng} latitude={reviewData.location.lat} anchor="bottom" draggable onDragEnd={(e) => setReviewData({...reviewData, location: {...reviewData.location, lat: e.lngLat.lat, lng: e.lngLat.lng}})}><MapPin className="w-10 h-10 text-destructive" /></Marker>}
                  </Map>
                )}
              </CardContent>
              <CardFooter className="p-4 bg-muted/10 text-xs italic">"{currentAddress}"</CardFooter>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-8 pb-20">
      <div className="text-center">
        <h2 className="text-4xl font-black text-primary">{isEdit ? t('edit_property_page_title') : t('add_property_form.modern_title')}</h2>
        <p className="text-muted-foreground">{t('add_property_form.modern_subtitle')}</p>
      </div>

      <Card className="shadow-2xl border-none p-8 space-y-10">
        <div className="flex flex-col items-center gap-6">
          <button onClick={isRecording ? stopRecording : startRecording} className={cn("w-24 h-24 rounded-full flex items-center justify-center transition-all shadow-2xl", isRecording ? "bg-destructive text-white animate-pulse" : "bg-primary text-white")}>
            {isRecording ? <Square className="w-10 h-10 fill-current" /> : <Mic className="w-10 h-10" />}
          </button>
          <div className="text-center">
            <h3 className="text-xl font-bold">{isRecording ? t('add_property_form.recording_status') : (audioUrl ? t('add_property_form.voice_ready') : t('add_property_form.voice_input_start'))}</h3>
            {audioUrl && !isRecording && <Button variant="outline" className="mt-4 rounded-full" onClick={() => window.open(audioUrl)}><Play className="h-4 w-4 me-2" /> {t('add_property_form.voice_input_recorded')}</Button>}
          </div>
        </div>

        <Separator />

        <div className="space-y-8">
          <div className="space-y-4">
            <Label className="text-lg font-bold flex items-center gap-2"><Edit3 className="h-5 w-5 text-primary" /> {t('add_property_form.label_description')}</Label>
            <Textarea placeholder={t('add_property_form.placeholder_description')} className="min-h-[150px] text-lg rounded-2xl bg-muted/30" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div className="space-y-4">
            <Label className="text-lg font-bold flex items-center gap-2"><UploadCloud className="h-5 w-5 text-primary" /> {t('add_property_form.photos_label')}</Label>
            <div className="border-2 border-dashed rounded-2xl p-8 text-center hover:bg-primary/5 cursor-pointer" onClick={() => fileInputRef.current?.click()}>
              <input type="file" multiple accept="image/*" className="hidden" ref={fileInputRef} onChange={handleImageChange} />
              <UploadCloud className="h-12 w-12 text-primary mx-auto mb-4" />
              <p className="font-bold">{t('add_property_form.photos_upload_prompt')}</p>
            </div>
            {newImages.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 mt-4">
                {newImages.map((img, i) => (
                  <div key={i} className="relative aspect-square rounded-xl overflow-hidden border">
                    <Image src={img.preview} alt="preview" fill className="object-cover" />
                    <button onClick={() => handleRemoveImage(i)} className="absolute top-1 right-1 bg-destructive text-white p-1 rounded-full"><Trash2 className="h-3 w-3" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <Button className="w-full h-16 rounded-3xl text-xl font-black shadow-xl" onClick={handleStartAnalysis} disabled={isAnalyzing || (!description.trim() && !audioBlob)}>
          {isAnalyzing ? <><Loader2 className="animate-spin me-2" /> {t('add_property_form.ai_reading')}</> : <>{t('add_property_form.analyze_button')} <ChevronRight className="ms-2" /></>}
        </Button>
      </Card>
    </div>
  );
}