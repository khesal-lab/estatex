'use client';

import { useUser, useAuth, useFirestore, useAnalytics } from '@/firebase/provider';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useDoc } from '@/firebase/firestore/use-doc';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { GoogleAuthProvider, signInWithPopup, signOut, RecaptchaVerifier, linkWithPhoneNumber, ConfirmationResult, unlink } from 'firebase/auth';
import { Loader2, LogIn, LogOut, Home, Pencil, History, Heart, LifeBuoy, Ticket, CalendarCheck, CheckCircle2, MessageSquare, Phone, Smartphone, Play, Trash2, X, Headphones, ShieldCheck, AlertCircle, BadgeCheck, Zap } from 'lucide-react';
import { collection, query, where, doc, deleteDoc, getDoc, setDoc, serverTimestamp, updateDoc, writeBatch, increment } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import PropertyCard from '@/components/property-card';
import { Property, VoucherCode } from '@/lib/property-data';
import { useMemo, useState, useRef, useEffect, ChangeEvent, FormEvent } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Language, useLanguage } from '@/context/language-context';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MyStoriesDialog from '@/components/my-stories-dialog';
import { deleteImageFromR2 } from '@/app/r2/actions';
import { logCustomEvent } from '@/firebase/analytics';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { cn } from '@/lib/utils';

type LocalizedContent = {
    [key in Language]?: string;
};

export type UserProfile = {
    uid: string;
    displayName: LocalizedContent;
    email: string;
    photoURL: string;
    phoneNumber?: string;
    whatsappNumber?: string;
    whatsappVerified?: boolean;
    bio?: LocalizedContent;
    createdAt: any;
    listingCredits?: number;
    billing?: {
        planId?: 'free' | 'starter' | 'pro';
        subscriptionStatus?: 'none' | 'trialing' | 'active' | 'past_due' | 'canceled' | 'expired';
        lemonSubscriptionId?: string;
        nextResetAt?: any;
        trialEndsAt?: any;
    };
};

const languages: { value: Language; label: string }[] = [
    { value: 'ar', label: 'العربية' },
    { value: 'de', label: 'Deutsch' },
    { value: 'en', label: 'English' },
    { value: 'fa', label: 'فارسی' },
    { value: 'ru', label: 'Русский' },
    { value: 'tr', label: 'Türkçe' },
    { value: 'uk', label: 'Українська' },
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toDateOrNull(value: any): Date | null {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (typeof value?.toDate === 'function') return value.toDate();
    if (typeof value?.seconds === 'number') return new Date(value.seconds * 1000);
    return null;
}

function RedeemVoucherCard({ user, onUpdate }: { user: UserProfile, onUpdate: () => void }) {
    const auth = useAuth();
    const analytics = useAnalytics();
    const { t } = useLanguage();
    const { toast } = useToast();
    const [code, setCode] = useState('');
    const [isRedeeming, setIsRedeeming] = useState(false);

    const handleRedeem = async () => {
        const normalizedCode = code.trim().toUpperCase();
        if (!normalizedCode) {
            toast({ variant: 'destructive', title: t('profile.voucher_empty_title') });
            return;
        }
        setIsRedeeming(true);

        try {
            const idToken = await auth.currentUser?.getIdToken();
            if (!idToken) throw new Error('Please sign in again to redeem your voucher.');
            const response = await fetch('/api/billing/redeem-voucher', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + idToken,
              },
              body: JSON.stringify({ code: normalizedCode }),
            });
            const data = await response.json();
            if (!response.ok) {
              if (response.status === 404) {
                logCustomEvent(analytics, 'error_voucher_redeem', {
                  reason: 'invalid_code',
                  code: normalizedCode,
                  user_id: user.uid
                });
                toast({ variant: 'destructive', title: t('profile.voucher_invalid_title') });
                return;
              }
              if (response.status === 409) {
                logCustomEvent(analytics, 'error_voucher_redeem', {
                  reason: 'already_used',
                  code: normalizedCode,
                  user_id: user.uid
                });
                toast({ variant: 'destructive', title: t('profile.voucher_used_title') });
                return;
              }
              throw new Error(data?.error || 'Voucher redeem failed');
            }

            const currentCredits = user.listingCredits || 0;
            const newTotalCredits = currentCredits + Number(data?.credits || 0);

            toast({ title: t('profile.voucher_success_title'), description: t('profile.voucher_success_desc').replace('{credits}', newTotalCredits.toString()) });
            onUpdate(); 
            setCode('');

        } catch (error: any) {
            logCustomEvent(analytics, 'error_voucher_redeem', {
              reason: 'system_error',
              message: error.message,
              code: normalizedCode,
              user_id: user.uid
            });
            toast({ variant: 'destructive', title: t('profile.voucher_error_title') });
            console.error("Voucher redemption failed:", error);
        } finally {
            setIsRedeeming(false);
        }
    }

    return (
        <Card className="border-none shadow-lg">
            <CardHeader className="pb-3">
                <CardTitle className="text-sm font-black flex items-center gap-2 uppercase tracking-tighter">
                    <Ticket className="h-5 w-5 text-primary"/>
                    {t('profile.voucher_card_title')}
                </CardTitle>
                <CardDescription className="text-xs">{t('profile.voucher_card_desc')}</CardDescription>
            </CardHeader>
            <CardContent>
                <div className='flex gap-2'>
                    <Input placeholder={t('profile.voucher_placeholder')} value={code} onChange={e => setCode(e.target.value)} className="h-10 bg-muted/30 border-none shadow-inner" />
                    <Button onClick={handleRedeem} disabled={isRedeeming} className="h-10 rounded-xl">
                        {isRedeeming ? <Loader2 className="h-4 w-4 animate-spin" /> : t('profile.voucher_redeem_button')}
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}

