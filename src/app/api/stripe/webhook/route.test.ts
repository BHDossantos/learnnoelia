import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  from: vi.fn(),
  upsert: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
}));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({ webhooks: { constructEvent: mocks.constructEvent } }),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ from: mocks.from }),
}));

const bronze = {
  id: "sub_synthetic",
  customer: "cus_synthetic",
  metadata: { user_id: "synthetic-user", tier: "bronze" },
};
function deliver(type: string, object: unknown) {
  mocks.constructEvent.mockReturnValueOnce({ type, data: { object } });
  return POST(new Request("http://localhost/api/stripe/webhook", {
    method: "POST",
    headers: { "stripe-signature": "synthetic" },
    body: "{}",
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "synthetic");
  mocks.from.mockReturnValue({ upsert: mocks.upsert, update: mocks.update });
  mocks.upsert.mockResolvedValue({ error: null });
  mocks.update.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe("Stripe subscription entitlement webhook", () => {
  it.each(["paid", "unpaid", "no_payment_required"])(
    "does not grant access from Checkout completion (%s)",
    async (payment_status) => {
      const response = await deliver("checkout.session.completed", {
        mode: "subscription", client_reference_id: bronze.metadata.user_id,
        customer: bronze.customer, subscription: bronze.id, payment_status,
      });
      expect(response.status).toBe(200);
      expect(mocks.from).not.toHaveBeenCalled();
    },
  );

  it.each([["active", "active"], ["trialing", "trialing"], ["incomplete", "inactive"]])(
    "records the correct Bronze tier and status from a subscription (%s)",
    async (status, expected) => {
      expect((await deliver("customer.subscription.created", { ...bronze, status })).status).toBe(200);
      expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
        user_id: bronze.metadata.user_id, tier: "bronze", status: expected,
        stripe_subscription_id: bronze.id,
      }));
    },
  );

  it("keeps a cancellation intact on late Checkout completion", async () => {
    await deliver("customer.subscription.deleted", bronze);
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ status: "canceled" }));
    expect(mocks.eq).toHaveBeenCalledWith("stripe_subscription_id", bronze.id);
    await deliver("checkout.session.completed", {
      mode: "subscription", client_reference_id: bronze.metadata.user_id,
      subscription: bronze.id, payment_status: "paid",
    });
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("retries subscription writes after a database failure", async () => {
    mocks.upsert.mockResolvedValueOnce({ error: { code: "synthetic_failure" } });
    expect((await deliver("customer.subscription.updated", { ...bronze, status: "active" })).status).toBe(500);
  });
});
