import logoMark from "@/assets/logo-mark.webp";
import { cn } from "@/lib/utils";

/** AI Auto Parts logo mark (gear + neural circuit). Sized by the caller via className. */
export function BrandMark({ className, float = false }: { className?: string; float?: boolean }) {
  return (
    <img
      src={logoMark}
      alt="AI Auto Parts logo"
      width={256}
      height={256}
      decoding="async"
      className={cn("select-none object-contain", float ? "logo-float" : "logo-glow", className)}
      draggable={false}
    />
  );
}
