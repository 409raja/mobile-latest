export type ChatNotification = {
  id: string;
  type?: 'personal' | 'group';
  name?: string;
  display_name?: string;
  updated_at?: string;
  unread_count?: number;
  members?: Array<{ user_id: string; name?: string; role?: string; muted?: boolean }>;
  my_role?: 'admin' | 'member';
  muted?: boolean;
  announcement_only?: boolean;
  archived_at?: string;
  last_message?: {
    body?: string;
    created_at?: string;
    sender_name?: string;
  } | null;
};

export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name?: string;
  body: string;
  mine?: boolean;
  created_at: string;
};
