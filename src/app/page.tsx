'use client';

import { Input } from '@/components/ui/input';
import { Search, Loader2, Mic, Square } from 'lucide-react';
import { Property } from '@/lib/property-data';
import PropertyCard from '@/components/property-card';
import { useMemo, useEffect, useState, useActionState, Suspense, useRef, startTransition } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, getDocs, documentId } from 'firebase/firestore';
import { useFirestore, useAnalytics } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import { useToast } from '@/hooks/use-toast';
import { useFormStatus } from 'react-dom';
import { searchAction, type SearchState } from './search-action';
import { useSearchParams } from 'next/navigation';
import { logCustomEvent } from '@/firebase/analytics';
import { cn } from '@/lib/utils';


function SearchButton({ isRecording, onToggleRecording }: { isRecording: boolean, onToggleRecording: () => void }) {
  const { pending } = useFormStatus();
  
  return (
    <button 
      type="button" 
      onClick={(e) => {
        if (!pending) onToggleRecording();
      }}
      className={cn(
        "h-12 w-12 rounded-full grid place-items-center transition-all duration-300 shadow-lg",
        isRecording ? "bg-destructive text-white scale-110 animate-pulse" : "bg-primary text-primary-foreground hover:scale-105"
      )} 
      disabled={pending} 
      aria-label="Voice Search"
    >
      {pending ? (
        <Loader2 className="h-6 w-6 animate-spin" />
      ) : isRecording ? (
        <Square className="h-5 w-5 fill-current" />
      ) : (
        <Mic className="h-6 w-6" />
      )}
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

/**
 * Standardized embedding parser for version 2026.
 * Handles Native Vectors, Arrays, and legacy CSV strings.
 */
export function parseEmbedding(emb: any): number[] {
  if (!emb) return [];
  
  // 1. Handle Firestore Native VectorValue
  if (emb && typeof emb === 'object') {
    if (typeof emb.toArray === 'function') return emb.toArray();
    if (Array.isArray(emb.values)) return emb.values.map((v: any) => Number(v));
  }
  
  // 2. Handle plain arrays
  if (Array.isArray(emb)) {
    return emb.map(v => Number(v));
  }
  
  // 3. Handle legacy comma-separated strings
  if (typeof emb === 'string') {
    return emb.split(',').map(v => Number(v.trim())).filter(v => !isNaN(v));
  }
  
  return [];
}

type PropertyWithSimilarity = Property & { similarity?: number };


function HomeContent() {
  const firestore = useFirestore();
  const analytics = useAnalytics();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  
  const propertiesRef = useMemo(() => query(collection(firestore, 'properties'), where('status', '==', 'published')), [firestore]);
  const { data: rawProperties, isLoading: isLoadingProperties } = useCollection<Property>(propertiesRef);

  // Filter out expired properties (older than 30 days) - Standard version 2026
  const allProperties = useMemo(() => {
    if (!rawProperties) return null;
    const now = new Date();
    const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;
    
    return rawProperties.filter(p => {
      const safeDate = p.createdAt && typeof p.createdAt.toDate === 'function' 
        ? p.createdAt.toDate() 
        : (p.createdAt as any)?.seconds 
          ? new Date((p.createdAt as any).seconds * 1000) 
          : null;

      if (!safeDate) return true; // Keep if no date available for safety
      return now.getTime() <= (safeDate.getTime() + thirtyDaysInMs);
    });
  }, [rawProperties]);

  const [userMap, setUserMap] = useState<Map<string, any>>(new Map());
  const [searchResults, setSearchResults] = useState<PropertyWithSimilarity[] | null>(null);
  const [currentQuery, setCurrentQuery] = useState('');
  
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const initialState: SearchState = { query: null, embedding: null, message: null };
  const [state, formAction] = useActionState(searchAction, initialState);

  const searchParams = useSearchParams();
  const transactionTypeFilter = searchParams.get('transactionType');

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (audioInputRef.current && formRef.current) {
            audioInputRef.current.value = reader.result as string;
            const formData = new FormData(formRef.current);
            startTransition(() => {
              formAction(formData);
            });
          }
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Recording error:", err);
      toast({ variant: 'destructive', title: t('add_property_form.error_speech_unsupported_title') });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const toggleRecording = () => {
    if (isRecording) stopRecording();
    else startRecording();
  };

  useEffect(() => {
    if (state.query !== null) {
      setCurrentQuery(state.query || '');
    }

    if (!state.query && !state.embedding) {
      setSearchResults(null);
      return;
    }

    if (state.embedding && allProperties) {
      const lowerCaseQuery = (state.query || '').toLowerCase();
      
      const results = allProperties
        .map(property => {
          let similarity = 0;
          const embeddingValues = parseEmbedding(property.embedding);
          if (embeddingValues.length > 0) {
            similarity = cosineSimilarity(state.embedding!, embeddingValues);
          }
          
          const title = (property.title[language] || property.title.fa || '').toLowerCase();
          const description = (property.description?.[language] || property.description?.fa || '').toLowerCase();
          const hasTextMatch = lowerCaseQuery && (title.includes(lowerCaseQuery) || description.includes(lowerCaseQuery));

          if (similarity > 0.5 || hasTextMatch) {
            const finalSimilarity = similarity > 0 ? similarity : 0.51;
            return { ...property, similarity: finalSimilarity };
          }
          return null;
        })
        .filter((p): p is PropertyWithSimilarity => p !== null)
        .sort((a, b) => (b.similarity || 0) - (a.similarity || 0));

      setSearchResults(results);
    } else if (state.query && allProperties) {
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
      logCustomEvent(analytics, 'error_search', {
        message: state.message,
        query: state.query,
        has_embedding: !!state.embedding
      });

      toast({
        variant: "destructive",
        title: t('home.search_error'),
        description: state.message,
      });
    }
  }, [state.message, state.query, state.embedding, toast, t, analytics]);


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
        <form 
          ref={formRef}
          action={(formData) => {
            const queryValue = formData.get('query') as string;
            startTransition(() => {
              if (!queryValue.trim() && !formData.get('audioDataUri')) {
                setSearchResults(null);
                const emptyFormData = new FormData();
                formAction(emptyFormData);
              } else {
                formAction(formData);
              }
            });
          }} 
          className="relative w-full max-w-xl mx-auto my-4"
        >
          <Input
            type="search"
            name="query"
            value={currentQuery}
            onChange={(e) => setCurrentQuery(e.target.value)}
            placeholder={isRecording ? t('add_property_form.voice_listening') : t('home.search_placeholder')}
            className={cn(
              "w-full h-16 rounded-full bg-card ps-6 pe-20 text-base shadow-lg border-none focus:outline-none transition-all",
              isRecording && "ring-2 ring-destructive/20 bg-destructive/5"
            )}
          />
          <input type="hidden" name="audioDataUri" ref={audioInputRef} />
          <div className="absolute inset-y-0 end-0 flex items-center p-2">
            <SearchButton isRecording={isRecording} onToggleRecording={toggleRecording} />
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