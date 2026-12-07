import { createClient } from "@supabase/supabase-js";

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Supabase URL or Service Role Key is missing in .env");
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false },
  });
}

export const PAYMENT_PROOFS_BUCKET = "payment-proofs";