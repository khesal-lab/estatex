import { User } from 'lucide-react';

export default function ProfilePage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] text-center">
      <User className="w-24 h-24 text-muted-foreground/50 mb-4" />
      <h1 className="text-3xl font-bold text-primary/80">صفحه پروفایل</h1>
      <p className="mt-2 text-muted-foreground">این بخش در حال ساخت است.</p>
    </div>
  );
}
