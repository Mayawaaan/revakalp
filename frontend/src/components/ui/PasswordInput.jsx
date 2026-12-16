import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/**
 * Password field with a show/hide toggle.
 *
 * Pass the field's label as `children`: it is rendered right after the input so
 * floating-label styles that rely on `peer-*` selectors keep working.
 */
export default function PasswordInput({
  className = "",
  wrapperClassName = "",
  children,
  ...inputProps
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={`relative [&>label]:max-w-[calc(100%-4.5rem)]! ${wrapperClassName}`}>
      <input
        {...inputProps}
        type={visible ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={`${className} pr-12!`}
      />
      {children}
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={inputProps.id}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#38131E]/55 hover:text-[#38131E] focus-visible:outline-none focus-visible:text-[#38131E] focus-visible:ring-1 focus-visible:ring-[#D4AF63] rounded-[2px] cursor-pointer transition-colors"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
