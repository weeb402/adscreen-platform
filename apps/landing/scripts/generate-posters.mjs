import fs from 'node:fs';
import path from 'node:path';

const dir = 'd:/Add APK/apps/landing/public/video';
fs.mkdirSync(dir, { recursive: true });

// Hero poster (Standee in modern arcade with fictional ad)
const heroSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="100%" height="100%">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#141414"/>
      <stop offset="100%" stop-color="#0a0a0a"/>
    </linearGradient>
    <linearGradient id="screenGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#D60002"/>
      <stop offset="100%" stop-color="#800001"/>
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="20" result="blur"/>
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>
  </defs>
  <rect width="1920" height="1080" fill="url(#bgGrad)"/>
  
  <!-- Perspective Floor Grid -->
  <path d="M 0,850 L 1920,850 M 0,920 L 1920,920 M 0,1000 L 1920,1000" stroke="#2a2a2a" stroke-width="1.5"/>
  <path d="M 960,750 L 200,1080 M 960,750 L 600,1080 M 960,750 L 1320,1080 M 960,750 L 1720,1080" stroke="#222222" stroke-width="1.5"/>

  <!-- Subtle ambient mall pillar reflections -->
  <rect x="150" y="80" width="100" height="770" fill="#181818"/>
  <rect x="1670" y="80" width="100" height="770" fill="#181818"/>

  <!-- Standee Outer Frame & Bezel -->
  <g transform="translate(760, 140)">
    <!-- Shadow under base -->
    <ellipse cx="200" cy="840" rx="280" ry="24" fill="#000000" opacity="0.8" filter="url(#glow)"/>
    
    <!-- Base Plate -->
    <rect x="40" y="810" width="320" height="26" rx="13" fill="#2b2b2b" stroke="#404040" stroke-width="2"/>
    <rect x="170" y="780" width="60" height="30" fill="#1f1f1f"/>

    <!-- Standee Body (Portrait 9:16) -->
    <rect x="0" y="0" width="400" height="780" rx="24" fill="#050505" stroke="#333333" stroke-width="4"/>
    
    <!-- Screen Glass & Display -->
    <rect x="16" y="16" width="368" height="748" rx="12" fill="url(#screenGrad)"/>

    <!-- On-Screen Graphic Content (Fictional Ad) -->
    <text x="200" y="110" font-family="sans-serif" font-weight="900" font-size="24" fill="#FFFFFF" text-anchor="middle" letter-spacing="3">SAMPLE PROMO</text>
    <rect x="50" y="135" width="300" height="2" fill="#FFFFFF" opacity="0.3"/>

    <!-- Graphic Badge -->
    <circle cx="200" cy="300" r="100" fill="#FFFFFF"/>
    <text x="200" y="285" font-family="sans-serif" font-weight="900" font-size="38" fill="#D60002" text-anchor="middle">BUY 1</text>
    <text x="200" y="330" font-family="sans-serif" font-weight="900" font-size="38" fill="#D60002" text-anchor="middle">GET 1</text>

    <!-- Ad Subtext -->
    <text x="200" y="480" font-family="sans-serif" font-weight="700" font-size="22" fill="#FFFFFF" text-anchor="middle">OFFLINE-FIRST PLAYER</text>
    <text x="200" y="515" font-family="sans-serif" font-weight="400" font-size="16" fill="#FFFFFF" opacity="0.8" text-anchor="middle">1080p / 4K Auto-Scaled</text>

    <!-- Bottom Status Bar on Screen -->
    <rect x="30" y="670" width="340" height="42" rx="21" fill="#000000" opacity="0.5"/>
    <circle cx="55" cy="691" r="6" fill="#00FF66"/>
    <text x="75" y="696" font-family="sans-serif" font-weight="600" font-size="13" fill="#FFFFFF">Device Synced • Kiosk Active</text>
  </g>

  <!-- Ambient Silhouettes (blurred shoppers) -->
  <path d="M 350,600 Q 370,450 350,420 Q 330,450 350,600 Z" fill="#1c1c1c" opacity="0.5"/>
  <circle cx="350" cy="400" r="22" fill="#1c1c1c" opacity="0.5"/>

  <path d="M 1520,580 Q 1540,430 1520,400 Q 1500,430 1520,580 Z" fill="#1c1c1c" opacity="0.5"/>
  <circle cx="1520" cy="380" r="22" fill="#1c1c1c" opacity="0.5"/>
