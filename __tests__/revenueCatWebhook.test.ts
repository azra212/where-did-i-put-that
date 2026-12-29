import { randomUUID } from "node:crypto";

function loadWebhook(secret: string | undefined) {
  const secretParam = { value: () => secret };
  const defineSecret = jest.fn(() => secretParam);
  const collection = jest.fn(() => ({
    doc: () => ({ get: async () => ({ exists: true }) }),
  }));
  const onRequest = jest.fn((_options: unknown, handler: unknown) => handler);
  let webhook!: typeof import("../functions/src/index").revenueCatWebhook;

  jest.isolateModules(() => {
    jest.doMock("firebase-admin", () => ({
      initializeApp: jest.fn(),
      firestore: () => ({ collection }),
    }), { virtual: true });
    jest.doMock("firebase-functions/params", () => ({ defineSecret }), { virtual: true });
    jest.doMock("firebase-functions/v2", () => ({
      https: { onRequest, onCall: jest.fn() },
    }), { virtual: true });
    webhook = jest.requireActual<typeof import("../functions/src/index")>(
      "../functions/src/index",
    ).revenueCatWebhook;
  });

  async function request(authorization: string | undefined) {
    const status = jest.fn();
    const send = jest.fn();
    const response = { status, send };
    status.mockReturnValue(response);
    const req = { headers: { authorization }, body: { event: { id: "fixture-event" } } };
    await webhook(
      req as Parameters<typeof webhook>[0],
      response as unknown as Parameters<typeof webhook>[1],
    );
    return { status, send };
  }

  return { request, defineSecret, secretParam, onRequest, collection };
}

describe("RevenueCat HTTP webhook authorization", () => {
  test.each([undefined, "", "   "])("fails closed when the configured secret is %p", async (secret) => {
    const webhook = loadWebhook(secret);
    const result = await webhook.request(`Bearer ${randomUUID()}`);

    expect(webhook.defineSecret).toHaveBeenCalledWith("REVENUECAT_WEBHOOK_AUTH");
    expect(webhook.onRequest).toHaveBeenCalledWith(
      { secrets: [webhook.secretParam] },
      expect.any(Function),
    );
    expect(result.status).toHaveBeenCalledWith(503);
    expect(webhook.collection).not.toHaveBeenCalled();
  });

  test("rejects a missing or wrong header before reading Firestore", async () => {
    const webhook = loadWebhook(randomUUID());
    for (const authorization of [undefined, `Bearer ${randomUUID()}`]) {
      const response = await webhook.request(authorization);
      expect(response.status).toHaveBeenCalledWith(401);
    }
    expect(webhook.collection).not.toHaveBeenCalled();
  });

  test("processes an authenticated event through the existing handler", async () => {
    const secret = randomUUID();
    const webhook = loadWebhook(secret);
    const response = await webhook.request(`Bearer ${secret}`);
    expect(webhook.collection).toHaveBeenCalledWith("processed_webhook_events");
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.send).toHaveBeenCalledWith("Event already processed");
  });
});
