'use client';
import { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { optimizeImage } from '@/lib/image-optimizer';
import { getPresignedUploadUrl } from '@/app/r2/actions';

export function useR2Upload() {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const uploadFile = async (file: File): Promise<string> => {
    setIsUploading(true);
    setProgress(0);
    setError(null);

    try {
      // 1. Optimize image before upload
      const optimizedFile = await optimizeImage(file);

      // 2. Generate unique file name with .webp extension
      // Use .webp since optimizeImage always converts to WebP
      const uniqueFileName = `${uuidv4()}.webp`;
      
      // 3. Get presigned URL and public URL from the server action
      // Always use image/webp as content type for optimized files
      const presignedUrlResult = await getPresignedUploadUrl({
        key: uniqueFileName,
        contentType: 'image/webp', // Fixed: explicitly set to webp
      });

      if (!presignedUrlResult.success || !presignedUrlResult.url || !presignedUrlResult.publicUrl) {
        throw new Error(presignedUrlResult.error || 'Failed to get presigned URL.');
      }

      // 4. Upload the file directly to R2 using the presigned URL
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        console.log("Upload URL:", presignedUrlResult.url);
        xhr.open('PUT', presignedUrlResult.url!, true);
        xhr.setRequestHeader('Content-Type', 'image/webp');

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percentComplete = (event.loaded / event.total) * 100;
            setProgress(percentComplete);
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            setProgress(100);
            resolve();
          } else {
            reject(new Error(`Upload failed: ${xhr.statusText}`));
          }
        };

        xhr.onerror = () => {
          reject(new Error('Network error during upload.'));
        };

        xhr.send(optimizedFile);
      });

      // 5. Use the public URL returned from the server
      const publicUrl = presignedUrlResult.publicUrl;
      
      setIsUploading(false);
      return publicUrl;

    } catch (err: any) {
      console.error("Upload failed:", err);
      setError(err.message || 'An unknown error occurred during upload.');
      setIsUploading(false);
      throw err; // Re-throw the error to be caught by the caller
    }
  };

  return { uploadFile, isUploading, progress, error };
}
