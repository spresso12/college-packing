"use client";

import { useRef, useState } from "react";
import { Camera } from "lucide-react";

const SIZE = 320; // final photo is 320×320 pixels

/**
 * Lets the user pick (or take) a photo, crops it to a square, shrinks it, and
 * puts the result in a hidden <input name="photo"> so the form submits it.
 */
export function PhotoPicker({ current }: { current: string | null }) {
  const [preview, setPreview] = useState<string | null>(current);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function onFileChosen(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    try {
      const dataUrl = await resizeToSquare(file);
      setPreview(dataUrl);
      setValue(dataUrl);
    } catch {
      setError("Couldn't read that image. Try another one.");
    }
  }

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => fileInput.current?.click()}
        className="h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-dashed border-stone-300 bg-stone-50"
        aria-label="Choose profile photo"
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Your profile photo" className="h-full w-full object-cover" />
        ) : (
          <Camera aria-hidden strokeWidth={1.5} className="size-6 text-stone-600" />
        )}
      </button>
      <div className="text-sm">
        <button type="button" onClick={() => fileInput.current?.click()} className="font-semibold text-brand-600">
          {preview ? "Change photo" : "Add a photo"}
        </button>
        {preview && (
          <button
            type="button"
            onClick={() => {
              setPreview(null);
              setValue("remove"); // tells the server to delete the photo
            }}
            className="ml-3 text-stone-600 underline"
          >
            Remove
          </button>
        )}
        <p className="text-stone-600">Optional. Helps your pool find you.</p>
        {error && <p className="text-red-600">{error}</p>}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => onFileChosen(e.target.files?.[0])}
      />
      <input type="hidden" name="photo" value={value} />
    </div>
  );
}

/** Draws the center square of the image onto a small canvas and returns a JPEG data URL. */
async function resizeToSquare(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();

  return canvas.toDataURL("image/jpeg", 0.82);
}
