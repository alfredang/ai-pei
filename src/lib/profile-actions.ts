"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/session";

// The profile page exists at two addresses (staff and learners); actions
// return to whichever one posted the form.
function backPath(formData: FormData): "/admin/profile" | "/lms/profile" {
  return formData.get("back") === "/admin/profile" ? "/admin/profile" : "/lms/profile";
}

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);

export async function saveMyProfile(formData: FormData) {
  const back = backPath(formData);
  const me = await getCurrentUser();
  if (!me) redirect("/studentlogin");

  const name = text(formData, "name", 255);
  const secondaryEmail = text(formData, "secondaryEmail", 255).toLowerCase();
  const photoUrl = text(formData, "photoUrl", 1000);
  const linkedinUrl = text(formData, "linkedinUrl", 500);
  if (name.length < 2) redirect(`${back}?err=name`);
  if (secondaryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(secondaryEmail)) redirect(`${back}?err=email`);
  if ((photoUrl && !/^https:\/\//.test(photoUrl)) || (linkedinUrl && !/^https:\/\//.test(linkedinUrl))) redirect(`${back}?err=link`);

  await db
    .update(users)
    .set({
      name,
      phone: text(formData, "phone", 50) || null,
      jobTitle: text(formData, "jobTitle", 120) || null,
      secondaryEmail: secondaryEmail || null,
      photoUrl: photoUrl || null,
      linkedinUrl: linkedinUrl || null,
      bio: text(formData, "bio", 2000) || null,
    })
    .where(eq(users.id, me.id));
  revalidatePath("/lms", "layout");
  revalidatePath("/admin", "layout");
  redirect(`${back}?saved=profile`);
}

export async function saveMyPassword(formData: FormData) {
  const back = backPath(formData);
  const me = await getCurrentUser();
  if (!me) redirect("/studentlogin");
  const pw = String(formData.get("password") ?? "");
  if (pw.length < 8 || pw.length > 200) redirect(`${back}?err=short`);
  if (pw !== String(formData.get("confirm") ?? "")) redirect(`${back}?err=match`);
  await db.update(users).set({ passwordHash: await bcrypt.hash(pw, 12) }).where(eq(users.id, me.id));
  redirect(`${back}?saved=password`);
}
