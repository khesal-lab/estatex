import imageCompression from 'browser-image-compression';

/**
 * Options for standard high-quality display images
 */
const standardOptions = {
  maxSizeMB: 0.8, // Target 800KB for clear display
  maxWidthOrHeight: 1920, // Full HD max
  useWebWorker: true,
  fileType: 'image/webp',
  initialQuality: 0.8
};

/**
 * Options for AI analysis thumbnails
 */
const aiThumbnailOptions = {
  maxSizeMB: 0.05, // Target 50KB for fast AI processing
  maxWidthOrHeight: 512, // Sufficient for AI recognition
  useWebWorker: true,
  fileType: 'image/webp',
  initialQuality: 0.5
};

/**
 * Compresses and converts an image file to WebP for storage.
 */
export async function optimizeImage(imageFile: File): Promise<File> {
  try {
    const compressedBlob = await imageCompression(imageFile, standardOptions);
    return new File([compressedBlob], 'image.webp', { type: 'image/webp' });
  } catch (error) {
    console.error('Standard image compression error:', error);
    return imageFile;
  }
}

/**
 * Generates a tiny Base64 thumbnail for AI analysis.
 */
export async function generateAIThumbnail(imageFile: File): Promise<string> {
  try {
    const compressedBlob = await imageCompression(imageFile, aiThumbnailOptions);
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(compressedBlob);
    });
  } catch (error) {
    console.error('AI thumbnail generation error:', error);
    // Fallback to basic conversion if compression fails
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(imageFile);
    });
  }
}
