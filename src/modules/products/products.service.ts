import { prisma } from "../../config/database.js";

export type MenuLang = "FR" | "EN";

export const FAILURE_ALERT_THRESHOLD = 3;

export async function getActiveMenuProducts() {
  return prisma.products.findMany({
    where: { is_active: true },
    orderBy: { display_order: "asc" },
    select: {
      id: true,
      code: true,
      name_fr: true,
      name_en: true,
      service_address: true,
      display_order: true,
    },
  });
}

export function buildDynamicMenuText(
  products: Array<{ name_fr: string; name_en: string }>,
  lang: MenuLang
): string {
  const header = lang === "FR" ? "Menu:" : "Menu:";
  if (products.length === 0) {
    return lang === "FR"
      ? `${header}\nAucun service disponible.`
      : `${header}\nNo service available.`;
  }

  const lines = products.map((p, idx) => {
    const label = lang === "FR" ? p.name_fr : p.name_en;
    return `${idx + 1}. ${label}`;
  });

  return `${header}\n${lines.join("\n")}`;
}

export async function setProductActiveStatus(params: {
  code: string;
  isActive: boolean;
  operatorUsername?: string;
}) {
  const code = params.code.trim().toUpperCase();
  const operatorUsername = params.operatorUsername?.trim() || "admin.demo";

  return prisma.$transaction(async (tx) => {
    const product = await tx.products.findUnique({
      where: { code },
    });
    if (!product) {
      throw new Error("PRODUCT_NOT_FOUND");
    }

    const operator = await tx.operators.findUnique({
      where: { username: operatorUsername },
    });
    if (!operator) {
      throw new Error("OPERATOR_NOT_FOUND");
    }

    const previousActive = product.is_active;

    const updated = await tx.products.update({
      where: { id: product.id },
      data: { is_active: params.isActive },
    });

    if (previousActive !== params.isActive) {
      await tx.product_change_logs.create({
        data: {
          product_id: product.id,
          operator_id: operator.id,
          field_name: "is_active",
          old_value: { is_active: previousActive },
          new_value: { is_active: params.isActive },
        },
      });

      console.info(
        `[AUDIT] Produit=${product.code} champ=is_active ancien=${previousActive} nouveau=${params.isActive} operateur=${operator.username} date=${new Date().toISOString()}`
      );
    }

    return {
      product: updated,
      operator: operator.username,
      changed: previousActive !== params.isActive,
    };
  });
}

export async function recordProductSuccess(code: string): Promise<void> {
  const normalized = code.trim().toUpperCase();
  const product = await prisma.products.findUnique({
    where: { code: normalized },
    select: { id: true },
  });
  if (!product) return;

  const now = new Date();
  await prisma.product_health.upsert({
    where: { product_id: product.id },
    update: {
      consecutive_failures: 0,
      last_success_at: now,
    },
    create: {
      product_id: product.id,
      consecutive_failures: 0,
      last_success_at: now,
    },
  });
}

export async function recordProductFailure(
  code: string,
  errorMessage: string
): Promise<number> {
  const normalized = code.trim().toUpperCase();
  const product = await prisma.products.findUnique({
    where: { code: normalized },
    select: { id: true, code: true, service_address: true },
  });
  if (!product) return 0;

  const now = new Date();
  const current = await prisma.product_health.findUnique({
    where: { product_id: product.id },
    select: { consecutive_failures: true },
  });

  const nextFailures = (current?.consecutive_failures ?? 0) + 1;

  await prisma.product_health.upsert({
    where: { product_id: product.id },
    update: {
      consecutive_failures: nextFailures,
      last_error_at: now,
      last_error_message: errorMessage,
    },
    create: {
      product_id: product.id,
      consecutive_failures: nextFailures,
      last_error_at: now,
      last_error_message: errorMessage,
    },
  });

  if (nextFailures === FAILURE_ALERT_THRESHOLD) {
    console.error(
      `[ALERTE PRODUIT] code=${product.code} adresse=${product.service_address} echecs_consecutifs=${nextFailures} erreur="${errorMessage}" date=${now.toISOString()}`
    );
  }

  return nextFailures;
}

export async function getProductsHealthReport() {
  const products = await prisma.products.findMany({
    orderBy: { display_order: "asc" },
    include: {
      health: true,
    },
  });

  return {
    status: "OK",
    checkedAt: new Date().toISOString(),
    products: products.map((p) => {
      const failures = p.health?.consecutive_failures ?? 0;
      const healthStatus = !p.is_active
        ? "DISABLED"
        : failures >= FAILURE_ALERT_THRESHOLD
          ? "DEGRADED"
          : "UP";

      return {
        code: p.code,
        nameFr: p.name_fr,
        nameEn: p.name_en,
        serviceAddress: p.service_address,
        isActive: p.is_active,
        displayOrder: p.display_order,
        healthStatus,
        consecutiveFailures: failures,
        lastSuccessAt: p.health?.last_success_at ?? null,
        lastErrorAt: p.health?.last_error_at ?? null,
        lastErrorMessage: p.health?.last_error_message ?? null,
      };
    }),
  };
}