function LoginPrompt() {
    const auth = useAuth();
    const { toast } = useToast();
    const { t } = useLanguage();

    const handleSignIn = async () => {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({
            prompt: 'select_account'
        });

        try {
            const result = await signInWithPopup(auth, provider);
            const user = result.user;
            const idToken = await user.getIdToken();
            if (idToken) {
                await fetch('/api/billing/bootstrap-user', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + idToken,
                  },
                  body: JSON.stringify({
                    uid: user.uid,
                    displayName: { fa: user.displayName || '', en: '', ar: '', tr: '', ru: '', de: '', uk: '' },
                    email: user.email || '',
                    photoURL: user.photoURL || '',
                    bio: { fa: '', en: '', ar: '', tr: '', ru: '', de: '', uk: '' },
                    phoneNumber: user.phoneNumber || '',
                  }),
                });
            }
        } catch (error: any) {
             if (error.code === 'auth/popup-closed-by-user') return;
      
            if (error.code === 'auth/unauthorized-domain') {
                toast({
                    variant: "destructive",
                    title: t('profile.signin_error_title'),
                    description: t('profile.signin_error_unauthorized_domain'),
                    duration: 15000,
                });
                return;
            }
      
            if (String(error.code)?.includes('permission-denied')) {
                const uid = auth.currentUser?.uid || 'unknown_user';
                const permissionError = new FirestorePermissionError({
                    path: `users/${uid}`,
                    operation: 'create',
                    requestResourceData: { uid: uid, email: auth.currentUser?.email },
                });
                errorEmitter.emit('permission-error', permissionError);
            } else {
                 toast({
                    variant: "destructive",
                    title: t('profile.signin_error_title'),
                    description: t('profile.signin_error_generic').replace('{code}', error.code || 'N/A'),
                });
            }
        }
    };
    return (
        <div className="container mx-auto max-md py-8 px-4 flex flex-col items-center">
            <Card className="w-full text-center border-none shadow-2xl">
                <CardHeader className="pt-12">
                    <div className="bg-primary/10 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
                        <LogIn className="h-10 w-10 text-primary" />
                    </div>
                    <CardTitle className="text-2xl font-black">{t('profile.login_card_title')}</CardTitle>
                    <CardDescription>{t('profile.login_card_description')}</CardDescription>
                </CardHeader>
                <CardContent className="pb-12">
                    <Button onClick={handleSignIn} className="w-full max-w-xs h-14 rounded-2xl text-lg font-bold shadow-xl shadow-primary/20">
                        <LogIn className="ms-2 h-6 w-6" />
                        {t('profile.login_with_google')}
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}

