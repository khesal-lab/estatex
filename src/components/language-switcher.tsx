'use client';

import { useLanguage, Language } from '@/context/language-context';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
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
      <SelectTrigger className="w-auto gap-2 border-0 bg-transparent shadow-none focus:ring-0 h-10 px-3 hover:bg-muted/80 rounded-full transition-all group">
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
          <span className="text-xs font-black uppercase tracking-wider text-muted-foreground group-hover:text-foreground">
            {language}
          </span>
        </div>
      </SelectTrigger>
      <SelectContent align="end" className="min-w-[120px]">
        {languages.map((lang) => (
          <SelectItem key={lang.value} value={lang.value} className="focus:bg-primary/10">
            {lang.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
