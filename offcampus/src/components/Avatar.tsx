// A round profile photo. `size` is in pixels.
export function Avatar({ src, size = 40, ring = false }: { src: string | null; size?: number; ring?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src ?? ""}
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-full bg-slate-200 object-cover ${ring ? "ring-2 ring-white" : ""}`}
    />
  );
}
