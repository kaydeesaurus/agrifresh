"use client";

// The staff list filters are GET forms so the result is linkable and works without JavaScript:
// the select applies on change, and the noscript button submits the same form.
export default function FilterSelect({ name, label, value, options }) {
  return (
    <label className="field filter-field">
      <span className="field-label">{label}</span>
      <select
        className="input"
        name={name}
        defaultValue={value}
        onChange={(event) => event.currentTarget.form.requestSubmit()}
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}
