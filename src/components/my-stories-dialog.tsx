'use client';

import React, { useState, useMemo, useRef, ChangeEvent } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from '@/components/ui/button';
import { Card, CardContent } from './ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { useLanguage } from '@/context/language-context';
import { useUser, useFirestore, useStorage } from '@/firebase/provider';
import { useCollection } from '@/firebase/firestore/use-collection';
import { Property, Story } from '@/lib/property-data';
import { collection, addDoc, deleteDoc, doc, serverTimestamp, Timestamp, query, where, getCountFromServer } from 'firebase/firestore';
import { ref, uploadString, getDownloadURL, deleteObject } from 'firebase/storage';
import { v4 as uuidv4 } from 'uuid';
import { useToast } from '@/hooks/use-toast';
import { Loader2, PlusCircle, Trash2, Camera, Link as LinkIcon, AlertTriangle } from 'lucide-react';
import Image from 'next/image';
import { formatDistanceToNow } from 'date-fns';
import { fa, enUS, ar, tr, ru } from 'date-fns/locale';

const dateLocales: { [key: string]: Locale } = { fa, en: enUS, ar, tr, ru };

function UploadStoryForm({ onUploadSuccess }: { onUploadSuccess: () => void }) {
    const { t } = useLanguage();
    const { user } = useUser();
    const firestore = useFirestore();
    const storage = useStorage();
    const { toast } = useToast();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
    const [isUploading, setIsUploading] = useState(false);
    
    const userPropertiesRef = useMemo(() => user ? query(collection(firestore, 'properties'), where('userId', '==', user.uid)) : null, [user, firestore]);
    const { data: properties, isLoading: isLoadingProperties } = useCollection<Property>(userPropertiesRef);

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) {
            if (selectedFile.size > 5 * 1024 * 1024) { // 5MB limit
                toast({ variant: 'destructive', title: t('profile.avatar_error_title'), description: t('profile.avatar_error_size') });
                return;
            }
            setFile(selectedFile);
            setPreview(URL.createObjectURL(selectedFile));
        }
    };
    
    const handleUpload = async () => {
        if (!file || !user) return;

        setIsUploading(true);
        try {
            // 1. Check daily limit (3 stories per 24 hours)
            const oneDayAgo = Timestamp.fromMillis(Date.now() - 24 * 60 * 60 * 1000);
            const userStoriesQuery = query(collection(firestore, 'stories'), where('userId', '==', user.uid), where('createdAt', '>', oneDayAgo));
            const snapshot = await getCountFromServer(userStoriesQuery);
            if (snapshot.data().count >= 3) {
                toast({ variant: 'destructive', title: t('profile.story_limit_reached'), description: t('profile.story_limit_desc') });
                setIsUploading(false);
                return;
            }

            // 2. Upload to storage
            const storyId = uuidv4();
            const storagePath = `stories/${user.uid}/${storyId}`;
            const storageRef = ref(storage, storagePath);
            await uploadString(storageRef, preview!, 'data_url');
            const mediaUrl = await getDownloadURL(storageRef);

            // 3. Save to Firestore
            const expiresAt = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);
            await addDoc(collection(firestore, 'stories'), {
                userId: user.uid,
                mediaUrl,
                mediaType: file.type.startsWith('video') ? 'video' : 'image',
                createdAt: serverTimestamp(),
                expiresAt,
                ...(selectedPropertyId && { propertyId: selectedPropertyId })
            });

            toast({ title: t('profile.story_upload_success') });
            onUploadSuccess();
            setFile(null);
            setPreview(null);
            setSelectedPropertyId('');
        } catch (error: any) {
            console.error("Story upload failed:", error);
            toast({ variant: 'destructive', title: t('profile.story_upload_fail'), description: error.message });
        } finally {
            setIsUploading(false);
        }
    };
    
    if (!preview) {
        return (
            <Card className="border-dashed">
                <CardContent className="p-6 text-center">
                    <input type="file" accept="image/*,video/*" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
                    <Button onClick={() => fileInputRef.current?.click()} variant="outline" className="w-full">
                        <Camera className="ms-2 h-4 w-4" />
                        {t('profile.select_story_file')}
                    </Button>
                    <p className="text-xs text-muted-foreground mt-2">{t('profile.file_limit_desc')}</p>
                </CardContent>
            </Card>
        );
    }
    
    return (
        <div className="space-y-4">
            <div className="relative aspect-[9/16] w-full max-w-xs mx-auto rounded-lg overflow-hidden border">
                {file?.type.startsWith('video') ? (
                    <video src={preview} controls autoPlay loop className="w-full h-full object-cover" />
                ) : (
                    <Image src={preview} alt="Story preview" fill className="object-cover" />
                )}
            </div>
            <div className="space-y-2">
                <Label htmlFor="link-property">{t('profile.link_to_property')}</Label>
                <Select value={selectedPropertyId} onValueChange={setSelectedPropertyId} disabled={isLoadingProperties}>
                    <SelectTrigger id="link-property">
                        <SelectValue placeholder={t('profile.select_property_optional')} />
                    </SelectTrigger>
                    <SelectContent>
                        {properties?.map(prop => (
                            <SelectItem key={prop.id} value={prop.id}>{prop.title.fa || prop.title.en}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className='flex gap-2'>
                <Button variant="outline" onClick={() => { setFile(null); setPreview(null); }} className="flex-1">{t('profile.cancel')}</Button>
                <Button onClick={handleUpload} disabled={isUploading} className="flex-1">
                    {isUploading ? <Loader2 className="ms-2 h-4 w-4 animate-spin" /> : <PlusCircle className="ms-2 h-4 w-4" />}
                    {t('profile.upload')}
                </Button>
            </div>
        </div>
    );
}


export default function MyStoriesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, language } = useLanguage();
  const { user } = useUser();
  const firestore = useFirestore();
  const storage = useStorage();
  const { toast } = useToast();
  
  const [isAdding, setIsAdding] = useState(false);
  const [storyToDelete, setStoryToDelete] = useState<Story | null>(null);

  const userStoriesRef = useMemo(() => {
    if (!user) return null;
    const q = query(
        collection(firestore, 'stories'), 
        where('userId', '==', user.uid),
        where('expiresAt', '>', Timestamp.now())
    );
    return q;
  }, [user, firestore, open]); // re-fetch when dialog opens

  const { data: stories, isLoading } = useCollection<Story>(userStoriesRef);
  
  const handleDeleteStory = async () => {
    if (!storyToDelete) return;

    try {
        // Delete Firestore document
        await deleteDoc(doc(firestore, 'stories', storyToDelete.id));

        // Delete from Storage
        const storageRef = ref(storage, storyToDelete.mediaUrl);
        await deleteObject(storageRef);

        toast({ title: t('profile.story_delete_success') });
    } catch (error: any) {
        console.error("Failed to delete story:", error);
        toast({ variant: 'destructive', title: t('profile.story_delete_fail'), description: error.message });
    } finally {
        setStoryToDelete(null);
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={(isOpen) => { onOpenChange(isOpen); if (!isOpen) setIsAdding(false); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('profile.my_stories')}</DialogTitle>
          <DialogDescription>{t('profile.stories_description')}</DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 py-4 max-h-[60vh] overflow-y-auto px-1">
            {isAdding ? (
                <UploadStoryForm onUploadSuccess={() => setIsAdding(false)} />
            ) : (
                <>
                    <h3 className="text-sm font-medium text-muted-foreground">{t('profile.active_stories')} ({stories?.length ?? 0}/3)</h3>
                    {isLoading ? (
                         <div className="flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>
                    ) : stories && stories.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2">
                            {stories.map(story => (
                                <div key={story.id} className="relative group aspect-[9/16] rounded-md overflow-hidden border">
                                     <Image src={story.mediaUrl} alt="Story" fill className="object-cover" sizes="150px" />
                                     <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex flex-col justify-between p-1">
                                         <div className="flex justify-end">
                                             <Button variant="destructive" size="icon" className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => setStoryToDelete(story)}>
                                                 <Trash2 className="h-4 w-4"/>
                                             </Button>
                                         </div>
                                         <p className="text-white text-[10px] bg-black/50 px-1 py-0.5 rounded-sm self-center">
                                            {formatDistanceToNow(story.expiresAt.toDate(), { addSuffix: true, locale: dateLocales[language] })}
                                         </p>
                                     </div>
                                      {story.propertyId && <LinkIcon className="absolute bottom-1 start-1 h-4 w-4 text-white drop-shadow-md" />}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <Card className="flex flex-col items-center justify-center h-32 border-dashed">
                             <AlertTriangle className="h-8 w-8 text-muted-foreground/50 mb-2"/>
                            <p className="text-sm text-muted-foreground">{t('profile.no_active_stories')}</p>
                        </Card>
                    )}

                    <Button className="w-full" onClick={() => setIsAdding(true)} disabled={(stories?.length ?? 0) >= 3}>
                        <PlusCircle className="ms-2 h-4 w-4" />
                        {t('profile.upload_story')}
                    </Button>
                    {(stories?.length ?? 0) >= 3 && <p className="text-xs text-center text-muted-foreground">{t('profile.story_limit_reached')}</p>}
                </>
            )}

        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('profile.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <AlertDialog open={!!storyToDelete} onOpenChange={(isOpen) => !isOpen && setStoryToDelete(null)}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>{t('profile.story_delete_confirm_title')}</AlertDialogTitle>
                <AlertDialogDescription>{t('profile.story_delete_confirm_desc')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>{t('profile.cancel')}</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteStory} className="bg-destructive hover:bg-destructive/90">
                    {t('property_card.delete')}
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
