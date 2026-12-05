'use client';

import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, deleteDoc, getDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { useMemo, useState } from 'react';
import { Loader2, Trash2, Pencil, CheckCircle, XCircle } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { useAdmin } from '@/hooks/use-admin';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ONE_HOUR_IN_MS = 60 * 60 * 1000;
const THIRTY_DAYS_IN_MS = 30 * 24 * 60 * 60 * 1000;


export default function AdminPropertiesPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { language, t, locale } = useLanguage();
  const { isAdmin } = useAdmin();

  const propertiesRef = useMemo(() => {
    if (!isAdmin) return null;
    return collection(firestore, 'properties');
  }, [firestore, isAdmin]);

  const { data: properties, isLoading } = useCollection<Property>(propertiesRef);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [propertyToDelete, setPropertyToDelete] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [isLifecycleUpdating, setIsLifecycleUpdating] = useState<string | null>(null);

  const handleEdit = (id: string) => {
    router.push(`/edit/${id}`);
  };

  const handleStatusUpdate = async (id: string, newStatus: 'published' | 'rejected') => {
    setIsUpdating(id);
    try {
        await updateDoc(doc(firestore, 'properties', id), { status: newStatus });
        toast({ title: t('admin.properties.status_updated') });
    } catch (error) {
        toast({ variant: 'destructive', title: t('admin.properties.status_error') });
    } finally {
        setIsUpdating(null);
    }
  };

  const toDate = (value: any): Date | null => {
    if (!value) return null;
    if (typeof value.toDate === 'function') return value.toDate();
    if (typeof value?.seconds === 'number') return new Date(value.seconds * 1000);
    return value instanceof Date ? value : null;
  };

  const getLifecycleStatus = (property: Property) => {
    const expiresAt = toDate(property.billingMeta?.expiresAt);
    if (!expiresAt) return 'renewed';
    return expiresAt <= new Date() ? 'expired' : 'renewed';
  };

  const handleLifecycleStatusUpdate = async (id: string, nextStatus: 'expired' | 'renewed') => {
    setIsLifecycleUpdating(id);
    const now = new Date();
    const expiresAt = nextStatus === 'expired'
      ? new Date(now.getTime() - ONE_HOUR_IN_MS)
      : new Date(now.getTime() + THIRTY_DAYS_IN_MS);
    try {
      if (nextStatus === 'renewed') {
        await updateDoc(doc(firestore, 'properties', id), {
          'billingMeta.expiresAt': Timestamp.fromDate(expiresAt),
          'billingMeta.lastBilledAction': 'LISTING_RENEW',
        });
      } else {
        await updateDoc(doc(firestore, 'properties', id), {
          'billingMeta.expiresAt': Timestamp.fromDate(expiresAt),
        });
      }
      toast({ title: t('admin.properties.lifecycle_updated') });
    } catch (error) {
      toast({ variant: 'destructive', title: t('admin.properties.lifecycle_error') });
    } finally {
      setIsLifecycleUpdating(null);
    }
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
                return Promise.resolve({ success: true });
            }
        });

        await Promise.all([
            ...deleteImagePromises,
            deleteDoc(docRef),
        ]);
        
        toast({ title: t('admin.properties.delete_success') });

    } catch (error) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: docRef.path,
            operation: 'delete',
        }));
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
            <Table className="min-w-[1120px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">{t('admin.properties.table_title')}</TableHead>
                  <TableHead className="text-right">{t('admin.properties.table_source_phone')}</TableHead>
                  <TableHead className="text-right">{t('admin.properties.table_price')}</TableHead>
                  <TableHead className="text-right">{t('property_status.status_label') || "Status"}</TableHead>
                  <TableHead className="text-right">{t('admin.properties.table_lifecycle')}</TableHead>
                  <TableHead className="text-left">{t('admin.properties.table_actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {properties.map((prop) => (
                  <TableRow key={prop.id}>
                    <TableCell className="font-medium text-right">{prop.title[language] || prop.title.fa}</TableCell>
                    <TableCell className="text-right">
                      {prop.source === 'whatsapp' && prop.whatsappIntake?.phoneNumber ? (
                        <div className="flex flex-col items-end gap-1">
                          <Badge variant="outline">WhatsApp</Badge>
                          <span className="font-mono text-xs" dir="ltr">{prop.whatsappIntake.phoneNumber}</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">{new Intl.NumberFormat(locale).format(prop.price)} {t(`currencies.${prop.currency || 'toman'}`)}</TableCell>
                    <TableCell className="text-right">
                        <Badge variant={prop.status === 'published' ? 'default' : prop.status === 'pending' ? 'outline' : 'destructive'}>
                            {t(`property_status.${prop.status || 'pending'}`)}
                        </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                        <div className="flex flex-col gap-2 items-end">
                          <Badge variant={getLifecycleStatus(prop) === 'expired' ? 'destructive' : 'default'}>
                            {t(`property_status.${getLifecycleStatus(prop)}`)}
                          </Badge>
                          <Select
                            value={getLifecycleStatus(prop)}
                            onValueChange={(value) => handleLifecycleStatusUpdate(prop.id, value as 'expired' | 'renewed')}
                            disabled={isLifecycleUpdating === prop.id}
                          >
                            <SelectTrigger className="w-[150px]">
                              {isLifecycleUpdating === prop.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <SelectValue />}
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="renewed">{t('property_status.renewed')}</SelectItem>
                              <SelectItem value="expired">{t('property_status.expired')}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                    </TableCell>
                    <TableCell className="text-left">
                        <div className="flex flex-wrap justify-start gap-2">
                          {prop.status !== 'published' && (
                              <Button variant="outline" size="icon" className="text-green-600" onClick={() => handleStatusUpdate(prop.id, 'published')} disabled={isUpdating === prop.id}>
                                  {isUpdating === prop.id ? <Loader2 className="h-4 w-4 animate-spin"/> : <CheckCircle className="h-4 w-4" />}
                              </Button>
                          )}
                          {prop.status === 'pending' && (
                              <Button variant="outline" size="icon" className="text-destructive" onClick={() => handleStatusUpdate(prop.id, 'rejected')} disabled={isUpdating === prop.id}>
                                  <XCircle className="h-4 w-4" />
                              </Button>
                          )}
                          <Button variant="outline" size="icon" onClick={() => handleEdit(prop.id)}>
                              <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="destructive" size="icon" onClick={() => handleDeleteRequest(prop.id)}>
                              <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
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
