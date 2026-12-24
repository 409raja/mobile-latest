import { Text } from '../font/AppTypography';
import { createElement, useEffect, useState } from "react";
import { ActivityIndicator, Image, Linking, Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, View,  } from 'react-native';
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import {
  attachmentRequest,
  WhatsappAttachment,
} from "../services/whatsapp-content";
import { shareToWhatsapp } from "../services/whatsapp-native-share";
import type { PreparedWhatsappFile } from "../services/whatsapp-share-options";
import { ThemeColors } from "../theme/colors";
import { useNestedBack } from "../hooks/useNestedBack";
import { AppTab } from "../types/navigation";
import { whatsappUrl } from "../utils/phone";

export function WhatsAppShareSheet({
  attachments,
  phone,
  message,
  onClose,
  theme,
  backTab,
}: {
  attachments: WhatsappAttachment[];
  phone: string;
  message: string;
  onClose: () => void;
  theme: ThemeColors;
  backTab: AppTab;
}) {
  const [prepared, setPrepared] = useState<PreparedWhatsappFile[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [business, setBusiness] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState("Preparing files…");
  const close = () => {
    if (!busy) onClose();
  };
  useNestedBack(true, backTab, "whatsapp-share-files", close);

  useEffect(() => {
    let active = true;
    const uris: string[] = [];
    let task: FileSystem.DownloadResumable | undefined;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    setPrepared([]);
    setError("");
    setNotice("");
    async function prepare() {
      if (
        !attachments.length ||
        attachments.length > 10 ||
        attachments.reduce((sum, file) => sum + file.size, 0) >
          100 * 1024 * 1024
      )
        throw new Error(
          "Select up to 10 files, with a combined size up to 100 MB.",
        );
      const results: PreparedWhatsappFile[] = [];
      for (const [index, file] of attachments.entries()) {
        if (!active) return;
        setProgress(
          `Downloading ${index + 1}/${attachments.length}: ${file.name}`,
        );
        const request = await attachmentRequest(file.id);
        if (!active) return;
        let timedOut = false;
        timer = setTimeout(() => {
          timedOut = true;
          controller.abort();
          void task?.cancelAsync().catch(() => {});
        }, 90000);
        try {
          if (Platform.OS === "web") {
            const response = await fetch(request.url, {
              headers: request.headers,
              signal: controller.signal,
            });
            if (!response.ok)
              throw new Error(
                `Unable to download ${file.name}. It may have been removed or disabled.`,
              );
            const blob = await response.blob();
            if (!active) return;
            const webFile = new File([blob], file.name, {
              type: file.mime_type,
            });
            const uri = URL.createObjectURL(webFile);
            uris.push(uri);
            results.push({
              uri,
              name: file.name,
              mime_type: file.mime_type,
              webFile,
            });
          } else {
            const uri = `${FileSystem.cacheDirectory}whatsapp-${Date.now()}-${file.id}-${file.name}`;
            uris.push(uri);
            task = FileSystem.createDownloadResumable(
              request.url,
              uri,
              { headers: request.headers },
              (event) => {
                if (active && event.totalBytesExpectedToWrite > 0)
                  setProgress(
                    `Downloading ${index + 1}/${attachments.length}: ${Math.round((100 * event.totalBytesWritten) / event.totalBytesExpectedToWrite)}%`,
                  );
              },
            );
            const result = await task.downloadAsync();
            if (!active || !result || result.status !== 200) {
              await FileSystem.deleteAsync(uri, { idempotent: true });
              if (!active) return;
              throw new Error(
                timedOut
                  ? "Download timed out. Please retry."
                  : `Unable to download ${file.name}. It may have been removed or disabled.`,
              );
            }
            results.push({ uri, name: file.name, mime_type: file.mime_type });
          }
        } finally {
          clearTimeout(timer);
        }
      }
      if (active) {
        setPrepared(results);
        setProgress("");
      }
    }
    void prepare().catch((e) => {
      if (active) {
        setProgress("");
        setError(e instanceof Error ? e.message : "Unable to download files.");
      }
    });
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
      const cleanup = () =>
        Promise.all(
          uris.map((uri) =>
            Platform.OS === "web"
              ? URL.revokeObjectURL(uri)
              : FileSystem.deleteAsync(uri, { idempotent: true }).catch(
                  () => {},
                ),
          ),
        );
      if (Platform.OS === "web") void cleanup();
      else
        void (async () => {
          await task?.cancelAsync().catch(() => {});
          await cleanup();
        })();
    };
  }, [attachments, attempt]);

  async function share() {
    if (!prepared.length || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (Platform.OS === "web") {
        const files = prepared.map((file) => file.webFile!);
        if (!navigator.canShare?.({ files, text: message }))
          throw new Error(
            "This browser cannot share these files. Download them below or use the updated Android app.",
          );
        await navigator.share({ files, text: message });
      } else if (Platform.OS === "android") {
        await shareToWhatsapp({ phone, message, files: prepared, business });
      } else {
        if (prepared.length !== 1)
          throw new Error(
            "Share one file at a time on this device. Direct sharing with a lead number requires Android.",
          );
        await Sharing.shareAsync(prepared[0].uri, {
          mimeType: prepared[0].mime_type,
        });
      }
      setNotice(
        "Sharing opened. Check the recipient and content in WhatsApp, then tap Send.",
      );
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      if (
        !/cancel|dismiss|user did not share/i.test(reason) &&
        !(e instanceof Error && e.name === "AbortError")
      )
        setError(reason || "Unable to open WhatsApp.");
    } finally {
      setBusy(false);
    }
  }
  const ready = prepared.length === attachments.length && prepared.length > 0;
  async function openLeadChat() {
    setError("");
    try {
      await Linking.openURL(whatsappUrl(phone, message));
    } catch {
      setError("Unable to open the lead chat. Please check that WhatsApp is available.");
    }
  }
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <SafeAreaView style={s.overlay}>
        <View
          style={[
            s.sheet,
            {
              backgroundColor: theme.background,
              borderColor: theme.surfaceBorder,
            },
          ]}
        >
          <Text style={[s.title, { color: theme.text }]} fontCategory="content">
            Share message & files
          </Text>
          <Text style={{ color: theme.text }} fontCategory="content">To: +{phone}</Text>
          {Platform.OS === "web" && (
            <View style={{ gap: 6 }}>
              <Pressable accessibilityRole="button" onPress={() => void openLeadChat()} style={[s.button, { backgroundColor: theme.success }]}>
                <Text style={s.white} fontCategory="content">Open lead chat (+{phone})</Text>
              </Pressable>
              <Text style={[s.help, { color: theme.textMuted }]} fontCategory="content">Opens this number with the message and selected cloud links. Uploaded files are shared separately below; choose this recipient in WhatsApp.</Text>
            </View>
          )}
          <ScrollView contentContainerStyle={{ gap: 10 }}>
            <Text
              style={[
                s.message,
                { color: theme.text, backgroundColor: theme.surface },
              ]} fontCategory="content"
            >
              {message}
            </Text>
            {attachments.map((file) => (
              <Text key={file.id} style={{ color: theme.textMuted }} fontCategory="content">
                {file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB
              </Text>
            ))}
            {prepared.length === 1 &&
              prepared[0].mime_type.startsWith("image/") && (
                <Image
                  source={{ uri: prepared[0].uri }}
                  resizeMode="contain"
                  style={s.image}
                />
              )}
            {Platform.OS === "web" && prepared.length === 1 && prepared[0].mime_type === "application/pdf" &&
              createElement("iframe", { src: prepared[0].uri, title: prepared[0].name, style: { width: "100%", height: 280, border: 0 } })}
            {!ready && progress && (
              <View>
                <ActivityIndicator color={theme.primary} />
                <Text style={[s.help, { color: theme.textMuted }]} fontCategory="content">
                  {progress}
                </Text>
              </View>
            )}
            {Platform.OS === "android" && (
              <View style={s.row}>
                {[false, true].map((value) => (
                  <Pressable
                    key={String(value)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: business === value }}
                    disabled={busy}
                    onPress={() => setBusiness(value)}
                    style={[
                      s.choice,
                      {
                        borderColor: theme.primary,
                        backgroundColor:
                          business === value ? theme.primary : theme.surface,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: business === value ? "#fff" : theme.text,
                      }} fontCategory="content"
                    >
                      {value ? "WhatsApp Business" : "WhatsApp"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            <Text style={[s.help, { color: theme.textMuted }]} fontCategory="content">
              {Platform.OS === "android"
                ? "The selected lead number, message and files will be passed to WhatsApp. Check the recipient and caption before sending. WhatsApp may still ask you to select a contact."
                : Platform.OS === "web"
                  ? "Choose WhatsApp and the recipient in the share menu. For sharing directly to a lead number, use the updated Android app."
                  : "Choose WhatsApp and the recipient. This device shares the file separately from the message."}
            </Text>
            {!!error && (
              <Text accessibilityRole="alert" style={{ color: theme.text }} fontCategory="content">
                {error}
              </Text>
            )}
            {!!notice && <Text style={{ color: theme.text }} fontCategory="content">{notice}</Text>}
            {!ready && !!error && (
              <Pressable
                onPress={() => setAttempt((n) => n + 1)}
                style={s.button}
              >
                <Text style={{ color: theme.primary }} fontCategory="content">Retry download</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={!ready || busy}
              onPress={() => void share()}
              style={[
                s.button,
                {
                  backgroundColor: theme.success,
                  opacity: ready && !busy ? 1 : 0.5,
                },
              ]}
            >
              <Text style={s.white} fontCategory="content">
                {busy
                  ? "Opening…"
                  : Platform.OS === "android"
                    ? "Open WhatsApp with files"
                    : Platform.OS === "web" ? "Share files — choose recipient" : "Share files"}
              </Text>
            </Pressable>
            {Platform.OS === "web" &&
              prepared.map((file) => (
                <Pressable
                  key={file.uri}
                  onPress={() => {
                    const link = document.createElement("a");
                    link.href = file.uri;
                    link.download = file.name;
                    link.click();
                  }}
                  style={s.button}
                >
                  <Text style={{ color: theme.primary }} fontCategory="content">
                    Download {file.name}
                  </Text>
                </Pressable>
              ))}
          </ScrollView>
          <Pressable disabled={busy} onPress={close} style={s.button}>
            <Text style={{ color: theme.text }} fontCategory="content">Close</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
const s = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    backgroundColor: "#0009",
  },
  sheet: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "90%",
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  title: { fontSize: 22, fontWeight: "700" },
  help: { fontSize: 14, lineHeight: 19 },
  image: { height: 160, width: "100%" },
  message: { padding: 12, borderRadius: 10, fontSize: 14, lineHeight: 19 },
  button: { padding: 12, borderRadius: 10, alignItems: "center" },
  white: { color: "#fff", fontWeight: "700" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { borderWidth: 1, padding: 10, borderRadius: 10 },
});
