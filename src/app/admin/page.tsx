'use client';

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import Link from 'next/link';

export default function AdminDashboardPage() {
  return (
    <div>
      <h1 className="text-3xl font-bold mb-6">Admin Dashboard</h1>
      <Card>
        <CardHeader>
          <CardTitle>Welcome, Admin!</CardTitle>
          <CardDescription>
            This is your control panel for managing the SmartEstate application.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p>
            You can manage properties, users, and page content from the navigation on the left.
          </p>
          <p className='mt-4'>
            Go back to the main site <Link href="/" className="text-primary underline">here</Link>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
