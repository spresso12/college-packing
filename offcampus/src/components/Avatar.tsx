// A round profile photo. Photos are optional, so without one it shows the
// person's first initial on a soft brand-colored circle instead.
export function Avatar({ src, name, size = 40, ring = false }: { src: string | null; name?: string | null; size?: number; ring?: boolean }) {
  const ringClass = ring ? "ring-2 ring-white" : "";
  if (!src) {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
        className={`flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-serif font-semibold text-brand-700 ${ringClass}`}
      >
        {name?.trim()?.[0]?.toUpperCase() ?? "👤"}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-full bg-stone-200 object-cover ${ringClass}`}
    />
  );
}
