import { KeyboardViewport } from '../components/KeyboardViewport';
import { AppFeedback, ErrorFeedback } from '../components/AppFeedback';
import { dismissConversationNotifications } from '../services/push-badge';
import { firstUnreadWhatsAppIndex } from '../services/whatsapp-read-position';
import { Text, TextInput } from '../font/AppTypography';
import { WorkflowScrollView } from '../components/WorkflowScrollView';
import { SafeAreaProvider, SafeAreaView as ModalSafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Linking, Modal, Platform, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Vibration, View } from 'react-native';

import { BottomNavigation } from '../components/BottomNavigation';
import { BookingKycChatAlerts } from '../components/BookingKycChatAlerts';
import { LeadWorkflowDetail } from '../components/LeadWorkflowDetail';
import { WhatsAppAcceptedConversation } from '../components/WhatsAppAgentNotifier';
import { useNestedBack } from '../hooks/useNestedBack';
import { useFontSettings } from '../font/FontSettingsContext';
import { apiFetch } from '../services/api';
import { agentAcceptanceError } from '../services/whatsapp-agent';
import { StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { ChatMessage, ChatNotification } from '../types/notification';
import { LeadSearchItem } from '../types/lead';
import { AppTab } from '../types/navigation';
import { CompanyUser } from '../types/user';

type Props = { initialChatId?: string | null; onInitialChatOpened?: () => void; initialInboxOpen?: boolean; inboxTab?: AppTab; onInboxClose?: () => void; initialWhatsApp?: WhatsAppAcceptedConversation | null; onInitialWhatsAppOpened?: () => void; isDark: boolean; onNavigate: (tab: AppTab) => void; theme: ThemeColors; user: StoredUser | null };
type CreateMode = 'personal' | 'group' | 'broadcast';
type WaFilter = 'all' | 'waiting' | 'mine' | 'bot' | 'overdue' | 'unread' | 'resolved';
type BroadcastResponse = { sent?: number };
type WhatsAppConversation = { key?: string; lead_id?: string; lead_name?: string; phone?: string; project?: string; assigned_to?: string | null; accepted_by?: string | null; accepted_by_name?: string | null; handover_requested_at?: string | null; lead_score?: number; lead_temperature?: string; last_message?: string; last_message_at?: string; last_status?: string; direction?: string; mode?: string; conversation_status?: string; unread_count?: number; agent_required?: boolean; next_best_action?: string; next_best_action_reason?: string; next_best_action_due_at?: string; next_best_action_overdue?: boolean; sla_status?: string; escalation_level?: number; requirement_profile?: Record<string, string> };
type WhatsAppMessage = { id?: string; message?: string; status?: string; created_at?: string; direction?: string; sender_type?: string; provider_message_id?: string; error?: string; raw?: { direction?: string; lastMetaAttempt?: unknown; _crmAttempt?: unknown; lastMetaWebhookStatus?: unknown; latestWebhookStatus?: unknown; message?: any; messagePreview?: any; queuePayload?: any } };

export function ChatScreen({ initialChatId, onInitialChatOpened, initialInboxOpen = false, inboxTab = 'Chat', onInboxClose, initialWhatsApp, onInitialWhatsAppOpened, isDark, onNavigate, theme, user }: Props) {
  const { size } = useFontSettings();
  useEffect(() => {
    if (!initialChatId) return;
    let active = true;
    void apiFetch<ChatNotification[]>('/chat/conversations').then(rows => { const chat = rows.find(item => item.id === initialChatId); if (active && chat) void openConversation(chat); }).catch(() => {}).finally(() => { if (active) onInitialChatOpened?.(); });
    return () => { active = false; };
  }, [initialChatId]);
  const [conversations, setConversations] = useState<ChatNotification[]>([]);
  const [selectedChat, setSelectedChat] = useState<ChatNotification | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [users, setUsers] = useState<CompanyUser[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [messageLoading, setMessageLoading] = useState(false);
  const [olderLoading, setOlderLoading] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<CreateMode>('personal');
  const [groupName, setGroupName] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [createSearch, setCreateSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [toast, setToast] = useState('');
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [groupEditName, setGroupEditName] = useState('');
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupError, setGroupError] = useState('');
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [waConversations, setWaConversations] = useState<WhatsAppConversation[]>([]);
  const [waInboxOpen, setWaInboxOpen] = useState(initialInboxOpen);
  const closeInbox = () => { setWaInboxOpen(false); onInboxClose?.(); };
  const [waQuery, setWaQuery] = useState('');
  const [waFilter, setWaFilter] = useState<WaFilter>('all');
  const [waLoading, setWaLoading] = useState(false);
  const [waError, setWaError] = useState('');
  const [waAlert, setWaAlert] = useState<WhatsAppConversation | null>(null);
  const [waAccepting, setWaAccepting] = useState(false);
  const [waSelected, setWaSelected] = useState<WhatsAppConversation | null>(null);
  const [waMessages, setWaMessages] = useState<WhatsAppMessage[]>([]);
  const [waMessage, setWaMessage] = useState('');
  const [waChatLoading, setWaChatLoading] = useState(false);
  const [waSending, setWaSending] = useState(false);
  const [waResolving, setWaResolving] = useState(false);
  const [waResolveOpen, setWaResolveOpen] = useState(false);
  const [waResolveReason, setWaResolveReason] = useState('Query resolved');
  const [waLeadWorkflow, setWaLeadWorkflow] = useState<LeadSearchItem | null>(null);
  const [waReassignOpen, setWaReassignOpen] = useState(false);
  const [waReassigning, setWaReassigning] = useState(false);
  const waMessageList = useRef<ScrollView>(null);
  const waMessagesRequest = useRef(0);
  const waNearBottom = useRef(true);
  const waInitialScrollPending = useRef(false);
  const waUnreadY = useRef<number | null>(null);
  const [waUnreadIndex, setWaUnreadIndex] = useState(-1);
  const waUnreadIndexRef = useRef(-1);
  const waReadRequest = useRef(false);
  const waActiveLead = useRef<string | undefined>(undefined);
  const waScrollSize = useRef({ content: 0, viewport: 0 });
  const waMarkVisibleRead = useRef(() => {});
  const [waNewMessageCount, setWaNewMessageCount] = useState(0);
  const waKnownRequests = useRef<Set<string>>(new Set());
  const waInitialized = useRef(false);
  const messageList = useRef<ScrollView>(null);
  const totalUnread = conversations.reduce((sum, item) => sum + Number(item.unread_count || 0), 0);
  const pendingWhatsApp = waConversations.filter((item) => item.agent_required).length;
  const activeWhatsApp = waConversations.filter((item) => String(item.conversation_status || 'OPEN').toUpperCase() !== 'CLOSED').length;
  const filteredWhatsApp = useMemo(() => {
    const key = waQuery.trim().toLowerCase();
    return waConversations.filter((item) => {
      const matchesSearch = !key || `${item.lead_name || ''} ${item.phone || ''} ${item.project || ''} ${item.last_message || ''}`.toLowerCase().includes(key);
      if (!matchesSearch) return false;
      if (waFilter === 'waiting') return Boolean(item.agent_required);
      if (waFilter === 'mine') { const own = [user?.id, user?.employee_id, user?.email].filter(Boolean).map(String); return String(item.mode || '').toUpperCase() === 'HUMAN' && !item.agent_required && own.some((id) => [item.accepted_by, item.assigned_to].filter(Boolean).map(String).includes(id)); }
      if (waFilter === 'bot') return String(item.mode || '').toUpperCase() === 'AUTO';
      if (waFilter === 'overdue') return Boolean(item.next_best_action_overdue) || ['BREACHED', 'ESCALATED'].includes(String(item.sla_status || '').toUpperCase());
      if (waFilter === 'unread') return Number(item.unread_count || 0) > 0;
      if (waFilter === 'resolved') return String(item.conversation_status || '').toUpperCase() === 'CLOSED';
      if (waFilter === 'all') return String(item.conversation_status || 'OPEN').toUpperCase() !== 'CLOSED';
      return true;
    });
  }, [user, waConversations, waFilter, waQuery]);
  const appAdmin = ['admin', 'administrator', 'customer_admin', 'super_admin', 'manager'].includes(String(user?.role || '').toLowerCase());
  const canManageGroup = selectedChat?.type === 'group' && (selectedChat.my_role === 'admin' || appAdmin);

  useNestedBack(Boolean(selectedChat), 'Chat', 'conversation', () => setSelectedChat(null));
  useNestedBack(createOpen, 'Chat', 'create', () => setCreateOpen(false));
  useNestedBack(groupInfoOpen, 'Chat', 'group-info', () => setGroupInfoOpen(false));
  useNestedBack(addMemberOpen, 'Chat', 'add-member', () => setAddMemberOpen(false));
  useNestedBack(waInboxOpen || Boolean(waSelected), inboxTab, 'whatsapp-conversation', () => { if (waSelected) { setWaSelected(null); setWaMessages([]); setWaInboxOpen(true); } else closeInbox(); });
  useNestedBack(Boolean(waAlert), inboxTab, 'whatsapp-alert', () => setWaAlert(null));
  useNestedBack(Boolean(waSelected), inboxTab, 'whatsapp-chat', () => { setWaSelected(null); setWaMessages([]); });
  useNestedBack(waResolveOpen, inboxTab, 'whatsapp-resolve', () => setWaResolveOpen(false));
  useNestedBack(waReassignOpen, inboxTab, 'whatsapp-reassign', () => setWaReassignOpen(false));
  useNestedBack(Boolean(waLeadWorkflow), inboxTab, 'lead-workflow', () => setWaLeadWorkflow(null));

  const loadConversations = useCallback(async (refresh = false, silent = false) => {
    if (refresh) setRefreshing(true); else if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const data = await apiFetch<ChatNotification[]>('/chat/conversations');
      setConversations(Array.isArray(data) ? data : []);
      if (selectedChat) setSelectedChat((current) => data.find((item) => item.id === current?.id) || current);
    } catch (loadError) { if (!silent) setError(loadError instanceof Error ? loadError.message : 'Chats could not be loaded.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, [selectedChat]);

  const loadMessages = useCallback(async (chat: ChatNotification, silent = false) => {
    if (!silent) setMessageLoading(true);
    try {
      const data = await apiFetch<ChatMessage[]>(`/chat/conversations/${chat.id}/messages?limit=50`);
      setMessages(Array.isArray(data) ? data : []); setHasOlder(Array.isArray(data) && data.length === 50);
      await apiFetch(`/chat/conversations/${chat.id}/read`, { method: 'PATCH' });
      setConversations((current) => current.map((item) => item.id === chat.id ? { ...item, unread_count: 0 } : item));
      if (!silent) setTimeout(() => messageList.current?.scrollToEnd({ animated: false }), 50);
    } catch (loadError) { if (!silent) setError(loadError instanceof Error ? loadError.message : 'Messages could not be loaded.'); }
    finally { if (!silent) setMessageLoading(false); }
  }, []);

  useEffect(() => { void loadConversations(); }, []);
  useEffect(() => {
    const timer = setInterval(() => { void loadConversations(false, true); if (selectedChat) void loadMessages(selectedChat, true); }, 5000);
    return () => clearInterval(timer);
  }, [loadConversations, loadMessages, selectedChat]);

  const loadWhatsAppInbox = useCallback(async (silent = false) => {
    if (!silent) setWaLoading(true);
    if (!silent) setWaError('');
    try {
      const data = await apiFetch<WhatsAppConversation[]>('/notification-center/whatsapp/conversations');
      const rows = Array.isArray(data) ? data : [];
      setWaConversations(rows);
      setWaAlert(current => { if (current && !rows.some(item => item.lead_id === current.lead_id && item.agent_required)) { Vibration.cancel(); return null; } return current; });
      const requests = rows.filter((item) => item.agent_required && item.lead_id);
      const nextRequest = requests.find((item) => !waKnownRequests.current.has(String(item.lead_id)));
      if (mobileAgentWorkingHours() && !waAlert && (nextRequest || (!waInitialized.current && requests[0]))) {
        const request = nextRequest || requests[0];
        if (request) { setWaAlert(request); Vibration.vibrate([0, 500, 180, 500, 180, 700]); }
      }
      waKnownRequests.current = new Set(requests.map((item) => String(item.lead_id)));
      waInitialized.current = true;
    } catch (loadError) { if (!silent) setWaError(loadError instanceof Error ? loadError.message : 'WhatsApp Inbox could not be loaded.'); }
    finally { if (!silent) setWaLoading(false); }
  }, [waAlert]);

  useEffect(() => {
    void loadWhatsAppInbox(true);
    const timer = setInterval(() => void loadWhatsAppInbox(true), 5000);
    return () => clearInterval(timer);
  }, [loadWhatsAppInbox]);

  useEffect(() => {
    if (!initialWhatsApp?.lead_id) return;
    if (initialWhatsApp.agent_required) { setWaAlert(initialWhatsApp); onInitialWhatsAppOpened?.(); return; }
    const accepted: WhatsAppConversation = { ...initialWhatsApp };
    void openWhatsAppChat(accepted).finally(() => onInitialWhatsAppOpened?.());
  }, [initialWhatsApp?.lead_id]);

  const loadWhatsAppMessages = useCallback(async (conversation: WhatsAppConversation, silent = false) => {
    if (!conversation.lead_id) return;
    const requestId = ++waMessagesRequest.current;
    if (!silent) setWaChatLoading(true);
    try {
      const [data, state] = await Promise.all([
        apiFetch<WhatsAppMessage[]>(`/notification-center/whatsapp/leads/${encodeURIComponent(conversation.lead_id)}/messages`),
        !silent && waInitialScrollPending.current ? apiFetch<{ last_read_at?: string; unread_count?: number }>(`/notification-center/whatsapp/leads/${encodeURIComponent(conversation.lead_id)}/state`).catch(() => null) : Promise.resolve(null),
      ]);
      if (requestId !== waMessagesRequest.current) return;
      const rows = Array.isArray(data) ? data : [];
      if (!silent && waInitialScrollPending.current) {
        const index = firstUnreadWhatsAppIndex(rows, state?.last_read_at, Number(state?.unread_count ?? conversation.unread_count ?? 0));
        waUnreadIndexRef.current = index;
        setWaUnreadIndex(index);
        waNearBottom.current = index < 0;
      }
      setWaMessages((current) => {
        if (silent && rows.length > current.length && !waNearBottom.current) setWaNewMessageCount((count) => count + rows.length - current.length);
        return rows;
      });
    } catch (loadError) { if (!silent) setWaError(loadError instanceof Error ? loadError.message : 'WhatsApp messages could not be loaded.'); }
    finally { if (!silent && requestId === waMessagesRequest.current) setWaChatLoading(false); }
  }, []);

  const scrollWhatsAppToLatest = useCallback(() => {
    if (waChatLoading || (!waInitialScrollPending.current && !waNearBottom.current)) return;
    if (waInitialScrollPending.current && waUnreadIndexRef.current >= 0) {
      if (waUnreadY.current === null) return;
      const y = waUnreadY.current;
      requestAnimationFrame(() => {
        waMessageList.current?.scrollTo({ y: Math.max(0, y - 16), animated: false });
        waInitialScrollPending.current = false;
        if (waScrollSize.current.content <= waScrollSize.current.viewport) {
          waNearBottom.current = true;
          waMarkVisibleRead.current();
        }
      });
      return;
    }
    waInitialScrollPending.current = false;
    requestAnimationFrame(() => { waMessageList.current?.scrollToEnd({ animated: false }); waMarkVisibleRead.current(); });
  }, [waChatLoading]);

  useEffect(() => {
    if (!waSelected || waChatLoading) return;
    const timer = setInterval(() => void loadWhatsAppMessages(waSelected, true), 3000);
    return () => clearInterval(timer);
  }, [loadWhatsAppMessages, waSelected, waChatLoading]);

  async function openWhatsAppChat(conversation: WhatsAppConversation) {
    setWaInboxOpen(false); setWaAlert(null); Vibration.cancel();
    waActiveLead.current = conversation.lead_id;
    waUnreadY.current = null; waUnreadIndexRef.current = -1; setWaUnreadIndex(-1);
    waInitialScrollPending.current = true;
    setWaMessages([]);
    setWaSelected(conversation); setWaMessage(''); setWaError(''); setWaNewMessageCount(0); waNearBottom.current = true;
    await loadWhatsAppMessages(conversation);
  }
  function markWhatsAppReadAtBottom() {
    const leadId = waSelected?.lead_id;
    if (!leadId || waActiveLead.current !== leadId || waChatLoading || waInitialScrollPending.current || !waNearBottom.current || waReadRequest.current || AppState.currentState !== 'active') return;
    const unread = Math.max(Number(waSelected?.unread_count || 0), Number(waConversations.find(item => item.lead_id === leadId)?.unread_count || 0));
    if (!unread) return;
    waReadRequest.current = true;
    void apiFetch(`/notification-center/whatsapp/leads/${encodeURIComponent(leadId)}/state`, { method: 'PATCH', body: JSON.stringify({ markRead: true }) }).then(() => {
      setWaConversations(current => current.map(item => item.lead_id === leadId ? { ...item, unread_count: 0 } : item));
      setWaSelected(current => current?.lead_id === leadId ? { ...current, unread_count: 0 } : current);
      return dismissConversationNotifications(leadId);
    }).catch(failure => setWaError(failure instanceof Error ? failure.message : 'Read status could not be updated.')).finally(() => { waReadRequest.current = false; });
  }
  waMarkVisibleRead.current = markWhatsAppReadAtBottom;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') waMarkVisibleRead.current(); });
    return () => subscription.remove();
  }, []);
  async function acceptWhatsAppRequest() {
    if (!waAlert?.lead_id || waAccepting) return;
    setWaAccepting(true); setWaError('');
    try {
      await apiFetch(`/notification-center/whatsapp/leads/${encodeURIComponent(waAlert.lead_id)}/state`, { method: 'PATCH', body: JSON.stringify({ agentAction: 'ACCEPT' }) });
      const accepted = { ...waAlert, agent_required: false, mode: 'HUMAN' };
      Vibration.cancel(); setWaAlert(null); await openWhatsAppChat(accepted); void loadWhatsAppInbox(true);
    } catch (acceptError) { setWaError(await agentAcceptanceError(acceptError)); await loadWhatsAppInbox(true); }
    finally { setWaAccepting(false); }
  }
  async function sendWhatsAppReply() {
    const body = waMessage.trim(); if (!body || !waSelected?.lead_id || waSending) return;
    setWaSending(true); setWaError('');
    try { await apiFetch(`/notification-center/whatsapp/leads/${encodeURIComponent(waSelected.lead_id)}/messages`, { method: 'POST', body: JSON.stringify({ message: body }) }); setWaMessage(''); await loadWhatsAppMessages(waSelected); await loadWhatsAppInbox(true); }
    catch (sendError) { setWaError(sendError instanceof Error ? sendError.message : 'WhatsApp reply failed.'); }
    finally { setWaSending(false); }
  }
  function confirmResolveWhatsApp() {
    if (!waSelected?.lead_id || waResolving) return;
    setWaResolveReason('Query resolved'); setWaResolveOpen(true);
  }
  async function resolveWhatsAppChat() {
    if (!waSelected?.lead_id) return;
    setWaResolving(true); setWaError('');
    try { await apiFetch(`/notification-center/whatsapp/leads/${encodeURIComponent(waSelected.lead_id)}/state`, { method: 'PATCH', body: JSON.stringify({ agentAction: 'RESOLVE', context: { resolutionReason: waResolveReason } }) }); setWaResolveOpen(false); setWaSelected(null); setWaMessages([]); await loadWhatsAppInbox(true); }
    catch (resolveError) { setWaError(resolveError instanceof Error ? resolveError.message : 'Chat could not be resolved.'); }
    finally { setWaResolving(false); }
  }
  function openWhatsAppLeadWorkflow() {
    if (!waSelected?.lead_id) return;
    const requirement = waSelected.requirement_profile || {};
    setWaLeadWorkflow({ id: waSelected.lead_id, name: waSelected.lead_name, phone: waSelected.phone, project: waSelected.project, assigned_to: waSelected.assigned_to || undefined, enquiry_type: waSelected.lead_temperature, status: waSelected.conversation_status, city: requirement.location, unit_type: requirement.unit_type, budget: requirement.budget, requirement_type: requirement.purpose });
  }
  async function openReassign() {
    setWaReassignOpen(true); setWaError('');
    try { const data = await apiFetch<CompanyUser[]>('/users/company'); setUsers(Array.isArray(data) ? data : []); } catch (failure) { setWaError(failure instanceof Error ? failure.message : 'Employees could not be loaded.'); }
  }
  async function reassignWhatsApp(employee: CompanyUser) {
    if (!waSelected?.lead_id || waReassigning) return;
    setWaReassigning(true); setWaError('');
    try { const employeeKey = employee.employee_id || employee.id; await apiFetch(`/leads/${encodeURIComponent(waSelected.lead_id)}/transfer`, { method: 'PATCH', body: JSON.stringify({ assigned_to: employeeKey, remarks: 'Reassigned from WhatsApp Inbox', transfer_mode: 'single' }) }); await apiFetch(`/notification-center/whatsapp/leads/${encodeURIComponent(waSelected.lead_id)}/state`, { method: 'PATCH', body: JSON.stringify({ mode: 'HUMAN', context: { acceptedBy: employeeKey, acceptedByName: employee.name || employee.email, reassignedAt: new Date().toISOString() } }) }); setWaSelected((current) => current ? { ...current, assigned_to: employeeKey, accepted_by: employeeKey, accepted_by_name: employee.name || employee.email } : current); setWaReassignOpen(false); await loadWhatsAppInbox(true); }
    catch (failure) { setWaError(failure instanceof Error ? failure.message : 'Conversation could not be reassigned.'); }
    finally { setWaReassigning(false); }
  }

  const filteredChats = useMemo(() => { const key = query.trim().toLowerCase(); return conversations.filter((item) => !key || `${item.display_name || ''} ${item.last_message?.body || ''}`.toLowerCase().includes(key)); }, [conversations, query]);
  const createSelectableUsers = useMemo(() => { const ownKeys = [user?.id, user?.employee_id, user?.email].filter(Boolean).map(String); return users.filter((candidate) => String(candidate.status || 'active').toLowerCase() === 'active' && ![candidate.id, candidate.employee_id, candidate.email].filter(Boolean).some((value) => ownKeys.includes(String(value)))); }, [user, users]);
  const createUsers = useMemo(() => { const key = createSearch.trim().toLowerCase(); return createSelectableUsers.filter((candidate) => !key || `${candidate.name || ''} ${candidate.email || ''}`.toLowerCase().includes(key)); }, [createSearch, createSelectableUsers]);
  const allBroadcastSelected = createSelectableUsers.length > 0 && createSelectableUsers.every((candidate) => selectedUsers.has(candidate.id));

  async function openConversation(chat: ChatNotification) { void dismissConversationNotifications(chat.id); setSelectedChat(chat); setError(''); await loadMessages(chat); }
  async function refreshSelectedGroup(id: string) {
    const data = await apiFetch<ChatNotification[]>('/chat/conversations');
    setConversations(Array.isArray(data) ? data : []);
    const refreshed = data.find((item) => item.id === id) || null;
    setSelectedChat(refreshed);
    return refreshed;
  }
  async function openGroupInfo() {
    if (!selectedChat || selectedChat.type !== 'group') return;
    setGroupEditName(selectedChat.display_name || selectedChat.name || ''); setGroupError(''); setGroupInfoOpen(true);
    try { const data = await apiFetch<CompanyUser[]>('/users/company'); setUsers(Array.isArray(data) ? data : []); } catch { /* Existing members remain usable. */ }
  }
  async function groupAction(action: () => Promise<unknown>, close = false) {
    if (!selectedChat || groupBusy) return;
    setGroupBusy(true); setGroupError('');
    try { await action(); const refreshed = await refreshSelectedGroup(selectedChat.id); if (close || !refreshed) { setGroupInfoOpen(false); setSelectedChat(null); } }
    catch (failure) { setGroupError(failure instanceof Error ? failure.message : 'Group could not be updated.'); }
    finally { setGroupBusy(false); }
  }
  function confirmGroupAction(title: string, detail: string, action: () => Promise<unknown>, close = false) {
    if (Platform.OS === 'web') {
      if (globalThis.confirm(`${title}\n\n${detail}`)) void groupAction(action, close);
      return;
    }
    Alert.alert(title, detail, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Confirm', style: 'destructive', onPress: () => void groupAction(action, close) },
    ]);
  }
  async function loadOlder() {
    const first = messages[0]; if (!selectedChat || !first?.created_at) return;
    setOlderLoading(true);
    try { const data = await apiFetch<ChatMessage[]>(`/chat/conversations/${selectedChat.id}/messages?before=${encodeURIComponent(first.created_at)}&limit=50`); setMessages((current) => [...data, ...current]); setHasOlder(data.length === 50); }
    catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Older messages could not be loaded.'); }
    finally { setOlderLoading(false); }
  }
  async function sendMessage() {
    const body = message.trim(); if (!body || !selectedChat || sending) return;
    setSending(true); setError('');
    try { await apiFetch(`/chat/conversations/${selectedChat.id}/messages`, { method: 'POST', body: JSON.stringify({ message: body }) }); setMessage(''); await loadMessages(selectedChat); await loadConversations(false, true); setTimeout(() => messageList.current?.scrollToEnd({ animated: true }), 50); }
    catch (sendError) { setError(sendError instanceof Error ? sendError.message : 'Message could not be sent.'); }
    finally { setSending(false); }
  }
  async function openCreate(mode: CreateMode) {
    setCreateMode(mode); setSelectedUsers(new Set()); setGroupName(''); setBroadcastMessage(''); setCreateSearch(''); setCreateError(''); setCreateOpen(true);
    try { const data = await apiFetch<CompanyUser[]>('/users/company'); setUsers(Array.isArray(data) ? data : []); }
    catch (loadError) { setCreateError(loadError instanceof Error ? loadError.message : 'Employees could not be loaded.'); }
  }
  function toggleUser(id: string) { setSelectedUsers((current) => { if (createMode === 'personal') return new Set([id]); const next = new Set(current); next.has(id) ? next.delete(id) : next.add(id); return next; }); }
  function toggleAllBroadcastUsers() {
    setSelectedUsers((current) => {
      const ids = createSelectableUsers.map((candidate) => candidate.id);
      if (!ids.length) return current;
      const next = new Set(current);
      if (ids.every((id) => next.has(id))) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  }
  async function createChat() {
    const ids = [...selectedUsers]; setCreateError('');
    if (!ids.length) { setCreateError(createMode === 'personal' ? 'Select a user.' : 'Select at least one employee.'); return; }
    setCreating(true);
    try {
      if (createMode === 'broadcast') {
        const result = await apiFetch<BroadcastResponse>('/chat/broadcast', { method: 'POST', body: JSON.stringify({ user_ids: ids, message: broadcastMessage.trim() }) });
        setToast(`Broadcast sent to ${Number(result.sent || 0)} employee(s).`); setCreateOpen(false); await loadConversations(); return;
      }
      const chat = createMode === 'group'
        ? await apiFetch<ChatNotification>('/chat/groups', { method: 'POST', body: JSON.stringify({ name: groupName.trim(), member_ids: ids }) })
        : await apiFetch<ChatNotification>('/chat/personal', { method: 'POST', body: JSON.stringify({ user_id: ids[0] }) });
      setCreateOpen(false);
      const rows = await apiFetch<ChatNotification[]>('/chat/conversations');
      setConversations(Array.isArray(rows) ? rows : []);
      const completeChat = rows.find((item) => item.id === chat.id) || chat;
      await openConversation(completeChat);
    } catch (createFailure) { setCreateError(createFailure instanceof Error ? createFailure.message : 'Chat could not be created.'); }
    finally { setCreating(false); }
  }

  const whatsappChat = waSelected && <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.background, zIndex: 20 }]}><KeyboardViewport style={[styles.shell, { backgroundColor: theme.background }]}><View style={[styles.waChatHead, { borderBottomColor: theme.surfaceBorder }]}><Pressable onPress={() => { setWaSelected(null); setWaMessages([]); setWaInboxOpen(true); }}><Ionicons name="chevron-back" size={27} color={theme.text} /></Pressable><View style={styles.chatHeadCopy}><Text numberOfLines={1} style={[styles.chatTitle, { color: theme.text }]} fontCategory="content">{waSelected?.lead_name || 'WhatsApp Customer'}</Text><Text numberOfLines={1} style={[styles.chatMeta, { color: theme.textMuted }]} fontCategory="label">{waSelected?.phone || ''}{waSelected?.project ? ` · ${waSelected.project}` : ''}</Text><Text numberOfLines={1} style={[styles.waChatContext, { color: theme.primary }]} fontCategory="content">{waSelected?.lead_temperature || 'Cold'} · Score {Number(waSelected?.lead_score || 0)}/100 · {waSelected?.accepted_by_name || (String(waSelected?.mode).toUpperCase() === 'HUMAN' ? 'Assigned agent' : 'Bot Mode')}</Text></View><Pressable accessibilityLabel="Open lead and follow up" onPress={openWhatsAppLeadWorkflow} style={[styles.waHeadAction, { backgroundColor: theme.surface }]}><Ionicons name="document-text-outline" size={18} color={theme.primary} /></Pressable>{appAdmin && <Pressable accessibilityLabel="Reassign conversation" onPress={() => void openReassign()} style={[styles.waHeadAction, { backgroundColor: theme.surface }]}><Ionicons name="swap-horizontal" size={18} color={theme.warning} /></Pressable>}<Pressable disabled={!waSelected?.phone} onPress={() => void Linking.openURL(`tel:${String(waSelected?.phone || '').replace(/[^+\d]/g, '')}`)} style={[styles.waHeadAction, { backgroundColor: theme.surface }]}><Ionicons name="call" size={18} color={theme.primary} /></Pressable><Pressable disabled={waResolving} onPress={confirmResolveWhatsApp} style={[styles.waResolve, { backgroundColor: `${theme.success}20` }]}>{waResolving ? <ActivityIndicator color={theme.success} /> : <Ionicons name="checkmark-done" size={18} color={theme.success} />}</Pressable></View>{!!waSelected?.next_best_action && <View style={[styles.waNextBar, { backgroundColor: waSelected.next_best_action_overdue ? `${theme.danger}18` : `${theme.warning}18` }]}><Ionicons name={waSelected.next_best_action_overdue ? 'warning-outline' : 'sparkles-outline'} size={16} color={waSelected.next_best_action_overdue ? theme.danger : theme.warning} /><Text numberOfLines={2} style={[styles.waNextText, { color: theme.text }]} fontCategory="content">{String(waSelected.next_best_action).replace(/_/g, ' ')}{waSelected.next_best_action_due_at ? ` · ${formatTime(waSelected.next_best_action_due_at)}` : ''}{waSelected.next_best_action_reason ? ` — ${waSelected.next_best_action_reason}` : ''}</Text></View>}{!!waError && <Text style={[styles.feedback, { color: theme.danger }]} fontCategory="content">{waError}</Text>}<ScrollView accessibilityLabel="WhatsApp messages" ref={waMessageList} onLayout={event => { waScrollSize.current.viewport = event.nativeEvent.layout.height; scrollWhatsAppToLatest(); }} onContentSizeChange={(_width, height) => { waScrollSize.current.content = height; scrollWhatsAppToLatest(); }} onScrollBeginDrag={() => { waInitialScrollPending.current = false; }} onScroll={({ nativeEvent }) => { const distance = nativeEvent.contentSize.height - nativeEvent.contentOffset.y - nativeEvent.layoutMeasurement.height; if (waInitialScrollPending.current && distance >= 90) return; waNearBottom.current = distance < 90; if (waNearBottom.current) waInitialScrollPending.current = false; if (waNearBottom.current) { setWaNewMessageCount(0); markWhatsAppReadAtBottom(); } }} scrollEventThrottle={100} contentContainerStyle={styles.messages}>{waChatLoading ? <State loading text="Loading WhatsApp messages..." theme={theme} /> : !waMessages.length ? <State text="No WhatsApp messages yet." theme={theme} /> : waMessages.map((item, index) => <View key={item.id || `${item.created_at}-${index}`} onLayout={event => { if (index === waUnreadIndex) { waUnreadY.current = event.nativeEvent.layout.y; scrollWhatsAppToLatest(); } }}>{whatsAppDay(item.created_at) && whatsAppDay(item.created_at) !== whatsAppDay(waMessages[index - 1]?.created_at) && <Text style={{ textAlign: 'center', color: theme.textMuted, paddingVertical: 8 }} fontCategory="label">{whatsAppDay(item.created_at)}</Text>}{index === waUnreadIndex && <Text style={{ textAlign: 'center', color: theme.textMuted, paddingVertical: 12 }} fontCategory="label">Unread messages</Text>}<WhatsAppBubble item={item} theme={theme} /></View>)}</ScrollView>{!!waNewMessageCount && <Pressable onPress={() => { waNearBottom.current = true; setWaNewMessageCount(0); waMessageList.current?.scrollToEnd({ animated: true }); }} style={[styles.waNewMessages, { backgroundColor: theme.primary }]}><Text style={styles.waNewMessagesText} fontCategory="content">{waNewMessageCount} new message{waNewMessageCount === 1 ? '' : 's'} ↓</Text></Pressable>}<View style={[styles.composer, { backgroundColor: theme.surface, borderTopColor: theme.surfaceBorder }]}><TextInput multiline maxLength={4000} value={waMessage} onChangeText={setWaMessage} placeholder="Reply on WhatsApp" placeholderTextColor={theme.textMuted} style={[styles.messageInput, { backgroundColor: theme.surfaceRaised, color: theme.text, fontSize: size('input', 14) }, { fontWeight: '500' }]} /><Pressable disabled={!waMessage.trim() || waSending} onPress={() => void sendWhatsAppReply()} style={[styles.send, { backgroundColor: '#159447', opacity: waMessage.trim() && !waSending ? 1 : 0.45 }]}>{waSending ? <ActivityIndicator color="#FFF" /> : <Ionicons name="send" size={19} color="#FFF" />}</Pressable></View></KeyboardViewport></View>;

  const whatsappOverlays = <>
    <Modal transparent animationType="slide" visible={waInboxOpen} onRequestClose={closeInbox}>
      <ModalSafeAreaView style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={closeInbox} />
        <View style={[styles.waInboxSheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}>
          <View style={styles.createHead}><View><Text style={[styles.createTitle, { color: theme.text }]} fontCategory="content">WhatsApp Inbox</Text><Text style={[styles.waSheetSubtitle, { color: theme.textMuted }]} fontCategory="label">{activeWhatsApp} active · {pendingWhatsApp} waiting · {waConversations.filter((item) => item.next_best_action_overdue).length} overdue</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close WhatsApp Inbox" onPress={closeInbox}><Ionicons name="close" size={25} color={theme.text} /></Pressable></View>
          <View style={[styles.waSearch, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Ionicons name="search-outline" size={18} color={theme.textMuted} /><TextInput value={waQuery} onChangeText={setWaQuery} placeholder="Search name, mobile, project or message" placeholderTextColor={theme.textMuted} style={[styles.searchInput, { color: theme.text, fontSize: size('input', 14) }, { fontWeight: '500' }]} />{!!waQuery && <Pressable onPress={() => setWaQuery('')}><Ionicons name="close-circle" size={18} color={theme.textMuted} /></Pressable>}</View>
          <ScrollView horizontal style={styles.waFilterScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.waFilters}>{(['all', 'waiting', 'mine', 'bot', 'overdue', 'unread', 'resolved'] as WaFilter[]).map((filter) => <Pressable key={filter} onPress={() => setWaFilter(filter)} style={[styles.waFilter, { backgroundColor: waFilter === filter ? theme.primary : theme.surface, borderColor: waFilter === filter ? theme.primary : theme.surfaceBorder }]}><Text style={[styles.waFilterText, { color: waFilter === filter ? '#FFF' : theme.textMuted }]} fontCategory="content">{filter === 'mine' ? 'My Chats' : filter[0].toUpperCase() + filter.slice(1)}</Text></Pressable>)}</ScrollView>
          {!!waError && <Text style={[styles.feedback, { color: theme.danger }]} fontCategory="content">{waError}</Text>}
          <ScrollView contentContainerStyle={styles.waInboxList} refreshControl={<RefreshControl refreshing={waLoading} onRefresh={() => void loadWhatsAppInbox()} tintColor={theme.primary} />}>
            {waLoading && !waConversations.length ? <State loading text="Loading WhatsApp conversations..." theme={theme} /> : filteredWhatsApp.length ? filteredWhatsApp.map((item) => {
              const requirement = item.requirement_profile || {}; const requirementText = [requirement.location, requirement.unit_type, requirement.budget, requirement.purpose].filter(Boolean).join(' · '); const unread = Number(item.unread_count || 0);
              return <Pressable key={item.key || item.lead_id || item.phone} onPress={() => { if (item.agent_required) { setWaInboxOpen(false); setWaAlert(item); } else void openWhatsAppChat(item); }} style={[styles.waInboxRow, { backgroundColor: item.agent_required ? `${theme.danger}12` : theme.surface, borderColor: item.agent_required ? theme.danger : unread ? theme.primary : theme.surfaceBorder }]}><Avatar name={item.lead_name || item.phone} theme={theme} /><View style={styles.waInboxCopy}><View style={styles.waNameRow}><Text numberOfLines={1} style={[styles.waInboxName, { color: theme.text }]} fontCategory="content">{item.lead_name || 'WhatsApp Customer'}</Text>{!!unread && <View style={[styles.waUnread, { backgroundColor: theme.primary }]}><Text style={styles.waUnreadText} fontCategory="content">{unread > 99 ? '99+' : unread}</Text></View>}</View><Text numberOfLines={1} style={[styles.waInboxMeta, { color: theme.textMuted }]} fontCategory="label">{item.phone || 'No phone'} · {item.project || 'No project'}</Text><Text numberOfLines={1} style={[styles.waInboxMeta, { color: theme.textMuted }]} fontCategory="label">{item.lead_temperature || 'Cold'} · Score {Math.max(0, Math.min(100, Number(item.lead_score || 0)))}/100{item.accepted_by_name ? ` · ${item.accepted_by_name}` : ''}</Text>{!!requirementText && <Text numberOfLines={2} style={[styles.waRequirement, { color: theme.primary }]} fontCategory="content">{requirementText}</Text>}<Text numberOfLines={2} style={[styles.waInboxMessage, { color: theme.text }]} fontCategory="content">{item.direction === 'incoming' ? 'Customer: ' : ''}{item.last_message || 'No message'}</Text>{item.agent_required && <Text style={[styles.waRequired, { color: theme.danger }]} fontCategory="content">AGENT REQUIRED{item.handover_requested_at ? ` · ${formatTime(item.handover_requested_at)}` : ''}</Text>}{!!item.next_best_action && <Text style={[styles.waRequired, { color: item.next_best_action_overdue ? theme.danger : theme.warning }]} fontCategory="content">{item.next_best_action_overdue ? '⚠ OVERDUE · ' : ''}NEXT: {String(item.next_best_action).replace(/_/g, ' ')}{item.next_best_action_due_at ? ` · ${formatTime(item.next_best_action_due_at)}` : ''}</Text>}{!!item.next_best_action_reason && <Text numberOfLines={1} style={[styles.waReason, { color: theme.textMuted }]} fontCategory="content">{item.next_best_action_reason}</Text>}</View><View style={styles.waInboxRight}><Text style={[styles.time, { color: theme.textMuted }]} fontCategory="label">{formatTime(item.last_message_at)}</Text><View style={[styles.waModeBadge, { backgroundColor: item.agent_required ? `${theme.danger}20` : String(item.mode).toUpperCase() === 'HUMAN' ? `${theme.success}20` : `${theme.primary}18` }]}><Text style={[styles.waMode, { color: item.agent_required ? theme.danger : String(item.mode).toUpperCase() === 'HUMAN' ? theme.success : theme.primary }]} fontCategory="content">{item.agent_required ? 'WAITING' : item.mode || 'AUTO'}</Text></View></View></Pressable>;
            }) : <State text={waQuery || waFilter !== 'all' ? 'No conversations match this filter.' : 'No WhatsApp conversations assigned to you.'} theme={theme} />}
          </ScrollView>
        </View>
      </ModalSafeAreaView>
    </Modal>

    <Modal transparent animationType="fade" visible={Boolean(waAlert)} onRequestClose={() => setWaAlert(null)}><ModalSafeAreaView style={styles.waAlertOverlay}><View style={[styles.waAlertCard, { backgroundColor: theme.background, borderColor: theme.danger }]}><View style={[styles.waAlertIcon, { backgroundColor: `${theme.danger}20` }]}><Ionicons name="notifications" size={29} color={theme.danger} /></View><Text style={[styles.waAlertTitle, { color: theme.text }]} fontCategory="content">Customer needs an agent</Text><Text style={[styles.waAlertName, { color: theme.text }]} fontCategory="content">{waAlert?.lead_name || 'WhatsApp Customer'}</Text><Text style={[styles.waAlertMeta, { color: theme.textMuted }]} fontCategory="label">{waAlert?.project || 'Property enquiry'}{waAlert?.phone ? ` · ${waAlert.phone}` : ''}</Text>{!!waError && <Text style={[styles.feedback, { color: theme.danger }]} fontCategory="content">{waError}</Text>}<View style={styles.waAlertActions}><Pressable disabled={waAccepting} onPress={() => { Vibration.cancel(); setWaAlert(null); }} style={[styles.waDismiss, { borderColor: theme.surfaceBorder }]}><Text style={[styles.waDismissText, { color: theme.text }]} fontCategory="content">Dismiss</Text></Pressable><Pressable disabled={waAccepting} onPress={() => void acceptWhatsAppRequest()} style={[styles.waAccept, { backgroundColor: theme.primary }]}>{waAccepting ? <ActivityIndicator color="#FFF" /> : <><Ionicons name="checkmark-circle" size={18} color="#FFF" /><Text style={styles.waAcceptText} fontCategory="content">Accept Chat</Text></>}</Pressable></View></View></ModalSafeAreaView></Modal>



    <Modal transparent animationType="fade" visible={waResolveOpen} onRequestClose={() => setWaResolveOpen(false)}><ModalSafeAreaView style={styles.waAlertOverlay}><View style={[styles.waResolveCard, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={styles.createHead}><Text style={[styles.createTitle, { color: theme.text }]} fontCategory="content">Resolve conversation</Text><Pressable onPress={() => setWaResolveOpen(false)}><Ionicons name="close" size={23} color={theme.text} /></Pressable></View><Text style={[styles.groupSettingHint, { color: theme.textMuted }]} fontCategory="label">Select a reason. Customer will return to Bot Mode.</Text><View style={styles.waReasonOptions}>{['Query resolved', 'Follow-up scheduled', 'Not interested', 'Transferred', 'Wrong number', 'Other'].map((reason) => <Pressable key={reason} onPress={() => setWaResolveReason(reason)} style={[styles.waReasonOption, { backgroundColor: waResolveReason === reason ? `${theme.primary}20` : theme.surface, borderColor: waResolveReason === reason ? theme.primary : theme.surfaceBorder }]}><Ionicons name={waResolveReason === reason ? 'radio-button-on' : 'radio-button-off'} size={18} color={waResolveReason === reason ? theme.primary : theme.textMuted} /><Text style={[styles.waReasonLabel, { color: theme.text }]} fontCategory="label">{reason}</Text></Pressable>)}</View><Pressable disabled={waResolving} onPress={() => void resolveWhatsAppChat()} style={[styles.createButton, { backgroundColor: theme.success }]}>{waResolving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.createButtonText} fontCategory="label">RESOLVE & RETURN TO BOT</Text>}</Pressable></View></ModalSafeAreaView></Modal>

    <Modal transparent animationType="slide" visible={waReassignOpen} onRequestClose={() => setWaReassignOpen(false)}><ModalSafeAreaView style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setWaReassignOpen(false)} /><View style={[styles.waReassignSheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={styles.createHead}><Text style={[styles.createTitle, { color: theme.text }]} fontCategory="content">Reassign Conversation</Text><Pressable onPress={() => setWaReassignOpen(false)}><Ionicons name="close" size={24} color={theme.text} /></Pressable></View><ScrollView style={styles.userList}>{users.filter((employee) => String(employee.status || 'active').toLowerCase() === 'active').map((employee) => <Pressable key={employee.id} disabled={waReassigning} onPress={() => void reassignWhatsApp(employee)} style={[styles.userRow, { borderBottomColor: theme.divider }]}><Avatar name={employee.name || employee.email} theme={theme} /><View><Text style={[styles.userName, { color: theme.text }]} fontCategory="content">{employee.name || employee.email}</Text><Text style={[styles.userRole, { color: theme.textMuted }]} fontCategory="content">{employee.role || 'Employee'}</Text></View></Pressable>)}</ScrollView></View></ModalSafeAreaView></Modal>
  </>;

  const groupInfo = <Modal transparent animationType="slide" visible={groupInfoOpen} onRequestClose={() => setGroupInfoOpen(false)}><ModalSafeAreaView style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setGroupInfoOpen(false)} /><View style={[styles.groupSheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={styles.createHead}><View><Text style={[styles.createTitle, { color: theme.text }]} fontCategory="content">Group Info</Text><Text style={[styles.waSheetSubtitle, { color: theme.textMuted }]} fontCategory="label">{selectedChat?.members?.length || 0} members · {selectedChat?.announcement_only ? 'Announcements only' : 'Everyone can message'}</Text></View><Pressable onPress={() => setGroupInfoOpen(false)}><Ionicons name="close" size={25} color={theme.text} /></Pressable></View>
    {canManageGroup && <View style={styles.groupNameRow}><TextInput value={groupEditName} onChangeText={setGroupEditName} maxLength={120} placeholder="Group name" placeholderTextColor={theme.textMuted} style={[styles.groupNameInput, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder, color: theme.text }, { fontWeight: '500' }]} fontCategory="input" /><Pressable disabled={groupBusy || groupEditName.trim().length < 2} onPress={() => void groupAction(() => apiFetch(`/chat/groups/${selectedChat?.id}`, { method: 'PATCH', body: JSON.stringify({ name: groupEditName.trim() }) }))} style={[styles.smallPrimary, { backgroundColor: theme.primary }]}><Text style={styles.smallPrimaryText} fontCategory="content">Save</Text></Pressable></View>}
    <View style={[styles.groupSetting, { borderColor: theme.surfaceBorder }]}><View><Text style={[styles.groupSettingTitle, { color: theme.text }]} fontCategory="content">Mute notifications</Text><Text style={[styles.groupSettingHint, { color: theme.textMuted }]} fontCategory="label">Stop push alerts from this group</Text></View><Pressable disabled={groupBusy} onPress={() => void groupAction(() => apiFetch(`/chat/groups/${selectedChat?.id}/mute`, { method: 'PATCH', body: JSON.stringify({ muted: !selectedChat?.muted }) }))}><Ionicons name={selectedChat?.muted ? 'toggle' : 'toggle-outline'} size={38} color={selectedChat?.muted ? theme.primary : theme.textMuted} /></Pressable></View>
    {canManageGroup && <View style={[styles.groupSetting, { borderColor: theme.surfaceBorder }]}><View style={styles.settingCopy}><Text style={[styles.groupSettingTitle, { color: theme.text }]} fontCategory="content">Announcement-only group</Text><Text style={[styles.groupSettingHint, { color: theme.textMuted }]} fontCategory="label">Only group admins can send messages</Text></View><Pressable disabled={groupBusy} onPress={() => void groupAction(() => apiFetch(`/chat/groups/${selectedChat?.id}`, { method: 'PATCH', body: JSON.stringify({ announcement_only: !selectedChat?.announcement_only }) }))}><Ionicons name={selectedChat?.announcement_only ? 'toggle' : 'toggle-outline'} size={38} color={selectedChat?.announcement_only ? theme.primary : theme.textMuted} /></Pressable></View>}
    <View style={styles.memberHeader}><Text style={[styles.groupSettingTitle, { color: theme.text }]} fontCategory="content">Members</Text>{canManageGroup && <Pressable onPress={() => setAddMemberOpen((value) => !value)}><Text style={[styles.memberAction, { color: theme.primary }]} fontCategory="content">{addMemberOpen ? 'Done' : '+ Add members'}</Text></Pressable>}</View>
    {addMemberOpen && <ScrollView horizontal contentContainerStyle={styles.addMemberList}>{users.filter((candidate) => !selectedChat?.members?.some((member) => member.user_id === candidate.id)).map((candidate) => <Pressable key={candidate.id} disabled={groupBusy} onPress={() => void groupAction(() => apiFetch(`/chat/groups/${selectedChat?.id}/members`, { method: 'POST', body: JSON.stringify({ user_ids: [candidate.id] }) }))} style={[styles.addMemberChip, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Ionicons name="add-circle" size={17} color={theme.primary} /><Text style={[styles.addMemberText, { color: theme.text }]} fontCategory="content">{candidate.name || candidate.email}</Text></Pressable>)}</ScrollView>}
    <ScrollView style={styles.groupMembers}>{selectedChat?.members?.map((member) => { const self = String(member.user_id) === String(user?.id); return <View key={member.user_id} style={[styles.groupMember, { borderBottomColor: theme.divider }]}><Avatar name={member.name} theme={theme} /><View style={styles.memberCopy}><Text style={[styles.userName, { color: theme.text }]} fontCategory="content">{member.name || 'User'}{self ? ' (You)' : ''}</Text><Text style={[styles.userRole, { color: member.role === 'admin' ? theme.primary : theme.textMuted }]} fontCategory="content">{member.role === 'admin' ? 'Group Admin' : 'Member'}</Text></View>{canManageGroup && !self && <View style={styles.memberControls}><Pressable disabled={groupBusy} onPress={() => void groupAction(() => apiFetch(`/chat/groups/${selectedChat.id}/members/${member.user_id}`, { method: 'PATCH', body: JSON.stringify({ role: member.role === 'admin' ? 'member' : 'admin' }) }))}><Ionicons name={member.role === 'admin' ? 'shield-outline' : 'shield-checkmark-outline'} size={20} color={theme.primary} /></Pressable><Pressable disabled={groupBusy || member.role === 'admin'} onPress={() => confirmGroupAction('Remove member?', member.name || 'This employee', () => apiFetch(`/chat/groups/${selectedChat.id}/members/${member.user_id}/remove`, { method: 'POST' }))}><Ionicons name="person-remove-outline" size={20} color={member.role === 'admin' ? theme.textMuted : theme.danger} /></Pressable></View>}</View>; })}</ScrollView>
    {!!groupError && <Text style={[styles.feedback, { color: theme.danger }]} fontCategory="content">{groupError}</Text>}
    <View style={styles.groupFooter}><Pressable disabled={groupBusy} onPress={() => confirmGroupAction('Leave group?', 'You will stop receiving messages from this group.', () => apiFetch(`/chat/groups/${selectedChat?.id}/leave`, { method: 'POST' }), true)} style={[styles.groupDanger, { borderColor: theme.danger }]}><Text style={[styles.groupDangerText, { color: theme.danger }]} fontCategory="content">Leave Group</Text></Pressable>{canManageGroup && <Pressable disabled={groupBusy} onPress={() => confirmGroupAction('Archive group?', 'The group will become read-only and disappear from active conversations.', () => apiFetch(`/chat/groups/${selectedChat?.id}/archive`, { method: 'POST' }), true)} style={[styles.groupDanger, { borderColor: theme.danger }]}><Text style={[styles.groupDangerText, { color: theme.danger }]} fontCategory="content">Archive</Text></Pressable>}</View>
  </View></ModalSafeAreaView></Modal>;

  if (waLeadWorkflow) return <SafeAreaView style={[styles.safe, { backgroundColor: theme.page }]}><View style={[styles.shell, { backgroundColor: theme.background }]}><WorkflowScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28 }}><LeadWorkflowDetail key={waLeadWorkflow.id} onNextLead={setWaLeadWorkflow} lead={waLeadWorkflow} onBack={() => setWaLeadWorkflow(null)} onSaved={(lead) => { setWaLeadWorkflow(lead); void loadWhatsAppInbox(true); }} theme={theme} user={user} /></WorkflowScrollView></View></SafeAreaView>;

  if (waSelected) return <SafeAreaView style={[styles.safe, { backgroundColor: theme.page }]}><StatusBar style={isDark ? 'light' : 'dark'} /><View style={[styles.shell, { backgroundColor: theme.background }]}>{whatsappChat}{whatsappOverlays}</View></SafeAreaView>;

  if (selectedChat) return <SafeAreaView style={[styles.safe, { backgroundColor: theme.page }]}><StatusBar style={isDark ? 'light' : 'dark'} /><KeyboardViewport style={[styles.shell, { backgroundColor: theme.background }]}>
    <View style={[styles.chatHead, { borderBottomColor: theme.surfaceBorder }]}><Pressable onPress={() => { setSelectedChat(null); setMessages([]); }}><Ionicons name="chevron-back" size={27} color={theme.text} /></Pressable><Avatar name={selectedChat.display_name} theme={theme} /><View style={styles.chatHeadCopy}><Text numberOfLines={1} style={[styles.chatTitle, { color: theme.text }]} fontCategory="content">{selectedChat.display_name || 'Chat'}</Text><Text style={[styles.chatMeta, { color: theme.textMuted }]} fontCategory="label">{selectedChat.type === 'group' ? `${selectedChat.members?.length || 0} members${selectedChat.announcement_only ? ' · announcements' : ''}` : 'Personal chat'}</Text></View>{selectedChat.type === 'group' && <Pressable hitSlop={9} onPress={() => void openGroupInfo()}><Ionicons name="information-circle-outline" size={27} color={theme.primary} /></Pressable>}</View>
    {!!error && <Text style={[styles.feedback, { color: theme.danger }]} fontCategory="content">{error}</Text>}
    <ScrollView ref={messageList} contentContainerStyle={styles.messages} keyboardShouldPersistTaps="handled">{messageLoading ? <State loading text="Loading messages..." theme={theme} /> : <>{hasOlder && <Pressable onPress={() => void loadOlder()} style={[styles.older, { borderColor: theme.surfaceBorder }]}>{olderLoading ? <ActivityIndicator color={theme.primary} /> : <Text style={[styles.olderText, { color: theme.primary }]} fontCategory="content">Load older messages</Text>}</Pressable>}{!messages.length ? <State text="No messages yet. Say hello 👋" theme={theme} /> : messages.map((item) => <MessageBubble key={item.id} message={item} theme={theme} />)}</>}</ScrollView>
    {selectedChat.announcement_only && selectedChat.my_role !== 'admin' && !appAdmin ? <View style={[styles.readOnly, { backgroundColor: theme.surface, borderTopColor: theme.surfaceBorder }]}><Ionicons name="megaphone-outline" size={18} color={theme.textMuted} /><Text style={[styles.readOnlyText, { color: theme.textMuted }]} fontCategory="content">Only group admins can send messages.</Text></View> : <View style={[styles.composer, { backgroundColor: theme.surface, borderTopColor: theme.surfaceBorder }]}><TextInput multiline maxLength={4000} value={message} onChangeText={setMessage} placeholder="Type a message" placeholderTextColor={theme.textMuted} style={[styles.messageInput, { backgroundColor: theme.surfaceRaised, color: theme.text, fontSize: size('input', 14) }, { fontWeight: '500' }]} /><Pressable disabled={!message.trim() || sending} onPress={() => void sendMessage()} style={[styles.send, { backgroundColor: theme.primary, opacity: message.trim() && !sending ? 1 : 0.45 }]}>{sending ? <ActivityIndicator color="#FFF" /> : <Ionicons name="send" size={19} color="#FFF" />}</Pressable></View>}{groupInfo}{whatsappOverlays}
  </KeyboardViewport></SafeAreaView>;

  return <SafeAreaView style={[styles.safe, { backgroundColor: theme.page }]}><StatusBar style={isDark ? 'light' : 'dark'} /><View style={[styles.shell, { backgroundColor: theme.background }]}>
    <View style={[styles.header, { borderBottomColor: theme.surfaceBorder }]}><View style={styles.headerLeft}><Pressable hitSlop={9} onPress={() => onNavigate('Dashboard')}><Ionicons name="chevron-back" size={27} color={theme.text} /></Pressable><Text style={[styles.headerTitle, { color: theme.text }]} fontCategory="header">Chat</Text></View><View style={styles.actions}><Action icon="person-add-outline" label="Personal" onPress={() => void openCreate('personal')} theme={theme} />{appAdmin && <><Action icon="people-outline" label="Group" onPress={() => void openCreate('group')} theme={theme} /><Action icon="megaphone-outline" label="Broadcast" onPress={() => void openCreate('broadcast')} theme={theme} /></>}</View></View>
    <View style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Ionicons name="search-outline" size={19} color={theme.textMuted} /><TextInput value={query} onChangeText={setQuery} placeholder="Search chats" placeholderTextColor={theme.textMuted} style={[styles.searchInput, { color: theme.text, fontSize: size('input', 14) }, { fontWeight: '500' }]} />{!!query && <Pressable onPress={() => setQuery('')}><Ionicons name="close-circle" size={19} color={theme.textMuted} /></Pressable>}</View>
    <BookingKycChatAlerts theme={theme} />
    <Pressable onPress={() => { setWaInboxOpen(true); void loadWhatsAppInbox(); }} style={[styles.waInboxBanner, { backgroundColor: `${theme.success}16`, borderColor: `${theme.success}55` }]}><View style={styles.waInboxBannerLeft}><Ionicons name="logo-whatsapp" size={25} color={theme.success} /><View><Text style={[styles.waInboxBannerTitle, { color: theme.text }]} fontCategory="content">WhatsApp Inbox</Text><Text style={[styles.waInboxBannerStatus, { color: theme.textMuted }]} fontCategory="content">{pendingWhatsApp ? `${pendingWhatsApp} agent request${pendingWhatsApp === 1 ? '' : 's'}` : 'Customer conversations'}</Text></View></View>{!!pendingWhatsApp && <View style={[styles.waBadge, { backgroundColor: theme.danger }]}><Text style={styles.waBadgeText} fontCategory="label">{pendingWhatsApp > 99 ? '99+' : pendingWhatsApp}</Text></View>}<Ionicons name="chevron-forward" size={18} color={theme.textMuted} /></Pressable>
    {!!toast && <Pressable onPress={() => setToast('')}><Text style={[styles.feedback, { color: theme.success }]} fontCategory="content">{toast}</Text></Pressable>}
    <ScrollView contentContainerStyle={styles.chatList} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadConversations(true)} tintColor={theme.primary} />}>{loading ? <State loading text="Loading conversations..." theme={theme} /> : error ? <ErrorFeedback error={error} theme={theme} onRetry={() => void loadConversations()} /> : !filteredChats.length ? <AppFeedback kind={query.trim() ? 'search' : 'empty'} theme={theme} message={query.trim() ? 'No conversations match your search.' : 'Start a personal chat or create a group.'} onAction={query.trim() ? () => setQuery('') : undefined} /> : filteredChats.map((chat) => <Conversation key={chat.id} chat={chat} onPress={() => void openConversation(chat)} theme={theme} />)}</ScrollView>
    <BottomNavigation activeTab="Chat" chatUnread={totalUnread} onSelect={onNavigate} theme={theme} />
    <CreateChatModal allCount={createSelectableUsers.length} allSelected={allBroadcastSelected} creating={creating} error={createError} groupName={groupName} message={broadcastMessage} mode={createMode} onClose={() => setCreateOpen(false)} onGroupName={setGroupName} onMessage={setBroadcastMessage} onSearch={setCreateSearch} onSubmit={() => void createChat()} onToggle={toggleUser} onToggleAll={toggleAllBroadcastUsers} search={createSearch} selected={selectedUsers} theme={theme} users={createUsers} visible={createOpen} />{whatsappOverlays}
  </View></SafeAreaView>;
}

function Conversation({ chat, onPress, theme }: { chat: ChatNotification; onPress: () => void; theme: ThemeColors }) { const { size } = useFontSettings(); const unread = Number(chat.unread_count || 0); return <Pressable onPress={onPress} style={({ pressed }) => [styles.conversation, { backgroundColor: unread ? theme.surfaceRaised : theme.surface, borderColor: theme.surfaceBorder }, pressed && { opacity: 0.8 }]}><Avatar name={chat.display_name} theme={theme} /><View style={styles.conversationCopy}><Text numberOfLines={1} style={[styles.conversationName, { color: theme.text, fontSize: size('content', 14) }]}>{chat.display_name || 'Chat'}</Text><Text numberOfLines={1} style={[styles.preview, { color: theme.textMuted, fontSize: size('content', 14) }]}>{chat.last_message?.body || (chat.type === 'group' ? 'Group created' : 'Start a conversation')}</Text></View><View style={styles.conversationMeta}><Text style={[styles.time, { color: theme.textMuted, fontSize: size('label', 12) }]}>{formatTime(chat.last_message?.created_at || chat.updated_at)}</Text>{!!unread && <View style={[styles.unread, { backgroundColor: theme.primary }]}><Text style={styles.unreadText} fontCategory="content">{unread > 99 ? '99+' : unread}</Text></View>}</View></Pressable>; }
function Avatar({ name, theme }: { name?: string; theme: ThemeColors }) { return <View style={[styles.avatar, { backgroundColor: `${theme.primary}25` }]}><Text style={[styles.avatarText, { color: theme.primary }]} fontCategory="content">{initials(name)}</Text></View>; }
function MessageBubble({ message, theme }: { message: ChatMessage; theme: ThemeColors }) { const { size } = useFontSettings(); return <View style={[styles.bubbleRow, message.mine && styles.mineRow]}><View style={[styles.bubble, { backgroundColor: message.mine ? theme.primary : theme.surface }]}>{!message.mine && <Text style={[styles.sender, { color: theme.primary, fontSize: size('label', 12) }]}>{message.sender_name || 'User'}</Text>}<Text style={[styles.body, { color: message.mine ? '#FFF' : theme.text, fontSize: size('chatMessage', 14) }]}>{message.body}</Text><Text style={[styles.bubbleTime, { color: message.mine ? '#FFFFFFB8' : theme.textMuted, fontSize: size('label', 12) }]}>{formatTime(message.created_at)}</Text></View></View>; }
function whatsAppDay(value?: string) {
  if (!value || Number.isNaN(new Date(value).getTime())) return '';
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
  const date = new Date(value), now = new Date();
  if (format.format(date) === format.format(now)) return 'Today';
  if (format.format(date) === format.format(new Date(now.getTime() - 86400000))) return 'Yesterday';
  return date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
}

function WhatsAppBubble({ item, theme }: { item: WhatsAppMessage; theme: ThemeColors }) {
  const outgoing = String(item.direction || item.raw?.direction || '').toLowerCase() !== 'incoming' && item.status !== 'received';
  const status = String(item.status || 'pending').toLowerCase();
  const icon = status === 'failed' ? 'alert-circle-outline' : status === 'read' || status === 'delivered' ? 'checkmark-done' : status === 'sent' ? 'checkmark' : 'time-outline';
  const showInfo = () => Alert.alert('Message info', JSON.stringify({ status: item.status, messageId: item.provider_message_id, error: item.error, httpAttempt: item.raw?.lastMetaAttempt || item.raw?._crmAttempt, deliveryWebhook: item.raw?.lastMetaWebhookStatus || item.raw?.latestWebhookStatus }, null, 2));
  const preview = item.raw?.messagePreview || {}, incoming = item.raw?.message || {}, queued = item.raw?.queuePayload?.payload || {};
  const interactive = preview.interactive || queued.metaInteractive || incoming.interactive || {}, action = interactive.action || {};
  const buttons = [...(Array.isArray(action.buttons) ? action.buttons.map((b: any) => b?.reply?.title || b?.title) : []), action.button, action.parameters?.flow_cta, action.parameters?.display_text].filter((v: unknown): v is string => typeof v === 'string' && !!v);
  const type = String(preview.mediaType || incoming.type || queued.metaMedia?.type || ''), media = preview.media || incoming[type] || queued.metaMedia || {};
  const url = typeof (media.link || media.url) === 'string' && /^https:\/\//i.test(media.link || media.url) ? media.link || media.url : '';
  const body = String(interactive.body?.text || item.message || media.caption || '');
  const color = outgoing ? '#FFF' : theme.text;
  return <View style={[styles.bubbleRow, outgoing && styles.mineRow]}><View style={[styles.bubble, { backgroundColor: outgoing ? '#159447' : theme.surface }]}>{outgoing && <Text style={[styles.sender, { color: '#FFFFFFC8' }]} fontCategory="content">{item.sender_type === 'automation' ? 'Automation' : 'Agent'}</Text>}{!!interactive.header?.text && <Text style={{ color, fontWeight: '700' }}>{interactive.header.text}</Text>}{['image', 'document', 'audio', 'video'].includes(type) && (url && type === 'image' ? <Pressable onPress={() => void Linking.openURL(url)}><Image source={{ uri: url }} style={{ width: 220, height: 160, maxWidth: '100%', borderRadius: 8 }} resizeMode="contain" /></Pressable> : url ? <Pressable onPress={() => void Linking.openURL(url)}><Text style={{ color, textDecorationLine: 'underline' }}>{media.filename || `Open ${type}`}</Text></Pressable> : <Text style={{ color, fontStyle: 'italic' }}>{type} attachment (preview unavailable)</Text>)}<Text style={[styles.body, { color }]} fontCategory="content">{body.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g).map((part, i) => part.length > 2 && ['*', '_', '~'].includes(part[0]) && part.endsWith(part[0]) ? <Text key={i} style={part[0] === '*' ? { fontWeight: 'bold' } : part[0] === '_' ? { fontStyle: 'italic' } : { textDecorationLine: 'line-through' }}>{part.slice(1, -1)}</Text> : part)}</Text>{!!interactive.footer?.text && <Text style={{ color, opacity: 0.7 }}>{interactive.footer.text}</Text>}<View style={{ marginTop: 5, alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 5 }}><Text style={{ color: outgoing ? '#FFFFFFB8' : theme.textMuted, fontSize: 12 }} fontCategory="label">{formatTime(item.created_at)}</Text>{outgoing && <><Pressable accessibilityLabel="Message info" onPress={showInfo}><Ionicons name="information-circle-outline" size={15} color="#FFFFFFC8" /></Pressable><Ionicons name={icon} size={15} color={status === 'read' ? '#8AD7FF' : '#FFFFFFC8'} /><Text style={{ color: '#FFFFFFB8', fontSize: 12 }} fontCategory="label">{item.status || 'pending'}</Text></>}</View>{buttons.map((label: string, index: number) => <Text key={index} style={{ color, textAlign: 'center', borderTopWidth: 1, borderTopColor: outgoing ? '#FFFFFF50' : theme.surfaceBorder, paddingVertical: 8 }}>↪ {label}</Text>)}{Array.isArray(action.sections) && action.sections.map((section: any, index: number) => <View key={index} style={{ borderTopWidth: 1, borderTopColor: outgoing ? '#FFFFFF50' : theme.surfaceBorder, paddingVertical: 6 }}>{!!section.title && <Text style={{ color, fontWeight: '700' }}>{String(section.title)}</Text>}{Array.isArray(section.rows) && section.rows.map((row: any, rowIndex: number) => <View key={rowIndex} style={{ paddingVertical: 3 }}><Text style={{ color }}>{String(row.title || '')}</Text>{!!row.description && <Text style={{ color, opacity: 0.7 }}>{String(row.description)}</Text>}</View>)}</View>)}</View></View>;
}
function Action({ icon, label, onPress, theme }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; theme: ThemeColors }) { return <Pressable accessibilityLabel={label} onPress={onPress} style={[styles.action, { backgroundColor: theme.surface }]}><Ionicons name={icon} size={18} color={theme.primary} /></Pressable>; }
function State({ loading, text, theme }: { loading?: boolean; text: string; theme: ThemeColors }) { return <AppFeedback kind={loading ? 'loading' : /could not|failed|error/i.test(text) ? 'error' : /search/i.test(text) ? 'search' : 'empty'} message={text} theme={theme} />; }
function initials(name?: string) { return String(name || 'Chat').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase(); }
function formatTime(value?: string) { if (!value) return ''; const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function mobileAgentWorkingHours() { const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', hour12: false }).formatToParts(new Date()); const weekday = parts.find((part) => part.type === 'weekday')?.value || ''; const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0); return weekday !== 'Tue' && hour >= 9 && hour < 18; }

function CreateChatModal(props: { allCount: number; allSelected: boolean; creating: boolean; error: string; groupName: string; message: string; mode: CreateMode; onClose: () => void; onGroupName: (value: string) => void; onMessage: (value: string) => void; onSearch: (value: string) => void; onSubmit: () => void; onToggle: (id: string) => void; onToggleAll: () => void; search: string; selected: Set<string>; theme: ThemeColors; users: CompanyUser[]; visible: boolean }) {
  const { size } = useFontSettings();
  const { allCount, allSelected, creating, error, groupName, message, mode, onClose, onGroupName, onMessage, onSearch, onSubmit, onToggle, onToggleAll, search, selected, theme, users, visible } = props;
  const title = mode === 'group' ? 'Create Group' : mode === 'broadcast' ? 'Broadcast' : 'New Personal Chat';
  return <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}><ModalSafeAreaView style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} /><View style={[styles.createSheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={styles.createHead}><Text style={[styles.createTitle, { color: theme.text }]} fontCategory="content">{title}</Text><Pressable onPress={onClose}><Ionicons name="close" size={24} color={theme.text} /></Pressable></View>{mode === 'group' && <TextInput value={groupName} onChangeText={onGroupName} maxLength={120} placeholder="Group name" placeholderTextColor={theme.textMuted} style={[styles.field, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder, color: theme.text }, { fontWeight: '500' }]} fontCategory="input" />}{mode === 'broadcast' && <TextInput multiline value={message} onChangeText={onMessage} maxLength={4000} placeholder="Broadcast message" placeholderTextColor={theme.textMuted} style={[styles.broadcastField, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder, color: theme.text }, { fontWeight: '500' }]} fontCategory="input" />}<View style={[styles.userSearch, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Ionicons name="search-outline" size={18} color={theme.textMuted} /><TextInput value={search} onChangeText={onSearch} placeholder="Search employees" placeholderTextColor={theme.textMuted} style={[styles.searchInput, { color: theme.text, fontSize: size('input', 14) }, { fontWeight: '500' }]} /></View><Text style={[styles.createHint, { color: theme.textMuted }]} fontCategory="label">{mode === 'personal' ? 'Select one user' : `Select employees · ${selected.size} selected`}</Text>{mode === 'broadcast' && <Pressable disabled={!allCount} onPress={onToggleAll} style={[styles.allEmployeesRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder, opacity: allCount ? 1 : 0.55 }]}><Ionicons name={allSelected ? 'checkbox' : 'square-outline'} size={22} color={allSelected ? theme.primary : theme.textMuted} /><View><Text style={[styles.userName, { color: theme.text }]} fontCategory="content">All Employees</Text><Text style={[styles.userRole, { color: theme.textMuted }]} fontCategory="content">{allCount} employee{allCount === 1 ? '' : 's'}</Text></View></Pressable>}<ScrollView style={styles.userList}>{users.map((candidate) => { const checked = selected.has(candidate.id); return <Pressable key={candidate.id} onPress={() => onToggle(candidate.id)} style={[styles.userRow, { borderBottomColor: theme.divider }]}><Ionicons name={mode === 'personal' ? (checked ? 'radio-button-on' : 'radio-button-off') : (checked ? 'checkbox' : 'square-outline')} size={21} color={checked ? theme.primary : theme.textMuted} /><View><Text style={[styles.userName, { color: theme.text }]} fontCategory="content">{candidate.name || candidate.email || 'User'}</Text><Text style={[styles.userRole, { color: theme.textMuted }]} fontCategory="content">{candidate.role || 'CRM User'}</Text></View></Pressable>; })}</ScrollView>{!!error && <Text style={[styles.createError, { color: theme.danger }]} fontCategory="content">{error}</Text>}<Pressable disabled={creating} onPress={onSubmit} style={[styles.createButton, { backgroundColor: theme.primary }]}>{creating ? <ActivityIndicator color="#FFF" /> : <Text style={styles.createButtonText} fontCategory="label">{mode === 'broadcast' ? 'SEND BROADCAST' : mode === 'group' ? 'CREATE GROUP' : 'START CHAT'}</Text>}</Pressable></View></ModalSafeAreaView></Modal>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, alignItems: 'center' }, shell: { flex: 1, width: '100%', maxWidth: 520 }, header: { height: 68, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1 }, headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 7 }, headerTitle: { fontSize: 22, fontWeight: '800' }, actions: { flexDirection: 'row', gap: 8 }, action: { width: 37, height: 37, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }, search: { height: 44, margin: 13, marginBottom: 9, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 13 }, searchInput: { flex: 1, height: '100%', fontSize: 14, borderWidth: 0, outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 }, chatList: { paddingHorizontal: 13, paddingBottom: 20, gap: 8 },
  conversation: { minHeight: 74, padding: 10, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 15 }, avatar: { width: 45, height: 45, alignItems: 'center', justifyContent: 'center', borderRadius: 23 }, avatarText: { fontSize: 14, fontWeight: '800' }, conversationCopy: { flex: 1, minWidth: 0, marginLeft: 10 }, conversationName: { fontSize: 14, fontWeight: '700' }, preview: { marginTop: 5, fontSize: 14 }, conversationMeta: { marginLeft: 8, alignItems: 'flex-end', gap: 7 }, time: { fontSize: 12 }, unread: { minWidth: 20, height: 20, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }, unreadText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  state: { minHeight: 300, alignItems: 'center', justifyContent: 'center', gap: 10 }, stateText: { maxWidth: 290, textAlign: 'center', fontSize: 14, lineHeight: 19 }, feedback: { padding: 7, textAlign: 'center', fontSize: 14 }, chatHead: { height: 65, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1 }, chatHeadCopy: { flex: 1 }, chatTitle: { fontSize: 15, fontWeight: '700' }, chatMeta: { marginTop: 2, fontSize: 12 }, messages: { flexGrow: 1, padding: 13, paddingBottom: 20, gap: 7 }, older: { alignSelf: 'center', height: 34, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 10 }, olderText: { fontSize: 14, fontWeight: '700' }, bubbleRow: { flexDirection: 'row', justifyContent: 'flex-start' }, mineRow: { justifyContent: 'flex-end' }, bubble: { maxWidth: '82%', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14 }, sender: { marginBottom: 4, fontSize: 14, fontWeight: '800' }, body: { fontSize: 14, lineHeight: 19 }, bubbleTime: { marginTop: 5, alignSelf: 'flex-end', fontSize: 12 },
  composer: { padding: 10, flexDirection: 'row', alignItems: 'flex-end', gap: 8, borderTopWidth: 1 }, messageInput: { flex: 1, maxHeight: 100, minHeight: 42, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, fontSize: 14, textAlignVertical: 'top', outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 }, send: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000080' }, createSheet: { height: '82%', width: '100%', maxWidth: 520, alignSelf: 'center', padding: 16, borderTopLeftRadius: 23, borderTopRightRadius: 23, borderWidth: 1 }, createHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, createTitle: { fontSize: 19, fontWeight: '800' }, field: { height: 44, marginTop: 12, paddingHorizontal: 12, borderWidth: 1, borderRadius: 11, fontSize: 14 }, broadcastField: { height: 80, marginTop: 12, padding: 12, borderWidth: 1, borderRadius: 11, fontSize: 14, textAlignVertical: 'top' }, userSearch: { height: 43, marginTop: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 11 }, createHint: { marginTop: 10, fontSize: 12 }, allEmployeesRow: { minHeight: 54, marginTop: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12 }, userList: { flex: 1, marginTop: 5 }, userRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1 }, userName: { fontSize: 14, fontWeight: '600' }, userRole: { marginTop: 2, fontSize: 14 }, createError: { paddingVertical: 6, textAlign: 'center', fontSize: 14 }, createButton: { height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }, createButtonText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  waInboxBanner: { minHeight: 58, marginHorizontal: 13, marginBottom: 9, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 14, borderWidth: 1 }, waInboxBannerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }, waInboxBannerTitle: { fontSize: 14, fontWeight: '800' }, waInboxBannerStatus: { marginTop: 2, fontSize: 14 }, waBadge: { minWidth: 22, height: 22, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 11 }, waBadgeText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  waInboxSheet: { width: '100%', maxWidth: 520, height: '90%', alignSelf: 'center', padding: 15, paddingBottom: 8, borderTopLeftRadius: 23, borderTopRightRadius: 23, borderWidth: 1 }, waSheetSubtitle: { marginTop: 3, fontSize: 12 }, waSearch: { height: 43, marginTop: 12, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 12 }, waFilterScroll: { flexGrow: 0, flexShrink: 0, height: 52 }, waFilters: { height: 52, paddingVertical: 10, alignItems: 'center', gap: 7 }, waFilter: { height: 32, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 16 }, waFilterText: { fontSize: 14, fontWeight: '700' }, waInboxList: { paddingTop: 2, paddingBottom: 20, gap: 9 }, waInboxRow: { minHeight: 112, padding: 11, flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1, borderRadius: 15 }, waInboxCopy: { flex: 1, minWidth: 0, marginLeft: 10 }, waNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 }, waInboxName: { flexShrink: 1, fontSize: 14, fontWeight: '800' }, waUnread: { minWidth: 19, height: 19, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }, waUnreadText: { color: '#FFF', fontSize: 14, fontWeight: '800' }, waInboxMeta: { marginTop: 3, fontSize: 12 }, waRequirement: { marginTop: 5, fontSize: 14, fontWeight: '700' }, waInboxMessage: { marginTop: 6, fontSize: 14, lineHeight: 19 }, waRequired: { marginTop: 5, fontSize: 14, fontWeight: '800' }, waReason: { marginTop: 3, fontSize: 14 }, waInboxRight: { marginLeft: 7, alignItems: 'flex-end', gap: 7 }, waModeBadge: { paddingHorizontal: 6, paddingVertical: 4, borderRadius: 8 }, waMode: { fontSize: 14, fontWeight: '800' },
  waAlertOverlay: { flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000AA' }, waAlertCard: { width: '100%', maxWidth: 410, padding: 20, alignItems: 'center', borderRadius: 22, borderWidth: 1 }, waAlertIcon: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 29 }, waAlertTitle: { marginTop: 13, fontSize: 18, fontWeight: '800' }, waAlertName: { marginTop: 13, fontSize: 15, fontWeight: '700' }, waAlertMeta: { marginTop: 5, textAlign: 'center', fontSize: 12 }, waAlertActions: { width: '100%', marginTop: 19, flexDirection: 'row', gap: 9 }, waDismiss: { flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1 }, waDismissText: { fontSize: 14, fontWeight: '700' }, waAccept: { flex: 1.3, height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12 }, waAcceptText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  waChatHead: { minHeight: 72, paddingHorizontal: 13, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1 }, waChatContext: { marginTop: 4, fontSize: 14, fontWeight: '700' }, waHeadAction: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }, waResolve: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }, waNextBar: { minHeight: 43, paddingHorizontal: 13, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }, waNextText: { flex: 1, fontSize: 14, lineHeight: 19 }, waNewMessages: { position: 'absolute', bottom: 69, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16 }, waNewMessagesText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  waResolveCard: { width: '100%', maxWidth: 410, padding: 18, borderWidth: 1, borderRadius: 20 }, waReasonOptions: { marginVertical: 14, gap: 7 }, waReasonOption: { minHeight: 42, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 11 }, waReasonLabel: { fontSize: 12, fontWeight: '600' }, waReassignSheet: { width: '100%', maxWidth: 520, height: '70%', alignSelf: 'center', padding: 16, borderTopLeftRadius: 23, borderTopRightRadius: 23, borderWidth: 1 },
  groupSheet: { width: '100%', maxWidth: 520, height: '90%', alignSelf: 'center', padding: 16, paddingBottom: 10, borderTopLeftRadius: 23, borderTopRightRadius: 23, borderWidth: 1 },
  groupNameRow: { marginTop: 14, flexDirection: 'row', gap: 8 }, groupNameInput: { flex: 1, height: 44, paddingHorizontal: 12, borderWidth: 1, borderRadius: 11, fontSize: 14 }, smallPrimary: { width: 64, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11 }, smallPrimaryText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  groupSetting: { minHeight: 61, marginTop: 11, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 13 }, settingCopy: { flex: 1, paddingRight: 8 }, groupSettingTitle: { fontSize: 14, fontWeight: '800' }, groupSettingHint: { marginTop: 3, fontSize: 12 },
  memberHeader: { marginTop: 16, marginBottom: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, memberAction: { fontSize: 14, fontWeight: '800' }, addMemberList: { paddingVertical: 7, gap: 7 }, addMemberChip: { height: 36, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 18 }, addMemberText: { maxWidth: 130, fontSize: 14 },
  groupMembers: { flex: 1 }, groupMember: { minHeight: 59, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 }, memberCopy: { flex: 1, marginLeft: 10 }, memberControls: { flexDirection: 'row', gap: 15 }, groupFooter: { paddingTop: 9, flexDirection: 'row', gap: 8 }, groupDanger: { flex: 1, height: 43, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 11 }, groupDangerText: { fontSize: 14, fontWeight: '800' },
  readOnly: { minHeight: 54, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderTopWidth: 1 }, readOnlyText: { fontSize: 14, fontWeight: '600' },
});
