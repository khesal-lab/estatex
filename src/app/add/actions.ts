'use server';

import { analyzePropertyImage } from '@/ai/flows/analyze-property-image';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';

const FormSchema = z.object({
  title: z.string().min(3, { message: 'عنوان باید حداقل ۳ کاراکتر باشد.' }),
  price: z.string().min(1, { message: 'لطفا قیمت را وارد کنید.' }),
  description: z.string().optional(),
  image: z
    .instanceof(File)
    .refine((file) => file.size > 0, 'لطفا یک تصویر انتخاب کنید.')
    .refine((file) => file.size < 4 * 1024 * 1024, 'حجم فایل باید کمتر از 4MB باشد.')
    .refine((file) => file.type.startsWith('image/'), 'فقط فایل‌های تصویری مجاز هستند.'),
});

export type State = {
  errors?: {
    title?: string[];
    price?: string[];
    description?: string[];
    image?: string[];
  };
  message?: string | null;
  features?: string[];
};

export async function createProperty(prevState: State, formData: FormData): Promise<State> {
  const validatedFields = FormSchema.safeParse({
    title: formData.get('title'),
    price: formData.get('price'),
    description: formData.get('description'),
    image: formData.get('image'),
  });

  if (!validatedFields.success) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
      message: 'لطفا خطاهای فرم را برطرف کنید.',
    };
  }
  
  const { image } = validatedFields.data;

  let photoDataUri: string;
  try {
    const buffer = Buffer.from(await image.arrayBuffer());
    photoDataUri = `data:${image.type};base64,${buffer.toString('base64')}`;
  } catch (error) {
    return { message: 'خطا در پردازش تصویر.' };
  }

  try {
    const result = await analyzePropertyImage({ photoDataUri });
    
    // In a real app, you would save the property and features to a database here.
    // e.g. await db.createProperty({ ...validatedFields.data, features: result.suggestedFeatures });

    revalidatePath('/add');
    
    return {
      message: 'آگهی با موفقیت ثبت و تحلیل شد!',
      features: result.suggestedFeatures,
    };
  } catch (e) {
    console.error(e);
    return { message: 'هوش مصنوعی موفق به تحلیل تصویر نشد. لطفا دوباره تلاش کنید.' };
  }
}
