import { S3Client } from '@aws-sdk/client-s3';

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
export const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME;
export const R2_PUBLIC_URL = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

const missingVars = [
    !R2_ACCOUNT_ID && 'R2_ACCOUNT_ID',
    !R2_ACCESS_KEY_ID && 'R2_ACCESS_KEY_ID',
    !R2_SECRET_ACCESS_KEY && 'R2_SECRET_ACCESS_KEY',
    !R2_BUCKET_NAME && 'R2_BUCKET_NAME',
    !R2_PUBLIC_URL && 'NEXT_PUBLIC_R2_PUBLIC_URL',
].filter(Boolean).join(', ');


if (missingVars) {
    console.warn(`
[SmartEstate R2 Warning] Cloudflare R2 environment variables are missing: ${missingVars}.
Image uploads will fail until they are provided.
Please check your .env file.
`);
}


const R2 = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID || '',
    secretAccessKey: R2_SECRET_ACCESS_KEY || '',
  },
  forcePathStyle: true,
  // @ts-ignore - These properties are not in the S3ClientConfig type but are necessary for R2 to work correctly with the AWS SDK v3.
  // They prevent the SDK from adding checksum headers that R2 does not support, which would cause a signature mismatch error.
  requestChecksumCalculation: 'WHEN_REQUIRED',
  // @ts-ignore
  responseChecksumValidation: 'WHEN_REQUIRED'
});

export { R2 };
