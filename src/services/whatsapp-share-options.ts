export type PreparedWhatsappFile = {
  uri: string;
  name: string;
  mime_type: string;
  webFile?: File;
};
export type WhatsappShareRequest = {
  phone: string;
  message: string;
  files: PreparedWhatsappFile[];
  business: boolean;
};

export function whatsappShareOptions(request: WhatsappShareRequest) {
  if (!/^[1-9]\d{6,14}$/.test(request.phone))
    throw new Error("Enter a valid mobile number with country code.");
  if (!request.files.length) throw new Error("Select at least one attachment.");
  if (
    request.files.some(
      (file) =>
        !file.uri.startsWith("file://") && !file.uri.startsWith("content://"),
    )
  )
    throw new Error("Download attachments before sharing.");
  const types = request.files.map((file) => file.mime_type);
  const type = types.every((t) => t === types[0])
    ? types[0]
    : types.every((t) => t.startsWith("image/"))
      ? "image/*"
      : "*/*";
  return {
    whatsAppNumber: request.phone,
    message: request.message,
    type,
    ...(request.files.length === 1
      ? { url: request.files[0].uri }
      : { urls: request.files.map((file) => file.uri) }),
    useInternalStorage: true,
  };
}
