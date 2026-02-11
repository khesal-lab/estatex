'use client';

import { useLanguage, Language } from '@/context/language-context';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Globe } from 'lucide-react';

const languages: { value: Language, label: string }[] = [
    { value: 'fa', label: 'فارسی' },
    { value: 'en', label: 'English' },
    { value: 'ar', label: 'العربية' },
    { value: 'tr', label: 'Türkçe' },
    { value: 'ru', label: 'Русский' },
];

export function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage();

  const handleValueChange = (value: string) => {
    setLanguage(value as Language);
  };

  return (
    <Select value={language} onValueChange={handleValueChange}>
      <SelectTrigger className="w-auto gap-1 border-0 bg-transparent shadow-none focus:ring-0 h-10 px-2 hover:bg-muted/50">
        <Globe className="h-5 w-5 text-muted-foreground" />
      </SelectTrigger>
      <SelectContent>
        {languages.map((lang) => (
          <SelectItem key={lang.value} value={lang.value}>
            {lang.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
