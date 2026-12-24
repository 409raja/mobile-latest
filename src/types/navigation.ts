export type AppTab = 'Dashboard' | 'Form' | 'Leads' | 'Chat' | 'Reports' | 'Attendance' | 'Transfer' | 'Inventories' | 'BookingKyc' | keyof typeof CRM_ROUTES;

export const CRM_ROUTES = {
  AttendanceReport: { path: '/dashboard-cms/attendance/report', title: 'Attendance Report', category: 'Attendance' },
  EmployeeAttendance: { path: '/dashboard-cms/attendance/employees', title: 'Employee Attendance', category: 'Attendance' },
  LeaveRequests: { path: '/dashboard-cms/attendance/leave/requests', title: 'Leave Requests', category: 'Attendance' },
  ApplyLeave: { path: '/dashboard-cms/attendance/leave/apply', title: 'Apply Leave', category: 'Attendance' },
  LiveAttendance: { path: '/dashboard-cms/attendance/live', title: 'Live Attendance', category: 'Attendance' },
  AttendanceCalendar: { path: '/dashboard-cms/attendance/calendar', title: 'Calendar-View', category: 'Attendance' },
  AttendanceGraph: { path: '/dashboard-cms/attendance/graph', title: 'Graph Dashboard', category: 'Attendance' },
  EmployeeMaster: { path: '/dashboard-cms/employee-login/setup', title: 'Primary Data', category: 'Employee/Login' },
  Employees: { path: '/dashboard-cms/employee-login/employee', title: 'Add/Edit Employee', category: 'Employee/Login' },
  CreateLogin: { path: '/dashboard-cms/employee-login/login/create', title: 'Create Login', category: 'Employee/Login' },
  ViewLogin: { path: '/dashboard-cms/employee-login/login/view', title: 'View Login', category: 'Employee/Login' },
  DeviceApproval: { path: '/dashboard-cms/employee-login/security/devices', title: 'Device Approval', category: 'Employee/Login' },
  Projects: { path: '/dashboard-cms/setup/projects', title: 'Add Project', category: 'Set Up' },
  SalesAssistant: { path: '/dashboard-cms/setup/ai-sales-assistant', title: 'AI Sales Assistant', category: 'Set Up' },
  GlobalUnits: { path: '/dashboard-cms/setup/global-unit-types', title: 'Global Unit Type', category: 'Set Up' },
  ProjectUnits: { path: '/dashboard-cms/setup/project-unit-types', title: 'Project Unit Type', category: 'Set Up' },
  PaymentPlans: { path: '/dashboard-cms/setup/payment-plans', title: 'Payment Plan Creation', category: 'Set Up' },
  DailyWork: { path: '/dashboard-cms/reports/team/daily-work', title: 'Daily Work', category: 'Enquiry' },
  DailyEnquiry: { path: '/dashboard-cms/reports/team/daily-enquiry', title: 'Daily Enquiry', category: 'Enquiry' },
  Search: { path: '/dashboard-cms/enquiry/search', title: 'Search', category: 'Enquiry' },
  Roles: { path: '/dashboard-cms/rbac/roles', title: 'Role Creation', category: 'Admin' },
  MenuRoles: { path: '/dashboard-cms/rbac/menu-role', title: 'Set Menu Role Wise', category: 'Admin' },
  Automation: { path: '/dashboard-cms/automation/automation-center', title: 'Automation Center', category: 'Automation' },
  WhatsAppAnalytics: { path: '/dashboard-cms/automation/whatsapp-ai-analytics', title: 'WhatsApp & AI Analytics', category: 'Automation' },
  Accounts: { path: '/dashboard-cms/account', title: 'Customer Details', category: 'Account' },
  Salary: { path: '/dashboard-cms/account/salary-calculation', title: 'Salary Calculation', category: 'Account' },
} as const;

const CORE_PATHS = { BookingKyc: '/mobile/booking-kyc', Inventories: '/mobile/inventories', Dashboard: '/', Form: '/dashboard-cms/enquiry/form', Leads: '/dashboard-cms/enquiry/followup', Chat: '/mobile/chat', Reports: '/mobile/reports', Attendance: '/dashboard-cms/attendance', Transfer: '/dashboard-cms/enquiry/transfer' } as const;

export function pathForTab(tab: AppTab): string {
  return tab in CRM_ROUTES ? CRM_ROUTES[tab as keyof typeof CRM_ROUTES].path : CORE_PATHS[tab as keyof typeof CORE_PATHS];
}

export function tabForPath(path: string): AppTab | null {
  const clean = path.split(/[?#]/)[0].replace(/^\/mobile-new(?=\/|$)/, '').replace(/^\/--(?=\/|$)/, '').replace(/\/$/, '') || '/';
  for (const [tab, route] of Object.entries(CRM_ROUTES)) if (route.path === clean) return tab as AppTab;
  for (const [tab, route] of Object.entries(CORE_PATHS)) if (route === clean) return tab as AppTab;
  return null;
}

export function webPathForTab(tab: AppTab, currentPath: string): string {
  const prefix = /^\/mobile-new(?:\/|$)/.test(currentPath) ? '/mobile-new' : '';
  return `${prefix}${pathForTab(tab)}`;
}
