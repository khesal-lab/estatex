'use client';
import { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { optimizeImage } from '@/lib/image-optimizer';
import { uploadImageToR2 } from '@/app/r2/actions';
import { useAnalytics } from '@/firebase/provider';
import { logCustomEvent } from '@/firebase/analytics';

export function useR2Upload() {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const analytics = useAnalytics();

  const uploadFile = async (file: File): Promise<string> => {
    setIsUploading(true);
    setProgress(0);
    setError(null);

    try {
      // 1. Optimize image before upload
      const optimizedFile = await optimizeImage(file);

      // 2. Generate unique file name with .webp extension
      const uniqueFileName = `${uuidv4()}.webp`;
      
      // 3. Read file as ArrayBuffer for server upload
      const arrayBuffer = await optimizedFile.arrayBuffer();
      setProgress(50); // Show mid-progress while preparing

      // 4. Upload to R2 via server action (avoids CORS issues)
      const uploadResult = await uploadImageToR2({
        fileBuffer: arrayBuffer,
        fileName: uniqueFileName,
        contentType: 'image/webp', // Always WebP since optimizeImage converts to it
      });

      if (!uploadResult.success || !uploadResult.publicUrl) {
        throw new Error(uploadResult.error || 'Failed to upload image.');
      }

      setProgress(100);
      setIsUploading(false);
      return uploadResult.publicUrl;

    } catch (err: any) {
      console.error('Upload failed:', err);
      const errorMessage = err.message || 'An unknown error occurred during upload.';
      
      // Log error to Analytics
      logCustomEvent(analytics, 'error_image_upload', {
        message: errorMessage,
        file_name: file.name,
        file_size: file.size,
        file_type: file.type
      });

      setError(errorMessage);
      setIsUploading(false);
      throw err; // Re-throw the error to be caught by the caller
    }
  };

  return { uploadFile, isUploading, progress, error };
}
