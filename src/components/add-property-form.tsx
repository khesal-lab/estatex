'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { createProperty, type State } from '@/app/add/actions';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import Image from 'next/image';
import { AlertCircle, CheckCircle, ImagePlus, Loader2, Sparkles } from 'lucide-react';
import { Badge } from './ui/badge';
import { useToast } from '@/hooks/use-toast';

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className="w-full" size="lg">
      {pending ? (
        <>
          <Loader2 className="ms-2 h-5 w-5 animate-spin" />
          در حال تحلیل و ثبت...
        </>
      ) : (
        <>
          <Sparkles className="ms-2 h-5 w-5" />
          ثبت و تحلیل هوشمند
        </>
      )}
    </Button>
  );
}

export default function AddPropertyForm() {
  const initialState: State = { message: null, errors: {} };
  const [state, dispatch] = useActionState(createProperty, initialState);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (state.message && state.errors) {
       toast({
        variant: "destructive",
        title: "خطا در ثبت آگهی",
        description: state.message,
      });
    } else if (state.message && state.features) {
       formRef.current?.reset();
       setImagePreview(null);
    }
  }, [state, toast]);


  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  if (state.features && state.features.length > 0) {
    return (
        <Card className="w-full">
            <CardHeader className="text-center">
                <CheckCircle className="mx-auto h-12 w-12 text-green-500" />
                <CardTitle className="text-2xl mt-4">آگهی با موفقیت ثبت شد!</CardTitle>
            </CardHeader>
            <CardContent>
                <p className="text-center text-muted-foreground mb-4">
                    ویژگی‌های پیشنهادی هوش مصنوعی برای آگهی شما:
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                    {state.features.map((feature, index) => (
                        <Badge key={index} variant="secondary" className="text-base px-3 py-1">{feature}</Badge>
                    ))}
                </div>
            </CardContent>
            <CardFooter className='flex-col gap-4'>
                <Button onClick={() => window.location.reload()} className="w-full">ثبت آگهی جدید</Button>
                <Button variant="outline" className="w-full" onClick={() => window.location.href='/'}>بازگشت به صفحه اصلی</Button>
            </CardFooter>
        </Card>
    );
  }


  return (
    <form ref={formRef} action={dispatch} className="space-y-6">
      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">عنوان</Label>
            <Input id="title" name="title" placeholder="مثلا: آپارتمان دوخوابه در سعادت آباد" required />
            {state.errors?.title && <p className="text-sm text-destructive">{state.errors.title}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="price">قیمت</Label>
            <Input id="price" name="price" placeholder="مثلا: ۲٬۵۰۰٬۰۰۰٬۰۰۰ تومان" required />
             {state.errors?.price && <p className="text-sm text-destructive">{state.errors.price}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">توضیحات</Label>
            <Textarea id="description" name="description" placeholder="توضیحاتی در مورد ملک بنویسید..." rows={4} />
             {state.errors?.description && <p className="text-sm text-destructive">{state.errors.description}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="image">تصویر ملک</Label>
            <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-dashed rounded-md">
              <div className="space-y-1 text-center">
                {imagePreview ? (
                  <Image src={imagePreview} alt="Preview" width={400} height={225} className="mx-auto rounded-md object-cover" />
                ) : (
                  <ImagePlus className="mx-auto h-12 w-12 text-muted-foreground" />
                )}
                <div className="flex text-sm text-muted-foreground justify-center">
                  <label htmlFor="image" className="relative cursor-pointer rounded-md font-medium text-primary focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 hover:text-primary/80">
                    <span>آپلود فایل</span>
                    <input id="image" name="image" type="file" className="sr-only" accept="image/*" onChange={handleImageChange} required />
                  </label>
                  <p className="ps-1">یا فایل را اینجا بکشید</p>
                </div>
                <p className="text-xs text-muted-foreground">PNG, JPG, GIF up to 10MB</p>
              </div>
            </div>
             {state.errors?.image && <p className="text-sm text-destructive">{state.errors.image}</p>}
          </div>
        </CardContent>
        <CardFooter>
            <SubmitButton />
        </CardFooter>
      </Card>
    </form>
  );
}
