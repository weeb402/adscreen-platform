const projectUrl = "https://uddfiozewkjhkdoarutp.supabase.co";
const secretKey = "sb_secret_otX3PiZD_4j4fzaqEmFjGA_WZ0faKmf";

async function testSqlApi() {
  const endpoints = [
    `${projectUrl}/pg/v1/query`,
    `${projectUrl}/rest/v1/rpc/`,
    `https://api.supabase.com/v1/projects/uddfiozewkjhkdoarutp/database/query`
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
