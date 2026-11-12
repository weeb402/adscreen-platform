async function scrape(tag) {
  const res = await fetch(`https://mixkit.co/free-stock-video/${tag}/`, {
    headers: { "User-Agent": "Mozilla/5.0" }
  });
  const html = await res.text();
  const matches = html.match(/https:\/\/assets\.mixkit\.co\/videos\/[^"'\s>]+\.mp4/g) || [];
  console.log(`${tag}:`, [...new Set(matches)].slice(0, 4));
}

async function main() {
  await scrape("billboard");
  await scrape("shopping");
  await scrape("retail");
}

main().catch(console.error);
