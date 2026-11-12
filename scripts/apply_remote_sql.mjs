const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!projectUrl || !secretKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const projectRef = new URL(projectUrl).hostname.split(".")[0];

async function testSqlApi() {
  const endpoints = [
    `${projectUrl}/pg/v1/query`,
    `${projectUrl}/rest/v1/rpc/`,
    `https://api.supabase.com/v1/projects/${projectRef}/database/query`
  ];

  for (const ep of endpoints) {
    try {
      const res = await fetch(ep, {
        method: "POST",
        headers: {
          "apikey": secretKey,
          "Authorization": `Bearer ${secretKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ query: "SELECT 1;" })
      });
      console.log(`Endpoint ${ep} returned status:`, res.status);
      const text = await res.text();
      console.log("Response:", text.slice(0, 100));
    } catch (e) {
      console.log(`Endpoint ${ep} failed:`, e.message);
    }
  }
}

testSqlApi();
