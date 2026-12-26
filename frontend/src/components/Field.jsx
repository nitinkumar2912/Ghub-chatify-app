import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function Field({ label, hint, icon: Icon, type = "text", ...input }) {
  const id = useId();
  const [isRevealed, setIsRevealed] = useState(false);
  const isPassword = type === "password";
  const Toggle = isRevealed ? EyeOff : Eye;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-control">
        {Icon && <Icon size={18} aria-hidden="true" />}
        <input
          id={id}
          type={isPassword && isRevealed ? "text" : type}
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...input}
        />
        {isPassword && (
          <button
            type="button"
            className="field-toggle"
            onClick={() => setIsRevealed(!isRevealed)}
            aria-label={isRevealed ? "Hide password" : "Show password"}
          >
            <Toggle size={18} />
          </button>
        )}
      </div>
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}
