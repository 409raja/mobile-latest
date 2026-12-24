// Web fallback. The .native implementation is picked by Metro for APK/iOS builds.
import type { WhatsappShareRequest } from "./whatsapp-share-options";
export async function shareToWhatsapp(
  _request: WhatsappShareRequest,
): Promise<void> {
  throw new Error(
    "Direct WhatsApp file sharing requires the updated Android app.",
  );
}
