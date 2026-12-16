import "server-only";
import { waConfig } from "./config";

/** wa.me link to the restaurant's WhatsApp, or null when WA_DISPLAY_NUMBER isn't set (buttons then stay hidden). */
export function whatsappChatUrl(text = "Hi! I'd like to order") {
  const { displayNumber } = waConfig();
  return displayNumber ? `https://wa.me/${displayNumber}?text=${encodeURIComponent(text)}` : null;
}
