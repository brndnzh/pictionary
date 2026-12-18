import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "tesseract.js",
    "nsfwjs",
    "@tensorflow/tfjs",
    "@tensorflow/tfjs-backend-cpu",
    "pngjs",
    "pg",
  ],
};

export default nextConfig;
