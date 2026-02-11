'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { useFirestore } from '@/firebase/provider';
import { useCollection } from '@/firebase/firestore/use-collection';
import { Story as StoryData, User } from '@/lib/property-data';
import { collection, query, where, Timestamp, getDocs, documentId } from 'firebase/firestore';
import Image from 'next/image';
import { Loader2, X, ChevronLeft, ChevronRight, ArrowRight, Eye } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/context/language-context';

type StoryWithUser = StoryData & { user: Partial<User> };
type StoryGroup = { userId: string; user: Partial<User>; stories: StoryWithUser[] };

const StoryViewer = ({ groups, startIndex, onClose }: { groups: StoryGroup[], startIndex: number, onClose: () => void }) => {
    const { t } = useLanguage();
    const [currentGroupIndex, setCurrentGroupIndex] = useState(startIndex);
    const [currentStoryIndex, setCurrentStoryIndex] = useState(0);
    const [progress, setProgress] = useState(0);
    const timerRef = useRef<NodeJS.Timeout>();

    const currentGroup = groups[currentGroupIndex];
    const currentStory = currentGroup?.stories[currentStoryIndex];

    useEffect(() => {
        if (!currentStory) return;

        setProgress(0);
        const storyDuration = 5000; // 5 seconds per story

        const startTime = Date.now();
        timerRef.current = setInterval(() => {
            const elapsedTime = Date.now() - startTime;
            const newProgress = (elapsedTime / storyDuration) * 100;

            if (newProgress >= 100) {
                handleNextStory();
            } else {
                setProgress(newProgress);
            }
        }, 50);

        return () => {
            clearInterval(timerRef.current);
        };
    }, [currentStory]);

    const handleNextStory = () => {
        setProgress(100);
        clearInterval(timerRef.current);

        if (currentStoryIndex < currentGroup.stories.length - 1) {
            setCurrentStoryIndex(prev => prev + 1);
        } else {
            handleNextGroup();
        }
    };

    const handlePrevStory = () => {
        setProgress(0);
        clearInterval(timerRef.current);
        
        if (currentStoryIndex > 0) {
            setCurrentStoryIndex(prev => prev - 1);
        } else {
            handlePrevGroup();
        }
    };
    
    const handleNextGroup = () => {
        if (currentGroupIndex < groups.length - 1) {
            setCurrentGroupIndex(prev => prev + 1);
            setCurrentStoryIndex(0);
        } else {
            onClose(); // Close if it's the last story of the last group
        }
    };
    
    const handlePrevGroup = () => {
        if (currentGroupIndex > 0) {
            setCurrentGroupIndex(prev => prev - 1);
            setCurrentStoryIndex(0);
        }
    };

    if (!currentGroup || !currentStory) {
        return null;
    }

    return (
        <DialogContent className="max-w-md w-full h-[90vh] sm:h-[80vh] p-0 !rounded-2xl overflow-hidden !bg-black border-0">
             <div className="relative w-full h-full flex flex-col items-center justify-center bg-black">
                {/* Progress Bars */}
                <div className="absolute top-2 left-2 right-2 flex gap-1 z-20">
                    {currentGroup.stories.map((_, index) => (
                        <Progress
                            key={index}
                            value={index < currentStoryIndex ? 100 : (index === currentStoryIndex ? progress : 0)}
                            className="h-1 bg-white/30 [&>div]:bg-white"
                        />
                    ))}
                </div>

                {/* Header */}
                 <div className="absolute top-5 left-4 right-4 flex items-center justify-between z-20">
                    <div className="flex items-center gap-2">
                        <Avatar className="h-9 w-9 border-2 border-white">
                            <AvatarImage src={currentGroup.user.photoURL || undefined} />
                            <AvatarFallback>{currentGroup.user.displayName?.[0]}</AvatarFallback>
                        </Avatar>
                        <span className="text-white text-sm font-bold drop-shadow-md">{currentGroup.user.displayName}</span>
                    </div>
                    <Button variant="ghost" size="icon" className="h-9 w-9 text-white hover:bg-white/20" onClick={onClose}>
                        <X className="h-6 w-6" />
                    </Button>
                </div>

                {/* Main Content */}
                <div className="relative w-full h-full">
                     <Image src={currentStory.mediaUrl} alt="Story" fill className="object-contain" />
                </div>

                 {/* Navigation */}
                <div className="absolute inset-0 flex justify-between items-center z-10">
                    <button onClick={handlePrevStory} className="h-full w-1/3" aria-label="Previous Story" />
                    <button onClick={handleNextStory} className="h-full w-1/3" aria-label="Next Story" />
                </div>
                 <Button variant="ghost" size="icon" onClick={handlePrevGroup} disabled={currentGroupIndex === 0} className="absolute left-2 top-1/2 -translate-y-1/2 z-20 text-white bg-black/30 hover:bg-black/60"><ChevronLeft/></Button>
                <Button variant="ghost" size="icon" onClick={handleNextGroup} disabled={currentGroupIndex === groups.length - 1} className="absolute right-2 top-1/2 -translate-y-1/2 z-20 text-white bg-black/30 hover:bg-black/60"><ChevronRight/></Button>


                {/* Link to Property */}
                {currentStory.propertyId && (
                    <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20">
                        <Button asChild className="animate-pulse">
                            <Link href={`/property/${currentStory.propertyId}`} onClick={onClose}>
                                <Eye className="ms-2 h-5 w-5" />
                                {t('story_viewer.view_listing')}
                            </Link>
                        </Button>
                    </div>
                )}
            </div>
        </DialogContent>
    );
};


