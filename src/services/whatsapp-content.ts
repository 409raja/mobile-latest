import { apiFetch, API_BASE_URL } from "./api";
import { getAccessToken } from "./session";
import type { LeadSearchItem } from "../types/lead";

export type WhatsappAttachment = {
  id: string;
  name: string;
  mime_type: string;
  size: number;
  project_id: string | null;
  external_url?: string | null;
};
export type WhatsappSubject = {
  id: string;
  title: string;
  message: string;
  allow_edit: boolean;
  attachments: WhatsappAttachment[];
};
export type WhatsappCatalog = {
  company: { name: string; phone: string; website: string };
  projects: { id: string; name: string; default_template_id?: string | null }[];
  templates: WhatsappSubject[];
};
export async function loadWhatsappContent(): Promise<WhatsappCatalog> {
  const [catalog, projectRows] = await Promise.all([
    apiFetch<WhatsappCatalog>("/mobile-whatsapp/catalog"),
    apiFetch<{ id: string; lifecycle_status?: string }[]>("/projects"),
  ]);
  const activeIds = new Set(projectRows
    .filter(project => String(project.lifecycle_status || '').trim().toUpperCase() === 'ACTIVE')
    .map(project => project.id));
  const projects = catalog.projects.filter(project => activeIds.has(project.id));
  const availableIds = new Set(projects.map(project => project.id));
  return {
    ...catalog,
    projects,
    templates: catalog.templates.map(template => ({
      ...template,
      attachments: template.attachments.filter(file => !file.project_id || availableIds.has(file.project_id)),
    })),
  };
}
export type WhatsappPreviewSettings = {
  id: string; template_id: string; project_id: string | null;
  title: string; description: string; cover_id: string | null; enabled: boolean;
};
export const loadWhatsappPreviews = () => apiFetch<WhatsappPreviewSettings[]>("/mobile-whatsapp/preview-settings");
export async function createWhatsappPreview(settingsId: string, attachmentIds: string[]) {
  const result = await apiFetch<{ path: string; url?: string }>("/mobile-whatsapp/share-links", {
    method: "POST", body: JSON.stringify({ settings_id: settingsId, attachment_ids: attachmentIds }),
  });
  return result.url || `${API_BASE_URL}${result.path}`;
}

export function renderWhatsappMessage(
  message: string,
  lead: LeadSearchItem,
  project: string,
  company: WhatsappCatalog["company"],
) {
  const date = lead.meeting_sv_datetime || lead.next_followup;
  const parsed = date ? new Date(date) : null;
  const values: Record<string, string> = {
    customer_name: lead.name || "Customer",
    project_name: project || lead.project || "your enquiry",
    followup_date:
      parsed && !Number.isNaN(parsed.getTime())
        ? parsed.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
        : "To be confirmed",
    company_name: company.name,
    company_phone: company.phone,
    company_website: company.website,
  };
  return normalizeWhatsappText(message).replace(
    /\{([^{}]+)\}/g,
    (token, key: string) => values[key] ?? token,
  );
}

export function normalizeWhatsappText(message: string) {
  return message.replace(/&#x20;|&#32;|&nbsp;|&#160;/gi, ' ');
}

export function messageWithLinks(message: string, links: WhatsappAttachment[]) {
  let result = normalizeWhatsappText(message).trim();
  const added = new Set<string>();
  for (const link of links) {
    if (!link.external_url?.startsWith('https://') || added.has(link.external_url) || result.includes(link.external_url)) continue;
    result += `\n\n${link.name}\n${link.external_url}`;
    added.add(link.external_url);
  }
  return result;
}

export async function attachmentRequest(id: string) {
  const token = await getAccessToken();
  if (!token) throw new Error("Please login to continue.");
  return {
    url: `${API_BASE_URL}/mobile-whatsapp/attachments/${id}/file`,
    headers: { Authorization: `Bearer ${token}` },
  };
}
