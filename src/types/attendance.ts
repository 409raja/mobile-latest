export type AttendanceState = 'not_punched' | 'in_done' | 'completed';

export type AttendanceStatus = {
  status: AttendanceState;
  date?: string;
  punch_in?: string;
  punch_out?: string;
};

export type AttendanceSummary = {
  year: number;
  month: number;
  total_days: number;
  present_days: number;
  completed_days: number;
  working_days: number;
  absent_days: number;
};

export type AttendanceMutation = {
  status: 'success' | 'error';
  message?: string;
};
