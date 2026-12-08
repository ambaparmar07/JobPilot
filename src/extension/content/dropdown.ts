/**
 * Handles Lever-style custom dropdown button clicks.
 * Preserves legacy click + setTimeout 100ms discovery pattern.
 */
export function fillCustomDropdown(
  buttonEl: HTMLElement | null,
  targetValue: string | number | null | undefined
): boolean {
  if (!buttonEl || targetValue === null || targetValue === undefined) return false;
  const targetLower = String(targetValue).toLowerCase().trim();
  if (!targetLower) return false;

  // Open dropdown
  buttonEl.click();

  // Search for option in DOM after slight delay matching legacy scripts/content.js
  setTimeout(() => {
    if (typeof document === "undefined") return;
    const options = document.querySelectorAll(
      '.dropdown-item, .select-option, [role="option"], li'
    );
    for (let i = 0; i < options.length; i++) {
      const opt = options[i] as HTMLElement;
      const text = (opt.innerText || opt.textContent || "").toLowerCase().trim();
      if (text === targetLower || text.includes(targetLower) || targetLower.includes(text)) {
        opt.click();
        break;
      }
    }
  }, 100);

  return true;
}