function EditProfileDialog({ 
    userProfile, 
    onProfileUpdate, 
    trigger 
}: { 
    userProfile: UserProfile, 
    onProfileUpdate: () => void,
    trigger?: React.ReactNode
}) {
    const firestore = useFirestore();
    const auth = useAuth();
    const { t, language } = useLanguage();
    const { toast } = useToast();
    const [isOpen, setIsOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const [displayNames, setDisplayNames] = useState<LocalizedContent>(userProfile.displayName || {});
    const [bios, setBios] = useState<LocalizedContent>(userProfile.bio || {});
    const [phoneNumber, setPhoneNumber] = useState(userProfile.phoneNumber || '');
    const [whatsappNumber, setWhatsappNumber] = useState(userProfile.whatsappNumber || '');
    
    const [verificationStep, setVerificationStep] = useState<'idle' | 'otp' | 'verified'>(userProfile.whatsappVerified ? 'verified' : 'idle');
    const [otp, setOtp] = useState('');
    const [isVerifying, setIsVerifying] = useState(false);
    const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
    const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

    useEffect(() => {
        if(isOpen) {
            setDisplayNames(userProfile.displayName || {});
            setBios(userProfile.bio || {});
            setPhoneNumber(userProfile.phoneNumber || '');
            setWhatsappNumber(userProfile.whatsappNumber || '');
            setVerificationStep(userProfile.whatsappVerified ? 'verified' : 'idle');
            
            if (recaptchaVerifierRef.current) {
                try {
                    recaptchaVerifierRef.current.clear();
                } catch (e) {}
                recaptchaVerifierRef.current = null;
            }
        }
    }, [isOpen, userProfile]);

    const initRecaptcha = () => {
      if (!recaptchaVerifierRef.current && typeof window !== 'undefined') {
        try {
            const container = document.getElementById('recaptcha-container');
            if (!container) return;
            recaptchaVerifierRef.current = new RecaptchaVerifier(auth, 'recaptcha-container', {
              size: 'invisible',
              callback: () => {}
            });
        } catch (e) {
            console.error("Recaptcha initialization error", e);
        }
      }
    };

    const handleVerifyStart = async () => {
        if (!whatsappNumber.trim() || !auth.currentUser) return;
        
        if (!whatsappNumber.startsWith('+')) {
            toast({ 
                variant: 'destructive', 
                title: t('profile.whatsapp_otp_error'), 
                description: "Format mismatch (+xx...)" 
            });
            return;
        }

        setIsVerifying(true);
        try {
            const user = auth.currentUser;
            const phoneProvider = user.providerData.find(p => p.providerId === 'phone');
            
            if (phoneProvider) {
                if (user.phoneNumber === whatsappNumber) {
                    const userDocRef = doc(firestore, "users", userProfile.uid);
                    await updateDoc(userDocRef, { 
                        whatsappVerified: true, 
                        whatsappNumber: whatsappNumber,
                        phoneNumber: whatsappNumber 
                    });
                    setVerificationStep('verified');
                    toast({ title: t('profile.whatsapp_verified'), description: "" });
                    onProfileUpdate();
                    setIsVerifying(false);
                    return;
                }
                await unlink(user, 'phone');
            }

            initRecaptcha();
            if (!recaptchaVerifierRef.current) {
                throw new Error("Recaptcha Security Service failed to load.");
            }
            
            const result = await linkWithPhoneNumber(user, whatsappNumber, recaptchaVerifierRef.current!);
            setConfirmationResult(result);
            setVerificationStep('otp');
            toast({ 
                title: t('profile.whatsapp_verify_button'), 
                description: `${whatsappNumber}` 
            });
        } catch (error: any) {
            console.error("Verification Error:", error);
            toast({ variant: 'destructive', title: "Connection Error", description: error.message });
            
            if (recaptchaVerifierRef.current) {
                try { recaptchaVerifierRef.current.clear(); } catch (e) {}
                recaptchaVerifierRef.current = null;
            }
        } finally {
            setIsVerifying(false);
        }
    };

    const handleVerifyOtp = async () => {
        if (!confirmationResult || !otp.trim()) return;
        setIsVerifying(true);
        try {
            const cleanOtp = otp.trim().replace(/\s/g, '');
            await confirmationResult.confirm(cleanOtp);
            
            const userDocRef = doc(firestore, "users", userProfile.uid);
            await updateDoc(userDocRef, { 
                whatsappVerified: true, 
                whatsappNumber: whatsappNumber,
                phoneNumber: whatsappNumber 
            });
            
            setVerificationStep('verified');
            toast({ title: t('profile.whatsapp_otp_success'), description: "" });
            onProfileUpdate();
        } catch (error: any) {
            let errorMessage = t('profile.whatsapp_otp_error');
            toast({ variant: 'destructive', title: "Auth Error", description: errorMessage });
        } finally {
            setIsVerifying(false);
        }
    };

    const handleSave = async (e: FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        const userDocRef = doc(firestore, "users", userProfile.uid);
        try {
            const isNumberChanged = whatsappNumber !== userProfile.whatsappNumber;
            await updateDoc(userDocRef, {
                displayName: displayNames,
                bio: bios,
                phoneNumber,
                whatsappNumber,
                ...(isNumberChanged ? { whatsappVerified: false } : {})
            });
            toast({ title: t('profile.update_success_title'), description: t('profile.update_success_desc') });
            onProfileUpdate(); 
            setIsOpen(false);
        } catch (error: any) {
            toast({ variant: 'destructive', title: t('profile.update_error_title'), description: t('profile.update_error_desc') });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                {trigger || (
                    <Button variant="ghost" size="icon" className="absolute top-4 end-4 h-8 w-8 text-muted-foreground hover:bg-primary/10 hover:text-primary rounded-full transition-colors">
                        <Pencil className="h-4 w-4" />
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto rounded-[2rem]">
                <DialogHeader>
                    <DialogTitle className="text-xl font-black">{t('profile.edit_profile')}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSave}>
                     <div className="space-y-4 py-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="phoneNumber">{t('profile.phone_number')}</Label>
                                <Input id="phoneNumber" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="+xx..." className="rounded-xl bg-muted/30 border-none h-11" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="whatsappNumber">{t('profile.whatsapp_number')}</Label>
                                <div className="flex gap-2">
                                    <Input id="whatsappNumber" value={whatsappNumber} onChange={(e) => {
                                        setWhatsappNumber(e.target.value);
                                        if (e.target.value !== userProfile.whatsappNumber) setVerificationStep('idle');
                                    }} placeholder="+xx..." className="rounded-xl bg-muted/30 border-none h-11 flex-1" />
                                    {verificationStep === 'idle' && whatsappNumber && (
                                        <Button type="button" size="sm" onClick={handleVerifyStart} disabled={isVerifying} className="rounded-xl">
                                            {isVerifying ? <Loader2 className="h-4 w-4 animate-spin" /> : t('profile.whatsapp_verify_button')}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div id="recaptcha-container"></div>

                        {verificationStep === 'otp' && (
                            <div className="bg-primary/5 p-4 rounded-2xl border border-primary/20 space-y-3 animate-in fade-in slide-in-from-top-2 duration-500">
                                <Label className="text-xs font-bold text-primary uppercase tracking-widest">{t('profile.whatsapp_otp_placeholder')}</Label>
                                <div className="flex gap-2">
                                    <Input 
                                        value={otp} 
                                        onChange={e => setOtp(e.target.value)} 
                                        placeholder="000000" 
                                        maxLength={6} 
                                        className="text-center font-mono tracking-[0.5em] text-lg h-12 rounded-xl bg-background shadow-inner"
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleVerifyOtp();
                                            }
                                        }}
                                    />
                                    <Button type="button" onClick={handleVerifyOtp} disabled={isVerifying} className="h-12 px-6 rounded-xl">
                                        {isVerifying ? <Loader2 className="h-4 w-4 animate-spin" /> : t('profile.whatsapp_otp_verify_button')}
                                    </Button>
                                </div>
                                <p className="text-[10px] text-muted-foreground text-center italic">{t('profile.whatsapp_otp_hint')}</p>
                            </div>
                        )}

                        {verificationStep === 'verified' && (
                             <div className="flex items-center gap-2 text-green-700 bg-green-500/10 p-3 rounded-xl border border-green-500/20 text-sm font-bold">
                                <BadgeCheck className="h-5 w-5 text-green-600" />
                                {t('profile.whatsapp_verified')}
                             </div>
                        )}

                        <Separator className="my-4 opacity-50" />

                        <Tabs defaultValue={language} className="w-full">
                             <TabsList className="grid w-full grid-cols-7 bg-muted/50 rounded-xl p-1 h-auto">
                                {languages.map(lang => (
                                    <TabsTrigger key={lang.value} value={lang.value} className="text-[10px] sm:text-xs py-2 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm">{lang.value.toUpperCase()}</TabsTrigger>
                                ))}
                            </TabsList>
                            {languages.map(lang => (
                                <TabsContent key={lang.value} value={lang.value} className="mt-4 animate-in fade-in duration-300">
                                     <div className="space-y-4">
                                        <div className="space-y-2">
                                            <Label htmlFor={`displayName-${lang.value}`}>{t('profile.display_name')} ({lang.label})</Label>
                                            <Input
                                                id={`displayName-${lang.value}`}
                                                value={displayNames[lang.value] || ''}
                                                onChange={e => setDisplayNames(prev => ({...prev, [lang.value]: e.target.value}))}
                                                className="rounded-xl bg-muted/30 border-none h-11"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor={`bio-${lang.value}`}>{t('profile.bio')} ({lang.label})</Label>
                                            <Textarea
                                                id={`bio-${lang.value}`}
                                                value={bios[lang.value] || ''}
                                                onChange={e => setBios(prev => ({...prev, [lang.value]: e.target.value}))}
                                                rows={3}
                                                className="rounded-xl bg-muted/30 border-none"
                                            />
                                        </div>
                                    </div>
                                </TabsContent>
                            ))}
                        </Tabs>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="ghost" onClick={() => setIsOpen(false)} className="rounded-xl">{t('profile.cancel')}</Button>
                        <Button type="submit" disabled={isSaving || verificationStep === 'otp'} className="rounded-xl px-8 font-bold">
                            {isSaving && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                            {t('profile.save_changes')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function WhatsAppIntakeCard({ userProfile, onUpdate }: { userProfile: UserProfile, onUpdate: () => void }) {
    const { t } = useLanguage();
    const isVerified = userProfile.whatsappVerified;

    return (
        <Card className={cn(
            "border-none shadow-lg overflow-hidden transition-all duration-300",
            isVerified ? "bg-green-500/5 ring-1 ring-green-500/20" : "bg-primary/5 ring-1 ring-primary/20"
        )}>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <div className="space-y-1">
                    <CardTitle className="text-sm font-black flex items-center gap-2 uppercase tracking-tighter">
                        <MessageSquare className={cn("h-5 w-5", isVerified ? "text-green-600" : "text-primary")} />
                        {t('profile.whatsapp_card_title')}
                    </CardTitle>
                    <CardDescription className="text-[10px]">{t('profile.whatsapp_card_desc')}</CardDescription>
                </div>
                {isVerified && <Badge className="bg-green-600 text-white rounded-lg px-2 py-0.5 text-[10px]"><CheckCircle2 className="h-3 w-3 me-1" /> {t('profile.whatsapp_status_active')}</Badge>}
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-3 bg-white/50 rounded-2xl border border-white">
                    <div className="space-y-1">
                        <p className="text-[10px] font-black text-muted-foreground uppercase opacity-70">{t('profile.whatsapp_registered_number')}</p>
                        <p className="text-sm font-mono font-bold tracking-wider" dir="ltr">{userProfile.whatsappNumber || "---"}</p>
                    </div>
                    {!isVerified && (
                        <div className="bg-amber-100 p-2 rounded-full text-amber-600 animate-pulse">
                            <AlertCircle className="h-5 w-5" />
                        </div>
                    )}
                </div>

                {isVerified ? (
                    <div className="flex items-start gap-2 text-xs text-muted-foreground bg-white/40 p-3 rounded-2xl">
                        <ShieldCheck className="h-4 w-4 text-green-600 shrink-0 mt-0.5" />
                        <p>{t('profile.whatsapp_guide_text')}</p>
                    </div>
                ) : (
                    <EditProfileDialog 
                        userProfile={userProfile} 
                        onProfileUpdate={onUpdate} 
                        trigger={
                            <Button className="w-full h-11 rounded-xl font-bold bg-primary shadow-lg shadow-primary/20 gap-2">
                                <Smartphone className="h-4 w-4" />
                                {t('profile.whatsapp_activate_button')}
                            </Button>
                        }
                    />
                )}
            </CardContent>
        </Card>
    );
}

function UserProperties({ user, userProfile, properties, isLoading, onUpdate }: { user: any, userProfile: UserProfile, properties: Property[] | null, isLoading: boolean, onUpdate: () => void }) {
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const { t } = useLanguage();

    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [propertyToDelete, setPropertyToDelete] = useState<string | null>(null);

    const handleDeleteRequest = (id: string) => {
        setPropertyToDelete(id);
        setIsDeleteDialogOpen(true);
    };

    const handleDeleteConfirm = async () => {
        if (!propertyToDelete) return;
        const docRef = doc(firestore, 'properties', propertyToDelete);
        
        try {
            const docSnap = await getDoc(docRef);
            if (!docSnap.exists()) {
                 toast({ variant: 'destructive', title: t('profile.delete_error_title'), description: "Property not found." });
                 setIsDeleteDialogOpen(false);
                 setPropertyToDelete(null);
                 return;
            }

            const propertyData = docSnap.data() as Property;
            const imageUrls = propertyData.imageUrls || [];

            const deleteImagePromises = imageUrls.map(url => {
                try {
                    const fileName = new URL(url).pathname.substring(1);
                    return deleteImageFromR2({ fileName });
                } catch(e) {
                    return Promise.resolve({ success: true });
                }
            });

            await Promise.all([
                ...deleteImagePromises,
                deleteDoc(docRef)
            ]);

            toast({ title: t('profile.delete_success_title') });

        } catch (error) {
            errorEmitter.emit('permission-error', new FirestorePermissionError({ path: docRef.path, operation: 'delete' }));
        } finally {
            setIsDeleteDialogOpen(false);
            setPropertyToDelete(null);
        }
    };
    
    const handleRenew = async (propertyId: string) => {
        try {
          const idToken = await user.getIdToken();
          const idempotencyKey = crypto.randomUUID();
          const response = await fetch('/api/billing/renew', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + idToken,
            },
            body: JSON.stringify({ propertyId, idempotencyKey }),
          });
          if (!response.ok) {
            if (response.status === 402) {
              toast({ variant: 'destructive', title: t('profile.renew_no_credits_title'), description: t('profile.renew_no_credits_desc') });
              return;
            }
            throw new Error('Renew failed');
          }

          toast({ title: t('profile.renew_success_title'), description: t('add_property_form.success_pending_desc') });
          onUpdate(); 
        } catch (error) {
          toast({ variant: 'destructive', title: t('profile.renew_error_title') });
        }
    };


    if (isLoading) return <div className="text-center py-8"><Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" /></div>;
    if (!properties || properties.length === 0) {
        return (
            <Card className="text-center text-muted-foreground mt-8 col-span-1 md:col-span-3 border-none shadow-xl bg-muted/20">
                <CardContent className="p-12 flex flex-col items-center">
                    <div className="bg-card p-6 rounded-full shadow-inner mb-6">
                        <Home className="h-16 w-16 opacity-20" />
                    </div>
                    <p className="text-lg font-bold">{t('profile.no_properties')}</p>
                    <Button asChild variant="link" className="mt-4 text-primary font-bold text-lg"><a href="/add">{t('profile.add_first_property')}</a></Button>
                </CardContent>
            </Card>
        )
    }
    
    const now = new Date();
    const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;
    const activeProperties: Property[] = [];
    const expiredProperties: Property[] = [];

    properties.forEach(p => {
        const safeDate = p.createdAt && typeof p.createdAt.toDate === 'function' 
          ? p.createdAt.toDate() 
          : (p.createdAt as any)?.seconds 
            ? new Date((p.createdAt as any).seconds * 1000) 
            : null;

        if (!safeDate) {
            activeProperties.push(p);
            return;
        }
        const isExpired = now.getTime() > (safeDate.getTime() + thirtyDaysInMs);
        if (isExpired) {
            expiredProperties.push(p);
        } else {
            activeProperties.push(p);
        }
    });

    return (
        <>
            <div className="col-span-1 md:col-span-3 mt-8 md:mt-0">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-black tracking-tight">{t('profile.my_properties')}</h2>
                    <Badge variant="outline" className="rounded-lg">{activeProperties.length} items</Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {activeProperties.map(p => (
                        <PropertyCard key={p.id} property={p} onEdit={() => router.push(`/edit/${p.id}`)} onDelete={() => handleDeleteRequest(p.id)} showStatus={true} />
                    ))}
                </div>

                {expiredProperties.length > 0 && (
                    <>
                        <h3 className="text-xl font-bold mt-12 mb-4 text-center md:text-start text-destructive flex items-center gap-2">
                            <AlertCircle className="h-5 w-5" />
                            {t('profile.expired_properties_title')}
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 opacity-80">
                            {expiredProperties.map(p => (
                                <PropertyCard key={p.id} property={p} onRenew={handleRenew} isExpired={true} showStatus={true} />
                            ))}
                        </div>
                    </>
                )}

            </div>
            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className="rounded-[2rem]">
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t('profile.delete_dialog_title')}</AlertDialogTitle>
                        <AlertDialogDescription>{t('profile.delete_dialog_description')}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel className="rounded-xl">{t('profile.delete_dialog_cancel')}</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive hover:bg-destructive/90 rounded-xl">{t('profile.delete_dialog_confirm')}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

export default function ProfilePage() {
    const { user, isUserLoading: isUserAuthLoading } = useUser();
    const auth = useAuth();
    const firestore = useFirestore();
    const { language, t } = useLanguage();
    const { toast } = useToast();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [isStoriesDialogOpen, setIsStoriesDialogOpen] = useState(false);
    const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
    const [isCancelingSubscription, setIsCancelingSubscription] = useState(false);

    const userDocRef = useMemo(() => user ? doc(firestore, 'users', user.uid) : null, [user, firestore]);
    const { data: userProfile, isLoading: isProfileLoading, refetch: refetchProfile } = useDoc<UserProfile>(userDocRef);

    const propertiesRef = useMemo(() => user ? query(collection(firestore, 'properties'), where('userId', '==', user.uid)) : null, [firestore, user]);
    const { data: properties, isLoading: isLoadingProperties, refetch: refetchProperties } = useCollection<Property>(propertiesRef);

    const isLoading = isUserAuthLoading || isProfileLoading;

    const handleFullRefetch = () => {
        refetchProfile();
        refetchProperties();
    }

    const handleSignOut = async () => {
        try { await signOut(auth); }
        catch (error) { toast({ variant: "destructive", title: t('profile.signout_error_title'), description: t('profile.signout_error_description') }); }
    };

    const handleCancelSubscription = async () => {
        if (!user) return;
        setIsCancelingSubscription(true);
        try {
            const idToken = await user.getIdToken();
            const response = await fetch('/api/billing/cancel-subscription', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + idToken,
                },
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data?.error || 'SUBSCRIPTION_CANCEL_FAILED');
            }
            toast({ title: t('profile.subscription_cancel_success_title'), description: t('profile.subscription_cancel_success_desc') });
            setIsCancelDialogOpen(false);
            refetchProfile();
        } catch (error) {
            toast({ variant: 'destructive', title: t('profile.subscription_cancel_error_title') });
        } finally {
            setIsCancelingSubscription(false);
        }
    };
    
    const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
        if (!user || !auth.currentUser) return;
        const file = event.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) { toast({ variant: 'destructive', title: t('profile.avatar_error_title'), description: t('profile.avatar_error_type') }); return; }
        if (file.size > 2 * 1024 * 1024) { toast({ variant: 'destructive', title: t('profile.avatar_error_title'), description: t('profile.avatar_error_size') }); return; }

        setIsUploading(true);
        try {
            const storage = getStorage();
            const storagePath = `users/${user.uid}/avatar`;
            const storageRef = ref(storage, storagePath);
            const snapshot = await uploadBytes(storageRef, file);
            const downloadURL = await getDownloadURL(snapshot.ref);
            await updateDoc(doc(firestore, 'users', user.uid), { photoURL: downloadURL });
            toast({ title: t('profile.avatar_success_title') });
            refetchProfile();
        } catch (error: any) {
            toast({ variant: 'destructive', title: t('profile.avatar_error_title'), description: t('profile.avatar_error_generic')});
        } finally {
            setIsUploading(false);
        }
    };
    
    if (isLoading) {
        return <div className="flex justify-center items-center h-screen"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>;
    }

    if (!user) {
        return <LoginPrompt />;
    }

    const actionItems = [
        { title: t('profile.my_stories'), icon: History, action: () => setIsStoriesDialogOpen(true) },
        { title: t('profile.my_visits'), icon: CalendarCheck, href: '/profile/visits' },
        { title: t('profile.favorites'), icon: Heart, action: () => {} },
        { title: t('profile.contact_support'), icon: Ticket, href: '/profile/support' },
    ];

    const currentDisplayName = userProfile?.displayName?.[language] || userProfile?.displayName?.fa || user.displayName;
    const currentBio = userProfile?.bio?.[language] || userProfile?.bio?.fa;
    const billing = userProfile?.billing;
    const periodEndDate = toDateOrNull(billing?.nextResetAt) || toDateOrNull(billing?.trialEndsAt);
    const daysRemaining = periodEndDate
        ? Math.max(0, Math.ceil((periodEndDate.getTime() - Date.now()) / MS_PER_DAY))
        : null;
    const isSubscriptionCancelable = Boolean(
        billing?.lemonSubscriptionId &&
        billing?.subscriptionStatus === 'active' &&
        billing?.planId &&
        billing?.planId !== 'free'
    );

    return (
        <>
        <div className="container mx-auto max-w-5xl py-8 px-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
                <div className="md:col-span-1 space-y-6 lg:sticky lg:top-24">
                    {userProfile && (
                        <Card className="text-center relative border-none shadow-xl bg-gradient-to-b from-card to-muted/10 overflow-hidden rounded-[2rem]">
                            <CardHeader className="pt-10">
                                <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
                                <div className="relative mx-auto mb-6 group w-32 h-32">
                                    <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isUploading} className="rounded-full focus:outline-none focus:ring-4 focus:ring-primary/10 w-full h-full relative p-1 bg-white shadow-lg">
                                        <Avatar className="w-full h-full text-4xl border-none">
                                            <AvatarImage src={userProfile.photoURL || undefined} alt={currentDisplayName || 'User'} />
                                            <AvatarFallback className="bg-primary/5 text-primary">{currentDisplayName?.[0]}</AvatarFallback>
                                        </Avatar>
                                        <div className="absolute inset-1 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                            {isUploading ? <Loader2 className="h-10 w-10 animate-spin text-white" /> : <Pencil className="h-10 w-10 text-white" />}
                                        </div>
                                    </button>
                                </div>
                                <CardTitle className="flex items-center justify-center gap-2 text-2xl font-black">
                                    {currentDisplayName}
                                    {userProfile.whatsappVerified && (
                                        <div title={t('profile.whatsapp_verified')} className="bg-green-100 p-0.5 rounded-full ring-4 ring-green-50">
                                            <BadgeCheck className="h-5 w-5 text-green-600" />
                                        </div>
                                    )}
                                </CardTitle>
                                <CardDescription className="font-medium opacity-70">{userProfile.email}</CardDescription>
                                
                                <div className="flex items-center justify-center gap-4 mt-6">
                                    <div className="text-center px-4 border-e last:border-none">
                                        <div className="flex flex-col items-center">
                                          <p className="text-xl font-black text-primary">{userProfile.listingCredits ?? 0}</p>
                                          <p className="text-[10px] font-bold text-muted-foreground uppercase">{t('profile.credits_count_label')}</p>
                                          <Button variant="link" size="sm" className="h-6 p-0 text-[10px] font-black text-primary underline" asChild>
                                            <Link href="/pricing" className="flex items-center gap-1">
                                              <Zap className="h-2 w-2 fill-current" />
                                              {t('profile.upgrade_credits')}
                                            </Link>
                                          </Button>
                                        </div>
                                    </div>
                                    <div className="text-center px-4 border-e last:border-none">
                                        <p className="text-xl font-black text-primary">{daysRemaining ?? 0}</p>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase">{t('profile.subscription_days_remaining')}</p>
                                    </div>
                                    <div className="text-center px-4 border-e last:border-none">
                                        <p className="text-xl font-black text-primary">{properties?.length || 0}</p>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase">{t('profile.my_properties')}</p>
                                    </div>
                                </div>

                                {isSubscriptionCancelable && (
                                    <Button
                                        variant="outline"
                                        className="mt-4 rounded-xl border-destructive/30 text-destructive hover:bg-destructive hover:text-white"
                                        onClick={() => setIsCancelDialogOpen(true)}
                                    >
                                        {t('profile.subscription_cancel_button')}
                                    </Button>
                                )}

                                {currentBio && <p className="text-sm text-muted-foreground pt-6 italic leading-relaxed">"{currentBio}"</p>}
                                <EditProfileDialog userProfile={userProfile} onProfileUpdate={refetchProfile} />
                            </CardHeader>
                            <CardFooter className="pb-8">
                                <Button onClick={handleSignOut} variant="outline" className="w-full rounded-xl border-none bg-muted/40 hover:bg-destructive hover:text-white transition-all font-bold">
                                    <LogOut className="ms-2 h-4 w-4" />
                                    {t('profile.logout')}
                                </Button>
                            </CardFooter>
                        </Card>
                    )}

                    {userProfile && <WhatsAppIntakeCard userProfile={userProfile} onUpdate={refetchProfile} />}

                    {userProfile && <RedeemVoucherCard user={userProfile} onUpdate={refetchProfile} />}

                    <Card className="border-none shadow-lg rounded-[2rem] overflow-hidden">
                        <CardContent className="p-2 space-y-1">
                            {actionItems.map((item) => {
                                const content = (
                                    <div className="flex items-center gap-4 w-full p-2">
                                        <div className="bg-muted/50 p-2 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
                                            <item.icon className="h-5 w-5" />
                                        </div>
                                        <span className="font-bold text-sm group-hover:text-primary transition-colors">{item.title}</span>
                                    </div>
                                );
                                if (item.href) {
                                    return (
                                        <Button key={item.href} variant="ghost" className="w-full justify-start h-auto rounded-xl hover:bg-muted/30 group" asChild>
                                            <Link href={item.href}>{content}</Link>
                                        </Button>
                                    );
                                }
                                return (
                                    <Button key={item.title} variant="ghost" className="w-full justify-start h-auto rounded-xl hover:bg-muted/30 group" onClick={item.action}>
                                        {content}
                                    </Button>
                                );
                            })}
                        </CardContent>
                    </Card>
                </div>

                <div className="md:col-span-2">
                     {userProfile && <UserProperties user={user} userProfile={userProfile} properties={properties} isLoading={isLoadingProperties} onUpdate={handleFullRefetch} />}
                </div>
            </div>
        </div>
        <AlertDialog open={isCancelDialogOpen} onOpenChange={setIsCancelDialogOpen}>
            <AlertDialogContent className="rounded-[2rem]">
                <AlertDialogHeader>
                    <AlertDialogTitle>{t('profile.subscription_cancel_dialog_title')}</AlertDialogTitle>
                    <AlertDialogDescription>{t('profile.subscription_cancel_dialog_desc')}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="gap-2">
                    <AlertDialogCancel className="rounded-xl">{t('profile.cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={handleCancelSubscription}
                        disabled={isCancelingSubscription}
                        className="rounded-xl bg-destructive hover:bg-destructive/90"
                    >
                        {isCancelingSubscription ? <Loader2 className="h-4 w-4 animate-spin" /> : t('profile.subscription_cancel_confirm')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
        < MyStoriesDialog open={isStoriesDialogOpen} onOpenChange={setIsStoriesDialogOpen} />
        </>
    );
}
