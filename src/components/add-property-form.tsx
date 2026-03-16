'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Mic, Square, Trash2, UploadCloud, MapPin, Sparkles, CheckCircle2, ChevronRight, AlertCircle, Edit3, Globe, Coins, BadgeCheck, Play, Info, AlertTriangle, Ruler } from 'lucide-react';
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
  
  // Final Review State (Editable)
  const [editedPrice, setEditedPrice] = useState<string>('');
  const [editedSize, setEditedSize] = useState<string>('');
  const [editedBedrooms, setEditedBedrooms] = useState<string>('');
  const [editedBathrooms, setEditedBathrooms] = useState<string>('');
  const [editedYearBuilt, setEditedYearBuilt] = useState<string>('');
  
  const [isPublishing, setIsPublishing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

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
      // Initialize editable states
      setEditedPrice(result.specs.price?.toString() || '');
      setEditedSize(result.specs.size?.toString() || '');
      setEditedBedrooms(result.specs.bedrooms?.toString() || '');
      setEditedBathrooms(result.specs.bathrooms?.toString() || '');
      setEditedYearBuilt(result.specs.yearBuilt?.toString() || '');
      
      toast({ title: t('add_property_form.success_geocoding_title') });
    } catch (error: any) {
      console.error(error);
      toast({ variant: "destructive", title: t('add_property_form.error_submission_title'), description: error.message });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handlePublish = async () => {
    if (!analysisResult || !user) return;
    setIsPublishing(true);
    try {
      const uploadPromises = newImages.map(img => uploadFile(img.file));
      const imageUrls = await Promise.all(uploadPromises);

      const embedText = `${analysisResult.title.fa} - ${analysisResult.specs.propertyType} - ${editedBedrooms}+${editedBathrooms} - ${analysisResult.location?.address || ''}`;
      const embedding = await generateEmbedding(embedText);

      const propertyData = {
        userId: user.uid,
        createdAt: serverTimestamp(),
        status: analysisResult.moderation.isApproved ? 'published' : 'pending',
        imageUrls,
        title: analysisResult.title,
        description: analysisResult.description,
        aiSummary: analysisResult.summary,
        embedding: embedding.join(','),
        transactionType: analysisResult.specs.transactionType,
        propertyType: analysisResult.specs.propertyType,
        price: Number(editedPrice) || 0,
        rentPrice: analysisResult.specs.transactionType === 'rent' ? Number(editedPrice) : 0,
        deposit: analysisResult.specs.deposit || 0,
        currency: analysisResult.specs.currency,
        size: Number(editedSize) || 0,
        netSize: analysisResult.specs.netSize || null,
        bedrooms: Number(editedBedrooms) || 0,
        bathrooms: Number(editedBathrooms) || 0,
        yearBuilt: Number(editedYearBuilt) || null,
        roomLayout: analysisResult.specs.roomLayout || null,
        floorLevel: analysisResult.specs.floorLevel || null,
        totalFloors: analysisResult.specs.totalFloors || null,
        isFurnished: analysisResult.specs.isFurnished,
        heatingSystem: analysisResult.specs.heatingSystem || null,
        monthlyFee: analysisResult.specs.monthlyFee || null,
        occupancyStatus: analysisResult.specs.occupancyStatus || null,
        deedStatus: analysisResult.specs.deedStatus || null,
        suitableForCitizenship: analysisResult.specs.suitableForCitizenship || false,
        siteInside: analysisResult.specs.siteInside || false,
        location: analysisResult.location ? { lat: analysisResult.location.lat, lng: analysisResult.location.lng } : null,
        region: analysisResult.location?.region || 'other',
        aiAnalysis: analysisResult.analysis,
        interiorFeatures: analysisResult.features.interior,
        exteriorFeatures: analysisResult.features.exterior,
        viewFeatures: analysisResult.features.view,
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
  if (analysisResult) {
    const specs = analysisResult.specs;
    const currentTitle = analysisResult.title[language] || analysisResult.title.en;
    const currentAddress = analysisResult.location?.address || t('add_property_form.info_geocoding_not_found_title');
    const isMissingCritical = analysisResult.missingFields.length > 0;

    return (
      <div className="space-y-6 max-w-3xl mx-auto pb-24">
        {/* MISSING INFO ALERT */}
        {isMissingCritical && (
          <Alert variant="destructive" className="bg-destructive/5 border-destructive/20 animate-bounce">
            <AlertTriangle className="h-5 w-5" />
            <AlertTitle className="font-bold">{t('add_property_form.missing_info_alert_title') || "Incomplete Information Detected"}</AlertTitle>
            <AlertDescription className="text-xs">
              {t('add_property_form.missing_info_alert_desc') || "Some technical details were not found in your media. Please fill them manually below."}
            </AlertDescription>
          </Alert>
        )}

        <Card className="border-primary/20 shadow-xl overflow-hidden">
          <CardHeader className="bg-primary/5 border-b">
            <div className="flex justify-between items-center">
              <Badge variant="outline" className="bg-background">{t(`transaction_types.${specs.transactionType}`).toUpperCase()}</Badge>
              <Button variant="ghost" size="sm" onClick={() => setAnalysisResult(null)}>
                <Edit3 className="h-4 w-4 me-2" />
                {t('add_property_form.review_edit_description')}
              </Button>
            </div>
            <CardTitle className="text-2xl mt-4">{currentTitle}</CardTitle>
            <p className="text-muted-foreground text-sm flex items-center gap-1"><MapPin className="h-3 w-3" />{currentAddress}</p>
          </CardHeader>
          
          <CardContent className="p-6 space-y-8">
            {/* DYNAMIC EDITABLE FIELDS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t('add_property_form.review_confirmed_price').replace('{currency}', t(`currencies.${specs.currency}`).toUpperCase())}</Label>
                    <div className={cn("relative", !editedPrice && "ring-2 ring-destructive ring-offset-2 rounded-md")}>
                        <Input type="number" value={editedPrice} onChange={e => setEditedPrice(e.target.value)} className="text-xl font-bold h-12" />
                        <Coins className="absolute end-3 top-3 h-6 w-6 text-primary/20" />
                    </div>
                </div>
                <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t('add_property_form.spec_labels.size')} (m²)</Label>
                    <div className={cn("relative", !editedSize && "ring-2 ring-destructive ring-offset-2 rounded-md")}>
                        <Input type="number" value={editedSize} onChange={e => setEditedSize(e.target.value)} className="text-xl font-bold h-12" />
                        <Ruler className="absolute end-3 top-3 h-6 w-6 text-primary/20" />
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                    <Label className="text-[10px] font-bold uppercase text-muted-foreground">{t('add_property_form.spec_labels.layout')}</Label>
                    <Input type="number" value={editedBedrooms} onChange={e => setEditedBedrooms(e.target.value)} className={cn("font-bold", !editedBedrooms && "border-destructive")} placeholder="Beds" />
                </div>
                <div className="space-y-2">
                    <Label className="text-[10px] font-bold uppercase text-muted-foreground">{t('add_property_form.spec_labels.bathrooms') || "Baths"}</Label>
                    <Input type="number" value={editedBathrooms} onChange={e => setEditedBathrooms(e.target.value)} className={cn("font-bold", !editedBathrooms && "border-destructive")} placeholder="Baths" />
                </div>
                <div className="space-y-2">
                    <Label className="text-[10px] font-bold uppercase text-muted-foreground">{t('add_property_form.spec_labels.age')}</Label>
                    <Input type="number" value={editedYearBuilt} onChange={e => setEditedYearBuilt(e.target.value)} className={cn("font-bold", !editedYearBuilt && "border-destructive")} placeholder="Year" />
                </div>
            </div>

            <Separator />

            {/* FEATURES */}
            <div className="space-y-4">
              <h4 className="font-bold flex items-center gap-2"><BadgeCheck className="h-5 w-5 text-green-600" /> {t('add_property_form.review_features_title')}</h4>
              <div className="flex flex-wrap gap-2">
                {[...analysisResult.features.interior, ...analysisResult.features.exterior, ...analysisResult.features.view].map((f, i) => (
                  <Badge key={i} variant="secondary" className="px-3 py-1 font-medium">{f}</Badge>
                ))}
              </div>
            </div>

            {/* MAP PREVIEW */}
            {analysisResult.location && mapboxToken && (
              <div className="h-48 rounded-xl overflow-hidden border group relative">
                <Map
                  mapboxAccessToken={mapboxToken}
                  initialViewState={{ longitude: analysisResult.location.lng, latitude: analysisResult.location.lat, zoom: 13 }}
                  mapStyle="mapbox://styles/mapbox/streets-v11"
                  style={{ width: '100%', height: '100%' }}
                  interactive={false}
                >
                  <Marker longitude={analysisResult.location.lng} latitude={analysisResult.location.lat} anchor="bottom" >
                    <MapPin className="w-8 h-8 text-red-500 fill-current" />
                  </Marker>
                </Map>
                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <p className="text-white text-xs font-bold bg-black/40 px-3 py-1 rounded-full">{t('add_property_form.label_map_location')}</p>
                </div>
              </div>
            )}
          </CardContent>

          <CardFooter className="p-6 bg-muted/20 border-t flex flex-col gap-4">
            <div className="flex items-center gap-2 text-xs text-amber-600 bg-amber-50 p-3 rounded-lg w-full border border-amber-100">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{t('add_property_form.review_ai_warning')}</span>
            </div>
            <Button 
                size="lg" 
                className="w-full h-14 text-lg font-bold shadow-lg shadow-primary/20" 
                onClick={handlePublish} 
                disabled={isPublishing || !editedPrice || !editedSize || !editedBedrooms}
            >
              {isPublishing ? <Loader2 className="animate-spin me-2" /> : <Globe className="me-2" />}
              {t('add_property_form.review_publish_button')}
            </Button>
            {isPublishing && uploadProgress !== null && (
              <div className="w-full space-y-1">
                <Progress value={uploadProgress} className="h-1" />
                <p className="text-[10px] text-center text-muted-foreground">{t('add_property_form.review_uploading_hint')}</p>
              </div>
            )}
          </CardFooter>
        </Card>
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
