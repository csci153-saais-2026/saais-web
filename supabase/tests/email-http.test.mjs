import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createMailHandler as createHandler,
  readMailEnvironment,
} from "../functions/_shared/mail.ts";

function createMailHandler(config, fetcher, maintenance) {
  return createHandler(
    config,
    (url, options) => {
      if (String(url).endsWith("/saais_claim_held_email"))
        return Response.json([]);
      return fetcher(url, options);
    },
    maintenance,
  );
}

const id = "00000001-0000-4000-8000-000000000000";
const session = "00000001-0000-4000-8000-000000000001";
const env = { url: "https://supabase.example.test", serviceKey: "service-key" };
const token = "a".repeat(64);
const settings = {
  SUPABASE_URL: env.url,
  SUPABASE_SERVICE_ROLE_KEY: env.serviceKey,
  SAAIS_MAIL_WORKER_SECRET: "worker-secret",
  SAAIS_GMAIL_CLIENT_ID: "gmail-client-id",
  SAAIS_GMAIL_CLIENT_SECRET: "gmail-client-secret",
  SAAIS_GMAIL_REFRESH_TOKEN: "gmail-refresh-token",
  SAAIS_MAIL_FROM: "SAAIS Advising <fixture@gmail.com>",
  SAAIS_SITE_URL: "https://site.example.test",
};

function send(handler, secret = "worker-secret") {
  return handler(
    new Request(env.url, {
      method: "POST",
      headers: { "x-saais-mail-secret": secret },
    }),
  );
}

function decodeMime(rawBase64Url) {
  const mime = Buffer.from(rawBase64Url, "base64url").toString("utf8");
  const [headerBlock, bodyBase64] = mime.split("\r\n\r\n");
  const body = Buffer.from(bodyBase64, "base64").toString("utf8");
  return { headerBlock, body };
}

for (const email of [
  "person@example.test",
  "person@vsu.edu.ph.example.test",
  "person@sub.vsu.edu.ph",
]) {
  for (const kind of ["invitation", "notification"]) {
    test(`production blocks ${kind} to ${email}`, async () => {
      const config = readMailEnvironment(
        (key) =>
          ({
            ...settings,
            SAAIS_MAIL_ENVIRONMENT: "production",
          })[key],
      );
      const outcomes = [];
      const handler = createMailHandler(config, async (url, options) => {
        if (url.endsWith("/saais_claim_email")) {
          return Response.json([{ id, lease: session, kind, email }]);
        }
        if (url.endsWith("/saais_finish_email")) {
          outcomes.push(JSON.parse(options.body).p_outcome);
          return new Response(null, { status: 204 });
        }
        throw new Error(`Unexpected network request: ${url}`);
      });
      assert.equal((await send(handler)).status, 200);
      assert.deepEqual(outcomes, ["failed"]);
    });
  }
}

test("ordinary mail finishes before held mail is claimed", async () => {
  const config = readMailEnvironment(
    (key) =>
      ({
        ...settings,
        SAAIS_MAIL_ENVIRONMENT: "production",
      })[key],
  );
  const events = [];
  const handler = createHandler(config, async (url, options) => {
    const address = String(url);
    if (address.endsWith("/saais_claim_email"))
      return Response.json([
        {
          id,
          lease: session,
          kind: "notification",
          email: "mail@vsu.edu.ph",
          subject: "Notification",
          message: "Hello",
          token: null,
        },
      ]);
    if (address === "https://oauth2.googleapis.com/token")
      return Response.json({ access_token: "access" });
    if (address.endsWith("/saais_start_email")) {
      events.push("reserved");
      return Response.json(true);
    }
    if (address.endsWith("/messages/send"))
      return Response.json({ id: "sent" });
    if (address.endsWith("/saais_finish_email")) {
      events.push("finished");
      return new Response(null, { status: 204 });
    }
    if (address.endsWith("/saais_claim_held_email")) {
      events.push("held claim");
      return Response.json([]);
    }
    throw new Error(`Unexpected request: ${address}`);
  });
  assert.equal((await send(handler)).status, 200);
  assert.deepEqual(events, ["reserved", "finished", "held claim"]);
});

