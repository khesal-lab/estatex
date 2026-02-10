'use client';

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { List, ChevronRight } from 'lucide-react';
import Link from 'next/link';

const editablePages = [
    { slug: 'about', title: 'About Us Page' },
    { slug: 'co-construction', title: 'Co-Construction Page' },
    { slug: 'pre-sale', title: 'Pre-Sale Page' },
    { slug: 'special-projects', title: 'Special Projects Page' },
    { slug: 'offers', title: 'Offers Page' },
];

export default function AdminContentPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Manage Page Content</CardTitle>
        <CardDescription>
          Edit the text content for the main informational pages of the application.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2">
          {editablePages.map(page => (
            <Link
              key={page.slug}
              href={`/admin/content/edit/${page.slug}`}
              className="flex items-center justify-between rounded-lg border bg-card p-4 transition-all hover:bg-muted"
            >
              <div className="flex items-center gap-4">
                <List className="h-6 w-6 text-muted-foreground" />
                <span className="font-medium">{page.title}</span>
              </div>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
