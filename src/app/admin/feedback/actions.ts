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
