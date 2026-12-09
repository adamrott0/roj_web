import { app } from "../firebase-config.js";
import {
  getStorage, ref, uploadBytes, getDownloadURL, deleteObject
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js";

/**
 * Zpracování, ořez a nahrávání obrázků do Firebase Storage (lístečky akcí a profilové fotky vedoucích).
 */

const storage = getStorage(app);

const ALLOWED_IMAGE_MIME = /^image\/(jpeg|png|webp|gif|avif)$/;

function loadImageFile(file) {
  if (!ALLOWED_IMAGE_MIME.test(file.type)) {
    return Promise.reject(new Error("Vybraný soubor není podporovaný obrázek (povolené jsou JPG, PNG, WebP, GIF, AVIF)."));
  }
  if (file.size > 20 * 1024 * 1024) {
    return Promise.reject(new Error("Vybraný obrázek je příliš velký (maximum je 20 MB)."));
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Soubor není platný obrázek."));
    };
    img.src = objectUrl;
  });
}

function canvasToWebpBlob(canvas, errorMessage) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error(errorMessage));
      const isWebp = blob.type === "image/webp";
      resolve({ blob, ext: isWebp ? "webp" : "jpg", contentType: blob.type });
    }, "image/webp", 0.85);
  });
}

async function prepareFlyerFile(file, maxDim) {
  const img = await loadImageFile(file);
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);

  return canvasToWebpBlob(canvas, "Nepodařilo se zmenšit obrázek.");
}

async function cropAndResizePhoto(file, maxDim) {
  const img = await loadImageFile(file);

  const targetRatio = 2 / 3;
  const srcRatio = img.width / img.height;

  let cropX = 0;
  let cropY = 0;
  let cropWidth = img.width;
  let cropHeight = img.height;

  if (srcRatio > targetRatio) {
    // Širší než 2:3 -> ořízneme boky se středovým vycentrováním
    cropWidth = Math.round(img.height * targetRatio);
    cropX = Math.round((img.width - cropWidth) / 2);
  } else if (srcRatio < targetRatio) {
    // Vyšší než 2:3 -> ořízneme vršek a spodek se středovým vycentrováním
    cropHeight = Math.round(img.width / targetRatio);
    cropY = Math.round((img.height - cropHeight) / 2);
  }

  // Výsledné rozměry (max výška maxDim px při zachování 2:3)
  const outHeight = Math.min(cropHeight, maxDim);
  const outWidth = Math.round(outHeight * targetRatio);

  const canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;
  canvas.getContext("2d").drawImage(img, cropX, cropY, cropWidth, cropHeight, 0, 0, outWidth, outHeight);

  return canvasToWebpBlob(canvas, "Nepodařilo se zpracovat profilovou fotku.");
}

async function uploadImageToPath(folder, file, prepared) {
  const safeBase = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
  const path = `${folder}/${Date.now()}_${safeBase}.${prepared.ext}`;
  const storageRef = ref(storage, path);

  await uploadBytes(storageRef, prepared.blob, {
    contentType: prepared.contentType,
    cacheControl: "public,max-age=31536000,immutable"
  });

  const url = await getDownloadURL(storageRef);
  return { url, path };
}

// Lísteček – škálování na max 1600 px (zachování poměru stran)
export async function uploadFlyer(file) {
  const prepared = await prepareFlyerFile(file, 1600);
  return uploadImageToPath("listecky", file, prepared);
}

// Profilová fotka vedoucího – středový ořez na poměr 2:3, max výška 1600 px, WebP
export async function uploadLeaderPhoto(file) {
  const prepared = await cropAndResizePhoto(file, 1600);
  return uploadImageToPath("vedeni", file, prepared);
}

export async function safeDeleteStorageFile(path) {
  try {
    await deleteObject(ref(storage, path));
  } catch (err) {
    if (err.code !== "storage/object-not-found") console.warn("Mazání ze Storage:", err);
  }
}
