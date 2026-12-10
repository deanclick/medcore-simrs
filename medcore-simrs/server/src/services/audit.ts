import { Request } from "express";
import { prisma } from "../lib/prisma";

interface AuditParams {
  req: Request;
  action: string;
  resource: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
}

/** Writes one row to audit_logs. Never throws — auditing must not break the request. */
export async function writeAudit({ req, action, resource, resourceId, metadata }: AuditParams) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        role: req.user?.role,
        action,
        resource,
        resourceId,
        ipAddress: req.ip,
        metadata: (metadata as any) ?? undefined,
      },
    });
  } catch (err) {
    console.error("[audit] failed to write audit log", err);
  }
}
