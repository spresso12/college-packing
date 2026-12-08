import type { MetadataRoute } from "next";

// The web app manifest tells phones how to install OffCampus on the home screen.
// Next.js serves this at /manifest.webmanifest automatically.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OffCampus",
    short_name: "OffCampus",
    description: "Split rides with verified students from your school.",
    start_url: "/board",
    display: "standalone",
    background_color: "#f8f6f1",
    theme_color: "#8C1515",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
