'use client';

import { Input } from '@/components/ui/input';
import { Search, Loader2 } from 'lucide-react';
import { Property } from '@/lib/property-data';
import PropertyCard from '@/components/property-card';
import { useMemo, useEffect, useState, useActionState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, getDocs, documentId } from 'firebase/firestore';
import { getStorage, ref, getDownloadURL } from 'firebase/storage';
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

// Define a more specific type for properties that might have a similarity score
type PropertyWithSimilarity = Property & { similarity?: number };


export default function Home() {
  const firestore = useFirestore();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  
  const propertiesRef = useMemo(() => collection(firestore, 'properties'), [firestore]);
  const { data: allProperties, isLoading: isLoadingProperties } = useCollection<Property>(propertiesRef);

  const [userMap, setUserMap] = useState<Map<string, any>>(new Map());
  const [searchResults, setSearchResults] = useState<PropertyWithSimilarity[] | null>(null);
  const [currentQuery, setCurrentQuery] = useState('');
  const [propertiesWithImageUrls, setPropertiesWithImageUrls] = useState<Property[]>([]);
  
  const initialState: SearchState = { query: null, embedding: null, message: null };
  const [state, formAction] = useActionState(searchAction, initialState);

  const searchParams = useSearchParams();
  const transactionTypeFilter = searchParams.get('transactionType');

  useEffect(() => {
    if (!allProperties) return;

    const resolveImageUrls = async () => {
      const storage = getStorage();
      const updatedProperties = await Promise.all(
        allProperties.map(async (prop) => {
          if (prop.imageUrls && prop.imageUrls.length > 0) {
            try {
              const imageUrl = await getDownloadURL(ref(storage, prop.imageUrls[0]));
              return { ...prop, imageUrls: [imageUrl] };
            } catch (error) {
              console.error('Error getting download URL:', error);
              // Keep original (potentially broken) URL to avoid breaking the UI
              return prop;
            }
          }
          return prop;
        })
      );
      setPropertiesWithImageUrls(updatedProperties);
    };

    resolveImageUrls();
  }, [allProperties]);

  // This effect performs the hybrid search
  useEffect(() => {
    if (!state.query || !propertiesWithImageUrls) {
      setSearchResults(null);
      return;
    }

    // Hybrid Search Logic:
    // If query embedding is available, perform semantic search on items that have embeddings,
    // and a text search on items that don't.
    if (state.embedding) {
      // 1. Semantic search for properties with embeddings
      const semanticResults = allProperties
        .filter(p => p.embedding && p.embedding.length > 0) // Ensure property has an embedding
        .map(property => ({
          ...property,
          similarity: cosineSimilarity(state.embedding!, property.embedding!),
        }))
        .filter(item => item.similarity > 0.5) // Adjust threshold as needed
        .sort((a, b) => b.similarity - a.similarity);

      // 2. Text search for properties WITHOUT embeddings
      const lowerCaseQuery = state.query.toLowerCase();
      const textResults = allProperties
        .filter(p => !p.embedding || p.embedding.length === 0) // Find properties missing an embedding
        .filter(property => {
          const title = (property.title[language] || property.title.fa || '').toLowerCase();
          const description = (property.description?.[language] || property.description?.fa || '').toLowerCase();
          return title.includes(lowerCaseQuery) || description.includes(lowerCaseQuery);
        });

      // 3. Combine results, with semantic matches first
      setSearchResults([...semanticResults, ...textResults]);

    } else {
      // Fallback to simple text search on all properties if embedding generation failed for the query
      const lowerCaseQuery = state.query.toLowerCase();
      const filtered = allProperties.filter(property => {
        const title = (property.title[language] || property.title.fa || '').toLowerCase();
        const description = (property.description?.[language] || property.description?.fa || '').toLowerCase();
        return title.includes(lowerCaseQuery) || description.includes(lowerCaseQuery);
      });
      setSearchResults(filtered);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, allProperties, language]);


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
    const propertiesToList = searchResults ?? propertiesWithImageUrls ?? [];
    
    // Apply filters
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
  }, [searchResults, propertiesWithImageUrls, userMap, transactionTypeFilter]);
  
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
            // Manually reset state for empty query
            // This is a workaround because useFormState doesn't automatically clear on empty submission
            setSearchResults(null);
            // We can call the action with an empty FormData to clear its state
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
      </div>
    </div>
  );
}
