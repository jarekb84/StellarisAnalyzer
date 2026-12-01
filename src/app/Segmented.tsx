// A quiet segmented control, and the toolbar that holds controls right above their table.
import "./controls.css";

/** Options as [value, label, tooltip]. Disabled options keep their place and say why. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string, string])[];
  onChange: (v: T) => void;
  disabled?: Partial<Record<T, string>>;
}) {
  return (
    <span className="seg-ctl">
      <span className="seg-label">{label}</span>
      <span className="modes" role="radiogroup" aria-label={label}>
        {options.map(([v, text, title]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            className={value === v ? "on" : ""}
            title={disabled?.[v] ?? title}
            disabled={!!disabled?.[v]}
            onClick={() => onChange(v)}
          >
            {text}
          </button>
        ))}
      </span>
    </span>
  );
}
