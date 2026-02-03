'use client';

import { Input } from '@/components/ui/input';
import { Mic, Search, Loader2 } from 'lucide-react';
import { properties as allProperties, Property } from '@/lib/property-data';
import PropertyCard from '@/components/property-card';
import { Button } from '@/components/ui/button';
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { semanticSearch } from '@/ai/flows/semantic-search';

type SearchState = {
  properties: Property[];
  message?: string | null;
};

async function searchAction(prevState: SearchState, formData: FormData): Promise<SearchState> {
  const query = formData.get('query') as string;

  if (!query || query.trim() === '') {
    return { properties: allProperties };
  }

  try {
    const searchProperties = allProperties.map(({ id, title, description }) => ({
      id,
      title,
      description: description || '',
    }));

    const result = await semanticSearch({ query, properties: searchProperties });

    if (result && result.sortedIds && result.sortedIds.length > 0) {
      const sortedProperties = result.sortedIds
        .map(id => allProperties.find(p => p.id === id))
        .filter((p): p is Property => p !== undefined);

      const remainingProperties = allProperties.filter(p => !result.sortedIds.includes(p.id));

      return { properties: [...sortedProperties, ...remainingProperties] };
    }
    return { properties: [], message: 'جستجو نتیجه‌ای نداشت. لطفا عبارت دیگری را امتحان کنید.' };

  } catch (error) {
    console.error('Semantic search failed:', error);
    return { properties: allProperties, message: 'خطا در هنگام جستجوی هوشمند.' };
  }
}

function SearchButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="ghost" size="icon" className="h-10 w-10" disabled={pending} aria-label="Search">
      {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5 text-muted-foreground" />}
    </Button>
  );
}

export default function Home() {
  const initialState: SearchState = { properties: allProperties };
  const [state, formAction] = useActionState(searchAction, initialState);

  return (
    <div className="flex flex-col min-h-screen">
      <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-sm p-4 border-b">
        <form action={formAction} className="relative">
          <Input
            type="search"
            name="query"
            placeholder="مثلا: خانه حیاط دار نزدیک مرکز شهر"
            className="w-full bg-card pe-20"
          />
          <div className="absolute inset-y-0 start-0 flex items-center p-2">
            <Button variant="ghost" size="icon" className="h-8 w-8" type="button" aria-label="Voice Search">
              <Mic className="h-5 w-5 text-muted-foreground" />
            </Button>
          </div>
          <div className="absolute inset-y-0 end-0 flex items-center p-2">
            <SearchButton />
          </div>
        </form>
      </header>

      <main className="flex-grow p-4">
         {state.message && <p className="text-center text-muted-foreground my-4">{state.message}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {state.properties.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </div>
      </main>
    </div>
  );
}
