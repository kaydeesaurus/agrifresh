import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { requireRole } from "@/lib/auth";
import { getProduct } from "@/lib/catalog";
import { db } from "@/lib/db";
import { ApiError, route } from "@/lib/http";

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// P3. Photos live on local disk (Q41): the file goes into public/images/products and image_url
// points at it. Not valid on a read-only or serverless deployment.
export const POST = route(async (req, { params }) => {
  const user = await requireRole("farmer", "admin");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(404, "NOT_FOUND", "Product not found.");
  if (!(await getProduct(id, user))) throw new ApiError(404, "NOT_FOUND", "Product not found.");

  const form = await req.formData().catch(() => null);
  const file = form?.get("photo");
  if (!file || typeof file === "string") {
    throw new ApiError(400, "VALIDATION_ERROR", "Choose a photo.", { photo: "Choose a photo." });
  }
  const ext = TYPES[file.type];
  if (!ext) {
    throw new ApiError(400, "VALIDATION_ERROR", "Use a JPG, PNG or WebP image.", {
      photo: "JPG, PNG or WebP.",
    });
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new ApiError(400, "VALIDATION_ERROR", "Up to 5 MB.", { photo: "Up to 5 MB." });
  }

  // A new name per upload, so a cached image cannot outlive the file it replaced.
  const filename = `product-${id}-${Date.now()}.${ext}`;
  const dir = path.join(process.cwd(), "public", "images", "products");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), Buffer.from(await file.arrayBuffer()));

  const imageUrl = `/images/products/${filename}`;
  await db.query("UPDATE products SET image_url = ? WHERE id = ?", [imageUrl, id]);
  return Response.json({ imageUrl });
});
