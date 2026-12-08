export function flashField(element: HTMLElement | null): void {
  if (!element) return;
  element.classList.add("smart-autofill-highlight");
  setTimeout(() => {
    element.classList.remove("smart-autofill-highlight");
  }, 2500);
}

export function showNotificationBanner(message: string | number, isSuccess = true): void {
  if (typeof document === "undefined") return;

  let banner = document.getElementById("smart-autofill-notification");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "smart-autofill-notification";
    document.body.appendChild(banner);
  }

  const text =
    typeof message === "number"
      ? message > 0
        ? "Autofilled " + message + " field" + (message > 1 ? "s" : "") + " cleanly!"
        : "No matching fields detected on this page."
      : String(message);

  const strokeColor = isSuccess ? "#10b981" : "#ef4444";
  banner.innerHTML =
    '<div class="smart-autofill-pill">' +
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="' +
    strokeColor +
    '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
    '<polyline points="20 6 9 17 4 12"></polyline>' +
    "</svg>" +
    "<span>" +
    text +
    "</span>" +
    "</div>";

  banner.classList.add("show");
  setTimeout(() => {
    banner?.classList.remove("show");
  }, 3800);
}
