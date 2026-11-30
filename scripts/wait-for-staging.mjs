import { setTimeout as delay } from "node:timers/promises";

const revision = process.env.SAAIS_STAGING_EXPECTED_SHA;
const origin = URL.parse(process.env.SAAIS_STAGING_URL ?? "");
if (
  !/^[a-f0-9]{40}$/.test(revision ?? "") ||
  !origin ||
  origin.protocol !== "https:" ||
  origin.href !== `${origin.origin}/`
) {
  throw new Error(
    "Set the approved staging HTTPS origin and expected commit SHA.",
  );
}

let lastResult = "No response";
for (let attempt = 0; attempt < 60; attempt++) {
  try {
    const response = await fetch(origin, {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const html = await response.text();
      const servedRevision =
        /<meta name="saais-revision" content="([a-f0-9]{40})">/.exec(html)?.[1];
      if (servedRevision === revision) {
        console.log("Staging is serving the expected commit.");
        process.exit(0);
      }
      lastResult = `HTTP ${response.status}, revision ${servedRevision ?? "missing"}`;
    } else {
      lastResult = `HTTP ${response.status}`;
      await response.body?.cancel();
    }
  } catch (error) {
    lastResult =
      error instanceof Error
        ? `${error.name}${error.cause?.code ? ` (${error.cause.code})` : ""}`
        : "Request failed";
  }
  if (attempt < 59) await delay(10_000);
}
throw new Error(
  `Staging did not serve the expected commit within the deployment wait. Last result: ${lastResult}.`,
);
