import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';

export type AutocompleteSuggestion = { value: string; description?: string };

export function AutocompleteField({
  id, label, value, onChange, suggestions, placeholder, icon, className = '',
}: {
  id: string; label: string; value: string; onChange: (value: string) => void;
  suggestions: AutocompleteSuggestion[]; placeholder: string; icon?: ReactNode; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const visible = useMemo(() => {
    const query = value.trim().toLocaleLowerCase();
    if (query.length < 2) return [];
    const unique = new Set<string>();
    return suggestions.filter((suggestion) => {
      const key = suggestion.value.trim().toLocaleLowerCase();
      if (!key || unique.has(key) || !`${key} ${suggestion.description ?? ''}`.toLocaleLowerCase().includes(query)) return false;
      unique.add(key);
      return true;
    }).slice(0, 7);
  }, [suggestions, value]);

  function choose(suggestion: AutocompleteSuggestion) {
    onChange(suggestion.value);
    setOpen(false);
    setActive(-1);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && visible.length) {
      event.preventDefault(); setOpen(true); setActive((index) => (index + 1) % visible.length);
    } else if (event.key === 'ArrowUp' && visible.length) {
      event.preventDefault(); setOpen(true); setActive((index) => (index <= 0 ? visible.length - 1 : index - 1));
    } else if (event.key === 'Escape') {
      setOpen(false); setActive(-1);
    } else if (event.key === 'Enter' && open && active >= 0 && visible[active]) {
      event.preventDefault(); choose(visible[active]);
    }
  }

  const listId = `${id}-suggestions`;
  return <div className={`autocomplete-field ${className}`}>
    {icon}
    <input id={id} role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={open && visible.length > 0}
      aria-controls={listId} aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
      value={value} onChange={(event) => { onChange(event.target.value); setOpen(true); setActive(-1); }}
      onFocus={() => setOpen(true)} onBlur={() => { setOpen(false); setActive(-1); }} onKeyDown={keyDown}
      placeholder={placeholder} autoComplete="off" />
    {open && value.trim().length >= 2 && <div className="autocomplete-menu" id={listId} role="listbox" aria-label={`${label} suggestions`}>
      {visible.length ? visible.map((suggestion, index) => <div key={`${suggestion.value}-${index}`} id={`${listId}-${index}`} role="option" aria-selected={active === index}
        className={`autocomplete-option${active === index ? ' is-active' : ''}`}
        onMouseDown={(event) => event.preventDefault()} onClick={() => choose(suggestion)}>
        <span>{suggestion.value}</span>{suggestion.description && <small>{suggestion.description}</small>}
      </div>) : <div className="autocomplete-empty" role="status">No matching suggestions · press Enter to search your text</div>}
    </div>}
  </div>;
}
