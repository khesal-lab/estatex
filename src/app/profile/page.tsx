'use client';

import { useUser, useAuth, useCollection, useFirestore } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { Loader2, LogIn, LogOut, Home, AlertTriangle } from 'lucide-react';
import { collection, query, where, doc, deleteDoc } from 'firebase/firestore';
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

function UserProfileCard() {
  const auth = useAuth();
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();

  const handleSignIn = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      console.error("Error signing in with Google: ", error);
      if (error.code === 'auth/operation-not-allowed') {
          toast({
              variant: "destructive",
              title: "ورود ناموفق بود",
              description: "به نظر می‌رسد ورود با گوگل در پروژه فایربیس شما فعال نیست. لطفاً آن را از بخش Authentication > Sign-in method فعال کنید.",
          });
      } else {
          toast({
              variant: "destructive",
              title: "خطا در ورود",
              description: "هنگام ورود با گوگل خطایی رخ داد. لطفا دوباره تلاش کنید.",
          });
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
        title: "خطا در خروج",
        description: "مشکلی در هنگام خروج از حساب کاربری شما پیش آمد.",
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
          <CardTitle>ورود به حساب کاربری</CardTitle>
          <CardDescription>برای مشاهده پروفایل و آگهی‌های خود، وارد شوید.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={handleSignIn} className="w-full">
            <LogIn className="ms-2 h-5 w-5" />
            ورود با گوگل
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
          خروج از حساب کاربری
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

    const handleDeleteConfirm = async () => {
        if (!propertyToDelete) return;
        try {
            await deleteDoc(doc(firestore, 'properties', propertyToDelete));
            toast({
                title: "آگهی با موفقیت حذف شد.",
                variant: 'default',
            });
        } catch (error) {
            console.error("Error deleting property: ", error);
            toast({
                title: "خطا در حذف آگهی",
                description: "مشکلی پیش آمد. لطفا دوباره تلاش کنید.",
                variant: "destructive",
            });
        } finally {
            setIsDeleteDialogOpen(false);
            setPropertyToDelete(null);
        }
    };


    if (isLoading) {
        return <div className="text-center"><Loader2 className="h-8 w-8 animate-spin mx-auto" /></div>;
    }

    if (!properties || properties.length === 0) {
        return (
            <div className="text-center text-muted-foreground mt-8 border rounded-lg p-8">
                <Home className="mx-auto h-12 w-12 mb-4" />
                <p>شما هنوز هیچ آگهی ثبت نکرده‌اید.</p>
                <Button asChild variant="link" className="mt-2">
                    <a href="/add">ثبت اولین آگهی</a>
                </Button>
            </div>
        )
    }

    return (
        <>
            <div className="w-full mt-8">
                <h2 className="text-2xl font-bold mb-4 text-center">آگهی‌های من</h2>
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
                        <AlertDialogTitle>آیا از حذف این آگهی مطمئن هستید؟</AlertDialogTitle>
                        <AlertDialogDescription>
                            این عمل قابل بازگشت نیست. آگهی شما برای همیشه حذف خواهد شد.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>انصراف</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive hover:bg-destructive/90">
                            حذف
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
