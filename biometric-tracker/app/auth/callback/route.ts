import { NextRequest } from "next/server";
import { handleSupabaseAuthCallback } from "@/lib/authCallback";

export async function GET(request: NextRequest) {
  return handleSupabaseAuthCallback(request);
}
