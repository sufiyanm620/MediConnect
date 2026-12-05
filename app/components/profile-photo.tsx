"use client";

import Image, { type ImageLoaderProps, type ImageProps } from "next/image";
import { useEffect, useRef, useState } from "react";
import { cloudinaryDelivery, profileImageLimit, profileImageSource, profileImageTypes } from "@/lib/profile-image";
import { requestJson } from "./list-page";

function deliveryLoader({ src, width }: ImageLoaderProps) {
  const url = cloudinaryDelivery(src);
  if (!url) return src;
  url.pathname = url.pathname.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${width}/`);
  return url.href;
}

export function ProfilePhoto({ src, alt, allowPreview = false, ...props }: Omit<ImageProps, "src" | "loader" | "onError" | "unoptimized"> & {
  src?: string | null; allowPreview?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  const source = profileImageSource(src, allowPreview) || "/doctor.png";
  const image = failed === source ? "/doctor.png" : source;
  const cloudinary = Boolean(cloudinaryDelivery(image));
  return <Image {...props} src={image} alt={alt} loader={cloudinary ? deliveryLoader : undefined}
    unoptimized={!cloudinary && !image.startsWith("/")} referrerPolicy="no-referrer"
    onError={() => setFailed(source)} />;
}

export function useProfilePhoto(role: "patient" | "doctor") {
  const [preview, setPreview] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController>();
  const objectURL = useRef<string>();
  const clearObjectURL = () => {
    if (objectURL.current) URL.revokeObjectURL(objectURL.current);
    objectURL.current = undefined;
  };
  useEffect(() => () => { controller.current?.abort(); clearObjectURL(); }, []);

  async function upload(file: File | undefined, onReady: (url: string) => void) {
    if (!file) return;
    controller.current?.abort();
    clearObjectURL();
    setError("");
    if (!profileImageTypes.includes(file.type) || !file.size || file.size > profileImageLimit) {
      setPreview("");
      setUploading(false);
      setError("Choose a JPEG, PNG, or WebP image up to 3 MiB.");
      return;
    }

    const request = new AbortController();
    controller.current = request;
    objectURL.current = URL.createObjectURL(file);
    setPreview(objectURL.current);
    setUploading(true);
    try {
      const { data } = await requestJson<{ url: string }>(`/api/profile/image?role=${role}`, {
        method: "POST", headers: { "Content-Type": file.type }, body: file, signal: request.signal,
      });
      if (request.signal.aborted) return;
      onReady(data.url);
      setPreview(data.url);
    } catch (failure) {
      if (request.signal.aborted) return;
      setPreview("");
      setError(failure instanceof Error ? failure.message : "Unable to upload the image.");
    } finally {
      if (!request.signal.aborted) {
        clearObjectURL();
        setUploading(false);
      }
    }
  }
  return { preview, uploading, error, upload, clearPreview: () => setPreview("") };
}
