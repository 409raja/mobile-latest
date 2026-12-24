import { KeyboardViewport } from './KeyboardViewport';
import { Text, TextInput } from '../font/AppTypography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, View,  } from 'react-native';
import { useNestedBack } from "../hooks/useNestedBack";
import { ThemeColors } from "../theme/colors";
import { useFontSettings } from "../font/FontSettingsContext";
import { LeadSearchItem } from "../types/lead";
import { AppTab } from "../types/navigation";
import { whatsappNumber, whatsappUrl } from "../utils/phone";
import {
  loadWhatsappContent,
  loadWhatsappPreviews,
  createWhatsappPreview,
  WhatsappPreviewSettings,
  renderWhatsappMessage,
  messageWithLinks,
  WhatsappAttachment,
  WhatsappCatalog,
  WhatsappSubject,
} from "../services/whatsapp-content";
import { WhatsAppShareSheet } from "./WhatsAppShareSheet";

export function WhatsAppComposer({
  backTab,
  lead,
  onClose,
  theme,
  visible,
}: {
  backTab: AppTab;
  lead: LeadSearchItem | null;
  onClose: () => void;
  theme: ThemeColors;
  visible: boolean;
}) {
  const { size } = useFontSettings();
  const [catalog, setCatalog] = useState<WhatsappCatalog | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [projectOpen, setProjectOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [otherMobile, setOtherMobile] = useState("");
  const [message, setMessage] = useState("");
  const [shareFiles, setShareFiles] = useState<WhatsappAttachment[] | null>(
    null,
  );
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [previews, setPreviews] = useState<WhatsappPreviewSettings[]>([]);
  const [shareMode, setShareMode] = useState<'files' | 'preview'>('files');
  const [mediaKind, setMediaKind] = useState<'all' | 'photo' | 'video' | 'pdf'>('all');
  const [previewLink, setPreviewLink] = useState<{ key: string; url: string } | null>(null);
  const previewSettings = previews.find(p => p.template_id === subjectId && (p.project_id || '') === projectId && p.enabled);
  const subject = catalog?.templates.find((t) => t.id === subjectId);
  const projectName =
    catalog?.projects.find((p) => p.id === projectId)?.name ||
    lead?.project ||
    "";
  const attachments =
    subject?.attachments.filter(
      (a) => (!a.project_id || a.project_id === projectId) && (shareMode !== 'preview' || mediaKind === 'all' || (mediaKind === 'photo' ? a.mime_type.startsWith('image/') : mediaKind === 'video' ? a.mime_type.startsWith('video/') : a.mime_type === 'application/pdf')),
    ) || [];
  const selectedLinks = attachments.filter(file => file.external_url && selectedFiles.includes(file.id));
  const selectedUploads = attachments.filter(file => !file.external_url && selectedFiles.includes(file.id));
  const previewKey = `${previewSettings?.id || ''}:${[...selectedFiles].sort().join(',')}`;
  const currentPreviewKey = useRef(previewKey);
  currentPreviewKey.current = previewKey;
  const generatedUrl = previewLink?.key === previewKey ? previewLink.url : '';
  const outgoingMessage = shareMode === 'preview' ? `${message.trim()}${generatedUrl ? `\n\n${generatedUrl}` : ''}` : messageWithLinks(message, selectedLinks);
  useNestedBack(
    visible,
    backTab,
    `whatsapp-compose-${lead?.id || "lead"}`,
    onClose,
  );
  useNestedBack(
    projectOpen,
    backTab,
    `whatsapp-project-${lead?.id || "lead"}`,
    () => setProjectOpen(false),
  );

  useEffect(() => {
    if (!visible || !lead) return;
    let active = true;
    setCatalog(null);
    setSubjectId("");
    setProjectId("");
    setOtherMobile("");
    setMessage("");
    setError("");
    setShareFiles(null);
    setProjectOpen(false);
    setLoading(true);
    setPreviews([]);
    setPreviewLink(null);
    void Promise.all([loadWhatsappContent(), loadWhatsappPreviews()])
      .then(([result, previewRows]) => {
        if (!active) return;
        setCatalog(result);
        setPreviews(previewRows);
        const matches = result.projects.filter((p) => p.name === lead.project);
        const project = matches.length === 1 ? matches[0] : undefined;
        setProjectId(project?.id || "");
        const defaultTemplate = result.templates.find((row) => row.id === project?.default_template_id);
        const first = defaultTemplate || result.templates[0];
        if (first) {
          setSubjectId(first.id);
          setMessage(
            renderWhatsappMessage(
              first.message,
              lead,
              project?.name || lead.project || "",
              result.company,
            ),
          );
        }
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof Error ? e.message : "Unable to load WhatsApp content.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [lead, visible, attempt]);

  useEffect(() => {
    const files =
      catalog?.templates
        .find((t) => t.id === subjectId)
        ?.attachments.filter(
          (file) => (!file.project_id || file.project_id === projectId) && (shareMode !== 'preview' || mediaKind === 'all' || (mediaKind === 'photo' ? file.mime_type.startsWith('image/') : mediaKind === 'video' ? file.mime_type.startsWith('video/') : file.mime_type === 'application/pdf')),
        ) || [];
    setSelectedFiles(files.map((file) => file.id));
  }, [catalog, subjectId, projectId, shareMode, mediaKind]);

  useEffect(() => {
    setShareMode(previewSettings ? 'preview' : 'files');
    setMediaKind('all');
    setPreviewLink(null);
  }, [previewSettings?.id, subjectId, projectId]);

  function openFiles(files: WhatsappAttachment[]) {
    if (files.length > 10 || files.reduce((sum, file) => sum + file.size, 0) > 100 * 1024 * 1024) {
      setError("Share up to 10 uploaded files / 100 MB at a time. Uncheck some files to continue.");
      return;
    }
    if (!/^[1-9]\d{6,14}$/.test(whatsappNumber(otherMobile || lead?.phone))) {
      setError("Enter a valid mobile number with country code.");
      return;
    }
    setError("");
    setShareFiles(files);
  }

  async function openCloudLink(file: WhatsappAttachment) {
    try {
      if (file.external_url?.startsWith('https://')) await Linking.openURL(file.external_url);
    } catch {
      setError('Unable to open the cloud link.');
    }
  }

  function selectSubject(row: WhatsappSubject) {
    setSubjectId(row.id);
    setError("");
    if (lead && catalog)
      setMessage(
        renderWhatsappMessage(row.message, lead, projectName, catalog.company),
      );
  }
  function selectProject(id: string) {
    setProjectId(id);
    setProjectOpen(false);
    const project = catalog?.projects.find((row) => row.id === id);
    const nextSubject = catalog?.templates.find((row) => row.id === project?.default_template_id) || subject;
    if (nextSubject) setSubjectId(nextSubject.id);
    if (lead && catalog && nextSubject)
      setMessage(
        renderWhatsappMessage(
          nextSubject.message,
          lead,
          project?.name || "",
          catalog.company,
        ),
      );
  }
  async function send() {
    if (!lead || !subject) return;
    const digits = whatsappNumber(otherMobile || lead.phone);
    if (!/^[1-9]\d{6,14}$/.test(digits)) {
      setError("Enter a valid mobile number with country code.");
      return;
    }
    const files = selectedUploads;
    if (shareMode === 'preview' && !generatedUrl) {
      if (!previewSettings || !selectedFiles.length) { setError('Select at least one item for the preview link.'); return; }
      setSending(true); setError('');
      const key = previewKey;
      try {
        const url = await createWhatsappPreview(previewSettings.id, selectedFiles);
        if (currentPreviewKey.current === key) setPreviewLink({ key, url });
      } catch (e) { setError(e instanceof Error ? e.message : 'Unable to prepare preview link.'); }
      finally { setSending(false); }
      return;
    }
    if (shareMode === 'files' && files.length) {
      openFiles(files);
      return;
    }
    const url = whatsappUrl(otherMobile || lead.phone, outgoingMessage);
    if (!url) {
      setError("Enter a valid mobile number with country code.");
      return;
    }
    setError("");
    setSending(true);
    try {
      await Linking.openURL(url);
    } catch {
      setError("Unable to open WhatsApp. Please check that it is installed.");
    } finally {
      setSending(false);
    }
  }
  const labelStyle = [
    styles.label,
    { color: theme.textMuted, fontSize: size("label", 12) },
  ];
  return (
    <Modal
      transparent
      animationType="slide"
      visible={visible}
      onRequestClose={onClose}
    >
      <SafeAreaView style={{ flex: 1 }}><KeyboardViewport style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background,
              borderColor: theme.surfaceBorder,
            },
          ]}
        >
          <View style={styles.head}>
            <View>
              <Text
                style={[
                  styles.title,
                  { color: theme.text, fontSize: size("header", 22) },
                ]}
              >
                WhatsApp
              </Text>
              <Text
                style={[
                  styles.customer,
                  { color: theme.textMuted, fontSize: size("label", 12) },
                ]}
              >
                {lead?.name || "Customer"}
              </Text>
            </View>
            <Pressable accessibilityLabel="Close WhatsApp" onPress={onClose}>
              <Ionicons name="close" size={25} color={theme.text} />
            </Pressable>
          </View>
          {loading ? (
            <ActivityIndicator color={theme.primary} style={{ padding: 30 }} />
          ) : (
            <ScrollView
              style={{ flexShrink: 1 }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 5 }}
            >
              {error ? (
                <View style={{ paddingVertical: 12 }}>
                  <Text accessibilityRole="alert" style={{ color: theme.text }} fontCategory="content">
                    {error}
                  </Text>
                  {!catalog && (
                    <Pressable onPress={() => setAttempt((n) => n + 1)}>
                      <Text
                        style={{ color: theme.primary, paddingVertical: 10 }} fontCategory="content"
                      >
                        Retry
                      </Text>
                    </Pressable>
                  )}
                </View>
              ) : null}
              {catalog && !catalog.templates.length ? (
                <Text style={{ color: theme.textMuted, paddingVertical: 24 }} fontCategory="content">
                  No active WhatsApp subjects. Ask your company admin to add
                  them in Mobile WhatsApp Content.
                </Text>
              ) : null}
              {catalog && subject ? (
                <>
                  <Text style={labelStyle} fontCategory="content">Subject</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.subjects}
                  >
                    {catalog.templates.map((row) => (
                      <Pressable
                        key={row.id}
                        onPress={() => selectSubject(row)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor:
                              subjectId === row.id
                                ? theme.primary
                                : theme.surface,
                            borderColor:
                              subjectId === row.id
                                ? theme.primary
                                : theme.surfaceBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: subjectId === row.id ? "#fff" : theme.text,
                            fontSize: size("menu", 12),
                            fontWeight: "600",
                          }}
                        >
                          {row.title}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  <Text style={labelStyle} fontCategory="content">Project</Text>
                  <Pressable
                    onPress={() => setProjectOpen(true)}
                    style={[
                      styles.selector,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.surfaceBorder,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        flex: 1,
                        color: projectName ? theme.text : theme.textMuted,
                        fontSize: size("input", 14),
                      }}
                    >
                      {projectName || "Select project"}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={18}
                      color={theme.textMuted}
                    />
                  </Pressable>
                  <View style={styles.phoneRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={labelStyle} fontCategory="content">Mobile Number</Text>
                      <TextInput
                        editable={false}
                        value={
                          lead?.phone ? `+${whatsappNumber(lead.phone)}` : ""
                        }
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.surface,
                            borderColor: theme.surfaceBorder,
                            color: theme.textMuted,
                            fontSize: size("input", 14),
                          }, { fontWeight: '500' }]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={labelStyle} fontCategory="content">Other Mobile No.</Text>
                      <TextInput
                        keyboardType="phone-pad"
                        value={otherMobile}
                        onChangeText={setOtherMobile}
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.surface,
                            borderColor: theme.surfaceBorder,
                            color: theme.text,
                            fontSize: size("input", 14),
                          }, { fontWeight: '500' }]}
                      />
                    </View>
                  </View>
                  <Text style={labelStyle} fontCategory="content">Message</Text>
                  <TextInput
                    multiline
                    editable={subject.allow_edit}
                    value={message}
                    maxLength={5000}
                    onChangeText={setMessage}
                    style={[
                      styles.message,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.surfaceBorder,
                        color: theme.text,
                        fontSize: size("chatMessage", 14),
                      }, { fontWeight: '500' }]}
                  />
                  {!subject.allow_edit && (
                    <Text
                      style={{
                        color: theme.textMuted,
                        fontSize: 14,
                        marginTop: 5,
                      }} fontCategory="content"
                    >
                      This message is managed by your admin.
                    </Text>
                  )}
                  {!!previewSettings && <View style={{ gap: 8, marginVertical: 12 }}>
                    <Text style={labelStyle} fontCategory="content">Send as</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {(['preview', 'files'] as const).map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: shareMode === value }} aria-checked={shareMode === value} disabled={sending} onPress={() => { setShareMode(value); setError(''); }} style={{ padding: 10, borderRadius: 10, backgroundColor: shareMode === value ? theme.primary : theme.surface }}><Text style={{ color: shareMode === value ? '#fff' : theme.text }} fontCategory="content">{value === 'preview' ? 'Preview link' : 'Actual files / cloud links'}</Text></Pressable>)}
                    </View>
                    {shareMode === 'preview' && <>
                      <Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">A share page opens without login. Send its link directly to this lead from your own WhatsApp number. WhatsApp controls whether a preview appears.</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{([['all', 'Combined gallery'], ['photo', 'Photos'], ['video', 'Videos'], ['pdf', 'PDFs']] as const).map(([kind, label]) => <Pressable key={kind} accessibilityRole="button" accessibilityState={{ selected: mediaKind === kind }} disabled={sending} onPress={() => setMediaKind(kind)} style={{ padding: 8, borderRadius: 8, backgroundColor: mediaKind === kind ? theme.primary : theme.surface }}><Text style={{ color: mediaKind === kind ? '#fff' : theme.text }} fontCategory="content">{label}</Text></Pressable>)}</View>
                      <Text style={{ color: theme.text, fontWeight: '600' }} fontCategory="content">{previewSettings.title}</Text>
                      <Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">{previewSettings.description}</Text>
                      <Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">Select one item for an individual preview, or several for a gallery.</Text>
                      {generatedUrl ? <Pressable accessibilityRole="button" onPress={() => void Linking.openURL(generatedUrl).catch(() => setError('Unable to open preview page.'))}><Text style={{ color: theme.primary }} fontCategory="content">Preview shared page</Text></Pressable> : null}
                      {!attachments.length && <Text style={{ color: theme.textMuted }} fontCategory="content">No matching items for this project.</Text>}
                    </>}
                  </View>}
                  {attachments.length > 0 && (
                    <>
                      <Text style={labelStyle} fontCategory="content">
                        Attachments ({attachments.length})
                      </Text>
                      <Text
                        style={{
                          color: theme.textMuted,
                          fontSize: 14,
                          marginBottom: 5,
                        }} fontCategory="content"
                      >
                        {shareMode === 'preview' ? 'Select the items visible on the public share page. The cover image is also visible.' : 'Select files and cloud links to include. Uploaded files: up to 10 / 100 MB per share.'}
                      </Text>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityLabel="Select all attachments"
                        aria-checked={attachments.every(file => selectedFiles.includes(file.id)) ? true : attachments.some(file => selectedFiles.includes(file.id)) ? "mixed" : false}
                        accessibilityState={{ checked: attachments.every(file => selectedFiles.includes(file.id)) ? true : attachments.some(file => selectedFiles.includes(file.id)) ? "mixed" : false }}
                        onPress={() => setSelectedFiles(attachments.every(file => selectedFiles.includes(file.id)) ? [] : attachments.map(file => file.id))}
                        style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 }}
                      >
                        <Ionicons name={attachments.every(file => selectedFiles.includes(file.id)) ? "checkbox" : attachments.some(file => selectedFiles.includes(file.id)) ? "remove-circle-outline" : "square-outline"} size={24} color={theme.primary} />
                        <Text style={{ color: theme.text }} fontCategory="content">Select all ({attachments.filter(file => selectedFiles.includes(file.id)).length}/{attachments.length})</Text>
                      </Pressable>
                      {attachments.map((file) => (
                        <View
                          key={file.id}
                          style={[
                            styles.file,
                            {
                              backgroundColor: theme.surface,
                              borderColor: theme.surfaceBorder,
                            },
                          ]}
                        >
                          <Pressable
                            accessibilityRole="checkbox"
                            accessibilityLabel={`Select ${file.name}`}
                            aria-checked={selectedFiles.includes(file.id)}
                            accessibilityState={{
                              checked: selectedFiles.includes(file.id),
                            }}
                            onPress={() =>
                              setSelectedFiles((ids) =>
                                ids.includes(file.id)
                                  ? ids.filter((id) => id !== file.id)
                                  : [...ids, file.id],
                              )
                            }
                          >
                            <Ionicons
                              name={
                                selectedFiles.includes(file.id)
                                  ? "checkbox"
                                  : "square-outline"
                              }
                              size={24}
                              color={theme.primary}
                            />
                          </Pressable>
                          <Ionicons
                            name={
                              file.mime_type.startsWith("image/")
                                ? "image-outline"
                                : file.mime_type.startsWith("video/")
                                  ? "videocam-outline"
                                  : "document-outline"
                            }
                            size={23}
                            color={theme.primary}
                          />
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Preview ${file.name}`}
                            onPress={() => file.external_url ? void openCloudLink(file) : openFiles([file])}
                            style={{ flex: 1 }}
                          >
                            <Text
                              numberOfLines={1}
                              style={{ color: theme.text, fontSize: 14 }} fontCategory="content"
                            >
                              {file.name}
                            </Text>
                            <Text
                              style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content"
                            >
                              {file.external_url ? 'Cloud link · Tap to open' : `${(file.size / 1024 / 1024).toFixed(2)} MB · Tap to preview/share`}
                            </Text>
                          </Pressable>
                          <Ionicons
                            name="share-outline"
                            size={19}
                            color={theme.primary}
                          />
                        </View>
                      ))}
                    </>
                  )}
                  <Pressable
                    disabled={
                      !message.trim() ||
                      !(otherMobile || lead?.phone) ||
                      sending || (shareMode === 'preview' && !selectedFiles.length)
                    }
                    onPress={() => void send()}
                    style={[
                      styles.send,
                      {
                        backgroundColor: theme.success,
                        opacity:
                          message.trim() &&
                          (otherMobile || lead?.phone) &&
                          !sending
                            ? 1
                            : 0.45,
                      },
                    ]}
                  >
                    <Ionicons name="logo-whatsapp" size={19} color="#fff" />
                    <Text
                      style={{
                        color: "#fff",
                        fontWeight: "800",
                        fontSize: size("menu", 12),
                      }}
                    >
                      {sending
                        ? "Opening…"
                        : shareMode === 'preview' ? (generatedUrl ? 'SEND PREVIEW LINK TO LEAD' : 'PREPARE PREVIEW LINK')
                        : selectedUploads.length
                          ? `CONTINUE WITH ${selectedUploads.length} FILE(S)`
                          : selectedLinks.length ? 'SEND MESSAGE & LINKS'
                          : attachments.length
                            ? "SEND TEXT ONLY"
                            : "SEND MESSAGE"}
                    </Text>
                  </Pressable>
                  {shareMode === 'files' && selectedLinks.length > 0 && <Text style={{ color: theme.textMuted, fontSize: 14, marginTop: 8 }} fontCategory="content">Included links:{'\n'}{selectedLinks.map(file => `${file.name}: ${file.external_url}`).join('\n')}</Text>}
                </>
              ) : null}
            </ScrollView>
          )}
        </View>
        <Modal
          transparent
          animationType="fade"
          visible={projectOpen}
          onRequestClose={() => setProjectOpen(false)}
        >
          <SafeAreaView style={styles.pickerOverlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setProjectOpen(false)}
            />
            <View
              style={[
                styles.picker,
                {
                  backgroundColor: theme.background,
                  borderColor: theme.surfaceBorder,
                },
              ]}
            >
              <View style={styles.head}>
                <Text
                  style={{ color: theme.text, fontSize: 17, fontWeight: "700" }} fontCategory="content"
                >
                  Select Project
                </Text>
                <Pressable onPress={() => setProjectOpen(false)}>
                  <Ionicons name="close" size={24} color={theme.text} />
                </Pressable>
              </View>
              <ScrollView>
                {catalog?.projects.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => selectProject(p.id)}
                    style={[
                      styles.projectRow,
                      { borderBottomColor: theme.divider },
                    ]}
                  >
                    <Text style={{ flex: 1, color: theme.text, fontSize: 14 }} fontCategory="content">
                      {p.name}
                    </Text>
                    {projectId === p.id && (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={theme.primary}
                      />
                    )}
                  </Pressable>
                ))}
                {!catalog?.projects.length && (
                  <Text style={{ padding: 24, color: theme.textMuted }} fontCategory="content">
                    No projects found.
                  </Text>
                )}
              </ScrollView>
            </View>
          </SafeAreaView>
        </Modal>
        {shareFiles && (
          <WhatsAppShareSheet
            attachments={shareFiles}
            phone={whatsappNumber(otherMobile || lead?.phone)}
            message={outgoingMessage}
            onClose={() => setShareFiles(null)}
            theme={theme}
            backTab={backTab}
          />
        )}
      </KeyboardViewport></SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "#00000088",
  },
  sheet: {
    width: "100%",
    maxWidth: 520,
    maxHeight: "90%",
    alignSelf: "center",
    padding: 16,
    borderTopLeftRadius: 23,
    borderTopRightRadius: 23,
    borderWidth: 1,
  },
  head: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 22, fontWeight: "800" },
  customer: { marginTop: 3, fontSize: 14 },
  label: { marginTop: 12, marginBottom: 5, fontSize: 12, fontWeight: "700" },
  subjects: { gap: 7 },
  chip: {
    height: 34,
    paddingHorizontal: 11,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 17,
    borderWidth: 1,
  },
  input: {
    height: 43,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
  },
  selector: {
    height: 43,
    paddingHorizontal: 11,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 11,
    borderWidth: 1,
  },
  phoneRow: { flexDirection: "row", gap: 8 },
  message: {
    height: 140,
    padding: 11,
    borderRadius: 11,
    borderWidth: 1,
    textAlignVertical: "top",
  },
  send: {
    height: 46,
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 12,
  },
  pickerOverlay: {
    flex: 1,
    padding: 18,
    justifyContent: "center",
    backgroundColor: "#00000099",
  },
  picker: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "72%",
    alignSelf: "center",
    padding: 14,
    borderWidth: 1,
    borderRadius: 18,
  },
  projectRow: {
    minHeight: 48,
    paddingHorizontal: 5,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
  },
  file: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 10,
  },
});
