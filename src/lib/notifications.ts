import { supabase } from "@/integrations/supabase/client";

export type NotifKind =
  | "reminder_confirm"
  | "reminder_pay"
  | "friend_request"
  | "join_request"
  | "request_approved"
  | "phone_verify_request";

export type NotifInput = {
  user_id: string;
  field_id?: string | null;
  kind: NotifKind;
  title: string;
  body?: string | null;
  link?: string | null;
};

export async function pushNotifications(rows: NotifInput[]) {
  if (rows.length === 0) return { error: null };
  return await supabase.from("notifications").insert(rows as never);
}
