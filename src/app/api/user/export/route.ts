import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/utils/require-role";

export const runtime = "nodejs";

const USER_EXPORT_ROLES = ["super_admin", "recruitment", "marketing"];

function escapeCSV(value: string | null | undefined): string {
  if (value == null) return "";
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: NextRequest) {
  const denied = await requireRole(request, USER_EXPORT_ROLES);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(request.url);
    const email = searchParams.get("email");
    const type = searchParams.get("type");
    const isVerify = searchParams.get("is_verify");
    const isActive = searchParams.get("is_active");

    const where: Record<string, unknown> = {
      is_active: isActive !== null ? isActive === "true" : true,
    };

    if (email && email.trim() !== "") {
      where.email = { contains: email.trim(), mode: "insensitive" };
    }

    if (type) {
      where.type = type;
    }

    if (isVerify !== null) {
      where.is_verify = isVerify === "true";
    }

    const users = await prisma.user_access.findMany({
      where,
      orderBy: { date_created: "desc" },
    });

    const headers = ["Email", "Type", "Verified", "Active", "Date Created"];

    const rows = users.map((user) => {
      const date = new Date(user.date_created).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });

      return [
        user.email,
        user.type,
        user.is_verify ? "Yes" : "No",
        user.is_active ? "Yes" : "No",
        date,
      ]
        .map(escapeCSV)
        .join(",");
    });

    const csv = [headers.join(","), ...rows].join("\n");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="users-${Date.now()}.csv"`,
      },
    });
  } catch (error) {
    console.error("Export error:", error);
    return NextResponse.json({ error: "Failed to export users" }, { status: 500 });
  }
}
