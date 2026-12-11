import { useRef, type KeyboardEvent } from "react";

interface Option<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  showLabel?: boolean;
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  showLabel = false,
}: SegmentedProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  // arrow keys move between options like a radio group
  const handleKey = (e: KeyboardEvent, index: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const step = e.key === "ArrowRight" ? 1 : -1;
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div className="flex flex-col gap-1.5">
      {showLabel && <span className="text-sm font-medium leading-5">{label}</span>}
      <div className="no-scrollbar max-w-full overflow-x-auto">
        <div
          role="radiogroup"
          aria-label={label}
          className="inline-flex gap-1 rounded-[10px] bg-field p-1"
        >
          {options.map((option, i) => {
            const selected = option.value === value;
            return (
              <button
                key={option.value}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => onChange(option.value)}
                onKeyDown={(e) => handleKey(e, i)}
                className={`h-9 whitespace-nowrap rounded-lg px-3.5 text-sm font-medium transition duration-150 ${
                  selected ? "bg-surface text-text" : "text-muted hover:text-text"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
