'use server';

import { PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { R2, R2_BUCKET_NAME, R2_PUBLIC_URL } from '@/lib/r2';
import { z } from 'zod';

// Allowed image MIME types
const ALLOWED_CONTENT_TYPES = ['image/webp', 'image/jpeg', 'image/png', 'image/gif'];

const uploadImageSchema = z.object({
    fileBuffer: z.instanceof(ArrayBuffer).describe('Binary image data'),
    fileName: z.string().regex(/\.(webp|jpg|jpeg|png|gif)$/i, 'Invalid file extension'),
    contentType: z.enum(ALLOWED_CONTENT_TYPES as [string, ...string[]], {
        errorMap: () => ({ message: `Content-Type must be one of: ${ALLOWED_CONTENT_TYPES.join(', ')}` })
    }),
});

/**
 * Server-side image upload to R2
 * This avoids CORS issues by uploading from server instead of client
 */
export async function uploadImageToR2(data: {
    fileBuffer: ArrayBuffer;
    fileName: string;
    contentType: string;
}): Promise<{ success: boolean; error?: string; publicUrl?: string }> {

    const validatedData = uploadImageSchema.safeParse(data);

    if (!validatedData.success) {
        const errors = validatedData.error.flatten().fieldErrors;
        const errorMessage = Object.values(errors).flat().join('; ') || 'Invalid input.';
        return { success: false, error: errorMessage };
    }

    const { fileBuffer, fileName, contentType } = validatedData.data;

    // Server-side check for configuration
    if (!R2_BUCKET_NAME || !R2_PUBLIC_URL) {
        return {
            success: false,
            error: `R2 is not configured. Missing: ${!R2_BUCKET_NAME ? 'R2_BUCKET_NAME' : ''} ${!R2_PUBLIC_URL ? 'NEXT_PUBLIC_R2_PUBLIC_URL' : ''}. Please check your .env file and restart the server.`
        };
    }

    try {
        const command = new PutObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: fileName,
            Body: Buffer.from(fileBuffer),
            ContentType: contentType,
        });

        await R2.send(command);
        const publicUrl = `${R2_PUBLIC_URL}/${fileName}`;

        return { success: true, publicUrl };
    } catch (error) {
        console.error('Error uploading to R2:', error);
        return { success: false, error: 'Failed to upload image to storage.' };
    }
}


/**
 * Server-side image deletion from R2
 */
export async function deleteImageFromR2(data: { fileName: string }): Promise<{ success: boolean; error?: string }> {
    const { fileName } = data;

    if (!R2_BUCKET_NAME) {
        return {
            success: false,
            error: 'R2 is not configured. Missing: R2_BUCKET_NAME. Please check your .env file.'
        };
    }
     if (!fileName || typeof fileName !== 'string' || fileName.trim() === '') {
        return { success: false, error: 'Invalid file name provided for deletion.' };
    }

    try {
        const command = new DeleteObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: fileName,
        });

        await R2.send(command);
        return { success: true };
    } catch (error) {
        console.error('Error deleting from R2:', error);
        return { success: false, error: 'Failed to delete image from storage.' };
    }
}
