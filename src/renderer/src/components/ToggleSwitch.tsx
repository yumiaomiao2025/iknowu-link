interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}

export function ToggleSwitch({ checked, onChange, label }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="toggle-row"
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-label">{label}</span>
      <span className={`toggle-track ${checked ? "checked" : ""}`}>
        <span className="toggle-thumb" />
      </span>
    </button>
  );
}
