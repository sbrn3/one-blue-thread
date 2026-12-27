import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { InteractionManager, View } from 'react-native';
import { peekRowImage, retainRowImage, type RowImage } from './rowImages';
import { Guard, loadSkia, rowImageFor, thumbnailKeyOf, type SkImage, type TapestryThumbnailProps } from './Tapestry';
import { queueThumbnail } from './thumbnailImage';

/**
 * S14 fix 5 — a My tapestries row's thumbnail (Library list). The offer
 * sheet's TapestryThumbnail shows a PNG data URI through RN's <Image>; in the
 * scrolling list that left a native copy of the ~1.1 MB URI on every row
 * mount (.device/s14/memory3.md). Here the row draws an in-memory Skia image
 * (rowImageFor in Tapestry.tsx, rowImages.ts) on its own small Canvas: one image draw, no
 * picture replay, no animation. Only the list's drawn rows (MAX_DRAWN_PIECES)
 * mount this, so a handful of Canvases at most (the S09 lesson: each Canvas
 * is its own GL surface). The row retains its image while mounted, so an
 * eviction or a clear never disposes what it draws. Without Skia, `fallback`.
 */
export function TapestryPieceThumbnail({
  snapshot,
  chapter = 1,
  details,
  crop,
  width = 108,
  height = 78,
  accessibilityLabel,
  fallback = null,
  pending = null,
  style,
  ground = null,
}: TapestryThumbnailProps) {
  const key = thumbnailKeyOf(snapshot, chapter, details, crop, width, height, ground);
  const [state, setState] = useState<{ key: string; image: RowImage<SkImage> | null } | null>(null);
  // An image already held for this key (a row scrolled back into view) shows at once, with no job.
  const held = state?.key === key || !loadSkia() ? undefined : peekRowImage<SkImage>(key);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (held !== undefined) return;
    let cancel: (() => void) | null = null;
    let live = true;
    const after = InteractionManager.runAfterInteractions(() => {
      if (live) cancel = queueThumbnail(job);
    });
    return () => {
      live = false;
      after.cancel?.();
      cancel?.();
    };
    function job() {
      let image: RowImage<SkImage> | null = null;
      try {
        image = rowImageFor(snapshot, chapter, details, crop, width, height, ground);
      } catch {
        image = null;
      } finally {
        if (mountedRef.current) setState({ key, image });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const ready = state?.key === key ? state : held !== undefined ? { key, image: held } : null;
  const image = ready?.image ?? null;
  // Retained from the commit that first shows it until the row lets it go (rowImages.ts).
  useLayoutEffect(() => (image ? retainRowImage(image) : undefined), [image]);
  if (!loadSkia() || (ready && !ready.image)) return <>{fallback}</>;

  return (
    <View
      style={[{ width, height, overflow: 'hidden', borderRadius: 4 }, style]}
      accessible={accessibilityLabel !== undefined}
      accessibilityRole={accessibilityLabel !== undefined ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
    >
      {image ? (
        <Guard fallback={pending}>
          <RowImageCanvas row={image} width={width} height={height} />
        </Guard>
      ) : (
        pending
      )}
    </View>
  );
}

/**
 * One row image on one small Canvas, stretched to the box exactly as the PNG
 * was (fill; Skia's default linear sampling). Memoised on the held image and
 * box, so a row re-rendered while the list scrolls never re-presents it.
 */
const RowImageCanvas = memo(function RowImageCanvas({ row, width, height }: { row: RowImage<SkImage>; width: number; height: number }) {
  const { Canvas, Image: SkiaImage } = loadSkia()!;
  return (
    <Canvas style={{ width, height }} pointerEvents="none">
      <SkiaImage image={row.image} x={0} y={0} width={width} height={height} fit="fill" />
    </Canvas>
  );
});
