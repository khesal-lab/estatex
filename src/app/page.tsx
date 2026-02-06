'use client';

import { Input } from '@/components/ui/input';
import { Search, Loader2 } from 'lucide-react';
import { Property } from '@/lib/property-data';
import PropertyCard from '@/components/property-card';
import { useMemo, useEffect, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, getDocs, documentId } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import { useToast } from '@/hooks/use-toast';
import { useFormState, useFormStatus } from 'react-dom';
import { searchAction, type SearchState } from './search-action';


// Cosine Similarity function for vector comparison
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


function SearchButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="h-12 w-12 rounded-full bg-primary text-primary-foreground grid place-items-center" disabled={pending} aria-label="Search">
      {pending ? <Loader2 className="h-6 w-6 animate-spin" /> : <Search className="h-6 w-6" />}
    </button>
  );
}


export default function Home() {
  const firestore = useFirestore();
  const { t } = useLanguage();
  const { toast } = useToast();
  
  const propertiesRef = useMemo(() => collection(firestore, 'properties'), [firestore]);
  const { data: allProperties, isLoading: isLoadingProperties } = useCollection<Property>(propertiesRef);

  const [userMap, setUserMap] = useState<Map<string, any>>(new Map());
  const [sortedProperties, setSortedProperties] = useState<Property[] | null>(null);
  const [currentQuery, setCurrentQuery] = useState('');
  
  // useFormState hook to manage search
  const initialState: SearchState = { queryEmbedding: null, message: null };
  const [state, formAction] = useFormState(searchAction, initialState);

  // This effect performs the client-side vector search
  useEffect(() => {
    // If there's no query embedding, we show the default list (all properties)
    if (!state.queryEmbedding) {
      setSortedProperties(null); // Use null to indicate no search is active
      return;
    }
    
    if (state.queryEmbedding && allProperties) {
      const queryEmbedding = state.queryEmbedding;

      const scoredProperties = allProperties
        .map(property => ({
          property,
          // Ensure property has an embedding before calculating
          score: property.embedding ? cosineSimilarity(queryEmbedding, property.embedding) : 0
        }))
        .filter(item => item.score > 0.3); // Threshold to filter out irrelevant results

      // Sort by score descending
      scoredProperties.sort((a, b) => b.score - a.score);

      const newSortedList = scoredProperties.map(item => item.property);
      setSortedProperties(newSortedList);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.queryEmbedding, allProperties]);


  // Effect for showing error messages from the action
  useEffect(() => {
    if (state.message) {
      toast({
        variant: "destructive",
        title: t('home.search_error'),
        description: state.message,
      });
    }
  }, [state.message, toast, t]);


  useEffect(() => {
    if (!allProperties || allProperties.length === 0) return;

    const fetchUsers = async () => {
      const userIds = [...new Set(allProperties.map(p => p.userId).filter(Boolean))];
      if (userIds.length === 0) return;

      try {
        const usersRef = collection(firestore, 'users');
        // Firestore 'in' query is limited to 30 elements in recent SDKs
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
  
  if (isLoadingProperties) {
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
        <form action={(formData) => {
          const query = formData.get('query') as string;
          setCurrentQuery(query);
          formAction(formData);
        }} className="relative w-full max-w-xl mx-auto my-8">
          <Input
            type="search"
            name="query"
            value={currentQuery}
            onChange={(e) => setCurrentQuery(e.target.value)}
            placeholder={t('home.search_placeholder')}
            className="w-full h-16 rounded-full bg-card border-2 border-border ps-6 pe-20 text-base shadow-md focus:border-primary/50 focus:ring-0"
          />
          <div className="absolute inset-y-0 end-0 flex items-center p-2">
            <SearchButton />
          </div>
        </form>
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
