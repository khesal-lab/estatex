'use client';

import { Input } from '@/components/ui/input';
import { Search, Loader2 } from 'lucide-react';
import { Property } from '@/lib/property-data';
import PropertyCard from '@/components/property-card';
import { Button } from '@/components/ui/button';
import { useMemo, useEffect, useState, FormEvent } from 'react';
import { semanticSearch } from '@/ai/flows/semantic-search';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, getDocs, documentId } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import { useToast } from '@/hooks/use-toast';


export default function Home() {
  const firestore = useFirestore();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  
  const propertiesRef = useMemo(() => collection(firestore, 'properties'), [firestore]);
  const { data: allProperties, isLoading: isLoadingProperties } = useCollection<Property>(propertiesRef);

  const [userMap, setUserMap] = useState<Map<string, any>>(new Map());
  const [sortedProperties, setSortedProperties] = useState<Property[] | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    
    if (!searchQuery.trim()) {
      setSortedProperties(null);
      return;
    }
    
    if (!allProperties) {
      toast({
        variant: "destructive",
        title: t('home.search_error'),
        description: "Properties not loaded yet."
      });
      return;
    }

    setIsSearching(true);
    try {
      const searchProperties = allProperties.map(p => ({
        id: p.id,
        title: p.title[language] || p.title.fa,
        description: p.description?.[language] || p.description?.fa || '',
      }));

      const result = await semanticSearch({
        query: searchQuery,
        properties: searchProperties,
      });

      if (result && result.sortedIds) {
        const propertyMap = new Map(allProperties.map(p => [p.id, p]));
        const newSortedList = result.sortedIds.map(id => propertyMap.get(id)).filter(Boolean) as Property[];
        setSortedProperties(newSortedList);
      } else {
         toast({
            variant: "destructive",
            title: t('home.search_error'),
         });
         setSortedProperties(allProperties); // Fallback to showing all properties
      }
    } catch (error) {
      console.error("Semantic search failed:", error);
      toast({
        variant: "destructive",
        title: t('home.search_error'),
        description: error instanceof Error ? error.message : "An unknown error occurred.",
      });
      setSortedProperties(allProperties); // Fallback to showing all properties
    } finally {
      setIsSearching(false);
    }
  };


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
        <form onSubmit={handleSearch} className="relative w-full max-w-xl mx-auto my-8">
          <Input
            type="search"
            name="query"
            placeholder={t('home.search_placeholder')}
            className="w-full h-16 rounded-full bg-card border-2 border-border ps-6 pe-20 text-base shadow-md focus:border-primary/50 focus:ring-0"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <div className="absolute inset-y-0 end-0 flex items-center p-2">
            <Button type="submit" size="icon" className="h-12 w-12 rounded-full" disabled={isSearching} aria-label="Search">
              {isSearching ? <Loader2 className="h-6 w-6 animate-spin" /> : <Search className="h-6 w-6" />}
            </Button>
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
