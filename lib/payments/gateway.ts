import { randomBytes } from "node:crypto";

/**
 * The one seam between Aimers and a payment provider.
 * Today every payment goes through `mockGateway`, which approves everything (test mode).
 * At launch a `razorpayGateway` implements the same interface (orders API + HMAC signature check),
 * plus a webhook route; checkout, activation and receipts stay unchanged.
 */
export type GatewayOrder = { orderId: string; amount: number };
export type GatewayResult = { orderId: string; gatewayPaymentId: string; signature: string };

export type PaymentGateway = {
  name: "mock" | "razorpay";
  createOrder(args: { amount: number; receipt: string }): Promise<GatewayOrder>;
  verifyPayment(result: GatewayResult): Promise<boolean>;
  /** Test mode only: stands in for the provider's checkout popup. */
  simulatePayment?(order: GatewayOrder): Promise<GatewayResult>;
};

const id = (prefix: string) => `${prefix}_${randomBytes(9).toString("base64url")}`;

export const mockGateway: PaymentGateway = {
  name: "mock",
  async createOrder({ amount }) {
    return { orderId: id("mock_order"), amount };
  },
  async verifyPayment() {
    return true; // Payment success is hard-coded until Razorpay keys are added.
  },
  async simulatePayment(order) {
    return { orderId: order.orderId, gatewayPaymentId: id("mock_pay"), signature: "mock" };
  },
};

export function getGateway(): PaymentGateway {
  return mockGateway;
}

export function isTestMode(): boolean {
  return getGateway().name === "mock";
}
