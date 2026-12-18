"use client";

import { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { apiErrorMessage } from "@/lib/apiError";

const MAX_SIDE = 800;
const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

/** Reads an image file and scales it down to a small JPEG data URL, so phone photos stay well under the server's 5 MB. */
async function toPhotoDataUrl(file: File): Promise<string> {
    const url = URL.createObjectURL(file);
    try {
        const img = new window.Image();
        img.src = url;
        await img.decode();
        const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("No canvas");
        // JPEG has no transparency: put a white background under it.
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/jpeg", 0.85);
    } finally {
        URL.revokeObjectURL(url);
    }
}

// Literal class strings so Tailwind keeps them.
const ACCENT = {
    rose: { circle: "bg-rose-100 text-rose-600", button: "border-rose-200 text-rose-700 hover:bg-rose-50" },
    purple: { circle: "bg-purple-100 text-purple-700", button: "border-purple-300 text-purple-600 hover:bg-purple-50" },
};

/** A person's photo (or first letter) with a button that replaces it. The new photo is saved as soon as it is chosen. */
export default function PhotoUpload({ name, image, accent, note, onUpload }: {
    name: string;
    image: string | null | undefined;
    accent: keyof typeof ACCENT;
    note: string;
    /** Saves the data URL and returns the address the photo is now served from. */
    onUpload: (dataUrl: string) => Promise<string>;
}) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    // The photo just saved, shown until the lists behind this popup have reloaded.
    const [saved, setSaved] = useState<string | null>(null);
    const photo = saved ?? image;

    const choose = async (file: File | undefined) => {
        if (!file) return;
        if (!ACCEPT.split(",").includes(file.type)) {
            toast.error("Choose a JPG, PNG, WebP or GIF picture.");
            return;
        }
        setBusy(true);
        try {
            let dataUrl: string;
            try {
                dataUrl = await toPhotoDataUrl(file);
            } catch {
                toast.error(`${file.name} can't be opened as a picture. Choose another one.`);
                return;
            }
            setSaved(await onUpload(dataUrl));
            toast.success(`Photo of ${name} saved.`);
        } catch (err) {
            toast.error(apiErrorMessage(err, "The photo wasn't saved. Try again in a moment."));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex items-center gap-4">
            {photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- uploaded photo, host depends on the server's storage
                <img src={photo} alt={`Photo of ${name}`} className="h-20 w-20 shrink-0 rounded-full object-cover" />
            ) : (
                <div aria-hidden="true" className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-full text-2xl font-bold ${ACCENT[accent].circle}`}>{name.charAt(0)}</div>
            )}
            <div className="min-w-0">
                <input
                    ref={inputRef}
                    type="file"
                    accept={ACCEPT}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; choose(file); }}
                />
                <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    disabled={busy}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-lg border bg-white px-4 text-sm font-medium transition-colors disabled:opacity-60 ${ACCENT[accent].button}`}
                >
                    {busy ? <Loader2 size={16} className="motion-safe:animate-spin" /> : <Camera size={16} />}
                    {busy ? "Saving photo..." : photo ? "Change photo" : "Add photo"}
                </button>
                <p className="mt-1.5 text-sm text-gray-500">{note}</p>
            </div>
        </div>
    );
}