</svg>`;

// V1 Standee Poster
const v1Svg = heroSvg;

// V2 Tablet Kiosk & Secure Exit PIN Poster
const v2Svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="100%" height="100%">
  <rect width="1920" height="1080" fill="#141414"/>
  
  <!-- Counter surface -->
  <rect x="0" y="820" width="1920" height="260" fill="#1c1c1c"/>
  <line x1="0" y1="820" x2="1920" y2="820" stroke="#333333" stroke-width="3"/>

  <!-- Counter Stand -->
  <rect x="920" y="720" width="80" height="120" rx="8" fill="#2e2e2e"/>
  <ellipse cx="960" cy="840" rx="160" ry="20" fill="#0a0a0a"/>

  <!-- Landscape Tablet -->
  <rect x="510" y="200" width="900" height="540" rx="32" fill="#000000" stroke="#383838" stroke-width="6"/>
  <rect x="534" y="224" width="852" height="492" rx="18" fill="#D60002"/>

  <!-- Screen Content: LockTask Overlay & Secure PIN dialog -->
  <rect x="534" y="224" width="852" height="492" rx="18" fill="#000000" opacity="0.75"/>
  
  <!-- PIN Dialog Box -->
  <g transform="translate(785, 270)">
    <rect x="0" y="0" width="350" height="400" rx="16" fill="#FFFFFF"/>
    <text x="175" y="50" font-family="sans-serif" font-weight="900" font-size="20" fill="#D60002" text-anchor="middle">SECURITY PIN</text>
    <text x="175" y="80" font-family="sans-serif" font-weight="500" font-size="14" fill="#666666" text-anchor="middle">Enter master PIN to exit kiosk</text>
    
    <!-- PIN Dots -->
    <circle cx="115" cy="120" r="8" fill="#D60002"/>
    <circle cx="155" cy="120" r="8" fill="#D60002"/>
    <circle cx="195" cy="120" r="8" fill="#D60002"/>
    <circle cx="235" cy="120" r="8" stroke="#CCCCCC" stroke-width="2" fill="none"/>

    <!-- Keypad Grid -->
    <g font-family="sans-serif" font-weight="700" font-size="18" fill="#111111" text-anchor="middle">
      <rect x="70" y="160" width="50" height="45" rx="8" fill="#f3f4f6"/><text x="95" y="188">1</text>
      <rect x="150" y="160" width="50" height="45" rx="8" fill="#f3f4f6"/><text x="175" y="188">2</text>
      <rect x="230" y="160" width="50" height="45" rx="8" fill="#f3f4f6"/><text x="255" y="188">3</text>

      <rect x="70" y="215" width="50" height="45" rx="8" fill="#f3f4f6"/><text x="95" y="243">4</text>
      <rect x="150" y="215" width="50" height="45" rx="8" fill="#f3f4f6"/><text x="175" y="243">5</text>
      <rect x="230" y="215" width="50" height="45" rx="8" fill="#f3f4f6"/><text x="255" y="243">6</text>

      <rect x="70" y="270" width="50" height="45" rx="8" fill="#f3f4f6"/><text x="95" y="298">7</text>
      <rect x="150" y="270" width="50" height="45" rx="8" fill="#f3f4f6"/><text x="175" y="298">8</text>
      <rect x="230" y="270" width="50" height="45" rx="8" fill="#f3f4f6"/><text x="255" y="298">9</text>

      <rect x="150" y="325" width="50" height="45" rx="8" fill="#f3f4f6"/><text x="175" y="353">0</text>
    </g>
  </g>
</svg>`;

