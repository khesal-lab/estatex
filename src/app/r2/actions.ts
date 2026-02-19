'use server';

import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { R2, R2_BUCKET_NAME, R2_PUBLIC_URL } from '@/lib/r2';
import { z } from 'zod';

// Allowed image MIME types
const ALLOWED_CONTENT_TYPES = ['image/webp', 'image/jpeg', 'image/png', 'image/gif'];

const getPresignedUrlSchema = z.object({
    key: z.string().regex(/\.(webp|jpg|jpeg|png|gif)$/i, 'Invalid file extension'),
    contentType: z.enum(ALLOWED_CONTENT_TYPES as [string, ...string[]], {
        errorMap: () => ({ message: `Content-Type must be one of: ${ALLOWED_CONTENT_TYPES.join(', ')}` })
    }),
});

// The return type includes the publicUrl
export async function getPresignedUploadUrl(data: {key: string, contentType: string}): Promise<{ success: boolean; error?: string; url?: string; publicUrl?: string; }> {

    const validatedData = getPresignedUrlSchema.safeParse(data);

    if (!validatedData.success) {
        const errors = validatedData.error.flatten().fieldErrors;
        const errorMessage = Object.values(errors).flat().join('; ') || "Invalid input.";
        return { success: false, error: errorMessage };
    }

    const { key, contentType } = validatedData.data;

    // Server-side check for R2 configuration
    if (!R2_BUCKET_NAME || !R2_PUBLIC_URL) {
         return { 
            success: false, 
            error: `R2 is not configured. Missing: ${!R2_BUCKET_NAME ? 'R2_BUCKET_NAME' : ''} ${!R2_PUBLIC_URL ? 'NEXT_PUBLIC_R2_PUBLIC_URL' : ''}. Please check your .env file and restart the server.` 
        };
    }

    try {
        const command = new PutObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: key,
            ContentType: contentType, // Now validated
        });

        const url = await getSignedUrl(R2, command, { expiresIn: 60 * 5 }); // URL expires in 5 minutes
        const publicUrl = `${R2_PUBLIC_URL}/${key}`;

        return { success: true, url, publicUrl };
    } catch (error) {
        console.error("Error generating presigned URL:", error);
        return { success: false, error: 'Could not generate upload URL.' };
    }
}
