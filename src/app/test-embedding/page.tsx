'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { testEmbeddingAction, type TestState } from './action';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {pending ? (
        <>
          <Loader2 className="ms-2 h-4 w-4 animate-spin" />
          در حال تست...
        </>
      ) : (
        'اجرای تست'
      )}
    </Button>
  );
}

export default function TestEmbeddingPage() {
  const initialState: TestState = {};
  const [state, formAction] = useFormState(testEmbeddingAction, initialState);

  return (
    <div className="container mx-auto max-w-2xl py-8 px-4">
      <h1 className="text-3xl font-bold mb-6 text-center">
        تست سرویس Embedding
      </h1>
      <p className="text-center text-muted-foreground mb-8">
        این صفحه به طور مستقیم تابع `generateEmbedding` را برای ایزوله کردن و رفع اشکال فراخوانی می‌کند.
      </p>

      <Card>
        <CardHeader>
          <CardTitle>ورودی تست</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="text-input">متن برای تبدیل به Embedding</Label>
              <Textarea
                id="text-input"
                name="text"
                rows={4}
                placeholder="یک متن دلخواه وارد کنید، مثلا: آپارتمان لوکس در شهرک غرب"
                defaultValue={state?.submittedText ?? 'آپارتمان لوکس در شهرک غرب'}
              />
            </div>
            <SubmitButton />
          </form>
        </CardContent>
      </Card>

      {(state.result || state.error) && (
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>نتیجه تست</CardTitle>
          </CardHeader>
          <CardContent>
            {state.result && (
              <div>
                <h3 className="font-semibold text-green-600">موفقیت</h3>
                <pre className="mt-2 w-full whitespace-pre-wrap rounded-md bg-muted p-4 text-sm" dir="ltr">
                  {JSON.stringify(state.result, null, 2)}
                </pre>
              </div>
            )}
            {state.error && (
              <div>
                <h3 className="font-semibold text-destructive">خطا</h3>
                <pre className="mt-2 w-full whitespace-pre-wrap rounded-md bg-destructive/10 p-4 text-sm text-destructive" dir="ltr">
                  {state.error}
                </pre>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
