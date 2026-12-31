import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.join(process.cwd(), ".env") });

export default {
  port: process.env.PORT || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",
  database_url: process.env.DATABASE_URL,
  client_url: process.env.CLIENT_URL,
  bcrypt_salt: process.env.BCRYPT_SALT || "10",
  jwt_access_secret: process.env.JWT_ACCESS_SECRET,
  jwt_refresh_secret: process.env.JWT_REFRESH_SECRET,
  jwt_access_expire_in: process.env.JWT_ACCESS_EXPIRE_IN || "1d",
  jwt_refresh_expire_in: process.env.JWT_REFRESH_EXPIRE_IN || "365d",
  cloudinary_name: process.env.CLOUDINARY_NAME,
  cloudinary_api_key: process.env.CLOUDINARY_API_KEY,
  cloudinary_secret: process.env.CLOUDINARY_SECRET,
  // Stripe (marketplace card payments). Use test-mode keys (sk_test_...)
  // until going live; STRIPE_WEBHOOK_SECRET is optional (confirm-payment
  // is the primary verification path).
  stripe_secret_key: process.env.STRIPE_SECRET_KEY,
  stripe_webhook_secret: process.env.STRIPE_WEBHOOK_SECRET,
};
