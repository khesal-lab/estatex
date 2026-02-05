'use client';

import AddPropertyForm from '@/components/add-property-form';

export default function AddPropertyPage() {
  return (
    <div className="container mx-auto max-w-2xl py-8 px-4">
      <h1 className="text-3xl font-bold mb-6 text-center text-primary/80">ثبت آگهی جدید با کمک هوش مصنوعی</h1>
      <AddPropertyForm />
    </div>
  );
}