// V3 Cloud Dashboard to Screen Sync
const v3Svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="100%" height="100%">
  <rect width="1920" height="1080" fill="#0d0d0d"/>

  <!-- Main Central Browser / Dashboard Window -->
  <g transform="translate(260, 140)">
    <!-- Window Bar -->
    <rect x="0" y="0" width="1400" height="800" rx="16" fill="#181818" stroke="#333333" stroke-width="2"/>
    <rect x="0" y="0" width="1400" height="50" rx="16" fill="#222222"/>
    <circle cx="30" cy="25" r="6" fill="#FF5F56"/>
    <circle cx="50" cy="25" r="6" fill="#FFBD2E"/>
    <circle cx="70" cy="25" r="6" fill="#27C93F"/>
    <text x="700" y="32" font-family="sans-serif" font-size="14" fill="#888888" text-anchor="middle">AdScreen Dashboard — Display Fleet Management</text>

    <!-- Sidebar -->
    <rect x="0" y="50" width="260" height="750" fill="#141414"/>
    <text x="30" y="100" font-family="sans-serif" font-weight="900" font-size="18" fill="#D60002">ADSCREEN</text>
    <rect x="20" y="130" width="220" height="40" rx="8" fill="#D60002"/>
    <text x="45" y="155" font-family="sans-serif" font-weight="700" font-size="14" fill="#FFFFFF">🖥 Displays &amp; Screens</text>
    <text x="45" y="205" font-family="sans-serif" font-weight="500" font-size="14" fill="#888888">📁 Media Library</text>
    <text x="45" y="255" font-family="sans-serif" font-weight="500" font-size="14" fill="#888888">📑 Playlists &amp; Rules</text>
    <text x="45" y="305" font-family="sans-serif" font-weight="500" font-size="14" fill="#888888">📊 Proof of Play</text>

    <!-- Main Content Area -->
    <g transform="translate(290, 80)">
      <text x="0" y="40" font-family="sans-serif" font-weight="900" font-size="28" fill="#FFFFFF">Active Display Fleet</text>
      <text x="0" y="65" font-family="sans-serif" font-size="14" fill="#888888">All devices synced via real-time WebSocket &amp; ETag 304 caching</text>

      <!-- Screen Cards -->
      <g transform="translate(0, 100)">
        <!-- Card 1 -->
        <rect x="0" y="0" width="320" height="220" rx="12" fill="#222222" stroke="#D60002" stroke-width="2"/>
        <circle cx="30" cy="30" r="6" fill="#00FF66"/>
        <text x="45" y="34" font-family="sans-serif" font-weight="700" font-size="16" fill="#FFFFFF">Entrance Standee #1</text>
        <text x="30" y="60" font-family="sans-serif" font-size="12" fill="#888888">Status: Online • LockTask OK</text>
        <rect x="20" y="80" width="280" height="100" rx="6" fill="#333333"/>
        <rect x="30" y="90" width="120" height="80" rx="4" fill="#D60002"/>
        <text x="160" y="120" font-family="sans-serif" font-weight="700" font-size="13" fill="#FFFFFF">Summer Promo</text>
        <text x="160" y="140" font-family="sans-serif" font-size="11" fill="#888888">Playing (Loop 10s)</text>
      </g>

      <g transform="translate(350, 100)">
        <!-- Card 2 -->
        <rect x="0" y="0" width="320" height="220" rx="12" fill="#222222" stroke="#333333" stroke-width="1"/>
        <circle cx="30" cy="30" r="6" fill="#00FF66"/>
        <text x="45" y="34" font-family="sans-serif" font-weight="700" font-size="16" fill="#FFFFFF">Counter Tablet POS</text>
        <text x="30" y="60" font-family="sans-serif" font-size="12" fill="#888888">Status: Online • Synced</text>
        <rect x="20" y="80" width="280" height="100" rx="6" fill="#333333"/>
        <rect x="30" y="90" width="120" height="80" rx="4" fill="#2563eb"/>
        <text x="160" y="120" font-family="sans-serif" font-weight="700" font-size="13" fill="#FFFFFF">Loyalty QR Card</text>
        <text x="160" y="140" font-family="sans-serif" font-size="11" fill="#888888">Web Embed</text>
      </g>

      <g transform="translate(700, 100)">
        <!-- Card 3 -->
        <rect x="0" y="0" width="320" height="220" rx="12" fill="#222222" stroke="#333333" stroke-width="1"/>
        <circle cx="30" cy="30" r="6" fill="#00FF66"/>
        <text x="45" y="34" font-family="sans-serif" font-weight="700" font-size="16" fill="#FFFFFF">Lobby Video Wall</text>
        <text x="30" y="60" font-family="sans-serif" font-size="12" fill="#888888">Status: Online • Synced</text>
        <rect x="20" y="80" width="280" height="100" rx="6" fill="#333333"/>
        <rect x="30" y="90" width="120" height="80" rx="4" fill="#10b981"/>
        <text x="160" y="120" font-family="sans-serif" font-weight="700" font-size="13" fill="#FFFFFF">Welcome Reel</text>
        <text x="160" y="140" font-family="sans-serif" font-size="11" fill="#888888">MP4 4K Cached</text>
      </g>
    </g>
  </g>
</svg>`;

fs.writeFileSync(path.join(dir, 'hero_poster.svg'), heroSvg);
fs.writeFileSync(path.join(dir, 'v1_standee_poster.svg'), v1Svg);
fs.writeFileSync(path.join(dir, 'v2_tablet_poster.svg'), v2Svg);
fs.writeFileSync(path.join(dir, 'v3_dashboard_poster.svg'), v3Svg);

console.log('Posters generated in', dir);
