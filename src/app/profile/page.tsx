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
import { Loader2, LogIn, LogOut, Home, Pencil, History, Heart, LifeBuoy, Ticket, CalendarCheck, CheckCircle2, MessageSquare, Phone, Smartphone, Play, Trash2, X, Headphones } from 'lucide-react';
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

function RedeemVoucherCard({ user, onUpdate }: { user: UserProfile, onUpdate: () => void }) {
    const firestore = useFirestore();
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

        const voucherRef = doc(firestore, 'voucherCodes', normalizedCode);
        const userRef = doc(firestore, 'users', user.uid);

        try {
            const voucherSnap = await getDoc(voucherRef);

            if (!voucherSnap.exists()) {
                logCustomEvent(analytics, 'error_voucher_redeem', {
                  reason: 'invalid_code',
                  code: normalizedCode,
                  user_id: user.uid
                });
                toast({ variant: 'destructive', title: t('profile.voucher_invalid_title') });
                setIsRedeeming(false);
                return;
            }

            const voucherData = voucherSnap.data() as VoucherCode;

            if (voucherData.isUsed) {
                logCustomEvent(analytics, 'error_voucher_redeem', {
                  reason: 'already_used',
                  code: normalizedCode,
                  user_id: user.uid
                });
                toast({ variant: 'destructive', title: t('profile.voucher_used_title') });
                setIsRedeeming(false);
                return;
            }

            const batch = writeBatch(firestore);

            batch.update(voucherRef, {
                isUsed: true,
                usedBy: user.uid,
            });

            batch.update(userRef, {
                listingCredits: increment(voucherData.credits)
            });
            
            await batch.commit();

            const currentCredits = user.listingCredits || 0;
            const newTotalCredits = currentCredits + voucherData.credits;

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
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Ticket className="h-5 w-5"/>
                    {t('profile.voucher_card_title')}
                </CardTitle>
                <CardDescription>{t('profile.voucher_card_desc')}</CardDescription>
            </CardHeader>
            <CardContent>
                <div className='flex gap-2'>
                    <Input placeholder={t('profile.voucher_placeholder')} value={code} onChange={e => setCode(e.target.value)} />
                    <Button onClick={handleRedeem} disabled={isRedeeming}>
                        {isRedeeming && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                        {t('profile.voucher_redeem_button')}
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}

function LoginPrompt() {
    const auth = useAuth();
    const firestore = useFirestore();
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
            const userDocRef = doc(firestore, "users", user.uid);
            const docSnap = await getDoc(userDocRef);

            if (!docSnap.exists()) {
                const userData: UserProfile = {
                    uid: user.uid,
                    displayName: { fa: user.displayName || '', en: '', ar: '', tr: '', ru: '', de: '', uk: '' },
                    email: user.email!,
                    photoURL: user.photoURL!,
                    createdAt: serverTimestamp(),
                    bio: { fa: '', en: '', ar: '', tr: '', ru: '', de: '', uk: '' },
                    listingCredits: 3, 
                };
                await setDoc(userDocRef, userData);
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
                const userDocRef = doc(firestore, 'users', uid);
                const permissionError = new FirestorePermissionError({
                    path: userDocRef.path,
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
            <Card className="w-full text-center">
                <CardHeader>
                    <LogIn className="mx-auto h-12 w-12 text-primary/80" />
                    <CardTitle>{t('profile.login_card_title')}</CardTitle>
                    <CardDescription>{t('profile.login_card_description')}</CardDescription>
                </CardHeader>
                <CardContent>
                    <Button onClick={handleSignIn} className="w-full">
                        <LogIn className="ms-2 h-5 w-5" />
                        {t('profile.login_with_google')}
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}

function EditProfileDialog({ userProfile, onProfileUpdate }: { userProfile: UserProfile, onProfileUpdate: () => void }) {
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
                title: "قالب شماره نامعتبر", 
                description: "لطفاً شماره تماس را با کد کشور (مثلاً +98) وارد نمایید." 
            });
            return;
        }

        setIsVerifying(true);
        try {
            const user = auth.currentUser;
            
            // Check if account already has a phone provider linked
            const phoneProvider = user.providerData.find(p => p.providerId === 'phone');
            
            if (phoneProvider) {
                // If the number is exactly the same, we skip verification
                if (user.phoneNumber === whatsappNumber) {
                    const userDocRef = doc(firestore, "users", userProfile.uid);
                    await updateDoc(userDocRef, { 
                        whatsappVerified: true, 
                        whatsappNumber: whatsappNumber,
                        phoneNumber: whatsappNumber 
                    });
                    setVerificationStep('verified');
                    toast({ title: "تایید خودکار", description: "شماره شما پیش از این تایید شده است." });
                    onProfileUpdate();
                    setIsVerifying(false);
                    return;
                }
                
                // CRITICAL: Unlink existing phone number to allow verification of a new one
                await unlink(user, 'phone');
            }

            initRecaptcha();
            if (!recaptchaVerifierRef.current) {
                throw new Error("سرویس امنیتی گوگل (Recaptcha) بارگذاری نشد.");
            }
            
            const result = await linkWithPhoneNumber(user, whatsappNumber, recaptchaVerifierRef.current!);
            setConfirmationResult(result);
            setVerificationStep('otp');
            toast({ 
                title: "ارسال کد تایید", 
                description: `یک کد تایید ۶ رقمی به شماره ${whatsappNumber} پیامک گردید.` 
            });
        } catch (error: any) {
            console.error("Verification Error:", error);
            let message = "خطایی در فرآیند ارسال پیامک رخ داد. لطفاً لحظاتی دیگر تلاش کنید.";
            
            if (error.code === 'auth/operation-not-allowed') {
                message = "سرویس تایید تلفنی فعال نیست. لطفاً با پشتیبانی تماس بگیرید.";
            } else if (error.code === 'auth/invalid-phone-number') {
                message = "شماره تلفن وارد شده معتبر نمی‌باشد.";
            } else if (error.code === 'auth/quota-exceeded') {
                message = "سهمیه ارسال پیامک روزانه به پایان رسیده است.";
            } else if (error.code === 'auth/too-many-requests') {
                message = "تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً کمی صبر کنید.";
            }
            
            toast({ variant: 'destructive', title: "خطا در برقراری ارتباط", description: message });
            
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
            // Clean the input to avoid accidental spaces
            const cleanOtp = otp.trim().replace(/\s/g, '');
            
            // This is where the auth/invalid-verification-code error usually happens
            await confirmationResult.confirm(cleanOtp);
            
            // If confirmation is successful, proceed with database update
            const userDocRef = doc(firestore, "users", userProfile.uid);
            await updateDoc(userDocRef, { 
                whatsappVerified: true, 
                whatsappNumber: whatsappNumber,
                phoneNumber: whatsappNumber 
            });
            
            setVerificationStep('verified');
            toast({ title: "شماره تایید شد", description: "شماره واتس‌اپ شما با موفقیت وریفای گردید." });
            onProfileUpdate();
        } catch (error: any) {
            // GRACEFULLY handle the error to prevent NextJS crash screen
            console.warn("OTP Verification Error:", error.code, error.message);
            
            let errorMessage = "خطایی در هنگام تایید کد رخ داد. مجدداً تلاش کنید.";
            
            if (error.code === 'auth/invalid-verification-code') {
                errorMessage = "کد وارد شده صحیح نمی‌باشد. لطفاً مجدداً بررسی کنید.";
            } else if (error.code === 'auth/code-expired') {
                errorMessage = "کد تایید منقضی شده است. لطفاً مجدداً درخواست کد دهید.";
            }
            
            toast({ 
                variant: 'destructive', 
                title: "خطای تایید هویت", 
                description: errorMessage 
            });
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
                <Button variant="ghost" size="icon" className="absolute top-4 end-4 h-8 w-8 text-muted-foreground">
                    <Pencil className="h-4 w-4" />
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{t('profile.edit_profile')}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSave}>
                     <div className="space-y-4 py-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="phoneNumber">{t('profile.phone_number')}</Label>
                                <Input id="phoneNumber" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="+98..." />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="whatsappNumber">{t('profile.whatsapp_number')}</Label>
                                <div className="flex gap-2">
                                    <Input id="whatsappNumber" value={whatsappNumber} onChange={(e) => {
                                        setWhatsappNumber(e.target.value);
                                        if (e.target.value !== userProfile.whatsappNumber) setVerificationStep('idle');
                                    }} placeholder="+90..." />
                                    {verificationStep === 'idle' && whatsappNumber && (
                                        <Button type="button" size="sm" onClick={handleVerifyStart} disabled={isVerifying}>
                                            {isVerifying ? <Loader2 className="h-4 w-4 animate-spin" /> : t('profile.whatsapp_verify_button')}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div id="recaptcha-container"></div>

                        {verificationStep === 'otp' && (
                            <div className="bg-primary/5 p-4 rounded-xl border border-primary/20 space-y-3 animate-in fade-in slide-in-from-top-2">
                                <Label className="text-xs font-bold text-primary uppercase">{t('profile.whatsapp_otp_placeholder')}</Label>
                                <div className="flex gap-2">
                                    <Input 
                                        value={otp} 
                                        onChange={e => setOtp(e.target.value)} 
                                        placeholder="000000" 
                                        maxLength={6} 
                                        className="text-center font-mono tracking-[0.5em] text-lg"
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleVerifyOtp();
                                            }
                                        }}
                                    />
                                    <Button type="button" onClick={handleVerifyOtp} disabled={isVerifying}>
                                        {isVerifying ? <Loader2 className="h-4 w-4 animate-spin" /> : "تأیید"}
                                    </Button>
                                </div>
                                <p className="text-[10px] text-muted-foreground text-center">کد تایید ارسال شده را در کادر بالا وارد نمایید.</p>
                            </div>
                        )}

                        {verificationStep === 'verified' && (
                             <div className="flex items-center gap-2 text-green-600 bg-green-50 p-2 rounded-lg border border-green-100 text-sm">
                                <CheckCircle2 className="h-4 w-4" />
                                {t('profile.whatsapp_verified')}
                             </div>
                        )}

                        <Separator className="my-4" />

                        <Tabs defaultValue={language} className="w-full">
                             <TabsList className="grid w-full grid-cols-7">
                                {languages.map(lang => (
                                    <TabsTrigger key={lang.value} value={lang.value} className="text-[10px] sm:text-xs">{lang.value.toUpperCase()}</TabsTrigger>
                                ))}
                            </TabsList>
                            {languages.map(lang => (
                                <TabsContent key={lang.value} value={lang.value} className="mt-4">
                                     <div className="space-y-4">
                                        <div className="space-y-2">
                                            <Label htmlFor={`displayName-${lang.value}`}>{t('profile.display_name')} ({lang.label})</Label>
                                            <Input
                                                id={`displayName-${lang.value}`}
                                                value={displayNames[lang.value] || ''}
                                                onChange={e => setDisplayNames(prev => ({...prev, [lang.value]: e.target.value}))}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor={`bio-${lang.value}`}>{t('profile.bio')} ({lang.label})</Label>
                                            <Textarea
                                                id={`bio-${lang.value}`}
                                                value={bios[lang.value] || ''}
                                                onChange={e => setBios(prev => ({...prev, [lang.value]: e.target.value}))}
                                                rows={3}
                                            />
                                        </div>
                                    </div>
                                </TabsContent>
                            ))}
                        </Tabs>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>{t('profile.cancel')}</Button>
                        <Button type="submit" disabled={isSaving || verificationStep === 'otp'}>
                            {isSaving && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                            {t('profile.save_changes')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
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
        if ((userProfile.listingCredits ?? 0) < 1) {
            toast({ variant: 'destructive', title: t('profile.renew_no_credits_title'), description: t('profile.renew_no_credits_desc') });
            return;
        }

        const propDocRef = doc(firestore, 'properties', propertyId);
        const userDocRef = doc(firestore, 'users', user.uid);
        
        try {
          const batch = writeBatch(firestore);
          batch.update(propDocRef, { createdAt: serverTimestamp(), status: 'pending' }); 
          batch.update(userDocRef, { listingCredits: increment(-1) });
          await batch.commit();

          toast({ title: t('profile.renew_success_title'), description: t('add_property_form.success_pending_desc') });
          onUpdate(); 
        } catch (error) {
          toast({ variant: 'destructive', title: t('profile.renew_error_title') });
        }
    };


    if (isLoading) return <div className="text-center py-8"><Loader2 className="h-8 w-8 animate-spin mx-auto" /></div>;
    if (!properties || properties.length === 0) {
        return (
            <Card className="text-center text-muted-foreground mt-8 col-span-1 md:col-span-3">
                <CardContent className="p-8 flex flex-col items-center">
                    <Home className="mx-auto h-12 w-12 mb-4" />
                    <p>{t('profile.no_properties')}</p>
                    <Button asChild variant="link" className="mt-2"><a href="/add">{t('profile.add_first_property')}</a></Button>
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
                <h2 className="text-2xl font-bold mb-4 text-center md:text-start">{t('profile.my_properties')}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {activeProperties.map(p => (
                        <PropertyCard key={p.id} property={p} onEdit={() => router.push(`/edit/${p.id}`)} onDelete={() => handleDeleteRequest(p.id)} showStatus={true} />
                    ))}
                </div>

                {expiredProperties.length > 0 && (
                    <>
                        <h3 className="text-xl font-bold mt-12 mb-4 text-center md:text-start text-destructive">{t('profile.expired_properties_title')}</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                            {expiredProperties.map(p => (
                                <PropertyCard key={p.id} property={p} onRenew={handleRenew} isExpired={true} showStatus={true} />
                            ))}
                        </div>
                    </>
                )}

            </div>
            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t('profile.delete_dialog_title')}</AlertDialogTitle>
                        <AlertDialogDescription>{t('profile.delete_dialog_description')}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t('profile.delete_dialog_cancel')}</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive hover:bg-destructive/90">{t('profile.delete_dialog_confirm')}</AlertDialogAction>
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
        return <div className="flex justify-center items-center h-screen"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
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

    return (
        <>
        <div className="container mx-auto max-w-5xl py-8 px-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="md:col-span-1 space-y-8">
                    {userProfile && (
                        <Card className="text-center relative">
                            <CardHeader>
                                <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
                                <div className="relative mx-auto mb-4 group w-28 h-28">
                                    <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isUploading} className="rounded-full focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 w-full h-full">
                                        <Avatar className="w-full h-full text-4xl">
                                            <AvatarImage src={userProfile.photoURL || undefined} alt={currentDisplayName || 'User'} />
                                            <AvatarFallback>{currentDisplayName?.[0]}</AvatarFallback>
                                        </Avatar>
                                        <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                            {isUploading ? <Loader2 className="h-8 w-8 animate-spin text-white" /> : <Pencil className="h-8 w-8 text-white" />}
                                        </div>
                                    </button>
                                </div>
                                <CardTitle className="flex items-center justify-center gap-2">
                                    {currentDisplayName}
                                    {userProfile.whatsappVerified && (
                                        <div title={t('profile.whatsapp_verified')} className="bg-green-100 p-0.5 rounded-full">
                                            <CheckCircle2 className="h-4 w-4 text-green-600" />
                                        </div>
                                    )}
                                </CardTitle>
                                <CardDescription>{userProfile.email}</CardDescription>
                                
                                {userProfile.whatsappNumber && (
                                    <div className="flex items-center justify-center gap-1.5 mt-2 text-xs font-medium text-muted-foreground">
                                        <MessageSquare className="h-3 w-3 text-green-500 fill-green-500" />
                                        <span dir="ltr">{userProfile.whatsappNumber}</span>
                                    </div>
                                )}

                                <CardDescription className="text-xs pt-2">
                                  {t('profile.property_usage_status')
                                    .replace('{credits}', (userProfile.listingCredits ?? 0).toString())
                                  }
                                </CardDescription>
                                {currentBio && <p className="text-sm text-muted-foreground pt-2">{currentBio}</p>}
                                <EditProfileDialog userProfile={userProfile} onProfileUpdate={refetchProfile} />
                            </CardHeader>
                            <CardFooter>
                                <Button onClick={handleSignOut} variant="outline" className="w-full">
                                    <LogOut className="ms-2 h-4 w-4" />
                                    {t('profile.logout')}
                                </Button>
                            </CardFooter>
                        </Card>
                    )}

                    {userProfile && <RedeemVoucherCard user={userProfile} onUpdate={refetchProfile} />}

                    <Card>
                        <CardContent className="p-4 space-y-2">
                            {actionItems.map((item) => {
                                const content = (
                                    <>
                                        <item.icon className="ms-2 h-5 w-5 text-muted-foreground" />
                                        <span>{item.title}</span>
                                    </>
                                );
                                if (item.href) {
                                    return (
                                        <Button key={item.href} variant="ghost" className="w-full justify-start text-base" asChild>
                                            <Link href={item.href}>{content}</Link>
                                        </Button>
                                    );
                                }
                                return (
                                    <Button key={item.title} variant="ghost" className="w-full justify-start text-base" onClick={item.action}>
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
        < MyStoriesDialog open={isStoriesDialogOpen} onOpenChange={setIsStoriesDialogOpen} />
        </>
    );
}
