import { cn } from "@/lib/utils/cn";

const variants = {
  primary: "bg-accent text-white hover:bg-accent/90",
  secondary: "border border-line bg-surface text-ink hover:bg-canvas",
  danger: "border border-red-200 bg-surface text-red-700 hover:bg-red-50",
};

export function buttonClass(variant: keyof typeof variants = "primary", className?: string) {
  return cn(
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    className,
  );
}

export function Button({
  variant,
  className,
  ...props
}: React.ComponentProps<"button"> & { variant?: keyof typeof variants }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}
