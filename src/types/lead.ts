export type LeadSearchItem = {
  id: string;
  name?: string;
  phone?: string;
  phone2?: string;
  phone3?: string;
  dob?: string;
  anniversary?: string;
  email?: string;
  alternate_email?: string;
  project?: string;
  status?: string;
  source?: string;
  city?: string;
  assigned_to?: string;
  assigned_to_name?: string;
  booking_value?: number | null;
  response?: string;
  sub_response?: string;
  next_followup?: string;
  remarks?: string;
  followup_count?: number;
  enquiry_type?: string;
  communicated_through?: string;
  expected_closing?: string;
  bound_type?: string;
  property_type?: string;
  requirement_type?: string;
  budget?: string;
  min_budget?: string;
  unit_type?: string;
  min_saleable_area?: string;
  max_saleable_area?: string;
  meeting_sv_datetime?: string;
  meeting_place?: string;
  duration?: string;
  dump_reason?: string;
  enquiry_from?: string;
  booking_date?: string;
  unit_no?: string;
  area?: string;
  area_unit?: string;
  cost?: string;
  created_at?: string;
  created_by_name?: string | null;
  received_at?: string | null;
  updated_at?: string;
};

export type LeadMetric = 'new' | 'newPending' | 'pending' | 'today' | 'future' | 'dump' | 'success' | 'getNewNumber';

export type GetNewNumberResponse = {
  status: 'success' | 'empty';
  message?: string;
  lead?: LeadSearchItem;
};

export type LeadSearchResponse = {
  rows: LeadSearchItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
