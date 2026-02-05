'use client';

import { Input } from '@/components/ui/input';
import { Mic, Search, Loader2 } from 'lucide-react';
import { Property } from '@/lib/property-data';
import PropertyCard from '@/components/property-card';
import { Button } from '@/components/ui/button';
import { useActionState, useMemo, useEffect, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { generateEmbedding } from '@/ai/flows/generate-embedding';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, getDocs, documentId } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';

// The new search state holds the query embedding
type SearchState = {
  queryEmbedding: number[] | null;
  message?: string | null;
};

// The action now only generates an embedding for the query
async function searchAction(prevState: SearchState, formData: FormData): Promise<SearchState> {
  const query = formData.get('query') as string;

  if (!query || query.trim() === '') {
    return { queryEmbedding: null, message: null }; // Reset search
  }

  try {
    const queryEmbedding = await generateEmbedding(query);
    if (!queryEmbedding) {
        return { queryEmbedding: null, message: 'home.search_error' };
    }
    return { queryEmbedding, message: null };

  } catch (error) {
    console.error('Embedding generation failed:', error);
    return { queryEmbedding: null, message: 'home.search_error' };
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

// Helper function to calculate cosine similarity on the client
function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length !== vecB.length) {
    return 0;
  }
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}


export default function Home() {
  const firestore = useFirestore();
  const { t } = useLanguage();
  
  const propertiesRef = useMemo(() => collection(firestore, 'properties'), [firestore]);
  const { data: allProperties, isLoading } = useCollection<Property>(propertiesRef);

  const [userMap, setUserMap] = useState<Map<string, any>>(new Map());
  const [sortedProperties, setSortedProperties] = useState<Property[] | null>(null);

  const initialState: SearchState = { queryEmbedding: null, message: null };
  const [state, formAction] = useActionState(searchAction, initialState);

  // This effect performs the client-side vector search
  useEffect(() => {
    // If there's no query embedding, reset the sorted list
    if (!state.queryEmbedding || !allProperties) {
      setSortedProperties(null);
      return;
    }

    const queryEmbedding = state.queryEmbedding;

    // 1. Calculate similarity for each property that has an embedding
    const propertiesWithScores = allProperties
      .map(p => ({
        property: p,
        score: p.embedding ? cosineSimilarity(queryEmbedding, p.embedding) : -1,
      }));

    // 2. Sort by score descending
    propertiesWithScores.sort((a, b) => b.score - a.score);
    
    // 3. Create the final sorted list
    const finalSortedList = propertiesWithScores.map(item => item.property);

    setSortedProperties(finalSortedList);

  }, [state.queryEmbedding, allProperties]);


  useEffect(() => {
    if (!allProperties || allProperties.length === 0) return;

    const fetchUsers = async () => {
      const userIds = [...new Set(allProperties.map(p => p.userId).filter(Boolean))];
      if (userIds.length === 0) return;

      try {
        const usersRef = collection(firestore, 'users');
        const q = query(usersRef, where(documentId(), 'in', userIds.slice(0, 30)));
        const userSnap = await getDocs(q);
        const newUserMap = new Map();
        userSnap.forEach(doc => {
            newUserMap.set(doc.id, doc.data());
        });
        setUserMap(newUserMap);
      } catch (error) {
        console.error("Error fetching user data:", error);
      }
    };

    fetchUsers();
  }, [allProperties, firestore]);

  const displayedProperties = useMemo(() => {
    const propertiesToList = sortedProperties ?? allProperties ?? [];
    
    return propertiesToList.map(prop => ({
      ...prop,
      creatorPhotoURL: userMap.get(prop.userId)?.photoURL,
      creatorDisplayName: userMap.get(prop.userId)?.displayName,
    }));
  }, [sortedProperties, allProperties, userMap]);
  
  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  
  const noResults = sortedProperties !== null && sortedProperties.length === 0;

  return (
    <div className="flex flex-col">
      <main className="flex-grow p-4">
        <form action={formAction} className="relative mb-6">
          <Input
            type="search"
            name="query"
            placeholder={t('home.search_placeholder')}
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
         {state.message && <p className="text-center text-muted-foreground my-4">{t(state.message)}</p>}
         {noResults && <p className="text-center text-muted-foreground my-4">{t('home.search_no_results')}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {displayedProperties.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </div>
      </main>
    </div>
  );
}
