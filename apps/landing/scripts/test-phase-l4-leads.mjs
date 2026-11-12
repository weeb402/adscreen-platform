async function runLeadTests() {
  console.log("Starting Phase L4 Lead Endpoint & Validation Tests...\n");
  // Lead capture now lives in the web app so it works with the landing site's
  // static export. Override with LEADS_API_URL for staging/production.
  const baseUrl = process.env.LEADS_API_URL || "http://localhost:3000/api/leads";

  // 1. Valid submission
  console.log("Test 1: Valid submission...");
  const validRes = await fetch(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Jane Doe",
      email: "jane@retailchain.com",
      phone: "+1 555-0199",
      business_type: "Retail",
      message: "Need 25 screens for supermarket rollout.",
      consent: true,
    }),
  });
  const validJson = await validRes.json();
  console.log(`Status: ${validRes.status}, Response:`, validJson);
  if (validRes.status !== 200 || !validJson.success) throw new Error("Test 1 Failed");
  console.log("Result: PASS\n");

  // 2. Missing consent
  console.log("Test 2: Missing consent checkbox...");
  const noConsentRes = await fetch(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "John Smith",
      email: "john@cafe.com",
      business_type: "Café or restaurant",
      consent: false,
    }),
  });
  const noConsentJson = await noConsentRes.json();
  console.log(`Status: ${noConsentRes.status}, Error:`, noConsentJson.error);
  if (noConsentRes.status !== 400) throw new Error("Test 2 Failed");
  console.log("Result: PASS\n");

  // 3. Invalid email format
  console.log("Test 3: Bad email format...");
  const badEmailRes = await fetch(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Alice",
      email: "not-an-email",
      business_type: "Clinic",
      consent: true,
    }),
  });
  const badEmailJson = await badEmailRes.json();
  console.log(`Status: ${badEmailRes.status}, Error:`, badEmailJson.error);
  if (badEmailRes.status !== 400) throw new Error("Test 3 Failed");
  console.log("Result: PASS\n");

  // 4. Honeypot filled (bot simulation)
  console.log("Test 4: Honeypot filled (bot suppression)...");
  const botRes = await fetch(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Bot Spammer",
      email: "spammer@botnet.ru",
      business_type: "Other",
      consent: true,
      hp: "http://spamlink.xyz",
    }),
  });
  const botJson = await botRes.json();
  console.log(`Status: ${botRes.status}, Response:`, botJson);
  if (botRes.status !== 200 || !botJson.success) throw new Error("Test 4 Failed");
  console.log("Result: PASS (Silently discarded bot input)\n");

  // 5. Rate limiting test
  console.log("Test 5: Rate limit check (exceeding 5 requests/window)...");
  let rateLimitHit = false;
  for (let i = 0; i < 6; i++) {
    const rlRes = await fetch(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `User ${i}`,
        email: `user${i}@domain.com`,
        business_type: "Salon",
        consent: true,
      }),
    });
    if (rlRes.status === 429) {
      rateLimitHit = true;
      const rlJson = await rlRes.json();
      console.log(`Request ${i + 1} correctly throttled: HTTP 429 - ${rlJson.error}`);
      break;
    }
  }
  if (!rateLimitHit) throw new Error("Test 5 Failed: Rate limit not triggered");
  console.log("Result: PASS\n");

  console.log("==========================================");
  console.log("Phase L4 Lead Endpoint Tests: ALL PASSED!");
  console.log("==========================================");
}

runLeadTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
