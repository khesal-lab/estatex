'use client';

import { useUser, useAuth, useFirestore } from '@/firebase/provider';
import { useCollection } from '@/firebase/firestore/use-collection';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { Loader2, LogIn, LogOut, Home, AlertTriangle } from 'lucide-react';
import { collection, query, where, doc, deleteDoc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import PropertyCard from '@/components/property-card';
import { Property } from '@/lib/property-data';
import { useMemo, useState } from 'react';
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
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const { t } = useLanguage();

  const handleSignIn = async () => {
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Create user document in Firestore if it doesn't exist
      const userDocRef = doc(firestore, 'users', user.uid);
      const docSnap = await getDoc(userDocRef);

      if (!docSnap.exists()) {
        const userData = {
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
          photoURL: user.photoURL,
          createdAt: serverTimestamp(),
        };
        
        // Use await to ensure the document is created before proceeding.
        // The catch block below will handle any Firestore errors.
        await setDoc(userDocRef, userData, { merge: true });
      }
    } catch (error: any) {
      if (error.code === 'auth/popup-closed-by-user') {
          console.log("Sign-in popup closed by user.");
          return; // Exit gracefully, not a real error.
      }
      
      // Handle known auth errors with user-friendly toasts
      if (error.code === 'auth/operation-not-allowed' || error.code === 'auth/unauthorized-domain') {
          toast({
              variant: "destructive",
              title: t('profile.signin_error_title'),
              description: t(error.code === 'auth/unauthorized-domain' ? 'profile.signin_error_unauthorized_domain' : 'profile.signin_error_not_allowed'),
              duration: 15000,
          });
          return; // Stop execution
      }

      // For other errors, assume they might be Firestore permission issues and use the global error handler
      // to provide a rich error overlay for debugging.
      const currentUser = auth.currentUser;
      if (currentUser) {
          const userDocRef = doc(firestore, 'users', currentUser.uid);
          const permissionError = new FirestorePermissionError({
              path: userDocRef.path,
              operation: 'create', // This operation is what likely failed for a new user
          });
          errorEmitter.emit('permission-error', permissionError);
      } else {
          // Fallback for generic errors when user context is unclear
           toast({
              variant: "destructive",
              title: t('profile.signin_error_title'),
              description: t('profile.signin_error_generic').replace('{code}', error.code || 'N/A'),
          });
      }
      console.error("Error during sign-in or user creation: ", error);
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
        <Avatar className="w-24 h-24 mx-auto mb-4">
          <AvatarImage src={user.photoURL || undefined} alt={user.displayName || 'User'} />
          <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
        </Avatar>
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
