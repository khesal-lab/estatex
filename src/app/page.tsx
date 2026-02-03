import { Input } from '@/components/ui/input';
import { Mic, Search } from 'lucide-react';
import { properties } from '@/lib/property-data';
import PropertyCard from '@/components/property-card';
import { Button } from '@/components/ui/button';

export default function Home() {
  return (
    <div className="flex flex-col min-h-screen">
      <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-sm p-4 border-b">
        <div className="relative">
          <Input
            type="search"
            placeholder="جستجو..."
            className="w-full bg-card pe-10"
          />
          <div className="absolute inset-y-0 start-0 flex items-center p-2">
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <Mic className="h-5 w-5 text-muted-foreground" />
            </Button>
          </div>
           <div className="absolute inset-y-0 end-0 flex items-center p-2">
             <Search className="h-5 w-5 text-muted-foreground" />
           </div>
        </div>
      </header>

      <main className="flex-grow p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {properties.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </div>
      </main>
    </div>
  );
}
