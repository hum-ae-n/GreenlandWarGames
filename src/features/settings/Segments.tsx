/** One choice out of a few, side by side. */
export function Segments<T extends string>({ name, title, help, options, value, onPick }: {
  name: string; title: string; help: string; options: { value: T; label: string }[]; value: T; onPick: (value: T) => void;
}) {
  return (
    <fieldset className="set-row set-speed">
      <legend className="set-title">{title}</legend>
      <div className="set-segments">
        {options.map(option => (
          <label key={option.value} className={value === option.value ? 'set-picked' : undefined}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onPick(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
      <p className="set-help">{help}</p>
    </fieldset>
  );
}
