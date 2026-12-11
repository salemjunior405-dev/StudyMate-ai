import type { NextConfig } from "next";

/** En-têtes de sécurité appliqués à toutes les pages et API. */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }, // HTTPS obligatoire
  { key: "X-Frame-Options", value: "DENY" }, // impossible d'afficher le site dans un cadre piégé (clickjacking)
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), publickey-credentials-get=(self), publickey-credentials-create=(self)" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // voix Piper : module natif + modèle de voix embarqués avec la fonction /api/tts
  serverExternalPackages: ["sherpa-onnx-node"],
  outputFileTracingIncludes: {
    "/api/tts": ["./voices/**/*", "./node_modules/sherpa-onnx-node/**/*", "./node_modules/sherpa-onnx-linux-x64/**/*"],
  },
  // adresse courte à taper dans Chrome pour télécharger l'application
  async redirects() {
    return [{ source: "/apk", destination: "/download/ScolarIA.apk", permanent: false }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/download/:file*.apk",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Content-Disposition", value: 'attachment; filename="ScolarIA.apk"' },
          { key: "Cache-Control", value: "public, max-age=300" },
        ],
      },
    ];
  },
};

export default nextConfig;
