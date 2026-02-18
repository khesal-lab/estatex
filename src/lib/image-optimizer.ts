import imageCompression from 'browser-image-compression';

const options = {
  maxSizeMB: 1,          // (default: Number.POSITIVE_INFINITY)
  maxWidthOrHeight: 1080, // (default: undefined)
  useWebWorker: true,    // (default: true)
  fileType: 'image/webp', // (default: an original file type)
  initialQuality: 0.8    // (default: 1)
};

/**
 * Compresses and converts an image file in the browser before uploading.
 * @param {File} imageFile The original image file.
 * @returns {Promise<File>} The optimized image file (as a WebP).
 */
export async function optimizeImage(imageFile: File): Promise<File> {
  try {
    const compressedFile = await imageCompression(imageFile, options);
    console.log(`Compressed from ${imageFile.size / 1024 / 1024}MB to ${compressedFile.size / 1024 / 1024}MB`);
    return compressedFile;
  } catch (error) {
    console.error('Image compression error:', error);
    // If compression fails, return the original file to not break the upload flow
    return imageFile;
  }
}
