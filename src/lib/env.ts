import "dotenv/config";

const mongoUri = process.env.MONGODB_URI ?? process.env.MONGO_URI;

if (!mongoUri) {
  throw new Error("MONGODB_URI (or MONGO_URI) is required");
}

export const ENV = {
  MONGO_URI: mongoUri,
  AUTH_GOOGLE_ID: process.env.AUTH_GOOGLE_ID,
  AUTH_GOOGLE_SECRET: process.env.AUTH_GOOGLE_SECRET,
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : undefined,
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASSWORD: process.env.SMTP_PASSWORD,
  SMTP_FROM: process.env.SMTP_FROM,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  ASSET_MAX_IMAGES: process.env.ASSET_MAX_IMAGES
    ? Number(process.env.ASSET_MAX_IMAGES)
    : 10,
  ASSET_MAX_DOCUMENTS: process.env.ASSET_MAX_DOCUMENTS
    ? Number(process.env.ASSET_MAX_DOCUMENTS)
    : 10,
};

export function getCloudinaryConfig() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = ENV;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error(
      "CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET are required"
    );
  }

  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    apiSecret: CLOUDINARY_API_SECRET,
  };
}

export function getAssetUploadLimits() {
  const images = ENV.ASSET_MAX_IMAGES;
  const documents = ENV.ASSET_MAX_DOCUMENTS;
  if (
    !Number.isFinite(images) ||
    !Number.isFinite(documents) ||
    images <= 0 ||
    documents <= 0
  ) {
    throw new Error("ASSET_MAX_IMAGES and ASSET_MAX_DOCUMENTS must be positive numbers");
  }
  return { images: Math.floor(images), documents: Math.floor(documents) };
}