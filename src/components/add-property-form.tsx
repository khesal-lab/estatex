'use client';

import { useRef, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Mic, Square, Trash2, UploadCloud, MapPin, Sparkles, CheckCircle2, ChevronRight, AlertCircle, Edit3, Globe, Coins, BadgeCheck, Play, Info, AlertTriangle, Ruler, Home, Building, Layers, Thermometer, Briefcase, UserCheck, ShieldCheck, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import Link from 'next/link';
import { collection, doc, serverTimestamp, writeBatch, increment } from 'firebase/firestore';
import { expertPropertyAnalysis, type ExpertAnalysisOutput } from '@/ai/flows/expert-property-analysis';
import { generateEmbedding } from '@/ai/flows/generate-embedding';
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

type ImageFile = {
  file: File;
  preview: string;
}

export default function AddPropertyForm() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();
  const { t, language, locale } = useLanguage();
  const { uploadFile, progress: uploadProgress } = useR2Upload();

  // Input State
  const [description, setDescription] = useState('');
  const [newImages, setNewImages] = useState<ImageFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Audio Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Analysis State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<ExpertAnalysisOutput | null>(null);
  
  // Final Review State (Fully Editable)
  const [reviewData, setReviewData] = useState<any>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

  // Initialize review data when analysis completes
  useEffect(() => {
    if (analysisResult) {
      setReviewData({
        ...analysisResult.specs,
        location: analysisResult.location,
        features: analysisResult.features,
        title: analysisResult.title,
        description: analysisResult.description,
        summary: analysisResult.summary,
        analysis: analysisResult.analysis
      });
    }
  }, [analysisResult]);

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;
    const selectedFiles = Array.from(files);
    if (newImages.length + selectedFiles.length > 15) {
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
        address: "Manually selected location"
      }
    });
  };

  const removeFeature = (type: 'interior' | 'exterior' | 'view', index: number) => {
    const updated = [...reviewData.features[type]];
    updated.splice(index, 1);
    setReviewData({
      ...reviewData,
      features: { ...reviewData.features, [type]: updated }
    });
  };

  const handlePublish = async () => {
    if (!reviewData || !user) return;
    setIsPublishing(true);
    try {
      const uploadPromises = newImages.map(img => uploadFile(img.file));
      const imageUrls = await Promise.all(uploadPromises);

      const embedText = `${reviewData.title.fa} - ${reviewData.propertyType} - ${reviewData.bedrooms}+${reviewData.bathrooms} - ${reviewData.location?.address || ''}`;
      const embedding = await generateEmbedding(embedText);

      const propertyData = {
        userId: user.uid,
        createdAt: serverTimestamp(),
        status: analysisResult?.moderation.isApproved ? 'published' : 'pending',
        imageUrls,
        title: reviewData.title,
        description: reviewData.description,
        aiSummary: reviewData.summary,
        embedding: embedding.join(','),
        transactionType: reviewData.transactionType,
        propertyType: reviewData.propertyType,
        price: Number(reviewData.price) || 0,
        rentPrice: reviewData.transactionType === 'rent' ? Number(reviewData.price) : 0,
        deposit: Number(reviewData.deposit) || 0,
        currency: reviewData.currency,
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
        deedStatus: reviewData.deedStatus || null,
        suitableForCitizenship: reviewData.suitableForCitizenship || false,
        siteInside: reviewData.siteInside || false,
        location: reviewData.location ? { lat: reviewData.location.lat, lng: reviewData.location.lng } : null,
        region: reviewData.location?.region || 'other',
        aiAnalysis: reviewData.analysis,
        interiorFeatures: reviewData.features.interior,
        exteriorFeatures: reviewData.features.exterior,
        viewFeatures: reviewData.features.view,
      };

      const batch = writeBatch(firestore);
      const propRef = doc(collection(firestore, 'properties'));
      batch.set(propRef, propertyData);
      batch.update(doc(firestore, 'users', user.uid), { listingCredits: increment(-1) });
      await batch.commit();

      setIsSuccess(true);
      toast({ title: t('add_property_form.success_create_title') });
    } catch (error: any) {
      console.error(error);
      toast({ variant: "destructive", title: t('add_property_form.error_submission_title'), description: error.message });
    } finally {
      setIsPublishing(false);
    }
  };

  if (isUserLoading) return <div className="flex justify-center p-12"><Loader2 className="animate-spin h-8 w-8" /></div>;
  if (!user) return <Card className="text-center p-12"><CardTitle>{t('add_property_form.unauthorized_card_title')}</CardTitle><Link href="/profile"><Button className="mt-4">{t('header.profile.login')}</Button></Link></Card>;

  if (isSuccess) {
    return (
      <Card className="max-w-xl mx-auto text-center p-12">
        <div className="bg-green-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="h-12 w-12 text-green-600" />
        </div>
        <CardTitle className="text-3xl mb-4">{t('add_property_form.success_card_title')}</CardTitle>
        <CardDescription className="text-lg mb-8">{t('add_property_form.success_card_desc')}</CardDescription>
        <div className="flex gap-4">
          <Button className="flex-1" onClick={() => window.location.reload()}>{t('add_property_form.success_card_add_new')}</Button>
          <Button variant="outline" className="flex-1" asChild><Link href="/">{t('add_property_form.success_card_back_home')}</Link></Button>
        </div>
      </Card>
    );
  }

  // REVIEW & REFINEMENT MODE
  if (analysisResult && reviewData) {
    const isMissingCritical = analysisResult.missingFields.length > 0;

    return (
      <div className="space-y-6 max-w-4xl mx-auto pb-24">
        {isMissingCritical && (
          <Alert variant="destructive" className="bg-destructive/5 border-destructive/20">
            <AlertTriangle className="h-5 w-5" />
            <AlertTitle className="font-bold">{t('add_property_form.missing_info_alert_title')}</AlertTitle>
            <AlertDescription className="text-xs">
              {t('add_property_form.missing_info_alert_desc')}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* BASIC SPECS CARD */}
            <Card className="shadow-lg border-primary/10 overflow-hidden">
              <CardHeader className="bg-primary/5 py-4">
                <CardTitle className="text-lg flex items-center gap-2"><Layers className="h-5 w-5 text-primary" /> {t('add_property_form.section_title_basic')}</CardTitle>
              </CardHeader>
              <CardContent className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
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

                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_property_type')}</Label>
                  <Select value={reviewData.propertyType} onValueChange={v => setReviewData({...reviewData, propertyType: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="apartment">{t('property_types.apartment')}</SelectItem>
                      <SelectItem value="residence">Residence</SelectItem>
                      <SelectItem value="villa">{t('property_types.villa')}</SelectItem>
                      <SelectItem value="detached">Müstakil Ev</SelectItem>
                      <SelectItem value="office">{t('property_types.office')}</SelectItem>
                      <SelectItem value="shop">{t('property_types.shop')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_price_sale')} ({t(`currencies.${reviewData.currency}`).toUpperCase()})</Label>
                  <div className="relative">
                    <Input type="number" value={reviewData.price} onChange={e => setReviewData({...reviewData, price: e.target.value})} className="font-bold" />
                    <Coins className="absolute end-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.spec_labels.size')} (Brüt m²)</Label>
                  <div className="relative">
                    <Input type="number" value={reviewData.size} onChange={e => setReviewData({...reviewData, size: e.target.value})} className="font-bold" />
                    <Ruler className="absolute end-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_net_size')} (Net m²)</Label>
                  <Input type="number" value={reviewData.netSize || ''} onChange={e => setReviewData({...reviewData, netSize: e.target.value})} />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_room_layout')}</Label>
                  <Input value={reviewData.roomLayout || ''} onChange={e => setReviewData({...reviewData, roomLayout: e.target.value})} placeholder="e.g. 2+1" />
                </div>
              </CardContent>
            </Card>

            {/* TECHNICAL SPECS */}
            <Card className="shadow-lg border-primary/10">
              <CardHeader className="bg-primary/5 py-4">
                <CardTitle className="text-lg flex items-center gap-2"><Building className="h-5 w-5 text-primary" /> {t('add_property_form.section_title_details')}</CardTitle>
              </CardHeader>
              <CardContent className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_heating_system')}</Label>
                  <Select value={reviewData.heatingSystem || 'none'} onValueChange={v => setReviewData({...reviewData, heatingSystem: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      <SelectItem value="kombi">Kombi (Doğalgaz)</SelectItem>
                      <SelectItem value="merkezi">Merkezi</SelectItem>
                      <SelectItem value="yerden">Yerden Isıtma</SelectItem>
                      <SelectItem value="klima">Klima</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_occupancy_status')}</Label>
                  <Select value={reviewData.occupancyStatus || 'vacant'} onValueChange={v => setReviewData({...reviewData, occupancyStatus: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="vacant">{t('occupancy_statuses.vacant')}</SelectItem>
                      <SelectItem value="tenanted">{t('occupancy_statuses.tenanted')}</SelectItem>
                      <SelectItem value="owner_occupied">{t('occupancy_statuses.owner_occupied')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_monthly_fee')} (Aidat)</Label>
                  <Input type="number" value={reviewData.monthlyFee || ''} onChange={e => setReviewData({...reviewData, monthlyFee: e.target.value})} />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold text-muted-foreground uppercase">{t('add_property_form.label_deed_status')}</Label>
                  <Select value={reviewData.deedStatus || 'ready'} onValueChange={v => setReviewData({...reviewData, deedStatus: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="kat_mulkiyeti">Kat Mülkiyeti</SelectItem>
                      <SelectItem value="kat_irtifaki">Kat İrtifakı</SelectItem>
                      <SelectItem value="arsa_tapulu">Arsa Tapulu</SelectItem>
                      <SelectItem value="hisseli">Hisseli Tapu</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg border">
                  <div className="space-y-0.5">
                    <Label className="text-sm font-bold">{t('add_property_form.label_is_furnished')}</Label>
                    <p className="text-[10px] text-muted-foreground">Is the unit fully furnished?</p>
                  </div>
                  <Switch checked={reviewData.isFurnished} onCheckedChange={v => setReviewData({...reviewData, isFurnished: v})} />
                </div>

                <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg border">
                  <div className="space-y-0.5">
                    <Label className="text-sm font-bold">{t('add_property_form.label_suitable_for_citizenship')}</Label>
                    <p className="text-[10px] text-muted-foreground">High-value investment ready</p>
                  </div>
                  <Switch checked={reviewData.suitableForCitizenship} onCheckedChange={v => setReviewData({...reviewData, suitableForCitizenship: v})} />
                </div>
              </CardContent>
            </Card>

            {/* FEATURES TAGS MANAGEMENT */}
            <Card className="shadow-lg border-primary/10">
              <CardHeader className="bg-primary/5 py-4">
                <CardTitle className="text-lg flex items-center gap-2"><BadgeCheck className="h-5 w-5 text-primary" /> {t('add_property_form.review_features_title')}</CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                {['interior', 'exterior', 'view'].map((type: any) => (
                  <div key={type} className="space-y-3">
                    <Label className="text-xs font-black text-primary uppercase tracking-widest">{type} Features</Label>
                    <div className="flex flex-wrap gap-2">
                      {reviewData.features[type].map((f: string, i: number) => (
                        <Badge key={i} variant="secondary" className="px-3 py-1 bg-background border gap-2">
                          {f}
                          <button onClick={() => removeFeature(type, i)} className="text-muted-foreground hover:text-destructive">
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                      {reviewData.features[type].length === 0 && <p className="text-xs text-muted-foreground italic">No features detected</p>}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            {/* MAP CARD */}
            <Card className="shadow-lg border-primary/10 overflow-hidden">
              <CardHeader className="bg-primary/5 py-4">
                <CardTitle className="text-lg flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" /> {t('add_property_form.label_map_location')}</CardTitle>
              </CardHeader>
              <CardContent className="p-0 h-64 relative group">
                {reviewData.location && mapboxToken ? (
                  <Map
                    mapboxAccessToken={mapboxToken}
                    initialViewState={{ longitude: reviewData.location.lng, latitude: reviewData.location.lat, zoom: 13 }}
                    mapStyle="mapbox://styles/mapbox/streets-v11"
                    style={{ width: '100%', height: '100%' }}
                    onClick={handleMapClick}
                  >
                    <Marker longitude={reviewData.location.lng} latitude={reviewData.location.lat} anchor="bottom" draggable onDragEnd={(e) => setReviewData({...reviewData, location: {...reviewData.location, lat: e.lngLat.lat, lng: e.lngLat.lng}})}>
                      <MapPin className="w-8 h-8 text-destructive fill-current" />
                    </Marker>
                  </Map>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full bg-muted/20 gap-2">
                    <AlertTriangle className="h-8 w-8 text-amber-500" />
                    <p className="text-xs font-bold">{t('add_property_form.info_geocoding_not_found_title')}</p>
                  </div>
                )}
                <div className="absolute bottom-2 inset-x-2 bg-black/60 text-white text-[10px] p-2 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                  {t('add_property_form.info_map_click')}
                </div>
              </CardContent>
              <CardFooter className="p-4 bg-muted/10 border-t">
                <div className="flex flex-col gap-1 w-full">
                  <Label className="text-[10px] font-bold text-muted-foreground uppercase">Extracted Address</Label>
                  <p className="text-xs font-medium truncate">{reviewData.location?.address || "N/A"}</p>
                </div>
              </CardFooter>
            </Card>

            {/* AI ANALYSIS SUMMARY */}
            <Card className="shadow-lg border-primary/10 bg-gradient-to-br from-primary/5 to-accent/5">
              <CardHeader className="py-4">
                <CardTitle className="text-lg flex items-center gap-2"><Sparkles className="h-5 w-5 text-primary" /> {t('property_detail.ai_analysis_title')}</CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground leading-relaxed italic">"{reviewData.summary[language] || reviewData.summary.en}"</p>
              </CardContent>
            </Card>

            {/* PUBLISH BUTTON */}
            <div className="pt-4 sticky bottom-24 space-y-4">
              <Button 
                size="lg" 
                className="w-full h-16 text-xl font-black shadow-xl shadow-primary/30 rounded-2xl" 
                onClick={handlePublish} 
                disabled={isPublishing}
              >
                {isPublishing ? <Loader2 className="animate-spin me-2 h-6 w-6" /> : <Globe className="me-2 h-6 w-6" />}
                {t('add_property_form.review_publish_button')}
              </Button>
              {isPublishing && uploadProgress !== null && (
                <div className="space-y-2">
                  <Progress value={uploadProgress} className="h-2" />
                  <p className="text-center text-[10px] font-bold text-primary animate-pulse">{t('add_property_form.review_uploading_hint')}</p>
                </div>
              )}
              <Button variant="ghost" className="w-full text-muted-foreground" onClick={() => setAnalysisResult(null)}>
                <Edit3 className="h-4 w-4 me-2" />
                {t('add_property_form.review_edit_description')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // INPUT MODE (UNCHANGED)
  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="text-center space-y-2">
        <h2 className="text-4xl font-black tracking-tight text-primary">{t('add_property_form.modern_title')}</h2>
        <p className="text-muted-foreground">{t('add_property_form.modern_subtitle')}</p>
      </div>

      <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-sm">
        <CardContent className="p-8 space-y-8">
          {/* PHOTO SECTION */}
          <div className="space-y-4">
            <Label className="text-lg font-bold flex items-center gap-2"><UploadCloud className="h-5 w-5 text-primary" /> {t('add_property_form.photos_label')}</Label>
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

          {/* DESCRIPTION & VOICE SECTION */}
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <Label className="text-lg font-bold">{t('add_property_form.story_label')}</Label>
              <div className="flex gap-2">
                {audioUrl && !isRecording && (
                  <Button type="button" variant="destructive" size="sm" onClick={deleteRecording} className="rounded-full h-9 w-9 p-0">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
                <Button 
                  type="button" 
                  variant={isRecording ? "destructive" : audioUrl ? "secondary" : "outline"} 
                  size="sm" 
                  onClick={isRecording ? stopRecording : startRecording}
                  className="rounded-full px-4"
                >
                  {isRecording ? <Square className="h-4 w-4 me-2 fill-current" /> : <Mic className="h-4 w-4 me-2" />}
                  {isRecording ? t('add_property_form.voice_input_stop') : audioUrl ? t('add_property_form.voice_input_recorded') : t('add_property_form.voice_input_start')}
                </Button>
              </div>
            </div>

            {/* AUDIO PREVIEW */}
            {audioUrl && !isRecording && (
              <div className="p-4 bg-primary/5 rounded-2xl flex items-center gap-4 border border-primary/10">
                <div className="bg-primary/10 p-3 rounded-full">
                  <Play className="h-5 w-5 text-primary fill-current" />
                </div>
                <div className="flex-1">
                  <p className="text-xs font-bold text-primary uppercase tracking-wider">{t('add_property_form.voice_ready')}</p>
                  <p className="text-[10px] text-muted-foreground">{t('add_property_form.voice_ready_desc')}</p>
                </div>
                <audio src={audioUrl} controls className="hidden" />
              </div>
            )}

            <div className="relative">
              <Textarea 
                placeholder={t('add_property_form.placeholder_description')}
                className="min-h-[200px] text-lg p-6 rounded-2xl bg-background border-none shadow-inner focus-visible:ring-2 focus-visible:ring-primary/20"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              {isRecording && (
                <div className="absolute inset-0 bg-primary/5 rounded-2xl flex items-center justify-center animate-pulse pointer-events-none">
                  <p className="font-bold text-primary flex items-center gap-2"><Sparkles className="h-5 w-5" /> {t('add_property_form.voice_listening')}</p>
                </div>
              )}
            </div>
          </div>
        </CardContent>

        <CardFooter className="p-8 pt-0">
          <Button 
            className="w-full h-16 text-xl font-black rounded-2xl shadow-lg shadow-primary/20" 
            size="lg" 
            onClick={handleStartAnalysis}
            disabled={isAnalyzing || (!description.trim() && !audioBlob) || newImages.length === 0}
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin me-3" />
                {t('add_property_form.ai_reading')}
              </>
            ) : (
              <>
                {t('add_property_form.analyze_button')} <ChevronRight className="ms-2 h-6 w-6" />
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
