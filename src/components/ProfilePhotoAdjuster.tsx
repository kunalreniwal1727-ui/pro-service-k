import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";

interface ProfilePhotoAdjusterProps {
  file: File | null;
  onCancel: () => void;
  onApply: (file: File) => Promise<boolean>;
}

interface DragStart {
  pointerId: number;
  clientX: number;
  clientY: number;
  offsetX: number;
  offsetY: number;
}

const OUTPUT_SIZE = 640;

export function ProfilePhotoAdjuster({ file, onCancel, onApply }: ProfilePhotoAdjusterProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const dragStart = useRef<DragStart | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 });
  const [cropSize, setCropSize] = useState(320);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (!file) {
      imageRef.current = null;
      setImageUrl("");
      setImageDimensions({ width: 0, height: 0 });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      return;
    }

    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      imageRef.current = image;
      setImageDimensions({ width: image.naturalWidth, height: image.naturalHeight });
      setImageUrl(url);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    image.onerror = () => {
      toast.error("This photo could not be opened. Please choose another image.");
      onCancel();
    };
    image.src = url;

    return () => URL.revokeObjectURL(url);
  }, [file, onCancel]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setCropSize(entry.contentRect.width);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [file]);

  const coverScale = imageDimensions.width > 0 && imageDimensions.height > 0
    ? cropSize / Math.min(imageDimensions.width, imageDimensions.height)
    : 1;
  const displayedWidth = imageDimensions.width * coverScale;
  const displayedHeight = imageDimensions.height * coverScale;

  const movePhoto = (event: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start || start.pointerId !== event.pointerId) return;

    const maxX = Math.max(0, (displayedWidth * zoom - cropSize) / 2);
    const maxY = Math.max(0, (displayedHeight * zoom - cropSize) / 2);
    const x = start.offsetX + event.clientX - start.clientX;
    const y = start.offsetY + event.clientY - start.clientY;
    setOffset({
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    });
  };

  const applyCrop = async () => {
    const image = imageRef.current;
    if (!image || imageDimensions.width === 0 || cropSize === 0) return;

    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const context = canvas.getContext("2d");
    if (!context) {
      toast.error("Your browser could not prepare this photo.");
      return;
    }

    const scale = coverScale * zoom;
    const sourceSize = cropSize / scale;
    const sourceX = Math.max(0, Math.min(
      imageDimensions.width - sourceSize,
      imageDimensions.width / 2 - offset.x / scale - sourceSize / 2,
    ));
    const sourceY = Math.max(0, Math.min(
      imageDimensions.height - sourceSize,
      imageDimensions.height / 2 - offset.y / scale - sourceSize / 2,
    ));

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    setApplying(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      if (!blob) throw new Error("This photo could not be prepared.");
      const adjustedFile = new File([blob], "professional-profile.jpg", {
        type: "image/jpeg",
        lastModified: Date.now(),
      });
      if (await onApply(adjustedFile)) onCancel();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "This photo could not be saved.");
    } finally {
      setApplying(false);
    }
  };

  return (
    <Dialog open={file !== null} onOpenChange={(open) => { if (!open && !applying) onCancel(); }}>
      <DialogContent className="max-w-[calc(100%-24px)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adjust profile photo</DialogTitle>
          <DialogDescription className="sr-only">Crop area for your profile photo</DialogDescription>
        </DialogHeader>
        <div
          ref={viewportRef}
          className="relative mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-lg bg-muted touch-none select-none"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            dragStart.current = {
              pointerId: event.pointerId,
              clientX: event.clientX,
              clientY: event.clientY,
              offsetX: offset.x,
              offsetY: offset.y,
            };
          }}
          onPointerMove={movePhoto}
          onPointerUp={(event) => {
            if (dragStart.current?.pointerId === event.pointerId) dragStart.current = null;
          }}
          onPointerCancel={() => { dragStart.current = null; }}
          aria-label="Profile photo crop area"
        >
          {imageUrl && (
            <img
              src={imageUrl}
              alt="Photo crop preview"
              draggable={false}
              className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
              style={{
                width: displayedWidth,
                height: displayedHeight,
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${zoom})`,
              }}
            />
          )}
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <label htmlFor="profile-photo-zoom" className="font-medium">Zoom</label>
            <span className="text-muted-foreground">{Math.round(zoom * 100)}%</span>
          </div>
          <Slider
            id="profile-photo-zoom"
            aria-label="Zoom profile photo"
            min={1}
            max={3}
            step={0.05}
            value={[zoom]}
            onValueChange={(values) => {
              const nextZoom = values[0];
              if (nextZoom !== undefined) setZoom(nextZoom);
            }}
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={applying}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void applyCrop()} disabled={!imageUrl || applying}>
            {applying ? "Saving…" : "Use photo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}