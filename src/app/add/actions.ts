'use server';

import { analyzePropertyImage } from '@/ai/flows/analyze-property-image';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';

const MAX_FILES = 6;
const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB

const FormSchema = z.object({
  title: z.string().min(3, { message: 'عنوان باید حداقل ۳ کاراکتر باشد.' }),
  price: z.string().min(1, { message: 'لطفا قیمت را وارد کنید.' }),
  description: z.string().optional(),
  images: z
    .array(z.instanceof(File))
    .min(1, 'لطفا حداقل یک تصویر انتخاب کنید.')
    .max(MAX_FILES, `شما می‌توانید حداکثر ${MAX_FILES} تصویر آپلود کنید.`)
    .refine(
      (files) => files.every((file) => file.size > 0),
      'فایل‌ها نمی‌توانند خالی باشند.'
    )
    .refine(
      (files) => files.every((file) => file.size < MAX_FILE_SIZE),
      `حجم هر فایل باید کمتر از 4MB باشد.`
    )
    .refine(
      (files) => files.every((file) => file.type.startsWith('image/')),
      'فقط فایل‌های تصویری مجاز هستند.'
    ),
});


export type State = {
  errors?: {
    title?: string[];
    price?: string[];
    description?: string[];
    images?: string[];
  };
  message?: string | null;
  features?: string[];
};

export async function createProperty(prevState: State, formData: FormData): Promise<State> {
  const imageFiles = formData.getAll('images').filter(f => f instanceof File && f.size > 0);
  
  const validatedFields = FormSchema.safeParse({
    title: formData.get('title'),
    price: formData.get('price'),
    description: formData.get('description'),
    images: imageFiles,
  });

  if (!validatedFields.success) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
      message: 'لطفا خطاهای فرم را برطرف کنید.',
    };
  }
  
  // We'll analyze the first image
  const firstImage = validatedFields.data.images[0];

  let photoDataUri: string;
  try {
    const buffer = Buffer.from(await firstImage.arrayBuffer());
    photoDataUri = `data:${firstImage.type};base64,${buffer.toString('base64')}`;
  } catch (error) {
    return { message: 'خطا در پردازش تصویر.' };
  }

  try {
    const result = await analyzePropertyImage({ photoDataUri });
    
    // In a real app, you would save the property and its image URLs to a database here.
    // For now, we are just showing the success message and AI suggestions.
    // e.g., await db.createProperty({ ...validatedFields.data, features: result.suggestedFeatures });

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
