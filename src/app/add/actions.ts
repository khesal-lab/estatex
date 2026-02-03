'use server';

import { analyzePropertyImage } from '@/ai/flows/analyze-property-image';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { getStorage, ref, uploadString, getDownloadURL } from 'firebase/storage';

const MAX_FILES = 6;
const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB

const FormSchema = z.object({
  title: z.string().min(3, { message: 'عنوان باید حداقل ۳ کاراکتر باشد.' }),
  price: z.string().min(1, { message: 'لطفا قیمت را وارد کنید.' }),
  description: z.string().optional(),
  userId: z.string(),
  images: z
    .array(z.string()) // Array of data URIs
    .min(1, 'لطفا حداقل یک تصویر انتخاب کنید.')
    .max(MAX_FILES, `شما می‌توانید حداکثر ${MAX_FILES} تصویر آپلود کنید.`),
});


export type State = {
  errors?: {
    title?: string[];
    price?: string[];
    description?: string[];
    images?: string[];
    userId?: string[];
  };
  message?: string | null;
  features?: string[];
};

async function uploadImages(images: string[], userId: string): Promise<string[]> {
    const { firebaseApp } = initializeFirebase();
    const storage = getStorage(firebaseApp);
    const imageUrls: string[] = [];

    for (const image of images) {
        const imageRef = ref(storage, `properties/${userId}/${Date.now()}-${Math.random()}`);
        const snapshot = await uploadString(image, 'data_url');
        const downloadURL = await getDownloadURL(snapshot.ref);
        imageUrls.push(downloadURL);
    }
    return imageUrls;
}

export async function createProperty(prevState: State, formData: FormData): Promise<State> {
  const imageUris = JSON.parse(formData.get('imagesDataUrl') as string || '[]');
  const userId = formData.get('userId') as string;
  
  const validatedFields = FormSchema.safeParse({
    title: formData.get('title'),
    price: formData.get('price'),
    description: formData.get('description'),
    images: imageUris,
    userId: userId,
  });

  if (!validatedFields.success) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
      message: 'لطفا خطاهای فرم را برطرف کنید.',
    };
  }

  if (!userId) {
    return { message: 'برای ثبت آگهی باید ابتدا وارد شوید.' };
  }
  
  const { title, price, description, images } = validatedFields.data;

  try {
    const imageUrls = await uploadImages(images, userId);
    
    const result = await analyzePropertyImage({ photoDataUri: images[0] });

    const { firestore } = initializeFirebase();
    await addDoc(collection(firestore, 'properties'), {
        userId,
        title,
        price,
        description,
        features: result.suggestedFeatures,
        imageUrls,
        createdAt: serverTimestamp(),
    });

    revalidatePath('/add');
    revalidatePath('/');
    
    return {
      message: 'آگهی با موفقیت ثبت و تحلیل شد!',
      features: result.suggestedFeatures,
    };
  } catch (e: any) {
    console.error('Error creating property:', e);
    let errorMessage = 'یک خطای پیش‌بینی نشده رخ داد.';
    if (e.code) {
        switch (e.code) {
            case 'storage/unauthorized':
                errorMessage = 'شما مجوز آپلود تصاویر را ندارید. این مشکل معمولاً به دلیل پیکربندی ناقص قوانین امنیتی Firebase Storage رخ می‌دهد. لطفاً مطمئن شوید که قوانین اجازه نوشتن برای کاربران احراز هویت شده را می‌دهند.';
                break;
            case 'permission-denied':
                errorMessage = 'شما مجوز ثبت آگهی در پایگاه داده را ندارید. این مشکل به دلیل قوانین امنیتی Firestore است. لطفا مطمئن شوید که با حساب کاربری صحیح وارد شده‌اید.';
                break;
            default:
                errorMessage = e.message || String(e);
        }
    } else if (e instanceof Error) {
        errorMessage = e.message;
    } else {
        errorMessage = String(e);
    }
    return { message: errorMessage };
  }
}
