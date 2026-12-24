import { Text, TextInput } from '../font/AppTypography';
import { useWorkflowFieldFocus } from './WorkflowScrollView';
import { FollowupDeleteButton } from './FollowupDeleteButton';
import { useEmployeePermissions } from './EmployeePermissions';
import { formatLeadReceivedTime } from '../services/lead-received-time';
import { formatLeadCreatedTime } from '../services/lead-created-time';
import { nextFollowUpLead } from '../services/next-followup';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useNestedBack } from '../hooks/useNestedBack';
import { useFontSettings } from '../font/FontSettingsContext';
import { WhatsAppComposer } from './WhatsAppComposer';
import { EmailComposer } from './EmailComposer';
import { CustomerDetailsEditor } from './CustomerDetailsEditor';
import { DashboardCalendar } from './DashboardCalendar';
import { apiFetch } from '../services/api';
import { StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { LeadSearchItem } from '../types/lead';
import { AppTab } from '../types/navigation';
import { CompanyUser } from '../types/user';

type Action = 'followup' | 'transfer' | 'success' | 'dump';
type SavedAction = Action | 'requirement';
type Project = { id: string; name?: string; lifecycle_status?: string };
type FollowUp = { id?: string; transfer_to?: string; response?: string; sub_response?: string; note?: string; next_date?: string; created_at?: string; status?: string; followed_date?: string; followed_by?: string; enquiry_type?: string; communicated_through?: string; meeting_sv_datetime?: string; meeting_place?: string; project?: string; duration?: string; bound_type?: string; isInitial?: boolean };
type PickerKey = 'enquiry' | 'response' | 'subResponse' | 'communication' | 'closing' | 'employee' | 'project' | 'meetingPlace' | 'areaUnit' | 'dumpReason';
type PickerOption = { label: string; value: string };

const ENQUIRY_TYPES = ['Cold', 'Warm', 'Hot'];
const RESPONSES = ['Lead/Contact', 'Qualified', 'Site Visit/Meeting', 'Non Qualified'];
const SUB_RESPONSES: Record<string, string[]> = {
  'Lead/Contact': ['Call Back', 'Ringing Not Picking', 'Outstation', 'Not Responding', 'Not Reachable'],
  Qualified: ['Call Later', 'Want More Details about Project', 'Send the mail of the Project', 'Clients asked for prices/payment plan', 'Details sent on whatsapp', 'Coming For Site Visit'],
  'Site Visit/Meeting': ['Request Site Visit Slot', 'Site Visit Scheduled', 'Site Visit Done', 'Site Visit Re-scheduled', 'Site Visit Cancelled', 'Meeting Scheduled', 'Meeting Done', 'Meeting Re-Scheduled', 'Meeting Cancelled'],
  'Non Qualified': [],
};
const COMMUNICATIONS = ['Phone Call', 'WhatsApp', 'Face 2 Face', 'SMS', 'Email'];
const CLOSINGS = ['7 Days', '15 Days', '1 Month', '2 Months', '3 Months', '6 Months'];
const MEETING_PLACES = ['Office', 'Project Site', 'Customer Place', 'Online Meeting', 'Other'];
const AREA_UNITS = ['Sq.Ft.', 'Sq.Yd.', 'Sq. Mtr.', 'Acres'];
const DUMP_REASONS = ['Moving Out of Town', 'Out of Current Budget', 'Number not Correct', 'Location Problem', 'Vendor Number', 'Bank loan rate of interest is very high', 'Not Interested', 'Already purchase in another project', 'General Enquiry', 'Requirement Fulfilled'];

const REQUIREMENT_CITIES = ["Agra","Aligarh","Ayodhya","Azamgarh","Bareilly","Basti","Bulandshahr","Deoria","Etawah","Firozabad","Ghaziabad","Gorakhpur","Greater Noida","Hapur","Jhansi","Kanpur","Lucknow","Mathura","Meerut","Moradabad","Noida","Prayagraj","Raebareli","Saharanpur","Varanasi"];
const REQUIREMENT_BUDGETS = ["10 Lac","15 Lac","20 Lac","25 Lac","30 Lac","35 Lac","40 Lac","50 Lac","60 Lac","70 Lac","80 Lac","90 Lac","1 Cr","2 Cr","3 Cr","5 Cr","10 Cr"];
const REQUIREMENT_ENQUIRY_FROM = ["Customer","Broker","Channel Partner","Channel Partner with Customer","Reference"];
const REQUIREMENT_UNITS = ["1 BHK","2 BHK","3 BHK","4 BHK","3 BHK VILLA","4 BHK VILLA","OFFICE SPACE","PLOTS","RETAIL SHOP","VILLA","STUDIO APARTMENT"];

type Props = {
  backTab?: AppTab;
  hideHistory?: boolean;
  initialAction?: Action;
  lead: LeadSearchItem;
  onBack: () => void;
  onNextLead?: (lead: LeadSearchItem) => void;
  onSaved: (lead: LeadSearchItem, action: SavedAction) => void | Promise<void>;
  theme: ThemeColors;
  user: StoredUser | null;
};

export function LeadWorkflowDetail({ backTab = 'Leads', hideHistory = false, initialAction = 'followup', lead, onBack, onSaved, onNextLead, theme, user }: Props) {
  const { size } = useFontSettings();
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const [currentLead, setCurrentLead] = useState(lead);
  const [action, setAction] = useState<Action>(initialAction);
  const [expanded, setExpanded] = useState(false);
  const [requirementOpen, setRequirementOpen] = useState(false);
  const [users, setUsers] = useState<CompanyUser[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [history, setHistory] = useState<FollowUp[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [whatsAppOpen, setWhatsAppOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState<number | null>(null);
  const historyBackTab = Platform.OS === 'web'
    ? ((globalThis.history?.state?.tab as AppTab | undefined) || backTab)
    : backTab;
  useNestedBack(historyOpen, historyBackTab, `workflow-history-${lead.id}`, () => setHistoryOpen(false));
  const [picker, setPicker] = useState<PickerKey | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [enquiryType, setEnquiryType] = useState(lead.enquiry_type || 'Cold');
  const [response, setResponse] = useState('');
  const [subResponse, setSubResponse] = useState('');
  const [nextFollowup, setNextFollowup] = useState(defaultDateTime());
  const [communication, setCommunication] = useState(lead.communicated_through || 'Phone Call');
  const [expectedClosing, setExpectedClosing] = useState(lead.expected_closing || '');
  const [remarks, setRemarks] = useState('');
  const [googleEvent, setGoogleEvent] = useState(false);
  const [activityDate, setActivityDate] = useState(lead.meeting_sv_datetime ? dateTimeValue(parsePickerDate(lead.meeting_sv_datetime)) : defaultDateTime());
  const [meetingPlace, setMeetingPlace] = useState(lead.meeting_place || '');
  const [duration, setDuration] = useState(lead.duration || '');
  const [project, setProject] = useState(lead.project || '');
  const access = useEmployeePermissions();
  const canTransfer = access.right('transferRights') || (access.right('newOpportunityTransferRights') && String(currentLead.status || 'New').toLowerCase() === 'new' && !loadingMeta && history.length === 0);
  useEffect(() => {
    if ((action === 'transfer' && !canTransfer) || (action === 'dump' && !access.right('dumpRights'))) setAction('followup');
  }, [action, canTransfer, access.right('dumpRights')]);
  const [transferTo, setTransferTo] = useState('');
  const [bookingDate, setBookingDate] = useState(localDate(new Date()));
  const [successName, setSuccessName] = useState(lead.name || '');
  const [successPhone, setSuccessPhone] = useState(lead.phone || '');
  const [unitNo, setUnitNo] = useState('');
  const [area, setArea] = useState('');
  const [areaUnit, setAreaUnit] = useState('');
  const [cost, setCost] = useState('');
  const [dumpReason, setDumpReason] = useState('');
  const [requirement, setRequirement] = useState({
    project: lead.project || '', property_type: lead.property_type || '', requirement_type: lead.requirement_type || '',
    min_budget: lead.min_budget || '', enquiry_from: lead.enquiry_from || 'Customer',
    budget: lead.budget || '', unit_type: lead.unit_type || '', city: lead.city || '',
    min_saleable_area: lead.min_saleable_area || '', max_saleable_area: lead.max_saleable_area || '',
  });

  const subOptions = SUB_RESPONSES[response] || [];
  const activityKind = useMemo(() => classifyActivity(response, subResponse), [response, subResponse]);
  const showActivity = activityKind !== '';
  const showMeeting = activityKind.startsWith('meeting');
  const showDuration = activityKind.endsWith('done');

  useEffect(() => {
    let cancelled = false;
    setLoadingMeta(true);
    void Promise.all([
      apiFetch<CompanyUser[]>('/leads/transfer-agents').catch(() => []),
      apiFetch<Project[]>('/projects').catch(() => []),
      apiFetch<FollowUp[]>(`/leads/${lead.id}/follow-ups`).catch(() => []),
    ]).then(([companyUsers, companyProjects, followups]) => {
      if (cancelled) return;
      setUsers((Array.isArray(companyUsers) ? companyUsers : []).filter((item) => String(item.status || 'active').toLowerCase() === 'active' && String(item.role || '').toLowerCase() !== 'super_admin'));
      setProjects(Array.isArray(companyProjects) ? companyProjects : []);
      setHistory(Array.isArray(followups) ? followups : []);
    }).finally(() => { if (!cancelled) setLoadingMeta(false); });
    return () => { cancelled = true; };
  }, [lead.id]);

  useEffect(() => { if (!subOptions.includes(subResponse)) setSubResponse(''); }, [response]);

  const pickerOptions = optionsForPicker(picker, { users, projects, response });
  const pickerValue = valueForPicker(picker, { enquiryType, response, subResponse, communication, expectedClosing, transferTo, project, meetingPlace, areaUnit, dumpReason });

  function choosePicker(value: string) {
    if (picker === 'enquiry') setEnquiryType(value);
    if (picker === 'response') setResponse(value);
    if (picker === 'subResponse') setSubResponse(value);
    if (picker === 'communication') setCommunication(value);
    if (picker === 'closing') setExpectedClosing(value);
    if (picker === 'employee') setTransferTo(value);
    if (picker === 'project') setProject(value);
    if (picker === 'meetingPlace') setMeetingPlace(value);
    if (picker === 'areaUnit') setAreaUnit(value);
    if (picker === 'dumpReason') setDumpReason(value);
    setPicker(null);
  }

  function resetFeedback() { setMessage(''); setError(''); }
  function resetFollowUpForm() {
    setEnquiryType(currentLead.enquiry_type || 'Cold');
    setResponse('');
    setSubResponse('');
    setNextFollowup(defaultDateTime());
    setCommunication(currentLead.communicated_through || 'Phone Call');
    setExpectedClosing('');
    setRemarks('');
    setGoogleEvent(false);
    setActivityDate(defaultDateTime());
    setMeetingPlace('');
    setDuration('');
    setProject(currentLead.project || '');
  }
  function validate() {
    if (action === 'followup') {
      if (!enquiryType || !response || (subOptions.length > 0 && !subResponse) || !nextFollowup || !communication || !remarks.trim()) return 'Complete all required follow-up fields.';
      if (showActivity && !activityDate) return 'Select the site visit/meeting date and time.';
      if (showActivity && !project && !showMeeting) return 'Select a project for site visit.';
      if (showMeeting && !meetingPlace) return 'Select meeting place.';
      if (showDuration && !duration.trim()) return 'Enter visit/meeting duration.';
    }
    if (action === 'transfer' && !transferTo) return 'Select Transfer To employee.';
    if (action === 'success' && (!successName.trim() || !successPhone.trim() || !project || !unitNo.trim() || !area.trim() || !areaUnit || !cost.trim() || !communication || !remarks.trim())) return 'Complete all required success fields.';
    if (action === 'success' && (!/^\d+(?:\.\d{1,2})?$/.test(cost.trim().replace(/,/g, '')) || Number(cost.replace(/,/g, '')) <= 0)) return 'Enter total booking value in rupees, greater than 0.';
    if (action === 'dump' && (!communication || !dumpReason || !remarks.trim())) return 'Select dump reason, communication and enter remarks.';
    return '';
  }

  async function saveAction() {
    resetFeedback();
    if ((action === 'transfer' && !canTransfer) || (action === 'dump' && !access.right('dumpRights'))) {
      setError('This action is not enabled for your login.'); return;
    }
    const validation = validate();
    if (validation) { setError(validation); return; }
    setSaving(true);
    try {
      let update: Partial<LeadSearchItem> = {};
      if (action === 'followup') {
        const googleUrl = googleEvent ? calendarUrl(currentLead, nextFollowup, remarks) : '';
        const payload = {
          enquiry_type: enquiryType, response, sub_response: subResponse, next_followup: toIso(nextFollowup), next_date: toIso(nextFollowup),
          bound_type: currentLead.bound_type || 'Out', followed_by: user?.name || user?.employee_name || user?.email || '',
          communicated_through: communication, expected_closing: expectedClosing, remarks: remarks.trim(), note: remarks.trim(), status: 'Pending',
          followed_date: new Date().toISOString(), meeting_sv_datetime: showActivity ? toIso(activityDate) : '', meeting_place: showMeeting ? meetingPlace : '',
          project: showActivity && !showMeeting ? project : '', duration: showDuration ? duration.trim() : '', google_event_enabled: googleEvent, google_event_url: googleUrl,
        };
        await apiFetch(`/leads/${currentLead.id}/follow-up`, { method: 'POST', body: JSON.stringify(payload) });
        update = { enquiry_type: enquiryType, response, sub_response: subResponse, next_followup: payload.next_followup, communicated_through: communication, expected_closing: expectedClosing, remarks: remarks.trim(), status: 'Pending', followup_count: Number(currentLead.followup_count || history.length) + 1 };
        setHistory((items) => [{ response, sub_response: subResponse, note: remarks.trim(), next_date: payload.next_followup, status: 'Pending', created_at: new Date().toISOString() }, ...items]);
        if (googleUrl) await Linking.openURL(googleUrl).catch(() => undefined);
        setMessage('Follow-up saved successfully.');
      } else if (action === 'transfer') {
        await apiFetch(`/leads/${currentLead.id}/transfer`, { method: 'PATCH', body: JSON.stringify({ assigned_to: transferTo, remarks: remarks.trim() }) });
        update = { assigned_to: transferTo, status: currentLead.status || 'New', remarks: remarks.trim() };
        setMessage('Lead transferred successfully.');
      } else if (action === 'success') {
        update = { booking_date: bookingDate, name: successName.trim(), phone: successPhone.trim(), project, unit_no: unitNo.trim(), area: area.trim(), area_unit: areaUnit, cost: cost.trim(), communicated_through: communication, remarks: remarks.trim(), status: 'Success' };
        await apiFetch(`/leads/${currentLead.id}`, { method: 'PATCH', body: JSON.stringify(update) });
        setMessage('Lead marked successful.');
      } else {
        update = { communicated_through: communication, dump_reason: dumpReason, remarks: `${dumpReason} - ${remarks.trim()}`, status: 'Dump' };
        await apiFetch(`/leads/${currentLead.id}`, { method: 'PATCH', body: JSON.stringify(update) });
        setMessage('Lead moved to Dump.');
      }
      const updated = { ...currentLead, ...update, updated_at: new Date().toISOString() };
      setCurrentLead(updated);
      if (action === 'followup') resetFollowUpForm();
      else setRemarks('');
      await onSaved(updated, action);
      if (onNextLead) {
        setMessage('Saved successfully. Loading next lead?');
        try {
          const next = await nextFollowUpLead(new Set([String(updated.id)]));
          if (!active.current) return;
          if (next) onNextLead(next);
          else setMessage('Saved successfully. No more new leads available.');
        } catch { setMessage('Saved successfully. Next lead could not be loaded; reopen the lead list to retry.'); }
      }
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Could not save lead action.'); }
    finally { setSaving(false); }
  }

  async function saveRequirement() {
    resetFeedback(); setSaving(true);
    try {
      await apiFetch(`/leads/${currentLead.id}`, { method: 'PATCH', body: JSON.stringify(requirement) });
      const updated = { ...currentLead, ...requirement };
      setCurrentLead(updated); onSaved(updated, 'requirement'); setMessage('Requirement details updated.'); setRequirementOpen(false);
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Requirement details could not be saved.'); }
    finally { setSaving(false); }
  }

  const latestFollowup = [...history].sort((a, b) => (new Date(b.created_at || b.followed_date || '').getTime() || 0) - (new Date(a.created_at || a.followed_date || '').getTime() || 0))[0];
  const savedNextFollowup = currentLead.next_followup || latestFollowup?.next_date;
  const savedRemark = currentLead.remarks || latestFollowup?.note;
  const phone = String(currentLead.phone || '').replace(/[^\d+]/g, '');
  return <View style={styles.root}>
    <Pressable onPress={onBack} style={styles.back}><Ionicons name="chevron-back" size={19} color={theme.primary} /><Text style={[styles.backText, { color: theme.primary }]} fontCategory="content">Lead list</Text></Pressable>
    <View style={[styles.hero, { backgroundColor: theme.surfaceRaised, borderColor: theme.surfaceBorder }]}>
      <View style={styles.heroTop}><View style={styles.heroCopy}><Text style={[styles.date, { color: theme.success, fontSize: size('label', 12) }]}>{formatLeadReceivedTime(currentLead)}</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={[styles.name, { flexShrink: 1, color: theme.text, fontSize: size('header', 22) }]}>{currentLead.name || 'Unnamed Lead'}</Text><WorkflowVisitInfo lead={currentLead} history={history} theme={theme} backTab={historyBackTab} /></View><Text style={[styles.source, { color: theme.textMuted, fontSize: size('label', 12) }]}>{currentLead.source || 'Unknown source'} · #{String(currentLead.id).slice(0, 5)}</Text></View><View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setExpanded((value) => !value)} style={[styles.roundButton, { backgroundColor: theme.surface }]}><Ionicons name={expanded ? 'remove' : 'add'} size={21} color={theme.primary} /></Pressable><CustomerDetailsEditor lead={currentLead} theme={theme} backTab={historyBackTab} onUpdated={updated => setCurrentLead(updated)} /></View></View>
      <View style={styles.quickActions}>
        <Quick icon="call" label="Call" disabled={!phone || !access.right('viewContactDetails')} onPress={() => void Linking.openURL(`tel:${phone}`)} theme={theme} />
        <Quick icon="logo-whatsapp" label="WhatsApp" disabled={!phone || !access.right('whatsapp')} onPress={() => setWhatsAppOpen(true)} theme={theme} />
        <Quick icon="mail" label="Email" disabled={!access.right('email')} onPress={() => setEmailOpen(true)} theme={theme} />
        <Quick icon="chatbubble" label="SMS" disabled={!phone || !access.right('sms')} onPress={() => void Linking.openURL(`sms:${phone}`)} theme={theme} />
        {!hideHistory && <Pressable onPress={() => { setHistoryExpanded(null); setHistoryOpen(true); }} style={[styles.followCount, { backgroundColor: theme.surface }]}><Text style={[styles.followCountText, { color: theme.warning }]} fontCategory="content">{currentLead.followup_count ?? history.length}</Text><Text style={[styles.followCountLabel, { color: theme.textMuted }]} fontCategory="label">FU</Text></Pressable>}
      </View>
      {expanded && <View style={[styles.expanded, { borderTopColor: theme.divider }]}><Info label="Mobile" value={currentLead.phone} theme={theme} /><Info label="Email" value={currentLead.email} theme={theme} /><Info label="Status" value={currentLead.status} theme={theme} /><Info label="Project" value={currentLead.project} theme={theme} /><Info label="Created By" value={currentLead.created_by_name || 'Unknown'} theme={theme} /><Info label="Created On" value={formatLeadCreatedTime(currentLead)} theme={theme} /><Info label="Response" value={[currentLead.response, currentLead.sub_response].filter(Boolean).join(' · ')} theme={theme} /><Info label="Next Follow-up" value={formatExpandedFollowupDate(savedNextFollowup)} theme={theme} /><Info label="Remark" value={savedRemark} theme={theme} /></View>}
    </View>

    <>{access.right('callCenter') ? <Text style={{ color: theme.primary, padding: 12 }} fontCategory="content">Call Center: verify requirements, qualify the enquiry, then transfer to DST sales.</Text> : access.right('dst') ? <Text style={{ color: theme.primary, padding: 12 }} fontCategory="content">DST: handle qualified leads, site visits and booking.</Text> : null}</><View style={[styles.tabs, { borderColor: theme.surfaceBorder }]}>{(['followup', 'transfer', 'success', 'dump'] as Action[]).filter(item => item === 'transfer' ? canTransfer : item === 'dump' ? access.right('dumpRights') : true).map((item) => <Pressable key={item} onPress={() => { setAction(item); resetFeedback(); }} style={[styles.tab, action === item && { backgroundColor: theme.primary }]}><Text style={[styles.tabText, { color: action === item ? '#FFF' : theme.text }]} fontCategory="content">{item === 'followup' ? 'Follow Up' : titleCase(item)}</Text></Pressable>)}</View>

    <View style={styles.requirementHeader}><Text style={[styles.sectionTitle, { color: theme.text }]} fontCategory="header">REQUIREMENT DETAILS</Text><Pressable onPress={() => setRequirementOpen((value) => !value)}><Ionicons name={requirementOpen ? 'remove-circle-outline' : 'add-circle-outline'} size={23} color={theme.success} /></Pressable></View>
    {requirementOpen && <View style={[styles.formCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
      <RequirementDropdown label="City" value={requirement.city} choices={REQUIREMENT_CITIES} onChange={(value) => setRequirement((item) => ({ ...item, city: value }))} theme={theme} backTab={historyBackTab} />
      <RequirementDropdown label="Enquiry From *" value={requirement.enquiry_from} choices={REQUIREMENT_ENQUIRY_FROM} onChange={(value) => setRequirement((item) => ({ ...item, enquiry_from: value }))} theme={theme} backTab={historyBackTab} />
      <RequirementDropdown label="Min Budget *" value={requirement.min_budget} choices={REQUIREMENT_BUDGETS} onChange={(value) => setRequirement((item) => ({ ...item, min_budget: value }))} theme={theme} backTab={historyBackTab} />
      <RequirementDropdown label="Max Budget *" value={requirement.budget} choices={REQUIREMENT_BUDGETS} onChange={(value) => setRequirement((item) => ({ ...item, budget: value }))} theme={theme} backTab={historyBackTab} />
      <RequirementDropdown multiple label="Projects *" value={requirement.project} choices={projects.map((item) => item.name || '').filter(Boolean)} onChange={(value) => setRequirement((item) => ({ ...item, project: value }))} theme={theme} backTab={historyBackTab} />
      <Field label="Property Type" value={requirement.property_type} onChange={(value) => setRequirement((item) => ({ ...item, property_type: value }))} theme={theme} />
      <Field label="Requirement Type" value={requirement.requirement_type} onChange={(value) => setRequirement((item) => ({ ...item, requirement_type: value }))} theme={theme} />
      <RequirementDropdown multiple label="Unit Type *" value={requirement.unit_type} choices={REQUIREMENT_UNITS} onChange={(value) => setRequirement((item) => ({ ...item, unit_type: value }))} theme={theme} backTab={historyBackTab} />
      <View style={styles.twoColumns}><Field compact label="Min Area" value={requirement.min_saleable_area} onChange={(value) => setRequirement((item) => ({ ...item, min_saleable_area: value }))} theme={theme} /><Field compact label="Max Area" value={requirement.max_saleable_area} onChange={(value) => setRequirement((item) => ({ ...item, max_saleable_area: value }))} theme={theme} /></View>
      <SaveButton label="SAVE REQUIREMENT" loading={saving} onPress={() => void saveRequirement()} theme={theme} />
    </View>}

    <View style={[styles.formCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
      {action === 'followup' && <>
        <Select label="Enquiry Type *" value={enquiryType} onPress={() => setPicker('enquiry')} theme={theme} />
        <Select label="Response *" value={response} onPress={() => setPicker('response')} theme={theme} />
        {!!subOptions.length && <Select label="Sub Response *" value={subResponse} onPress={() => setPicker('subResponse')} theme={theme} />}
        {showActivity && <><NativeDateTimeField label={showMeeting ? 'Meeting Date & Time *' : 'Site Visit Date & Time *'} value={activityDate} onChange={setActivityDate} theme={theme} />{showMeeting ? <Select label="Meeting Place *" value={meetingPlace} onPress={() => setPicker('meetingPlace')} theme={theme} /> : <Select label="Project *" value={project} onPress={() => setPicker('project')} theme={theme} />}{showDuration && <DurationField label={showMeeting ? 'Meeting Duration (H/M) *' : 'Visit Duration (H/M) *'} value={duration} onChange={setDuration} theme={theme} />}</>}
        <NativeDateTimeField label="Next Follow Up Date *" value={nextFollowup} onChange={setNextFollowup} theme={theme} />
        <Pressable onPress={() => setGoogleEvent((value) => !value)} style={styles.checkRow}><Ionicons name={googleEvent ? 'checkbox' : 'square-outline'} size={22} color={theme.primary} /><Text style={[styles.checkText, { color: theme.text }]} fontCategory="content">Google Calendar Event</Text></Pressable>
        <View style={styles.twoColumns}><Select compact label="Communicated *" value={communication} onPress={() => setPicker('communication')} theme={theme} /><Select compact label="Expected Closing" value={expectedClosing} onPress={() => setPicker('closing')} theme={theme} /></View>
      </>}
      {action === 'transfer' && <Select label="Transfer To *" value={users.find((item) => item.id === transferTo)?.name || ''} onPress={() => setPicker('employee')} theme={theme} />}
      {action === 'success' && <>
        <BookingDatePicker value={bookingDate} onChange={setBookingDate} theme={theme} />
        <Field label="Customer Name *" value={successName} onChange={setSuccessName} theme={theme} />
        <Field keyboardType="phone-pad" label="Mobile No. *" value={successPhone} onChange={setSuccessPhone} theme={theme} />
        <Select label="Project *" value={project} onPress={() => setPicker('project')} theme={theme} />
        <Field label="Unit No. *" value={unitNo} onChange={setUnitNo} theme={theme} />
        <View style={styles.twoColumns}><Field compact keyboardType="numeric" label="Area *" value={area} onChange={setArea} theme={theme} /><Select compact label="Area Unit *" value={areaUnit} onPress={() => setPicker('areaUnit')} theme={theme} /></View>
        <Field keyboardType="numeric" label="Total Booking Value (₹) *" value={cost} onChange={setCost} theme={theme} />
        <Select label="Communicated Through *" value={communication} onPress={() => setPicker('communication')} theme={theme} />
      </>}
      {action === 'dump' && <><Select label="Communicated Through *" value={communication} onPress={() => setPicker('communication')} theme={theme} /><Select label="Dump Reason *" value={dumpReason} onPress={() => setPicker('dumpReason')} theme={theme} /></>}
      <Field label={action === 'followup' || action === 'success' || action === 'dump' ? 'Remarks *' : 'Remarks'} multiline value={remarks} onChange={setRemarks} placeholder="Enter remarks" theme={theme} />
      {!!message && <Text style={[styles.feedback, { color: theme.success }]} fontCategory="content">{message}</Text>}
      {!!error && <Text style={[styles.feedback, { color: theme.danger }]} fontCategory="content">{error}</Text>}
      <SaveButton label={action === 'transfer' ? 'TRANSFER' : 'SAVE'} loading={saving} onPress={() => void saveAction()} theme={theme} />

    </View>

    <Modal transparent animationType="slide" visible={historyOpen} onRequestClose={() => setHistoryOpen(false)}><View style={styles.historyOverlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setHistoryOpen(false)} /><View style={[styles.historyModal, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={[styles.historyModalHeader, { borderBottomColor: theme.divider }]}><Text numberOfLines={1} style={[styles.historyModalName, { color: theme.text }]} fontCategory="content">{currentLead.name || 'Unnamed Lead'} (#{String(currentLead.id).slice(0, 5)})</Text><Text style={[styles.historyModalStatus, { color: theme.warning }]} fontCategory="content">{currentLead.status || 'New'}</Text><Pressable onPress={() => setHistoryOpen(false)}><Ionicons name="close" size={27} color={theme.text} /></Pressable></View>{loadingMeta ? <View style={styles.historyLoading}><ActivityIndicator color={theme.primary} /><Text style={[styles.empty, { color: theme.textMuted }]} fontCategory="content">Loading history...</Text></View> : <ScrollView contentContainerStyle={styles.historyModalList}>{[...history, { isInitial: true, status: 'New', created_at: currentLead.created_at }].map((item, index) => { const opened = historyExpanded === index; const label = item.sub_response || item.response || item.status || item.note || 'New'; return <View key={item.id || `history-${index}`} style={[styles.historyModalItem, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Pressable onPress={() => setHistoryExpanded(opened ? null : index)} style={styles.historyModalToggle}><View style={styles.historyToggleCopy}><Text style={[styles.historyModalTime, { color: theme.warning }]} fontCategory="label">{item.isInitial ? formatLeadReceivedTime(currentLead) : formatDate(item.created_at || item.followed_date || item.next_date)}</Text><Text style={[styles.historyModalLabel, { color: label.toLowerCase().includes('transfer') ? theme.danger : theme.text }]} fontCategory="label">{label}</Text></View><Ionicons name={opened ? 'chevron-up' : 'chevron-down'} size={20} color={theme.warning} /></Pressable>{opened && <View style={[styles.historyModalDetails, { borderTopColor: theme.divider }]}>{!item.isInitial && item.id && !item.transfer_to && !String(item.status || '').toLowerCase().includes('transfer') && <FollowupDeleteButton leadId={currentLead.id} followupId={item.id} theme={theme} onDeleted={() => setHistory(previous => previous.filter(entry => entry.id !== item.id))} />}{workflowHistoryRows(item, currentLead).map(([rowLabel, value]) => <View key={rowLabel} style={styles.historyModalDetailRow}><Text style={[styles.historyModalDetailLabel, { color: theme.textMuted }]} fontCategory="label">{rowLabel}</Text><Text selectable style={[styles.historyModalDetailValue, { color: theme.text }]} fontCategory="content">{value}</Text></View>)}</View>}</View>; })}</ScrollView>}</View></View></Modal>
    <Modal transparent animationType="fade" visible={Boolean(picker)} onRequestClose={() => setPicker(null)}><View style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setPicker(null)} /><View style={[styles.picker, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={styles.pickerHeader}><Text style={[styles.pickerTitle, { color: theme.text }]} fontCategory="content">Select option</Text><Pressable onPress={() => setPicker(null)}><Ionicons name="close" size={24} color={theme.text} /></Pressable></View><ScrollView>{pickerOptions.length ? pickerOptions.map((option) => <Pressable key={`${option.value}-${option.label}`} onPress={() => choosePicker(option.value)} style={[styles.option, { borderBottomColor: theme.divider }]}><Text style={[styles.optionText, { color: theme.text }]} fontCategory="content">{option.label}</Text>{option.value === pickerValue && <Ionicons name="checkmark-circle" size={20} color={theme.primary} />}</Pressable>) : <Text style={[styles.empty, { color: theme.textMuted }]} fontCategory="content">No options available.</Text>}</ScrollView></View></View></Modal>
    <WhatsAppComposer backTab={historyBackTab} lead={currentLead} onClose={() => setWhatsAppOpen(false)} theme={theme} visible={whatsAppOpen} />
    <EmailComposer backTab={historyBackTab} lead={currentLead} onClose={() => setEmailOpen(false)} theme={theme} visible={emailOpen} />
  </View>;
}

function Quick({ disabled, icon, label, onPress, theme }: { disabled?: boolean; icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; theme: ThemeColors }) { return <Pressable disabled={disabled} onPress={onPress} style={[styles.quick, { backgroundColor: theme.surface, opacity: disabled ? 0.4 : 1 }]}><Ionicons name={icon} size={18} color={theme.primary} /><Text style={[styles.quickLabel, { color: theme.text }]} fontCategory="label">{label}</Text></Pressable>; }
function RequirementDropdown({ label, value, choices, multiple = false, onChange, theme, backTab }: { label: string; value: string; choices: string[]; multiple?: boolean; onChange: (value: string) => void; theme: ThemeColors; backTab: AppTab }) {
  const [open, setOpen] = useState(false);
  useNestedBack(open, backTab, `requirement-picker-${label}`, () => setOpen(false));
  const selected = multiple ? value.split(',').map(item => item.trim()).filter(Boolean) : value ? [value] : [];
  const items = [...new Set([...choices, ...selected])];
  function choose(item: string) {
    if (multiple) onChange((selected.includes(item) ? selected.filter(current => current !== item) : [...selected, item]).join(', '));
    else { onChange(item); setOpen(false); }
  }
  return <View style={styles.field}><Text style={[styles.label, { color: theme.text }]} fontCategory="label">{label}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Choose ${label.replace(' *', '')}`} onPress={() => setOpen(true)} style={[styles.select, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><Text style={[styles.selectText, { color: value ? theme.text : theme.textMuted }]} fontCategory="content">{value || 'Select'}</Text><Ionicons name="chevron-down" size={16} color={theme.textMuted} /></Pressable>
    <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}><View style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} /><View style={[styles.picker, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={styles.pickerHeader}><Text style={[styles.pickerTitle, { color: theme.text }]} fontCategory="content">{label.replace(' *', '')}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Close ${label.replace(' *', '')} options`} onPress={() => setOpen(false)}><Ionicons name="close" size={24} color={theme.text} /></Pressable></View><ScrollView>{!multiple && <Pressable accessibilityRole="button" onPress={() => { onChange(''); setOpen(false); }} style={[styles.option, { borderBottomColor: theme.divider }]}><Text style={[styles.optionText, { color: theme.textMuted }]} fontCategory="content">Select</Text></Pressable>}{items.map(item => <Pressable key={item} accessibilityRole={multiple ? 'checkbox' : 'button'} accessibilityState={{ checked: multiple ? selected.includes(item) : undefined, selected: selected.includes(item) }} onPress={() => choose(item)} style={[styles.option, { borderBottomColor: theme.divider }]}><Text style={[styles.optionText, { color: theme.text }]} fontCategory="content">{item}</Text><Ionicons name={selected.includes(item) ? 'checkbox' : multiple ? 'square-outline' : 'chevron-forward'} size={20} color={selected.includes(item) ? theme.primary : theme.textMuted} /></Pressable>)}</ScrollView>{multiple && <SaveButton label="DONE" loading={false} onPress={() => setOpen(false)} theme={theme} />}</View></View></Modal>
  </View>;
}

function formatExpandedFollowupDate(value?: string) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).replace(',', ''); }
function Info({ label, value, theme }: { label: string; value?: string; theme: ThemeColors }) { return <View style={styles.info}><Text style={[styles.infoLabel, { color: theme.textMuted }]} fontCategory="label">{label}</Text><Text selectable style={[styles.infoValue, { color: theme.text }]} fontCategory="content">{value || '—'}</Text></View>; }
function NativeDateTimeField({ label, onChange, theme, value }: { label: string; onChange: (value: string) => void; theme: ThemeColors; value: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => parsePickerDate(value));
  function show() { setDraft(parsePickerDate(value)); setOpen(true); }
  function shiftDays(days: number) { setDraft((current) => { const next = new Date(current); next.setDate(next.getDate() + days); return next; }); }
  function setQuick(days: number) { const next = new Date(); next.setDate(next.getDate() + days); const current = parsePickerDate(value); next.setHours(current.getHours(), current.getMinutes(), 0, 0); setDraft(next); }
  function shiftHour(amount: number) { setDraft((current) => new Date(current.getTime() + amount * 60 * 60 * 1000)); }
  function shiftMinute(amount: number) { setDraft((current) => new Date(current.getTime() + amount * 5 * 60 * 1000)); }
  function toggleAmPm() { setDraft((current) => new Date(current.getTime() + 12 * 60 * 60 * 1000)); }
  return <View style={styles.field}><Text style={[styles.label, { color: theme.text }]} fontCategory="label">{label}</Text><Pressable onPress={show} style={[styles.datePickerButton, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><Ionicons name="calendar-outline" size={19} color={theme.primary} /><View style={styles.datePickerCopy}><Text style={[styles.datePickerValue, { color: theme.text }]} fontCategory="label">{displayPickerDate(value)}</Text><Text style={[styles.datePickerDay, { color: theme.textMuted }]} fontCategory="label">{displayPickerDay(value)}</Text></View><Ionicons name="chevron-down" size={18} color={theme.textMuted} /></Pressable>
    <Modal transparent animationType="slide" visible={open} onRequestClose={() => setOpen(false)}><View style={styles.dateOverlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} /><View style={[styles.dateSheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={styles.pickerHeader}><Text style={[styles.dateTitle, { color: theme.text }]} fontCategory="label">Select date & time</Text><Pressable onPress={() => setOpen(false)}><Ionicons name="close" size={25} color={theme.text} /></Pressable></View><View style={styles.quickDates}>{[['Today', 0], ['Tomorrow', 1], ['Next Week', 7]].map(([text, days]) => <Pressable key={String(text)} onPress={() => setQuick(Number(days))} style={[styles.quickDate, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Text style={[styles.quickDateText, { color: theme.primary }]} fontCategory="label">{text}</Text></Pressable>)}</View><ScrollableDateCalendar selected={draft} onSelect={date => setDraft(current => { const next = new Date(date); next.setHours(current.getHours(), current.getMinutes(), 0, 0); return next; })} theme={theme} /><Text style={[styles.timeTitle, { color: theme.textMuted }]} fontCategory="label">Select time</Text><View style={styles.timeControls}><TimeControl label="Hour" value={String(draft.getHours() % 12 || 12).padStart(2, '0')} onMinus={() => shiftHour(-1)} onPlus={() => shiftHour(1)} theme={theme} /><Text style={[styles.timeColon, { color: theme.text }]} fontCategory="label">:</Text><TimeControl label="Minute" value={String(draft.getMinutes()).padStart(2, '0')} onMinus={() => shiftMinute(-1)} onPlus={() => shiftMinute(1)} theme={theme} /><Pressable onPress={toggleAmPm} style={[styles.ampm, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Text style={[styles.ampmText, { color: theme.primary }]} fontCategory="content">{draft.getHours() >= 12 ? 'PM' : 'AM'}</Text></Pressable></View><View style={styles.dateActions}><Pressable onPress={() => setOpen(false)} style={[styles.cancelDate, { borderColor: theme.surfaceBorder }]}><Text style={[styles.cancelDateText, { color: theme.text }]} fontCategory="label">Cancel</Text></Pressable><Pressable onPress={() => { onChange(dateTimeValue(draft)); setOpen(false); }} style={[styles.confirmDate, { backgroundColor: theme.primary }]}><Text style={styles.confirmDateText} fontCategory="label">Confirm</Text></Pressable></View></View></View></Modal>
  </View>;
}
function ScrollableDateCalendar({ selected, onSelect, theme }: { selected: Date; onSelect: (date: Date) => void; theme: ThemeColors }) {
  const [firstMonth] = useState(() => { const today = new Date(); return new Date(today.getFullYear(), today.getMonth(), 1); });
  const selectedIndex = Math.max(0, (selected.getFullYear() - firstMonth.getFullYear()) * 12 + selected.getMonth() - firstMonth.getMonth());
  const [visibleIndex, setVisibleIndex] = useState(selectedIndex);
  const [monthCount, setMonthCount] = useState(Math.max(12, selectedIndex + 4));
  const [width, setWidth] = useState(0);
  const scroller = useRef<ScrollView>(null);
  const month = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + visibleIndex, 1);
  useEffect(() => {
    setMonthCount(count => Math.max(count, selectedIndex + 4));
    setVisibleIndex(selectedIndex);
    if (width) scroller.current?.scrollTo({ x: selectedIndex * width, animated: false });
  }, [selectedIndex, width]);
  function updateVisibleMonth(x: number) {
    const index = Math.max(0, Math.min(monthCount - 1, Math.round(x / width)));
    setVisibleIndex(index);
    if (index >= monthCount - 3) setMonthCount(count => count + 12);
  }
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    <Text style={[styles.monthTitle, { color: theme.text }]} fontCategory="content">{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text>
    <View style={{ flexDirection: 'row', marginTop: 12 }}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <Text key={day} style={{ width: '14.2857%', textAlign: 'center', color: theme.textMuted }} fontCategory="label">{day}</Text>)}</View>
    {!!width && <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={event => updateVisibleMonth(event.nativeEvent.contentOffset.x)} scrollEventThrottle={16} bounces={false} style={{ height: 228 }}>
      {Array.from({ length: monthCount }, (_, offset) => {
        const page = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + offset, 1);
        const count = new Date(page.getFullYear(), page.getMonth() + 1, 0).getDate();
        return <View key={offset} style={{ width, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' }}>{Array.from({ length: 42 }, (_, index) => {
          const day = index - page.getDay() + 1;
          if (day < 1 || day > count) return <View key={index} style={{ width: '14.2857%', height: 38 }} />;
          const date = new Date(page.getFullYear(), page.getMonth(), day);
          const active = date.toDateString() === selected.toDateString();
          return <Pressable key={index} accessibilityRole="button" accessibilityLabel={date.toDateString()} accessibilityState={{ selected: active }} onPress={() => onSelect(date)} style={{ width: '14.2857%', height: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: active ? theme.primary : 'transparent' }}><Text style={{ color: active ? '#FFF' : theme.text }} fontCategory="label">{day}</Text></Pressable>;
        })}</View>;
      })}
    </ScrollView>}
  </View>;
}
function TimeControl({ label, onMinus, onPlus, theme, value }: { label: string; onMinus: () => void; onPlus: () => void; theme: ThemeColors; value: string }) { return <View style={styles.timeControl}><Text style={[styles.timeControlLabel, { color: theme.textMuted }]} fontCategory="label">{label}</Text><View style={[styles.timeBox, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Pressable onPress={onMinus} style={styles.timeButton}><Ionicons name="remove" size={18} color={theme.primary} /></Pressable><Text style={[styles.timeValue, { color: theme.text }]} fontCategory="label">{value}</Text><Pressable onPress={onPlus} style={styles.timeButton}><Ionicons name="add" size={18} color={theme.primary} /></Pressable></View></View>; }
function DurationField({ label, onChange, theme, value }: { label: string; onChange: (value: string) => void; theme: ThemeColors; value: string }) {
  const initial = parseDuration(value);
  const [open, setOpen] = useState(false);
  const [hour, setHour] = useState(initial.hour);
  const [minute, setMinute] = useState(initial.minute);
  function show() { const current = parseDuration(value); setHour(current.hour); setMinute(current.minute); setOpen(true); }
  function changeHour(amount: number) { setHour((current) => (current + amount + 13) % 13); }
  function changeMinute(amount: number) { setMinute((current) => (current + amount + 60) % 60); }
  return <View style={styles.field}><Text style={[styles.label, { color: theme.text }]} fontCategory="label">{label}</Text><Pressable onPress={show} style={[styles.datePickerButton, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><Ionicons name="time-outline" size={20} color={theme.primary} /><View style={styles.datePickerCopy}><Text style={[styles.datePickerValue, { color: value ? theme.text : theme.textMuted }]} fontCategory="label">{value || 'Select hours and minutes'}</Text><Text style={[styles.datePickerDay, { color: theme.textMuted }]} fontCategory="label">0–12 hours · 5 minute intervals</Text></View><Ionicons name="chevron-down" size={18} color={theme.textMuted} /></Pressable>
    <Modal transparent animationType="slide" visible={open} onRequestClose={() => setOpen(false)}><View style={styles.dateOverlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} /><View style={[styles.durationSheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={styles.pickerHeader}><View><Text style={[styles.dateTitle, { color: theme.text }]} fontCategory="label">Select duration</Text><Text style={[styles.durationHint, { color: theme.textMuted }]} fontCategory="label">{label.replace(' *', '')}</Text></View><Pressable onPress={() => setOpen(false)}><Ionicons name="close" size={25} color={theme.text} /></Pressable></View><View style={styles.durationControls}><TimeControl label="Hours" value={String(hour).padStart(2, '0')} onMinus={() => changeHour(-1)} onPlus={() => changeHour(1)} theme={theme} /><Text style={[styles.durationSeparator, { color: theme.text }]} fontCategory="content">:</Text><TimeControl label="Minutes" value={String(minute).padStart(2, '0')} onMinus={() => changeMinute(-5)} onPlus={() => changeMinute(5)} theme={theme} /></View><Text style={[styles.durationPreview, { color: theme.primary }]} fontCategory="content">{hour} Hr {minute} Min</Text><View style={styles.dateActions}><Pressable onPress={() => setOpen(false)} style={[styles.cancelDate, { borderColor: theme.surfaceBorder }]}><Text style={[styles.cancelDateText, { color: theme.text }]} fontCategory="label">Cancel</Text></Pressable><Pressable onPress={() => { onChange(`${hour} Hr ${minute} Min`); setOpen(false); }} style={[styles.confirmDate, { backgroundColor: theme.primary }]}><Text style={styles.confirmDateText} fontCategory="label">Confirm</Text></Pressable></View></View></View></Modal>
  </View>;
}
function BookingDatePicker({ value, onChange, theme }: { value: string; onChange: (value: string) => void; theme: ThemeColors }) {
  const [open, setOpen] = useState(false);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date();
  const selected = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  return <><Select label="Booking Date" value={value} onPress={() => setOpen(true)} theme={theme} /><DashboardCalendar visible={open} selectedDate={selected} selectYear title="Booking Date" subtitle="Select booking date" theme={theme} onClose={() => setOpen(false)} onSelect={date => onChange(localDate(date))} /></>;
}
function Field({ compact, keyboardType, label, multiline, onChange, placeholder, theme, value }: { compact?: boolean; keyboardType?: 'default' | 'numeric' | 'phone-pad'; label: string; multiline?: boolean; onChange: (value: string) => void; placeholder?: string; theme: ThemeColors; value: string }) { const { size } = useFontSettings(); const focusField = useWorkflowFieldFocus(); const field = useRef<View>(null); return <View ref={field} collapsable={false} style={[styles.field, compact && styles.compact]}><Text style={[styles.label, { color: theme.text, fontSize: size('label', 12) }]}>{label}</Text><TextInput accessibilityLabel={label} onFocus={() => focusField(field.current)} textAlignVertical={multiline ? 'top' : 'center'} keyboardType={keyboardType} multiline={multiline} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={theme.textMuted} style={[styles.input, multiline && styles.textarea, { backgroundColor: theme.background, borderColor: theme.surfaceBorder, color: theme.text, fontSize: size('input', 14) }, { fontWeight: '500' }]} value={value} /></View>; }
function Select({ compact, label, onPress, theme, value }: { compact?: boolean; label: string; onPress: () => void; theme: ThemeColors; value: string }) { const { size } = useFontSettings(); return <View style={[styles.field, compact && styles.compact]}><Text style={[styles.label, { color: theme.text, fontSize: size('label', 12) }]}>{label}</Text><Pressable onPress={onPress} style={[styles.select, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><Text numberOfLines={1} style={[styles.selectText, { color: value ? theme.text : theme.textMuted, fontSize: size('input', 14) }]}>{value || 'Select'}</Text><Ionicons name="chevron-down" size={18} color={theme.textMuted} /></Pressable></View>; }
function SaveButton({ label, loading, onPress, theme }: { label: string; loading: boolean; onPress: () => void; theme: ThemeColors }) { return <Pressable disabled={loading} onPress={onPress} style={[styles.save, { backgroundColor: theme.primary, opacity: loading ? 0.7 : 1 }]}>{loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveText} fontCategory="label">{label}</Text>}</Pressable>; }
function options(values: string[]) { return values.map((value) => ({ label: value, value })); }
function optionsForPicker(key: PickerKey | null, data: { users: CompanyUser[]; projects: Project[]; response: string }): PickerOption[] {
  if (key === 'enquiry') return options(ENQUIRY_TYPES); if (key === 'response') return options(RESPONSES); if (key === 'subResponse') return options(SUB_RESPONSES[data.response] || []); if (key === 'communication') return options(COMMUNICATIONS); if (key === 'closing') return options(CLOSINGS); if (key === 'meetingPlace') return options(MEETING_PLACES); if (key === 'areaUnit') return options(AREA_UNITS); if (key === 'dumpReason') return options(DUMP_REASONS);
  if (key === 'employee') return data.users.map((item) => ({ label: `${item.name || item.email || 'CRM User'}${item.role ? ` · ${item.role}` : ''}`, value: item.id }));
  if (key === 'project') return data.projects.map((item) => ({ label: item.name || 'Unnamed Project', value: item.name || '' })).filter((item) => item.value);
  return [];
}
function valueForPicker(key: PickerKey | null, values: Record<string, string>) { const map: Record<PickerKey, string> = { enquiry: values.enquiryType, response: values.response, subResponse: values.subResponse, communication: values.communication, closing: values.expectedClosing, employee: values.transferTo, project: values.project, meetingPlace: values.meetingPlace, areaUnit: values.areaUnit, dumpReason: values.dumpReason }; return key ? map[key] : ''; }
function workflowVisitType(item: { response?: string; sub_response?: string }): 'scheduled' | 'done' | '' {
  const normalize = (value?: string) => (value || '').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
  const response = normalize(item.response);
  const sub = normalize(item.sub_response);
  if ((response.includes('qualified') && sub.includes('coming for site visit'))
    || (response.includes('site visit') && /site visit (scheduled|re scheduled|rescheduled)/.test(sub))) return 'scheduled';
  const text = `${response} ${sub}`;
  return /site ?visit (done|completed)|visit done/.test(text) || (text.includes('site visit') && text.includes('done')) ? 'done' : '';
}

function WorkflowVisitInfo({ lead, history, theme, backTab }: { lead: LeadSearchItem; history: FollowUp[]; theme: ThemeColors; backTab: AppTab }) {
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(0);
  useNestedBack(visible, backTab, `workflow-visit-${lead.id}`, () => setVisible(false));
  const visits = history.filter(item => workflowVisitType(item)).sort((a, b) => {
    const time = (item: FollowUp) => new Date(item.created_at || item.followed_date || item.next_date || '').getTime() || 0;
    return time(b) - time(a);
  });
  const type = workflowVisitType(visits[0] || lead);
  if (!type) return null;
  const color = type === 'scheduled' ? '#F5A400' : theme.success;
  const rows: FollowUp[] = visits.length ? visits : [{ response: lead.response, sub_response: lead.sub_response, meeting_sv_datetime: lead.meeting_sv_datetime, project: lead.project, duration: lead.duration }];
  const dateText = (value?: string) => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).replace(',', '');
  };
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`View site visit details for ${lead.name || 'lead'}`} hitSlop={8} onPress={() => { setExpanded(0); setVisible(true); }} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 5 }}><Ionicons name="walk-outline" size={21} color={color} /><Text style={{ marginLeft: -3, color, fontSize: 17, fontWeight: '800' }} fontCategory="content">+</Text></Pressable>
    <Modal transparent animationType="fade" visible={visible} onRequestClose={() => setVisible(false)}>
      <View style={styles.historyOverlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setVisible(false)} />
        <View style={[styles.historyModal, { height: 'auto', maxHeight: '80%', backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}>
          <View style={[styles.historyModalHeader, { borderBottomColor: theme.divider }]}><Text style={[styles.historyModalName, { color: theme.text }]} fontCategory="content">{lead.name || 'Unnamed Lead'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close visit details" hitSlop={8} onPress={() => setVisible(false)}><Ionicons name="close" size={26} color={theme.text} /></Pressable></View>
          <ScrollView contentContainerStyle={styles.historyModalList}>{rows.map((item, index) => <View key={item.id || index} style={[styles.historyModalItem, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === index }} onPress={() => setExpanded(expanded === index ? null : index)} style={styles.historyModalToggle}><Text style={[styles.historyToggleCopy, styles.historyModalTime, { color: theme.warning }]} fontCategory="content">{dateText(item.meeting_sv_datetime || item.followed_date || item.created_at || lead.meeting_sv_datetime)}</Text><Ionicons name={expanded === index ? 'chevron-up' : 'chevron-down'} size={20} color={theme.warning} /></Pressable>
            {expanded === index && <View style={[styles.historyModalDetails, { borderTopColor: theme.divider }]}>{[['Project', item.project || lead.project || '—'], ['Duration', item.duration || lead.duration || '—'], ['Followed By', item.followed_by || '—']].map(([label, value]) => <View key={label} style={styles.historyModalDetailRow}><Text style={[styles.historyModalDetailLabel, { color: theme.textMuted }]} fontCategory="label">{label}</Text><Text style={[styles.historyModalDetailValue, { color: theme.text }]} fontCategory="content">{value}</Text></View>)}</View>}
          </View>)}</ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}

function classifyActivity(response: string, sub: string) {
  const responseText = response.trim().toLowerCase();
  const subText = sub.trim().toLowerCase();
  if (responseText === 'qualified' && subText === 'coming for site visit') return 'visit';
  if (responseText !== 'site visit/meeting') return '';
  const activityBySubResponse: Record<string, string> = {
    'site visit scheduled': 'visit',
    'site visit done': 'visit-done',
    'site visit re-scheduled': 'visit',
    'meeting scheduled': 'meeting',
    'meeting done': 'meeting-done',
    'meeting re-scheduled': 'meeting',
  };
  return activityBySubResponse[subText] || '';
}
function localDate(date: Date) { const offset = date.getTimezoneOffset() * 60000; return new Date(date.getTime() - offset).toISOString().slice(0, 10); }
function defaultDateTime() { const date = new Date(Date.now() + 24 * 60 * 60 * 1000); return `${localDate(date)} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`; }
function parsePickerDate(value?: string) { const parsed = new Date(String(value || '').replace(' ', 'T')); return Number.isNaN(parsed.getTime()) ? new Date() : parsed; }
function dateTimeValue(date: Date) { return `${localDate(date)} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`; }
function displayPickerDate(value?: string) { return parsePickerDate(value).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function displayPickerDay(value?: string) { return parsePickerDate(value).toLocaleDateString('en-IN', { weekday: 'long' }); }
function parseDuration(value?: string) { const text = String(value || ''); const hour = Number(text.match(/(\d+)\s*(?:hr|hour)/i)?.[1] || 0); const rawMinute = Number(text.match(/(\d+)\s*(?:min|minute)/i)?.[1] || 0); return { hour: Math.min(12, Math.max(0, hour)), minute: Math.min(55, Math.max(0, Math.round(rawMinute / 5) * 5)) }; }
function toIso(value: string) { const date = new Date(value.replace(' ', 'T')); return Number.isNaN(date.getTime()) ? value : date.toISOString(); }

function formatDate(value?: string) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }); }
function titleCase(value: string) { return `${value[0]?.toUpperCase() || ''}${value.slice(1)}`; }
function calendarUrl(lead: LeadSearchItem, value: string, note: string) { const start = new Date(toIso(value)); const end = new Date(start.getTime() + 30 * 60000); const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`CRM Follow Up - ${lead.name || 'Lead'}`)}&dates=${stamp(start)}/${stamp(end)}&details=${encodeURIComponent(note)}&location=${encodeURIComponent(lead.project || '')}`; }
function workflowHistoryRows(item: FollowUp, lead: LeadSearchItem): [string, string][] {
  if (item.isInitial) return [['Source', lead.source || '—'], ['Enquiry Date', formatLeadReceivedTime(lead)], ['Created By', lead.created_by_name || 'Unknown'], ['Created On', formatLeadCreatedTime(lead)], ['Remark', lead.remarks || `${lead.source || 'Lead'} enquiry from location${lead.city ? ` - ${lead.city}` : ''}`]];
  return [['Enquiry Type', item.enquiry_type || lead.enquiry_type || ''], ['Enquiry Date', formatLeadReceivedTime(lead)], ['Response', item.response || item.status || ''], ['Sub Response', item.sub_response || ''], ['Followed Date', formatDate(item.followed_date || item.created_at)], ['Followed By', item.followed_by || ''], ['Next Follow Up', formatDate(item.next_date)], ['Communicated', item.communicated_through || ''], ['Meeting/SV Date', formatDate(item.meeting_sv_datetime)], ['Meeting Place', item.meeting_place || ''], ['Project', item.project || lead.project || ''], ['Duration', item.duration || ''], ['Bound Type', item.bound_type || lead.bound_type || 'Out'], ['Remark', item.note || lead.remarks || '']].filter((row): row is [string, string] => Boolean(row[1]));
}

const styles = StyleSheet.create({
  root: { paddingBottom: 24, gap: 12 }, back: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center' }, backText: { fontSize: 14, fontWeight: '600' }, hero: { padding: 14, borderRadius: 16, borderWidth: 1 }, heroTop: { flexDirection: 'row', alignItems: 'flex-start' }, heroCopy: { flex: 1 }, date: { fontSize: 12, fontWeight: '600' }, name: { marginTop: 5, fontSize: 19, fontWeight: '800' }, source: { marginTop: 4, fontSize: 14 }, roundButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17 }, quickActions: { marginTop: 13, flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, quick: { minWidth: 62, height: 35, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 18 }, quickLabel: { fontSize: 12, fontWeight: '700' }, followCount: { marginLeft: 'auto', minWidth: 44, height: 35, paddingHorizontal: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 18 }, followCountText: { fontSize: 14, fontWeight: '800' }, followCountLabel: { fontSize: 12, fontWeight: '700' }, expanded: { marginTop: 13, paddingTop: 10, borderTopWidth: 1, gap: 7 }, info: { flexDirection: 'row' }, infoLabel: { width: 78, fontSize: 12 }, infoValue: { flex: 1, fontSize: 14, fontWeight: '600' }, tabs: { padding: 3, flexDirection: 'row', borderRadius: 11, borderWidth: 1 }, tab: { flex: 1, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 8 }, tabText: { fontSize: 14, fontWeight: '700' }, requirementHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 }, sectionTitle: { fontSize: 17, fontWeight: '800' }, formCard: { padding: 13, gap: 11, borderRadius: 15, borderWidth: 1 }, field: { width: '100%' }, compact: { flex: 1, minWidth: 0 }, label: { marginBottom: 5, fontSize: 12, fontWeight: '600' }, input: { minHeight: 43, paddingHorizontal: 11, borderRadius: 9, borderWidth: 1, fontSize: 14, outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 }, textarea: { height: 84, paddingTop: 11, textAlignVertical: 'top' }, select: { height: 43, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', borderRadius: 9, borderWidth: 1 }, selectText: { flex: 1, fontSize: 14 }, twoColumns: { flexDirection: 'row', gap: 9 }, checkRow: { flexDirection: 'row', alignItems: 'center', gap: 7 }, checkText: { fontSize: 14 }, save: { width: 150, height: 44, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderRadius: 11 }, saveText: { color: '#FFF', fontSize: 14, fontWeight: '800' }, feedback: { textAlign: 'center', fontSize: 14, fontWeight: '700' }, history: { padding: 13, borderRadius: 14, borderWidth: 1 }, historyRow: { minHeight: 52, paddingVertical: 8, flexDirection: 'row', borderTopWidth: 1 }, historyCopy: { flex: 1 }, historyTitle: { fontSize: 14, fontWeight: '700' }, historyNote: { marginTop: 4, fontSize: 14 }, historyDate: { width: 92, textAlign: 'right', fontSize: 12 }, empty: { padding: 20, textAlign: 'center', fontSize: 14 }, overlay: { flex: 1, padding: 18, justifyContent: 'center', backgroundColor: '#00000099' }, picker: { maxHeight: '72%', width: '100%', maxWidth: 480, alignSelf: 'center', padding: 14, borderRadius: 18, borderWidth: 1 }, pickerHeader: { marginBottom: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, pickerTitle: { fontSize: 17, fontWeight: '700' }, option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1 }, optionText: { flex: 1, fontSize: 14 },
  historyOverlay: { flex: 1, padding: 8, justifyContent: 'center', backgroundColor: '#00000099' }, historyModal: { width: '100%', maxWidth: 500, height: '82%', alignSelf: 'center', borderRadius: 18, borderWidth: 1, overflow: 'hidden' }, historyModalHeader: { minHeight: 66, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1 }, historyModalName: { flex: 1, fontSize: 17, fontWeight: '700' }, historyModalStatus: { fontSize: 14, fontWeight: '700' }, historyModalList: { padding: 16, gap: 12 }, historyModalItem: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' }, historyModalToggle: { minHeight: 64, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center' }, historyToggleCopy: { flex: 1 }, historyModalTime: { fontSize: 12, fontWeight: '600' }, historyModalLabel: { marginTop: 7, fontSize: 14, fontWeight: '600' }, historyModalDetails: { padding: 14, gap: 11, borderTopWidth: 1 }, historyModalDetailRow: { flexDirection: 'row', alignItems: 'flex-start' }, historyModalDetailLabel: { width: 118, fontSize: 12 }, historyModalDetailValue: { flex: 1, fontSize: 14, lineHeight: 19, fontWeight: '500' }, historyLoading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  datePickerButton: { minHeight: 54, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 10, borderWidth: 1 }, datePickerCopy: { flex: 1 }, datePickerValue: { fontSize: 12, fontWeight: '700' }, datePickerDay: { marginTop: 3, fontSize: 12 }, dateOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000099' }, dateSheet: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 18, paddingBottom: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1 }, dateTitle: { fontSize: 20, fontWeight: '800' }, quickDates: { marginTop: 14, flexDirection: 'row', gap: 8 }, quickDate: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1 }, quickDateText: { fontSize: 12, fontWeight: '700' }, monthTitle: { marginTop: 18, textAlign: 'center', fontSize: 16, fontWeight: '700' }, dateStepper: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, stepButton: { width: 46, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1 }, selectedDate: { flex: 1, height: 72, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1 }, selectedDateDay: { fontSize: 12 }, selectedDateValue: { marginTop: 5, fontSize: 16, fontWeight: '800' }, timeTitle: { marginTop: 20, fontSize: 12, fontWeight: '700' }, timeControls: { marginTop: 9, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 8 }, timeControl: { flex: 1 }, timeControlLabel: { marginBottom: 5, textAlign: 'center', fontSize: 12 }, timeBox: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, borderWidth: 1 }, timeButton: { width: 38, height: '100%', alignItems: 'center', justifyContent: 'center' }, timeValue: { fontSize: 17, fontWeight: '800' }, timeColon: { paddingBottom: 14, fontSize: 20, fontWeight: '800' }, ampm: { width: 58, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1 }, ampmText: { fontSize: 14, fontWeight: '800' }, dateActions: { marginTop: 20, flexDirection: 'row', gap: 10 }, cancelDate: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1 }, cancelDateText: { fontSize: 13, fontWeight: '700' }, confirmDate: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }, confirmDateText: { color: '#FFF', fontSize: 13, fontWeight: '800' },
  durationSheet: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 18, paddingBottom: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1 }, durationHint: { marginTop: 4, fontSize: 12 }, durationControls: { marginTop: 24, flexDirection: 'row', alignItems: 'flex-end', gap: 10 }, durationSeparator: { paddingBottom: 14, fontSize: 22, fontWeight: '800' }, durationPreview: { marginTop: 18, textAlign: 'center', fontSize: 19, fontWeight: '800' },
});