export function Stories() {
  const firestore = useFirestore();
  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [startIndex, setStartIndex] = useState(0);

  const storiesQuery = useMemo(() => query(
      collection(firestore, 'stories'), 
      where('expiresAt', '>', Timestamp.now()),
      // orderBy('createdAt', 'desc') // Cannot have inequality on one field and order by another
    ), [firestore]);
  const { data: stories } = useCollection<StoryData>(storiesQuery);

  useEffect(() => {
    if (!stories) return;

    const processStories = async () => {
        setIsLoading(true);
        const userIds = [...new Set(stories.map(s => s.userId))];
        if (userIds.length === 0) {
            setStoryGroups([]);
            setIsLoading(false);
            return;
        }
        
        const usersRef = collection(firestore, 'users');
        const usersQuery = query(usersRef, where(documentId(), 'in', userIds));
        const userSnap = await getDocs(usersQuery);
        const userMap = new Map<string, User>();
        userSnap.forEach(doc => userMap.set(doc.id, doc.data() as User));

        const groups = userIds.map(userId => {
            const userStories = stories.filter(s => s.userId === userId).sort((a, b) => b.createdAt.toMillis() - a.toMillis());
            const user = userMap.get(userId) || {};
            return { userId, user, stories: userStories.map(s => ({...s, user})) };
        }).filter(group => group.stories.length > 0);

        setStoryGroups(groups);
        setIsLoading(false);
    }
    processStories();
  }, [stories, firestore]);
  
  const handleOpenViewer = (index: number) => {
    setStartIndex(index);
    setIsViewerOpen(true);
  }

  if (isLoading) {
    return (
        <div className="h-10 w-auto px-2 flex items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
    );
  }

  if (storyGroups.length === 0) {
    return null; // Don't show anything if there are no stories
  }
  
  const stackedStories = storyGroups.slice(0, 4);

  return (
    <Dialog open={isViewerOpen} onOpenChange={setIsViewerOpen}>
        <div
          className="h-10 w-auto px-2 flex items-center justify-center"
          aria-label="Open Stories"
          role="button"
        >
          <div className="flex -space-x-4 rtl:space-x-reverse">
            {stackedStories.map((group, index) => (
              <button key={group.userId} onClick={() => handleOpenViewer(index)} className="focus:outline-none rounded-full focus:ring-2 focus:ring-primary focus:ring-offset-2">
                 <Avatar className="h-8 w-8 border-2 border-background ring-2 ring-pink-500">
                    <AvatarImage src={group.user.photoURL} alt={group.user.displayName?.fa} />
                    <AvatarFallback>{group.user.displayName?.fa?.[0]}</AvatarFallback>
                </Avatar>
              </button>
            ))}
            {storyGroups.length > stackedStories.length && (
              <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-background bg-muted text-xs font-medium text-muted-foreground ring-2 ring-gray-400">
                +{storyGroups.length - stackedStories.length}
              </div>
            )}
          </div>
        </div>
      
      {isViewerOpen && <StoryViewer groups={storyGroups} startIndex={startIndex} onClose={() => setIsViewerOpen(false)} />}
    </Dialog>
  );
}
