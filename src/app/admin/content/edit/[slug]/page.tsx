'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useFirestore } from '@/firebase/provider';
import { doc, setDoc } from 'firebase/firestore';
import { useMemo, useState, useEffect } from 'react';
import { Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Language, useLanguage } from '@/context/language-context';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"


type LocalizedContent = {
    [key in Language]?: string
};

type ContentData = {
    title: LocalizedContent;
    body: LocalizedContent;
};

const languages: { value: Language, label: string }[] = [
    { value: 'fa', label: 'فارسی' },
    { value: 'en', label: 'English' },
    { value: 'ar', label: 'العربية' },
    { value: 'tr', label: 'Türkçe' },
    { value: 'ru', label: 'Русский' },
    { value: 'de', label: 'Deutsch' },
    { value: 'uk', label: 'Українська' },
];


export default function EditContentPage() {
    const params = useParams();
    const router = useRouter();
    const slug = params.slug as string;
    const firestore = useFirestore();
    const { toast } = useToast();
    const { language, t } = useLanguage();

    const contentRef = useMemo(() => slug ? doc(firestore, 'content', slug) : null, [firestore, slug]);
    const { data: contentData, isLoading: isLoadingContent } = useDoc<ContentData>(contentRef);

    const [titles, setTitles] = useState<LocalizedContent>({});
    const [bodies, setBodies] = useState<LocalizedContent>({});
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (contentData) {
            setTitles(contentData.title || {});
            setBodies(contentData.body || {});
        }
    }, [contentData]);

    const handleSave = async () => {
        if (!contentRef) return;
        setIsSaving(true);
        try {
            await setDoc(contentRef, { title: titles, body: bodies }, { merge: true });
            toast({ title: t('profile.update_success_title'), description: t('admin.content.update_success').replace('{slug}', slug) });
            router.push('/admin/content');
        } catch (error: any) {
            toast({ variant: 'destructive', title: t('admin.content.update_error'), description: error.message });
            console.error(error);
        } finally {
            setIsSaving(false);
        }
    };

    const handleTitleChange = (lang: Language, value: string) => {
        setTitles(prev => ({...prev, [lang]: value}));
    };
    
    const handleBodyChange = (lang: Language, value: string) => {
        setBodies(prev => ({...prev, [lang]: value}));
    };
    
    if (isLoadingContent) {
        return <div className="flex justify-center py-8"><Loader2 className="mx-auto h-8 w-8 animate-spin" /></div>;
    }
    
    if (!slug) {
        return <p>Invalid page.</p>
    }

    return (
        <div className="space-y-6">
             <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold">{t('admin.content.edit_page_title').replace('{slug}', slug)}</h1>
                    <p className="text-muted-foreground">{t('admin.content.edit_page_desc')}</p>
                </div>
                <Button onClick={handleSave} disabled={isSaving}>
                    {isSaving ? <Loader2 className="ms-2 h-4 w-4 animate-spin" /> : <Save className="ms-2 h-4 w-4" />}
                    {t('admin.content.save_changes')}
                </Button>
            </div>
            
            <Tabs defaultValue={language} className="w-full">
                <TabsList className="grid w-full grid-cols-7">
                    {languages.map(lang => (
                        <TabsTrigger key={lang.value} value={lang.value}>{lang.label}</TabsTrigger>
                    ))}
                </TabsList>
                {languages.map(lang => (
                    <TabsContent key={lang.value} value={lang.value}>
                        <Card>
                            <CardContent className="p-6 space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor={`title-${lang.value}`}>{t('add_property_form.label_title')} ({lang.label})</Label>
                                    <Input
                                        id={`title-${lang.value}`}
                                        value={titles[lang.value] || ''}
                                        onChange={e => handleTitleChange(lang.value, e.target.value)}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor={`body-${lang.value}`}>{t('add_property_form.label_description')} ({lang.label})</Label>
                                    <Textarea
                                        id={`body-${lang.value}`}
                                        value={bodies[lang.value] || ''}
                                        onChange={e => handleBodyChange(lang.value, e.target.value)}
                                        rows={10}
                                    />
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>
                ))}
            </Tabs>
        </div>
    );
}
