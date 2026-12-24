import { Platform } from "react-native";
import {
  whatsappShareOptions,
  WhatsappShareRequest,
} from "./whatsapp-share-options";

export async function shareToWhatsapp(
  request: WhatsappShareRequest,
): Promise<void> {
  if (Platform.OS !== "android")
    throw new Error(
      "Direct sharing to a lead number is available on Android. Use Choose app below on this device.",
    );
  let share: (typeof import("react-native-share"))["default"];
  try {
    share = (await import("react-native-share")).default;
  } catch {
    throw new Error(
      "Install the updated APK to share files directly to WhatsApp. This APK does not include the new sharing module.",
    );
  }
  const packageName = request.business ? "com.whatsapp.w4b" : "com.whatsapp";
  const installed = await share.isPackageInstalled(packageName);
  if (!installed.isInstalled)
    throw new Error(
      `${request.business ? "WhatsApp Business" : "WhatsApp"} is not installed. Choose the app installed on your phone.`,
    );
  await share.shareSingle({
    ...whatsappShareOptions(request),
    social: (request.business
      ? share.Social.WHATSAPPBUSINESS
      : share.Social
          .WHATSAPP) as import("react-native-share").Social.Whatsapp | import("react-native-share").Social.Whatsappbusiness,
  });
}
