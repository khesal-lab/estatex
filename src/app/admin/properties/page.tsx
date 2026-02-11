'use client';

import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useStorage } from '@/firebase/provider';
import { collection, doc, deleteDoc, getDoc } from 'firebase/firestore';
import { ref, deleteObject } from 'firebase/storage';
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


export default function AdminPropertiesPage() {
  const firestore = useFirestore();
  const storage = useStorage();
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
            toast({ variant: "destructive", title: "Error", description: "Property not found." });
            return;
        }

        const propertyData = docSnap.data() as Property;
        const imageUrls = propertyData.imageUrls || [];

        const deleteImagePromises = imageUrls.map(url => {
            try {
                const imageRef = ref(storage, url);
                return deleteObject(imageRef);
            } catch(e) {
                console.warn('Could not create ref to delete image from URL', e);
                return Promise.resolve();
            }
        });

        // Delete firestore doc and storage objects
        await Promise.all([
            ...deleteImagePromises,
            deleteDoc(docRef),
        ]);
        
        toast({ title: "Property deleted successfully." });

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
        <CardTitle>Manage Properties</CardTitle>
        <CardDescription>View, edit, and delete all property listings.</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && <div className="flex justify-center py-8"><Loader2 className="mx-auto h-8 w-8 animate-spin" /></div>}
        {properties && (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {properties.map((prop) => (
                  <TableRow key={prop.id}>
                    <TableCell className="font-medium">{prop.title[language] || prop.title.fa}</TableCell>
                    <TableCell>{new Intl.NumberFormat(locale).format(prop.price)} {t(`currencies.${prop.currency || 'toman'}`)}</TableCell>
                    <TableCell className="flex justify-end gap-2">
                        <Button variant="outline" size="icon" onClick={() => handleEdit(prop.id)}>
                            <Pencil className="h-4 w-4" />
                            <span className="sr-only">Edit</span>
                        </Button>
                        <Button variant="destructive" size="icon" onClick={() => handleDeleteRequest(prop.id)}>
                            <Trash2 className="h-4 w-4" />
                            <span className="sr-only">Delete</span>
                        </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {properties && properties.length === 0 && !isLoading && (
            <p className="text-center text-muted-foreground py-8">No properties found.</p>
        )}
      </CardContent>
    </Card>
    <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                   This action cannot be undone. This will permanently delete the property.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive hover:bg-destructive/90">
                    Delete
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
