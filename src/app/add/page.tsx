'use client';

import AddPropertyForm from '@/components/add-property-form';
import { useLanguage } from '@/context/language-context';

export default function AddPropertyPage() {
  const { t } = useLanguage();
  return (
    <div className="container mx-auto max-w-2xl py-8 px-4">
      <h1 className="text-3xl font-bold mb-6 text-center text-primary/80">{t('add_property_page_title')}</h1>
      <AddPropertyForm />
    </div>
  );
}
