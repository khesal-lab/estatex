'use client';

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import AddPropertyForm from '@/components/add-property-form';
import { useDoc, useFirestore } from '@/firebase';
import { doc } from 'firebase/firestore';
import { Property } from '@/lib/property-data';
import { Loader2, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function EditPropertyPage() {
  const params = useParams();
  const id = params.id as string;
  const firestore = useFirestore();

  const propertyRef = useMemo(() => {
    if (!id) return null;
    return doc(firestore, 'properties', id);
  }, [firestore, id]);

  const { data: property, isLoading, error } = useDoc<Property>(propertyRef);

  return (
    <div className="container mx-auto max-w-2xl py-8 px-4">
      <h1 className="text-3xl font-bold mb-6 text-center text-primary/80">ویرایش آگهی</h1>
      
      {isLoading && (
        <div className="flex justify-center items-center h-64">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
        </div>
      )}

      {error && (
         <Card className="w-full text-center border-destructive">
            <CardHeader>
                <AlertTriangle className="mx-auto h-12 w-12 text-destructive" />
                <CardTitle className="mt-4">خطا در بارگذاری آگهی</CardTitle>
            </CardHeader>
            <CardContent>
                <p>متاسفانه مشکلی در دریافت اطلاعات این آگهی پیش آمده است. لطفا دوباره تلاش کنید.</p>
            </CardContent>
        </Card>
      )}

      {property && !isLoading && <AddPropertyForm propertyToEdit={property} />}
    </div>
  );
}
