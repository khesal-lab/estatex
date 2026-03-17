'use client';

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import AddPropertyForm from '@/components/add-property-form';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useFirestore } from '@/firebase/provider';
import { doc } from 'firebase/firestore';
import { Property } from '@/lib/property-data';
import { Loader2, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguage } from '@/context/language-context';

export default function EditPropertyPage() {
  const params = useParams();
  const id = params.id as string;
  const firestore = useFirestore();
  const { t } = useLanguage();

  const propertyRef = useMemo(() => {
    if (!id) return null;
    return doc(firestore, 'properties', id);
  }, [firestore, id]);

  const { data: property, isLoading, error } = useDoc<Property>(propertyRef);

  return (
    <div className="container mx-auto py-8 px-4">
      {isLoading && (
        <div className="flex justify-center items-center h-64">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
        </div>
      )}

      {error && (
         <Card className="w-full text-center border-destructive">
            <CardHeader>
                <AlertTriangle className="mx-auto h-12 w-12 text-destructive" />
                <CardTitle className="mt-4">{t('edit_property_load_error_title')}</CardTitle>
            </CardHeader>
            <CardContent>
                <p>{t('edit_property_load_error_description')}</p>
            </CardContent>
        </Card>
      )}

      {property && !isLoading && <AddPropertyForm propertyToEdit={property} />}
    </div>
  );
}
