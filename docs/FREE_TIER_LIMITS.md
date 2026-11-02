# Free-Tier Constraints & Operational Cost Awareness - AdScreen Platform

## 1. Provider Free-Tier Limits Matrix

| Service | Free-Tier Quota / Boundary | Risk Level | Architectural Mitigation |
|---|---|---|---|
| **Supabase Database** | 500 MB database size | Low for metadata | Daily rollup aggregates (`playback_daily_rollups`), raw `playback_logs` auto-purged after retention period (default 30 days). |
| **Supabase Storage** | 1 GB total storage, 50 MB max file size, 2 GB egress / month | **High** for digital signage | 50 MB upload cap enforced client & server; aggressive on-device LRU caching (devices only download new/updated assets); future R2 CDN abstraction. |
| **Supabase Functions** | 500,000 invocations / month | **Medium** | Heartbeat interval defaulted to 300 seconds (5 min); batch events into single POST request (up to 100 events); ETag 304 on manifest check. |
| **Supabase Realtime** | 200 concurrent connections, 2M messages / month | Low | Realtime used primarily for active dashboard admin sessions; devices communicate via Edge Functions / FCM. |
| **Supabase Inactivity** | Projects pause after 7 days of inactivity | Low | Background heartbeats from paired screens ensure continuous database activity. |
| **Firebase Cloud Messaging** | Unlimited data messages | Very Low | Primary remote wakeup channel; devices fall back to periodic polling if push fails. |
| **Vercel Hosting** | Hobby plan (non-commercial only) | High if commercialized | Web app is standard Next.js; ready for self-hosting or Pro deployment as commercial scale begins. |
| **GitHub Actions** | 2,000 CI minutes / month | Low | Optimized caching for pnpm store, Gradle caches, and selective path triggers. |

---

## 2. Resource Consumption Calculator

### Heartbeat Invocations:
$$\text{Monthly Invocations} = \text{Devices} \times \left(\frac{86,400 \text{ s}}{T_{\text{heartbeat}}}\right) \times 30$$

- At default $T_{\text{heartbeat}} = 300\text{ s}$ (5 minutes):
  - 1 device: $1 \times 288 \times 30 = 8,640$ requests/month (1.7% of free quota)
  - 10 devices: $86,400$ requests/month (17.3% of free quota)
  - 50 devices: $432,000$ requests/month (86.4% of free quota)
  - $> 58$ devices: Requires upgrade to Supabase Pro tier or longer heartbeat intervals.

### Storage Egress:
- Media items are downloaded **once** per device and cached permanently until modified (ETag + SHA-256 validation).
- A 100 MB campaign pushed to 10 devices = 1.0 GB egress (within 2 GB free limit).
- Once media is cached locally, ongoing playback consumes **0 KB** storage egress.

---

## 3. Commercial Upgrade Thresholds
- **Supabase Pro ($25/month):** Required when scaling beyond 50 active devices, or when total media catalog exceeds 1 GB.
- **Custom CDN (Cloudflare R2):** Recommended once video catalogs exceed 10 GB or frequent video updates occur, eliminating egress charges.
