import * as dotenv from "dotenv";

dotenv.config();

const urlEndpoint = process.env.IMAGEKIT_URL_ENDPOINT || "https://ik.imagekit.io/kecd9eczf";

export interface ImageTransformOptions {
  width?: number;
  height?: number;
  quality?: number;
  format?: "webp" | "jpg" | "png" | "auto";
}

/**
 * Builds an optimized ImageKit URL from a raw image URL or path
 */
export function buildOptimizedImageUrl(rawUrl: string, options: ImageTransformOptions = {}): string {
  if (!rawUrl) return "";

  const { width = 800, height, quality = 80, format = "webp" } = options;
  const transforms: string[] = [`q-${quality}`, `f-${format}`];

  if (width) transforms.push(`w-${width}`);
  if (height) transforms.push(`h-${height}`);

  const transformString = `tr:${transforms.join(",")}`;

  // If already an imagekit URL
  if (rawUrl.startsWith(urlEndpoint)) {
    return `${rawUrl}?${transformString}`;
  }

  // Otherwise route through ImageKit fetch/proxy
  const cleanEndpoint = urlEndpoint.replace(/\/+$/, "");
  return `${cleanEndpoint}/${transformString}/${encodeURIComponent(rawUrl)}`;
}

/**
 * Default curated fallback cover photos for popular destinations
 */
export const POPULAR_DESTINATION_COVERS: Record<string, string> = {
  tokyo: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1200&q=80",
  bali: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80",
  kyoto: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80",
  santorini: "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1200&q=80",
  paris: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=80",
  default: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80",
};

async function resolveDestinationSourceUrl(destination: string): Promise<string> {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY;
  if (accessKey) {
    try {
      const query = encodeURIComponent(`${destination} travel landmark`);
      const res = await fetch(
        `https://api.unsplash.com/search/photos?query=${query}&orientation=landscape&per_page=1`,
        {
          headers: {
            Authorization: `Client-ID ${accessKey}`,
          },
        }
      );
      if (res.ok) {
        const data: any = await res.json();
        const photoUrl = data?.results?.[0]?.urls?.regular;
        if (photoUrl) {
          return photoUrl;
        }
      }
    } catch (err) {
      console.warn("Unsplash fetch failed, using fallback cover:", err);
    }
  }

  const normalized = destination.toLowerCase();
  for (const [key, url] of Object.entries(POPULAR_DESTINATION_COVERS)) {
    if (normalized.includes(key)) {
      return url;
    }
  }
  return POPULAR_DESTINATION_COVERS.default;
}

export async function getDestinationCover(destination: string): Promise<string> {
  const sourceUrl = await resolveDestinationSourceUrl(destination);

  if (!process.env.IMAGEKIT_PRIVATE_KEY) {
    return sourceUrl;
  }

  try {
    const slug =
      destination
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "destination";
    const fileName = `auto-${slug}-${Date.now()}.jpg`;
    return await uploadTripCoverToImageKit(sourceUrl, fileName);
  } catch (err) {
    console.warn("ImageKit auto-cover upload failed, using source URL:", err);
    return sourceUrl;
  }
}

/**
 * Uploads a base64 image or remote URL to ImageKit and returns an optimized WebP URL
 */
export async function uploadTripCoverToImageKit(
  fileOrBase64: string,
  fileName: string,
  mimeType = "image/jpeg"
): Promise<string> {
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error("IMAGEKIT_PRIVATE_KEY is not configured");
  }

  const isRemoteUrl = /^https?:\/\//i.test(fileOrBase64);
  const filePayload =
    isRemoteUrl || fileOrBase64.startsWith("data:")
      ? fileOrBase64
      : `data:${mimeType};base64,${fileOrBase64}`;

  const formData = new FormData();
  formData.append("file", filePayload);
  formData.append("fileName", fileName);
  formData.append("folder", "/trip-covers");
  formData.append("useUniqueFileName", "true");

  const authHeader = `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`;

  const res = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
    method: "POST",
    headers: {
      Authorization: authHeader,
    },
    body: formData,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ImageKit upload failed (${res.status}): ${errText}`);
  }

  const uploaded: any = await res.json();
  if (!uploaded?.url) {
    throw new Error("ImageKit response missing url");
  }

  return buildOptimizedImageUrl(uploaded.url, {
    width: 1200,
    height: 800,
    quality: 80,
    format: "webp",
  });
}

/**
 * Deletes an uploaded trip cover from ImageKit if the URL belongs to our ImageKit endpoint
 */
export async function deleteImageFromImageKitByUrl(
  imageUrl: string | null | undefined
): Promise<void> {
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!privateKey || !imageUrl) return;

  const cleanEndpoint = urlEndpoint.replace(/\/+$/, "");
  if (!imageUrl.startsWith(cleanEndpoint)) return;

  try {
    const withoutQuery = imageUrl.split("?")[0];
    const relativePath = withoutQuery.slice(cleanEndpoint.length);
    const segments = relativePath.split("/").filter(Boolean);
    const fileName = segments.pop();
    if (!fileName) return;
    const folderPath = segments.length > 0 ? `/${segments.join("/")}` : "/";

    const authHeader = `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`;
    const listUrl = `https://api.imagekit.io/v1/files?path=${encodeURIComponent(
      folderPath
    )}&limit=100`;

    const listRes = await fetch(listUrl, {
      headers: { Authorization: authHeader },
    });
    if (!listRes.ok) return;

    const files = (await listRes.json()) as Array<{
      fileId?: string;
      filePath?: string;
      name?: string;
    }>;
    const match = files.find((f) => f.filePath === relativePath || f.name === fileName);
    if (!match?.fileId) return;

    const delRes = await fetch(
      `https://api.imagekit.io/v1/files/${encodeURIComponent(match.fileId)}`,
      {
        method: "DELETE",
        headers: { Authorization: authHeader },
      }
    );
    if (!delRes.ok) {
      console.warn(`ImageKit file delete failed (${delRes.status}) for ${relativePath}`);
    }
  } catch (err) {
    console.warn("ImageKit file cleanup note:", err);
  }
}
