"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.POPULAR_DESTINATION_COVERS = void 0;
exports.buildOptimizedImageUrl = buildOptimizedImageUrl;
exports.getDestinationCover = getDestinationCover;
exports.uploadTripCoverToImageKit = uploadTripCoverToImageKit;
exports.deleteImageFromImageKitByUrl = deleteImageFromImageKitByUrl;
const dotenv = __importStar(require("dotenv"));
dotenv.config();
const urlEndpoint = process.env.IMAGEKIT_URL_ENDPOINT || "https://ik.imagekit.io/kecd9eczf";
/**
 * Builds an optimized ImageKit URL from a raw image URL or path
 */
function buildOptimizedImageUrl(rawUrl, options = {}) {
    if (!rawUrl)
        return "";
    const { width = 800, height, quality = 80, format = "webp" } = options;
    const transforms = [`q-${quality}`, `f-${format}`];
    if (width)
        transforms.push(`w-${width}`);
    if (height)
        transforms.push(`h-${height}`);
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
exports.POPULAR_DESTINATION_COVERS = {
    tokyo: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1200&q=80",
    bali: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80",
    kyoto: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80",
    santorini: "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1200&q=80",
    paris: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=80",
    default: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80",
};
async function resolveDestinationSourceUrl(destination) {
    const accessKey = process.env.UNSPLASH_ACCESS_KEY;
    if (accessKey) {
        try {
            const query = encodeURIComponent(`${destination} travel landmark`);
            const res = await fetch(`https://api.unsplash.com/search/photos?query=${query}&orientation=landscape&per_page=1`, {
                headers: {
                    Authorization: `Client-ID ${accessKey}`,
                },
            });
            if (res.ok) {
                const data = await res.json();
                const photoUrl = data?.results?.[0]?.urls?.regular;
                if (photoUrl) {
                    return photoUrl;
                }
            }
        }
        catch (err) {
            console.warn("Unsplash fetch failed, using fallback cover:", err);
        }
    }
    const normalized = destination.toLowerCase();
    for (const [key, url] of Object.entries(exports.POPULAR_DESTINATION_COVERS)) {
        if (normalized.includes(key)) {
            return url;
        }
    }
    return exports.POPULAR_DESTINATION_COVERS.default;
}
async function getDestinationCover(destination) {
    const sourceUrl = await resolveDestinationSourceUrl(destination);
    if (!process.env.IMAGEKIT_PRIVATE_KEY) {
        return sourceUrl;
    }
    try {
        const slug = destination
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || "destination";
        const fileName = `auto-${slug}-${Date.now()}.jpg`;
        return await uploadTripCoverToImageKit(sourceUrl, fileName);
    }
    catch (err) {
        console.warn("ImageKit auto-cover upload failed, using source URL:", err);
        return sourceUrl;
    }
}
/**
 * Uploads a base64 image or remote URL to ImageKit and returns an optimized WebP URL
 */
async function uploadTripCoverToImageKit(fileOrBase64, fileName, mimeType = "image/jpeg") {
    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
    if (!privateKey) {
        throw new Error("IMAGEKIT_PRIVATE_KEY is not configured");
    }
    const isRemoteUrl = /^https?:\/\//i.test(fileOrBase64);
    const filePayload = isRemoteUrl || fileOrBase64.startsWith("data:")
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
    const uploaded = await res.json();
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
async function deleteImageFromImageKitByUrl(imageUrl) {
    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
    if (!privateKey || !imageUrl)
        return;
    const cleanEndpoint = urlEndpoint.replace(/\/+$/, "");
    if (!imageUrl.startsWith(cleanEndpoint))
        return;
    try {
        const withoutQuery = imageUrl.split("?")[0];
        const relativePath = withoutQuery.slice(cleanEndpoint.length);
        const segments = relativePath.split("/").filter(Boolean);
        const fileName = segments.pop();
        if (!fileName)
            return;
        const folderPath = segments.length > 0 ? `/${segments.join("/")}` : "/";
        const authHeader = `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`;
        const listUrl = `https://api.imagekit.io/v1/files?path=${encodeURIComponent(folderPath)}&limit=100`;
        const listRes = await fetch(listUrl, {
            headers: { Authorization: authHeader },
        });
        if (!listRes.ok)
            return;
        const files = (await listRes.json());
        const match = files.find((f) => f.filePath === relativePath || f.name === fileName);
        if (!match?.fileId)
            return;
        const delRes = await fetch(`https://api.imagekit.io/v1/files/${encodeURIComponent(match.fileId)}`, {
            method: "DELETE",
            headers: { Authorization: authHeader },
        });
        if (!delRes.ok) {
            console.warn(`ImageKit file delete failed (${delRes.status}) for ${relativePath}`);
        }
    }
    catch (err) {
        console.warn("ImageKit file cleanup note:", err);
    }
}