for (const [name, response, expected] of [
  ["found", Response.json({ messages: [{ id: "sent-id" }] }), "sent"],
  ["absent", Response.json({ resultSizeEstimate: 0 }), "retry"],
  ["search failure", new Response(null, { status: 403 }), "held"],
]) {
  test(`held notification reconciliation handles ${name}`, async () => {
    const config = readMailEnvironment(
      (key) =>
        ({
          ...settings,
          SAAIS_MAIL_ENVIRONMENT: "production",
        })[key],
    );
    const finished = [];
    const handler = createHandler(config, async (url, options) => {
      const address = String(url);
      if (address.endsWith("/saais_claim_email")) return Response.json([]);
      if (address.endsWith("/saais_claim_held_email")) {
        return Response.json([
          {
            id,
            lease: session,
            kind: "notification",
            message_id: "test@example.test",
          },
        ]);
      }
      if (address === "https://oauth2.googleapis.com/token")
        return Response.json({ access_token: "access" });
      if (
        address.startsWith(
          "https://gmail.googleapis.com/gmail/v1/users/me/messages?",
        )
      ) {
        assert.equal(
          new URL(address).searchParams.get("q"),
          "in:sent rfc822msgid:<test@example.test>",
        );
        return response;
      }
      if (address.endsWith("/saais_finish_email")) {
        finished.push(JSON.parse(options.body).p_outcome);
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected request: ${address}`);
    });
    await send(handler);
    assert.deepEqual(finished, [expected]);
  });
}

test("mail delivery refreshes OAuth once per run and retries transient Gmail API errors", async () => {
  const mail = {
    id,
    lease: session,
    kind: "invitation",
    email: "mail-fixture@vsu.edu.ph",
    subject: "Invitation",
    message: null,
    token,
  };
  const config = readMailEnvironment(
    (name) =>
      ({ ...settings, SAAIS_MAIL_ALLOWED_RECIPIENTS: mail.email })[name],
  );
  let tokenRefreshes = 0;
  let sendAttempts = 0;
  const outcomes = [];
  const reserved = [];
  const sentHeaders = [];
  const handler = createMailHandler(config, async (url, options) => {
    if (url.endsWith("/saais_claim_email")) {
      assert.deepEqual(JSON.parse(options.body).p_allowed_recipients, [
        mail.email,
      ]);
      return Response.json([mail]);
    }
    if (url.endsWith("/saais_start_email")) {
      reserved.push(JSON.parse(options.body).p_message_id);
      return Response.json(true);
    }
    if (url.endsWith("/saais_finish_email")) {
      outcomes.push(JSON.parse(options.body).p_outcome);
      return new Response(null, { status: 204 });
    }
    if (url === "https://oauth2.googleapis.com/token") {
      tokenRefreshes++;
      const params = new URLSearchParams(options.body);
      assert.equal(params.get("client_id"), "gmail-client-id");
      assert.equal(params.get("client_secret"), "gmail-client-secret");
      assert.equal(params.get("refresh_token"), "gmail-refresh-token");
      assert.equal(params.get("grant_type"), "refresh_token");
      return Response.json({ access_token: "access-token-1" });
    }
    assert.equal(
      url,
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    );
    assert.equal(options.headers.Authorization, "Bearer access-token-1");
    sendAttempts++;
    const { headerBlock, body } = decodeMime(JSON.parse(options.body).raw);
    sentHeaders.push(headerBlock.match(/^Message-ID: <(.+)>$/m)?.[1]);
    assert.match(headerBlock, /^From: "SAAIS Advising" <fixture@gmail\.com>/m);
    assert.match(headerBlock, /^To: mail-fixture@vsu\.edu\.ph$/m);
    assert.ok(body.includes("/invite#token="));
    return new Response(null, { status: sendAttempts === 1 ? 429 : 200 });
  });

  assert.equal((await send(handler, "wrong")).status, 401);
  assert.equal((await send(handler)).status, 200);
  assert.equal((await send(handler)).status, 200);
  assert.equal(tokenRefreshes, 2);
  assert.deepEqual(outcomes, ["retry", "sent"]);
  const messageId = `saais.invitation.${id}@site.example.test`;
  assert.deepEqual(reserved, [messageId, messageId]);
  assert.deepEqual(sentHeaders, reserved);
});

test("token refresh failures defer claimed mail and permanent 400 rejections mark failed", async () => {
  const mail = {
    id,
    lease: session,
    kind: "notification",
    email: "mail-fixture@vsu.edu.ph",
    subject: "Advising update — review required",
    message: "Sign in to SAAIS to read your new notification.",
    token: null,
  };
  const outcomes = [];
  let started = 0;
  let failToken = true;
  const handler = createMailHandler(
    readMailEnvironment(
      (name) =>
        ({
          ...settings,
          SAAIS_MAIL_FROM: undefined,
          SAAIS_MAIL_ALLOWED_RECIPIENTS: mail.email,
        })[name],
    ),
    async (url, options) => {
      if (url.endsWith("/saais_claim_email")) return Response.json([mail]);
      if (url.endsWith("/saais_start_email")) {
        started++;
        return Response.json(true);
      }
      if (url.endsWith("/saais_finish_email")) {
        outcomes.push(JSON.parse(options.body).p_outcome);
        return new Response(null, { status: 204 });
      }
      if (url === "https://oauth2.googleapis.com/token") {
        if (failToken) return new Response(null, { status: 400 });
        return Response.json({ access_token: "access-token-2" });
      }
      const { headerBlock, body } = decodeMime(JSON.parse(options.body).raw);
      assert.doesNotMatch(headerBlock, /^From:/m);
      assert.match(headerBlock, /^Subject: =\?UTF-8\?B\?/m);
      assert.equal(body, mail.message);
      return new Response(null, { status: 400 });
    },
  );

  const deferred = await send(handler);
  assert.equal(deferred.status, 503);
  assert.equal((await deferred.json()).deferred, 1);
  assert.equal(started, 0);
  failToken = false;
  assert.equal((await send(handler)).status, 200);
  assert.equal(started, 1);
  assert.deepEqual(outcomes, ["deferred", "failed"]);
});

for (const failure of ["transport", "provider", "finish", "reservation"]) {
  test(`mail delivery preserves the dispatch marker after a ${failure} failure`, async () => {
    const mail = {
      id,
      lease: session,
      kind: "notification",
      email: "mail-fixture@vsu.edu.ph",
      subject: "Notification",
      message: "Test notification",
      token: null,
    };
    let marker = false;
    let sends = 0;
    const outcomes = [];
    const handler = createMailHandler(
      readMailEnvironment(
        (name) =>
          ({
            ...settings,
            SAAIS_MAIL_ALLOWED_RECIPIENTS: mail.email,
          })[name],
      ),
      async (url, options) => {
        if (url.endsWith("/saais_claim_email"))
          return Response.json(marker ? [] : [mail]);
        if (url === "https://oauth2.googleapis.com/token")
          return Response.json({ access_token: "token" });
        if (url.endsWith("/saais_start_email")) {
          marker = true;
          if (failure === "reservation")
            throw new Error("Lost reservation response");
          return Response.json(true);
        }
        if (url.endsWith("/saais_finish_email")) {
          outcomes.push(JSON.parse(options.body).p_outcome);
          if (failure === "finish") return new Response(null, { status: 503 });
          return new Response(null, { status: 204 });
        }
        sends++;
        if (failure === "transport") throw new Error("Lost Gmail response");
        return new Response(null, {
          status: failure === "provider" ? 503 : 200,
        });
      },
    );
    const first = await send(handler);
    assert.equal(first.status, 503);
    const firstResult = await first.json();
    assert.equal(
      firstResult.held,
      ["transport", "provider"].includes(failure) ? 1 : 0,
    );
    assert.equal(firstResult.retry, 0);
    assert.equal((await send(handler)).status, 200);
    assert.equal(sends, failure === "reservation" ? 0 : 1);
    assert.deepEqual(
      outcomes,
      failure === "reservation" ? [] : [failure === "finish" ? "sent" : "held"],
    );
  });
}

test("empty queues do not request an OAuth access token", async () => {
  const config = readMailEnvironment(
    (name) =>
      ({ ...settings, SAAIS_MAIL_ALLOWED_RECIPIENTS: "allowed@vsu.edu.ph" })[
        name
      ],
  );
  const handler = createMailHandler(config, async (url) => {
    if (url.endsWith("/saais_claim_email")) return Response.json([]);
    throw new Error(`Unexpected upstream call: ${url}`);
  });
  assert.equal((await send(handler)).status, 200);
});

test("Gmail MIME normalizes folded headers and encodes UTF-8 subjects and display names", async () => {
  const mail = {
    id,
    lease: session,
    kind: "notification",
    email: "mail-fixture@vsu.edu.ph",
    subject: "Advising update\r\n– review required",
    message: "Sign in to SAAIS to read your new notification.",
    token: null,
  };
  const config = readMailEnvironment(
    (name) =>
      ({
        ...settings,
        SAAIS_MAIL_FROM: "José Reyes <fixture@gmail.com>",
        SAAIS_MAIL_ALLOWED_RECIPIENTS: mail.email,
      })[name],
  );
  let headers = "";
  const outcomes = [];
  const handler = createMailHandler(config, async (url, options) => {
    if (url.endsWith("/saais_claim_email")) return Response.json([mail]);
    if (url.endsWith("/saais_start_email")) return Response.json(true);
    if (url.endsWith("/saais_finish_email")) {
      outcomes.push(JSON.parse(options.body).p_outcome);
      return new Response(null, { status: 204 });
    }
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "test-access-token" });
    }
    headers = decodeMime(JSON.parse(options.body).raw).headerBlock;
    return Response.json({ id: "fixture-gmail-message" });
  });

  assert.equal((await send(handler)).status, 200);
  assert.deepEqual(outcomes, ["sent"]);
  const encode = (text) =>
    `=?UTF-8?B?${Buffer.from(text).toString("base64")}?=`;
  assert.deepEqual(headers.split("\r\n").slice(0, 3), [
    `From: ${encode("José Reyes")} <fixture@gmail.com>`,
    `To: ${mail.email}`,
    `Subject: ${encode("Advising update – review required")}`,
  ]);

  let invalidSenderCalls = 0;
  const invalidSenderHandler = createMailHandler(
    { ...config, sender: "José\r\nReyes <fixture@gmail.com>" },
    async () => {
      invalidSenderCalls++;
      return Response.json([]);
    },
  );
  assert.equal((await send(invalidSenderHandler)).status, 503);
  assert.equal(invalidSenderCalls, 0);
});

test("invitation links keep the site's base path", async () => {
  const mail = {
    id,
    lease: session,
    kind: "invitation",
    email: "mail-fixture@vsu.edu.ph",
    subject: "Invitation",
    message: null,
    token,
  };
  for (const [site, expected] of [
    ["https://host.example.test", "https://host.example.test/invite"],
    [
      "https://host.example.test/saais",
      "https://host.example.test/saais/invite",
    ],
    [
      "https://host.example.test/saais/",
      "https://host.example.test/saais/invite",
    ],
  ]) {
    let text = "";
    const handler = createMailHandler(
      readMailEnvironment(
        (name) =>
          ({
            ...settings,
            SAAIS_SITE_URL: site,
            SAAIS_MAIL_ALLOWED_RECIPIENTS: mail.email,
          })[name],
      ),
      async (url, options) => {
        if (url.endsWith("/saais_claim_email")) return Response.json([mail]);
        if (url.endsWith("/saais_start_email")) return Response.json(true);
        if (url.endsWith("/saais_finish_email"))
          return new Response(null, { status: 204 });
        if (url === "https://oauth2.googleapis.com/token") {
          return Response.json({ access_token: "access-token" });
        }
        text = decodeMime(JSON.parse(options.body).raw).body;
        return new Response(null, { status: 200 });
      },
    );
    assert.equal((await send(handler)).status, 200);
    assert.ok(text.includes(`${expected}#token=${token}`), text);
  }
});

test("missing or empty recipient configuration blocks claims and provider calls", async () => {
  for (const environment of [undefined, "staging", "test", "production"]) {
    for (const recipients of [undefined, "", " , "]) {
      if (environment === "production" && recipients === undefined) continue;
      const config = readMailEnvironment(
        (name) =>
          ({
            ...settings,
            SAAIS_MAIL_ENVIRONMENT: environment,
            SAAIS_MAIL_ALLOWED_RECIPIENTS: recipients,
          })[name],
      );
      let calls = 0;
      const handler = createMailHandler(config, async () => {
        calls++;
        throw new Error("Unconfigured delivery must make no upstream request");
      });
      assert.equal((await send(handler)).status, 503);
      assert.equal(calls, 0);
    }
  }
});

test("an unapproved queued invitation is held, then sent after the allowlist is corrected", async () => {
  const mail = {
    id,
    lease: session,
    kind: "invitation",
    email: "mail-fixture@vsu.edu.ph",
    subject: "Invitation",
    message: null,
    token,
  };
  let state = "queued";
  let providerCalls = 0;
  const worker = (recipients) =>
    createMailHandler(
      readMailEnvironment(
        (name) =>
          ({
            ...settings,
            SAAIS_MAIL_ALLOWED_RECIPIENTS: recipients,
          })[name],
      ),
      async (url, options) => {
        if (url === "https://oauth2.googleapis.com/token") {
          return Response.json({ access_token: "access-token" });
        }
        const body = JSON.parse(options.body);
        if (url.endsWith("/saais_claim_email")) {
          if (
            state !== "queued" ||
            !body.p_allowed_recipients.includes(mail.email)
          ) {
            return Response.json([]);
          }
          state = "leased";
          return Response.json([mail]);
        }
        if (url.endsWith("/saais_start_email")) return Response.json(true);
        if (url.endsWith("/saais_finish_email")) {
          assert.equal(state, "leased");
          assert.equal(body.p_outcome, "sent");
          assert.equal(body.p_lease, session);
          state = "sent";
          return new Response(null, { status: 204 });
        }
        assert.equal(
          url,
          "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        );
        providerCalls++;
        return new Response(null, { status: 200 });
      },
    );

  assert.equal((await send(worker("another@vsu.edu.ph"))).status, 200);
  assert.equal(state, "queued");
  assert.equal(providerCalls, 0);

  const result = await send(worker(" MAIL-FIXTURE@vsu.edu.ph "));
  assert.equal(result.status, 200);
  assert.equal((await result.json()).sent, 1);
  assert.equal(state, "sent");
  assert.equal(providerCalls, 1);
});

test("explicit production mode preserves unrestricted claims when no list is supplied", async () => {
  const config = readMailEnvironment(
    (name) =>
      ({
        ...settings,
        SAAIS_MAIL_ENVIRONMENT: "production",
      })[name],
  );
  const handler = createMailHandler(config, async (url, options) => {
    assert.match(url, /\/saais_claim_email$/);
    assert.deepEqual(JSON.parse(options.body), { p_allowed_recipients: null });
    return Response.json([]);
  });
  assert.equal((await send(handler)).status, 200);
});

test("a claimed disallowed recipient is marked failed without sending email", async () => {
  const config = readMailEnvironment(
    (name) =>
      ({ ...settings, SAAIS_MAIL_ALLOWED_RECIPIENTS: "allowed@vsu.edu.ph" })[
        name
      ],
  );
  const finished = [];
  const handler = createMailHandler(config, async (url, options) => {
    if (url.endsWith("/saais_claim_email")) {
      return Response.json([
        {
          id,
          lease: session,
          kind: "notification",
          email: "blocked@example.test",
        },
      ]);
    }
    assert.ok(url.endsWith("/saais_finish_email"));
    finished.push(JSON.parse(options.body));
    return new Response(null, { status: 204 });
  });
  assert.equal((await send(handler)).status, 200);
  assert.deepEqual(finished, [
    { p_id: id, p_kind: "notification", p_lease: session, p_outcome: "failed" },
  ]);
});

test("mail delivery runs optional photo cleanup hook without failing mail responses", async () => {
  const config = readMailEnvironment(
    (name) =>
      ({ ...settings, SAAIS_MAIL_ALLOWED_RECIPIENTS: "allowed@vsu.edu.ph" })[
        name
      ],
  );
  let sweeps = 0;
  const handler = createMailHandler(config, async () => Response.json([]), {
    reconcilePhotos: async () => {
      sweeps++;
      throw new Error("transient storage outage");
    },
  });
  assert.equal((await send(handler)).status, 200);
  assert.equal(sweeps, 1);
});
