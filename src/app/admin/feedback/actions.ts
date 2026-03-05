"use server";

import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function deleteFeedback(id: number) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) throw new Error("Unauthorized");

  await prisma.feedback.delete({ where: { id } });
  revalidatePath("/admin/feedback");
}

export async function updateFeedbackStatus(id: number, status: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) throw new Error("Unauthorized");

  await prisma.feedback.update({ where: { id }, data: { status } });
  revalidatePath("/admin/feedback");
}

export async function updateFeedbackNote(id: number, adminNote: string | null) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) throw new Error("Unauthorized");

  await prisma.feedback.update({ where: { id }, data: { adminNote: adminNote || null } });
  revalidatePath("/admin/feedback");
}
