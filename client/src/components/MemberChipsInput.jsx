import { useRef, useState } from 'react';
import { CloseIcon } from './Icons.jsx';
import './MemberChipsInput.css';

/**
 * A text box that turns names into removable chips: Enter, a comma or the Add button adds the typed
 * name; pasting "Asha, Rohan" adds both; Backspace in an empty box removes the last chip.
 *
 * The parent owns the list and decides what may be added:
 * - onAdd(names) adds names in order until one is refused (and shows why); it returns how many it took.
 * - onRemove(name) removes one.
 * - onDraftChange(text, reason) updates the text box; reason is 'type' when the person typed and
 *   'add' when names were just taken out of it (so an error onAdd just showed must stay).
 * Used inside FormField, which passes id, aria-invalid and aria-describedby for the text box.
 */
export function MemberChipsInput({
  id,
  name,
  members,
  draft,
  onDraftChange,
  onAdd,
  onRemove,
  disabled,
  placeholder = 'Type a name',
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}) {
  const inputRef = useRef(null);
  const [announcement, setAnnouncement] = useState('');

  function add(names) {
    const taken = onAdd(names);
    const added = names.slice(0, taken).map((value) => value.trim()).filter(Boolean);
    if (added.length > 0) setAnnouncement(`Added ${added.join(', ')}`);
    return taken;
  }

  function addDraft() {
    if (!draft.trim()) return;
    if (add([draft]) === 1) onDraftChange('', 'add');
    inputRef.current?.focus();
  }

  function remove(memberName) {
    onRemove(memberName);
    setAnnouncement(`Removed ${memberName}`);
    inputRef.current?.focus();
  }

  function handleChange(event) {
    const { value } = event.target;
    if (!value.includes(',')) {
      onDraftChange(value, 'type');
      return;
    }
    // Typed or pasted commas: add every finished name and keep whatever follows the last comma
    // (or, if a name was refused, that name onwards, so it can be corrected).
    const parts = value.split(',');
    const rest = parts.pop();
    const taken = add(parts);
    onDraftChange([...parts.slice(taken), rest].join(',').trimStart(), 'add');
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter') {
      // Enter adds the name instead of submitting the whole form.
      event.preventDefault();
      addDraft();
    } else if (event.key === 'Backspace' && draft === '' && members.length > 0) {
      event.preventDefault();
      remove(members.at(-1));
    }
  }

  return (
    <div className="chips">
      <div className="chips-row">
        {/* A click anywhere in the box goes to the text box; keyboard users reach it with Tab. */}
        <div
          className="chips-box"
          data-invalid={ariaInvalid ? 'true' : undefined}
          data-disabled={disabled ? 'true' : undefined}
          onClick={() => inputRef.current?.focus()}
        >
          {members.length > 0 && (
            <ul className="chips-list" aria-label="People added">
              {members.map((memberName) => (
                <li key={memberName.toLowerCase()} className="chip">
                  <span className="chip-name">{memberName}</span>
                  <button
                    type="button"
                    className="chip-remove"
                    aria-label={`Remove ${memberName}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      remove(memberName);
                    }}
                    disabled={disabled}
                  >
                    <CloseIcon width={14} height={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            ref={inputRef}
            id={id}
            name={name}
            className="chips-input"
            value={draft}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder={members.length > 0 ? 'Add another name' : placeholder}
            autoComplete="off"
            enterKeyHint="enter"
            disabled={disabled}
            aria-invalid={ariaInvalid}
            aria-describedby={ariaDescribedBy}
          />
        </div>
        <button type="button" className="btn btn-secondary chips-add" onClick={addDraft} disabled={disabled || !draft.trim()}>
          Add
        </button>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
