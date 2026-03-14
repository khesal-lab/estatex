import imageCompression from 'browser-image-compression';

const options = {
  maxSizeMB: 0.5, // Target 500KB per image to keep total payload safe for Server Actions
  maxWidthOrHeight: 1280,
  useWebWorker: true,
  fileType: 'image/webp',
  initialQuality: 0.75
};

/**
 * Compresses and converts an image file to WebP in the browser before uploading.
 * @param {File} imageFile The original image file.
 * @returns {Promise<File>} The optimized image file as WebP format.
 */
export async function optimizeImage(imageFile: File): Promise<File> {
  try {
    // Compress image
    const compressedBlob = await imageCompression(imageFile, options);
    
    // Convert Blob to File with proper name and type
    const optimizedFile = new File(
      [compressedBlob],
      'image.webp',
      { type: 'image/webp' }
    );
    
    console.log(
      `Compressed from ${(imageFile.size / 1024 / 1024).toFixed(2)}MB to ${(optimizedFile.size / 1024 / 1024).toFixed(2)}MB`
    );
    
    return optimizedFile;
  } catch (error) {
    console.error('Image compression error:', error);
    // If compression fails, return original file
    // Note: This bypasses WebP conversion but ensures upload continues
    return imageFile;
  }
}
