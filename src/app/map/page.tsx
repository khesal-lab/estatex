import { Map as MapIcon } from 'lucide-react';

export default function MapPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] text-center">
      <MapIcon className="w-24 h-24 text-muted-foreground/50 mb-4" />
      <h1 className="text-3xl font-bold text-primary/80">صفحه نقشه</h1>
      <p className="mt-2 text-muted-foreground">این بخش در حال ساخت است.</p>
    </div>
  );
}
