'use client';

import { Input } from '@/components/ui/input';
import { Search, Loader2 } from 'lucide-react';
import { Property } from '@/lib/property-data';
import PropertyCard from '@/components/property-card';
import { useMemo, useEffect, useState, useActionState, Suspense } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, getDocs, documentId } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import { useToast } from '@/hooks/use-toast';
import { useFormStatus } from 'react-dom';
import { searchAction, type SearchState } from './search-action';
import { useSearchParams } from 'next/navigation';


function SearchButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="h-12 w-12 rounded-full bg-primary text-primary-foreground grid place-items-center" disabled={pending} aria-label="Search">
      {pending ? <Loader2 className="h-6 w-6 animate-spin" /> : <Search className="h-6 w-6" />}
    </button>
  );
}

function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length === 0 || vecA.length !== vecB.length) {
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

function parseEmbedding(emb: any): number[] {
  if (!emb) return [];
  if (typeof emb === 'string') {
    return emb.split(',').map(Number);
  }
  if (Array.isArray(emb)) return emb;
  if (emb?.values && Array.isArray(emb.values)) return emb.values;
  return [];
}

type PropertyWithSimilarity = Property & { similarity?: number };


function HomeContent() {
  const firestore = useFirestore();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  
  // Only fetch properties that are approved and published
  const propertiesRef = useMemo(() => query(collection(firestore, 'properties'), where('status', '==', 'published')), [firestore]);
  const { data: allProperties, isLoading: isLoadingProperties } = useCollection<Property>(propertiesRef);

  const [userMap, setUserMap] = useState<Map<string, any>>(new Map());
  const [searchResults, setSearchResults] = useState<PropertyWithSimilarity[] | null>(null);
  const [currentQuery, setCurrentQuery] = useState('');
  
  const initialState: SearchState = { query: null, embedding: null, message: null };
  const [state, formAction] = useActionState(searchAction, initialState);

  const searchParams = useSearchParams();
  const transactionTypeFilter = searchParams.get('transactionType');

  useEffect(() => {
    if (!state.query || !allProperties) {
      setSearchResults(null);
      return;
    }

    if (state.embedding) {
      const lowerCaseQuery = state.query.toLowerCase();
      
      const results = allProperties
        .map(property => {
          let similarity = 0;
          // Calculate semantic similarity from parsed embedding
          const embeddingValues = parseEmbedding(property.embedding);
          if (embeddingValues.length > 0) {
            similarity = cosineSimilarity(state.embedding!, embeddingValues);
          }
          
          // Check text match as fallback/complement
          const title = (property.title[language] || property.title.fa || '').toLowerCase();
          const description = (property.description?.[language] || property.description?.fa || '').toLowerCase();
          const hasTextMatch = title.includes(lowerCaseQuery) || description.includes(lowerCaseQuery);

          if (similarity > 0.5 || hasTextMatch) {
            // If it's a text match only, give it a baseline similarity if not semantic
            const finalSimilarity = similarity > 0 ? similarity : 0.51;
            return { ...property, similarity: finalSimilarity };
          }
          return null;
        })
        .filter((p): p is PropertyWithSimilarity => p !== null)
        .sort((a, b) => (b.similarity || 0) - (a.similarity || 0));

      setSearchResults(results);

    } else {
      const lowerCaseQuery = state.query.toLowerCase();
      const filtered = allProperties.filter(property => {
        const title = (property.title[language] || property.title.fa || '').toLowerCase();
        const description = (property.description?.[language] || property.description?.fa || '').toLowerCase();
        return title.includes(lowerCaseQuery) || description.includes(lowerCaseQuery);
      });
      setSearchResults(filtered);
    }
  }, [state, allProperties, language]);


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
    const propertiesToList = searchResults ?? allProperties ?? [];
    
    const filteredProperties = propertiesToList.filter(prop => {
      if (!transactionTypeFilter || transactionTypeFilter === 'all') {
        return true;
      }
      return prop.transactionType === transactionTypeFilter;
    });

    return filteredProperties.map(prop => ({
      ...prop,
      creatorPhotoURL: userMap.get(prop.userId)?.photoURL,
      creatorDisplayName: userMap.get(prop.userId)?.displayName,
    }));
  }, [searchResults, allProperties, userMap, transactionTypeFilter]);
  
  if (isLoadingProperties) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  
  const noResults = searchResults !== null && searchResults.length === 0;

  return (
    <div className="flex flex-col">
      <div className="flex-grow p-4">
        <form action={(formData) => {
          const queryValue = formData.get('query') as string;
          setCurrentQuery(queryValue);
          if (!queryValue.trim()) {
            setSearchResults(null);
            const emptyFormData = new FormData();
            formAction(emptyFormData);
          } else {
            formAction(formData);
          }
        }} className="relative w-full max-w-xl mx-auto my-4">
          <Input
            type="search"
            name="query"
            value={currentQuery}
            onChange={(e) => setCurrentQuery(e.target.value)}
            placeholder={t('home.search_placeholder')}
            className="w-full h-16 rounded-full bg-card ps-6 pe-20 text-base shadow-lg border-none outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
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
      </div>
    </div>
  );
}


export default function Home() {
  return (
    <Suspense fallback={<div className="flex justify-center items-center h-screen"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
      <HomeContent />
    </Suspense>
  )
}
