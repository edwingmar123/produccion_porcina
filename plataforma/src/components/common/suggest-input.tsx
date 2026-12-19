import { useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type SuggestItem = {
  id: string;
  primary: string;
  secondary?: string;
  data?: unknown;
};

export function SuggestInput({
  id,
  value,
  onChange,
  onPick,
  items,
  placeholder,
  maxLength,
  className,
  disabled,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  onPick: (item: SuggestItem) => void;
  items: SuggestItem[];
  placeholder?: string;
  maxLength?: number;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const blurTimer = useRef<number | null>(null);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (q.length < 1) return [];
    return items
      .filter((it) => {
        const hay = `${it.primary} ${it.secondary ?? ""}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8);
  }, [items, value]);

  return (
    <div className={cn("relative", className)}>
      <Input
        id={id}
        value={value}
        disabled={disabled}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          blurTimer.current = window.setTimeout(() => setOpen(false), 150);
        }}
      />
      {open && filtered.length > 0 ? (
        <ul className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-popover py-1 text-sm shadow-md">
          {filtered.map((it) => (
            <li key={it.id}>
              <button
                type="button"
                className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-muted"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (blurTimer.current) window.clearTimeout(blurTimer.current);
                  onPick(it);
                  setOpen(false);
                }}
              >
                <span className="font-medium">{it.primary}</span>
                {it.secondary ? <span className="text-xs text-muted-foreground">{it.secondary}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
