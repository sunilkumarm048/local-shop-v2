const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

/**
 * Generate a signed upload signature for the frontend.
 * The frontend uploads directly to Cloudinary using this signature —
 * the api_secret never leaves the server.
 *
 * SECURITY FIX vs your old setup:
 * Currently your frontend uses an unsigned upload preset, meaning anyone
 * can upload anything to your Cloudinary account. With signed uploads,
 * only your authenticated users can upload, and you control folder/format.
 */
function generateSignature({ folder = 'local-shop', publicId } = {}) {
  const timestamp = Math.round(Date.now() / 1000);

  const paramsToSign = {
    timestamp,
    folder,
    ...(publicId && { public_id: publicId }),
  };

  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    process.env.CLOUDINARY_API_SECRET
  );

  return {
    signature,
    timestamp,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    folder,
  };
}

/**
 * Upload an image directly from server (used by bulk upload when the CSV
 * provides image URLs that we want to mirror to Cloudinary).
 */
async function uploadFromUrl(imageUrl, folder = 'local-shop/products') {
  try {
    const result = await cloudinary.uploader.upload(imageUrl, {
      folder,
      resource_type: 'image',
    });
    return { url: result.secure_url, publicId: result.public_id };
  } catch (err) {
    console.error('Cloudinary upload failed:', err.message);
    return null;
  }
}

/**
 * Delete an image from Cloudinary (used when product is deleted).
 */
async function deleteImage(publicId) {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    console.error('Cloudinary delete failed:', err.message);
  }
}

module.exports = { generateSignature, uploadFromUrl, deleteImage, cloudinary };
