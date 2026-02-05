'use client';

import { useUser, useAuth, useFirestore, useStorage } from '@/firebase/provider';
import { useCollection } from '@/firebase/firestore/use-collection';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { GoogleAuthProvider, signInWithPopup, signOut, updateProfile } from 'firebase/auth';
import { Loader2, LogIn, LogOut, Home } from 'lucide-react';
import { collection, query, where, doc, deleteDoc, getDoc, setDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import PropertyCard from '@/components/property-card';
import { Property } from '@/lib/property-data';
import { useMemo, useState, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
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
import { useLanguage } from '@/context/language-context';

function UserProfileCard() {
  const auth = useAuth();
  const firestore = useFirestore();
  const storage = useStorage();
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const { t } = useLanguage();
  
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarClick = () => {
    if (isUploading) return;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0 || !user) return;
    const file = event.target.files[0];

    if (!file.type.startsWith('image/')) {
        toast({ variant: 'destructive', title: t('profile.avatar_error_title'), description: t('profile.avatar_error_type') });
        return;
    }
    if (file.size > 2 * 1024 * 1024) { // 2MB limit
        toast({ variant: 'destructive', title: t('profile.avatar_error_title'), description: t('profile.avatar_error_size') });
        return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    const storageRef = ref(storage, `users/${user.uid}/avatar`);
    
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on('state_changed',
        (snapshot) => {
            const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
            setUploadProgress(progress);
        },
        (error) => {
            const permissionError = new FirestorePermissionError({
                path: `_storage_/${storageRef.bucket}/${storageRef.fullPath}`,
                operation: 'write',
                requestResourceData: {
                    "error_source": "Firebase Storage Resumable Upload",
                    "error_code": error.code,
                    "message": "Permission denied. Check storage.rules. This error came from the uploadTask error listener.",
                    "original_error_message": error.message,
                },
            });
            errorEmitter.emit('permission-error', permissionError);

            setIsUploading(false);
            setUploadProgress(null);
        },
        async () => {
            try {
                const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                const userDocRef = doc(firestore, 'users', user.uid);
                
                await updateProfile(user, { photoURL: downloadURL });
                await updateDoc(userDocRef, { photoURL: downloadURL });

                toast({ title: t('profile.avatar_success_title') });
            } catch (finalError: any) {
                 const permissionError = new FirestorePermissionError({
                    path: `Finalization Step for users/${user.uid} or Auth profile`,
                    operation: 'write',
                    requestResourceData: {
                        "error_source": "Post-Upload Operation (getDownloadURL/updateDoc/updateProfile)",
                        "error_code": finalError.code || 'UNKNOWN',
                        "original_error_message": finalError.message,
                    },
                });
                errorEmitter.emit('permission-error', permissionError);
            } finally {
                setIsUploading(false);
                setUploadProgress(null);
                if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                }
            }
        }
    );
  };


  const handleSignIn = async () => {
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      const userDocRef = doc(firestore, "users", user.uid);
      const docSnap = await getDoc(userDocRef);

      if (!docSnap.exists()) {
        const userData = {
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
          photoURL: user.photoURL,
          createdAt: serverTimestamp(),
        };
        await setDoc(userDocRef, userData);
      }
    } catch (error: any) {
       if (error.code === 'auth/popup-closed-by-user') {
          console.log("Sign-in popup closed by user.");
          return;
      }
      
      if (error.code === 'auth/unauthorized-domain') {
          toast({
              variant: "destructive",
              title: t('profile.signin_error_title'),
              description: t('profile.signin_error_unauthorized_domain'),
              duration: 15000,
          });
          return;
      }
      
      if (error.code?.includes('permission-denied')) {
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
           console.error("Error during sign-in or user creation: ", error);
      }
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out: ", error);
       toast({
        variant: "destructive",
        title: t('profile.signout_error_title'),
        description: t('profile.signout_error_description'),
      });
    }
  };
  
  if (isUserLoading) {
    return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;
  }

  if (!user) {
    return (
       <Card className="w-full max-w-md">
        <CardHeader className="text-center">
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
    );
  }

  return (
    <Card className="w-full max-w-md text-center">
      <CardHeader>
        <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
        <div className="relative mx-auto mb-4 group">
            <button type="button" onClick={handleAvatarClick} disabled={isUploading} className="rounded-full focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2">
                <Avatar className="w-24 h-24">
                    <AvatarImage src={user.photoURL || undefined} alt={user.displayName || 'User'} />
                    <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
                </Avatar>
                <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    {isUploading ? (
                         <div className="text-center text-white">
                            <Loader2 className="h-8 w-8 animate-spin mx-auto" />
                            {uploadProgress !== null && <p className="text-sm font-bold mt-1">{Math.round(uploadProgress)}%</p>}
                        </div>
                    ) : (
                         <p className="text-white text-sm font-bold">{t('profile.avatar_change')}</p>
                    )}
                </div>
            </button>
        </div>
        <CardTitle>{user.displayName}</CardTitle>
        <CardDescription>{user.email}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button onClick={handleSignOut} variant="destructive" className="w-full">
          <LogOut className="ms-2 h-5 w-5" />
          {t('profile.logout')}
        </Button>
      </CardContent>
    </Card>
  );
}

