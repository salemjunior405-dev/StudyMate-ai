import "server-only";

/**
 * Architecture de paiement — AUCUN fournisseur n'est branché.
 * Pour activer les paiements :
 *  1. implémenter PaymentProvider pour un prestataire carte (ex. Stripe) et un prestataire Mobile Money
 *     (ex. CinetPay, Flutterwave, PayDunya, selon le pays) ;
 *  2. créer une route webhook qui vérifie la signature du prestataire, puis, avec le client service_role,
 *     écrit dans public.subscriptions et met à jour profiles.plan / plan_expires_at ;
 *  3. ne jamais activer Premium sur la seule foi d'un retour navigateur : uniquement via webhook signé.
 */
export type PaymentMethod = "card" | "mobile_money";

export interface CheckoutRequest {
  userId: string;
  method: PaymentMethod;
  priceId: string;
  phoneNumber?: string; // Mobile Money
}

export interface PaymentProvider {
  method: PaymentMethod;
  createCheckout(req: CheckoutRequest): Promise<{ redirectUrl: string; providerRef: string }>;
  verifyWebhook(rawBody: string, headers: Headers): Promise<{ providerRef: string; userId: string; status: "active" | "failed" | "canceled"; periodEnd?: Date }>;
}

export const providers: Partial<Record<PaymentMethod, PaymentProvider>> = {};
