'use client';

import { Input } from '@/components/ui/input';
import { Mic, Search, Loader2 } from 'lucide-react';
import { Property } from '@/lib/property-data';
import PropertyCard from '@/components/property-card';
import { Button } from '@/components/ui/button';
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { semanticSearch } from '@/ai/flows/semantic-search';
import { useCollection } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { useMemo } from 'react';
import { useLanguage } from '@/context/language-context';

type SearchState = {
  sortedIds: string[] | null;
  message?: string | null;
};

async function searchAction(prevState: SearchState, formData: FormData): Promise<SearchState> {
  const query = formData.get('query') as string;
  const allPropertiesJson = formData.get('allProperties') as string;
  const language = formData.get('language') as 'fa' | 'en' | 'ar' | 'tr' | 'ru';
  const allProperties: Property[] = JSON.parse(allPropertiesJson);

  if (!query || query.trim() === '') {
    return { sortedIds: null };
  }

  try {
    const searchProperties = allProperties.map(({ id, title, description }) => ({
      id,
      title: title[language] || title.fa,
      description: description?.[language] || description?.fa || '',
    }));

    const result = await semanticSearch({ query, properties: searchProperties });

    if (result && result.sortedIds && result.sortedIds.length > 0) {
      return { sortedIds: result.sortedIds };
    }
    return { sortedIds: [], message: 'جستجو نتیجه‌ای نداشت. لطفا عبارت دیگری را امتحان کنید.' };

  } catch (error) {
    console.error('Semantic search failed:', error);
    return { sortedIds: null, message: 'خطا در هنگام جستجوی هوشمند.' };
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
  const firestore = useFirestore();
  const { language } = useLanguage();
  
  const propertiesRef = useMemo(() => collection(firestore, 'properties'), [firestore]);
  const { data: allProperties, isLoading } = useCollection<Property>(propertiesRef);

  const initialState: SearchState = { sortedIds: null };
  const [state, formAction] = useActionState(searchAction, initialState);

  const displayedProperties = useMemo(() => {
    if (!allProperties) return [];
    if (!state.sortedIds) return allProperties;

    const propertyMap = new Map(allProperties.map(p => [p.id, p]));
    const sorted = state.sortedIds.map(id => propertyMap.get(id)).filter((p): p is Property => p !== undefined);
    const remaining = allProperties.filter(p => !state.sortedIds!.includes(p.id));
    
    return [...sorted, ...remaining];
  }, [state.sortedIds, allProperties]);
  
  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <main className="flex-grow p-4">
        <form action={formAction} className="relative mb-6">
          <input type="hidden" name="allProperties" value={JSON.stringify(allProperties || [])} />
          <input type="hidden" name="language" value={language} />
          <Input
            type="search"
            name="query"
            placeholder="مثلا: خانه حیاط دار نزدیک مرکز شهر"
            className="w-full bg-card ps-12 pe-20"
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
         {state.message && <p className="text-center text-muted-foreground my-4">{state.message}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {displayedProperties.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </div>
      </main>
    </div>
  );
}
