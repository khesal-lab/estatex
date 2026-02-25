'use client';

import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, deleteDoc, getDoc } from 'firebase/firestore';
import { useMemo, useState } from 'react';
import { Loader2, Trash2, Pencil } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Property } from '@/lib/property-data';
import { useLanguage } from '@/context/language-context';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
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
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { deleteImageFromR2 } from '@/app/r2/actions';


export default function AdminPropertiesPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { language, t, locale } = useLanguage();

  const propertiesRef = useMemo(() => collection(firestore, 'properties'), [firestore]);
  const { data: properties, isLoading } = useCollection<Property>(propertiesRef);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [propertyToDelete, setPropertyToDelete] = useState<string | null>(null);

  const handleEdit = (id: string) => {
    router.push(`/edit/${id}`);
  };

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
            toast({ variant: "destructive", title: t('property_detail.load_error'), description: t('property_detail.not_found') });
            return;
        }

        const propertyData = docSnap.data() as Property;
        const imageUrls = propertyData.imageUrls || [];

        const deleteImagePromises = imageUrls.map(url => {
            try {
                const fileName = new URL(url).pathname.substring(1);
                return deleteImageFromR2({ fileName });
            } catch(e) {
                console.warn('Could not delete image from R2, invalid URL?', url, e);
                return Promise.resolve({ success: true });
            }
        });

        // Delete firestore doc and R2 objects
        await Promise.all([
            ...deleteImagePromises,
            deleteDoc(docRef),
        ]);
        
        toast({ title: t('admin.properties.delete_success') });

    } catch (error) {
        const permissionError = new FirestorePermissionError({
            path: docRef.path,
            operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
    } finally {
        setIsDeleteDialogOpen(false);
        setPropertyToDelete(null);
    }
  };

  return (
    <>
    <Card>
      <CardHeader>
        <CardTitle>{t('admin.properties.title')}</CardTitle>
        <CardDescription>{t('admin.properties.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && <div className="flex justify-center py-8"><Loader2 className="mx-auto h-8 w-8 animate-spin" /></div>}
        {properties && (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">{t('admin.properties.table_title')}</TableHead>
                  <TableHead className="text-right">{t('admin.properties.table_price')}</TableHead>
                  <TableHead className="text-left">{t('admin.properties.table_actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {properties.map((prop) => (
                  <TableRow key={prop.id}>
                    <TableCell className="font-medium text-right">{prop.title[language] || prop.title.fa}</TableCell>
                    <TableCell className="text-right">{new Intl.NumberFormat(locale).format(prop.price)} {t(`currencies.${prop.currency || 'toman'}`)}</TableCell>
                    <TableCell className="flex justify-start gap-2">
                        <Button variant="outline" size="icon" onClick={() => handleEdit(prop.id)}>
                            <Pencil className="h-4 w-4" />
                            <span className="sr-only">{t('property_card.edit')}</span>
                        </Button>
                        <Button variant="destructive" size="icon" onClick={() => handleDeleteRequest(prop.id)}>
                            <Trash2 className="h-4 w-4" />
                            <span className="sr-only">{t('property_card.delete')}</span>
                        </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {properties && properties.length === 0 && !isLoading && (
            <p className="text-center text-muted-foreground py-8">{t('admin.properties.no_properties')}</p>
        )}
      </CardContent>
    </Card>
    <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>{t('admin.properties.delete_confirm_title')}</AlertDialogTitle>
                <AlertDialogDescription>
                   {t('admin.properties.delete_confirm_desc')}
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>{t('profile.cancel')}</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive hover:bg-destructive/90">
                    {t('admin.properties.delete_button')}
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
