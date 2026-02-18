'use server';

import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { R2, R2_BUCKET_NAME } from '@/lib/r2';
import { z } from 'zod';

const getPresignedUrlSchema = z.object({
    key: z.string(),
    contentType: z.string(),
});

export async function getPresignedUploadUrl(data: {key: string, contentType: string}): Promise<{ success: boolean; error?: string; url?: string }> {

    const validatedData = getPresignedUrlSchema.safeParse(data);

    if (!validatedData.success) {
        return { success: false, error: "Invalid input." };
    }

    const { key, contentType } = validatedData.data;

    try {
        const command = new PutObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: key,
            ContentType: contentType,
        });

        const url = await getSignedUrl(R2, command, { expiresIn: 60 * 5 }); // URL expires in 5 minutes

        return { success: true, url };
    } catch (error) {
        console.error("Error generating presigned URL:", error);
        return { success: false, error: 'Could not generate upload URL.' };
    }
}
