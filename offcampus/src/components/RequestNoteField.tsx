// An optional short note sent with a join request, e.g. "I can only leave at
// 3:30, is that OK?". The organizer reads it before they accept or decline.
// Keep this in sync with REQUEST_NOTE_MAX in app/pools/actions.ts.
export const REQUEST_NOTE_MAX = 200;

export function RequestNoteField() {
  return (
    <label className="block space-y-1">
      <span className="label">Note for them (optional)</span>
      <textarea
        name="requestNote"
        rows={2}
        maxLength={REQUEST_NOTE_MAX}
        className="input"
        placeholder="e.g. I can only leave at 3:30, is that OK?"
      />
    </label>
  );
}