function UserProperties() {
    const { user } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const { t } = useLanguage();

    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [propertyToDelete, setPropertyToDelete] = useState<string | null>(null);

    const propertiesRef = useMemo(() => {
        if (!user) return null;
        return query(collection(firestore, 'properties'), where('userId', '==', user.uid));
    }, [firestore, user]);

    const { data: properties, isLoading } = useCollection<Property>(propertiesRef);

    const handleEdit = (id: string) => {
        router.push(`/edit/${id}`);
    };

    const handleDeleteRequest = (id: string) => {
        setPropertyToDelete(id);
        setIsDeleteDialogOpen(true);
    };

    const handleDeleteConfirm = () => {
        if (!propertyToDelete) return;
        
        const docRef = doc(firestore, 'properties', propertyToDelete);

        deleteDoc(docRef)
            .then(() => {
                toast({
                    title: t('profile.delete_success_title'),
                    variant: 'default',
                });
            })
            .catch((error) => {
                const permissionError = new FirestorePermissionError({
                    path: docRef.path,
                    operation: 'delete',
                });
                errorEmitter.emit('permission-error', permissionError);
            });

        setIsDeleteDialogOpen(false);
        setPropertyToDelete(null);
    };


    if (isLoading) {
        return <div className="text-center"><Loader2 className="h-8 w-8 animate-spin mx-auto" /></div>;
    }

    if (!user) return null;

    if (!properties || properties.length === 0) {
        return (
            <div className="text-center text-muted-foreground mt-8 border rounded-lg p-8">
                <Home className="mx-auto h-12 w-12 mb-4" />
                <p>{t('profile.no_properties')}</p>
                <Button asChild variant="link" className="mt-2">
                    <a href="/add">{t('profile.add_first_property')}</a>
                </Button>
            </div>
        )
    }

    return (
        <>
            <div className="w-full mt-8">
                <h2 className="text-2xl font-bold mb-4 text-center">{t('profile.my_properties')}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {properties.map(p => (
                        <PropertyCard 
                            key={p.id} 
                            property={p} 
                            onEdit={() => handleEdit(p.id)}
                            onDelete={() => handleDeleteRequest(p.id)}
                        />
                    ))}
                </div>
            </div>
            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t('profile.delete_dialog_title')}</AlertDialogTitle>
                        <AlertDialogDescription>
                           {t('profile.delete_dialog_description')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t('profile.delete_dialog_cancel')}</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive hover:bg-destructive/90">
                            {t('profile.delete_dialog_confirm')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}


export default function ProfilePage() {
    const { user } = useUser();
    return (
        <div className="container mx-auto max-w-5xl py-8 px-4 flex flex-col items-center">
            <UserProfileCard />
            {user && <UserProperties />}
        </div>
    );
}
