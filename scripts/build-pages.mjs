// Builds the marketing pages: home (index.html), one guide per search intent,
// sitemap.xml and robots.txt. Run: node scripts/build-pages.mjs
// GitHub Pages has no build step, so the generated files are committed.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { GAME_GUIDES, GAME_TABLE } from './game-pages.mjs';
import { RELATED } from './related.mjs';
import { jsVersions, importMapTag, stampScripts } from './js-versions.mjs';
import { POSTS, AUTHOR } from './blog-posts.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://spindraw.online';
const TODAY = new Date().toISOString().slice(0, 10);
// Fingerprinted script URLs, so a browser can never mix a new page with old cached code.
const VERSIONS = jsVersions(ROOT);
const IMPORT_MAP = importMapTag(VERSIONS);
const jsUrl = name => `/js/${name}?v=${VERSIONS[`js/${name}`]}`;

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ld = obj => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`;

const ICONS = {
  broadcast: '<path d="M4.9 19.1a10 10 0 0 1 0-14.2M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M19.1 4.9a10 10 0 0 1 0 14.2"/><circle cx="12" cy="12" r="2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  paste: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/>',
  trophy: '<path d="M6 9H4a2 2 0 0 1 0-4h2M18 9h2a2 2 0 0 0 0-4h-2M6 4h12v6a6 6 0 0 1-12 0V4zM9 21h6M12 16v5"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A5.6 5.6 0 0 0 22 10c0-4.4-4.5-8-10-8z"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M10 2h4"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M12 14.5c-1.2-1.3-3-.4-3 1 0 1.6 3 3 3 3s3-1.4 3-3c0-1.4-1.8-2.3-3-1z"/>',
  school: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  party: '<path d="M4 20 9 8l7 7z"/><path d="M14 4v2M19 9h2M17 6l1.5-1.5M12 2.5l.5 1.5M20 13l1 .5"/>',
  horse: '<path d="M4 21c0-5 1-8 4-10l1-5 3 2 5-3 2 3 3 2-1 3-3-1-2 3 1 6h-3l-1-5-4 1-1 4z"/>',
  race: '<circle cx="8" cy="7" r="3"/><circle cx="16" cy="13" r="3"/><circle cx="9" cy="19" r="2"/><path d="M14 4l6 2M3 14l5 1"/>',
  sword: '<path d="M14.5 3H21v6.5L9 21l-6-6zM6 12l6 6M3 21l3-3"/>',
  squares: '<path d="M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/>',
  bingo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M11.2 10.4l1.3-1.1v5.4"/>',
  slot: '<rect x="3" y="5" width="15" height="15" rx="2"/><path d="M8 5v15M13 5v15M18 10h3V4"/><circle cx="21" cy="3" r="1"/>',
  bracket: '<path d="M3 4h5v5H3M3 15h5v5H3M8 6.5h3v11H8M11 12h4M15 9h6v6h-6z"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7M12 14v7M3 12h7M14 12h7"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-3.5 3.2-5.5 6.5-5.5s6 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>',
};
const icon = name => `<span class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg></span>`;

// Guides: one page per search intent we can realistically rank for.
const GUIDES = [
  ...GAME_GUIDES,
  {
    slug: 'office-raffle',
    nav: 'Office raffle',
    title: 'Office Raffle Wheel for Parties & Team Draws | SpinDraw',
    description: 'Run your holiday party raffle, door prizes or team giveaway on the big screen or in a video call. Free, no sign-up, with proof the draw was fair.',
    h1: 'An office raffle wheel for parties and team draws',
    lede: 'Run the year-end party raffle, lucky draw, door prizes or a team giveaway on the big screen or in a video call, and give everyone proof the winners were picked fairly.',
    body: `
<h2>How to run an office raffle</h2>
<ol>
  <li><strong>Collect the names.</strong> Paste them from a spreadsheet or an HR export, one per line, or import sign-up responses from a Google Sheet or any form export saved as CSV.</li>
  <li><strong>Add the prizes</strong> in the order you’ll draw them, for example third prize first and the grand prize last.</li>
  <li><strong>Lock the list.</strong> A code appears on screen. Anyone can screenshot it. From this point nobody can be added or removed without the check failing.</li>
  <li><strong>Ask the room for a word.</strong> Let a colleague, not the organiser, pick any word and type it in. That makes the result hard for anyone to steer.</li>
  <li><strong>Present and spin.</strong> Click <strong>Present</strong> to open a clean view for the projector, or share your screen in Zoom, Google Meet or Microsoft Teams. Press Space to spin.</li>
  <li><strong>Share the proof.</strong> When you’re done, post the verify link in the team chat or the follow-up email so anyone can re-run the draw.</li>
</ol>
<h2>Ideas for workplace draws</h2>
<ul>
  <li>Holiday party, year-end party or end-of-year function prizes, where the raffle is often called a lucky draw</li>
  <li>Door prizes at company events, conferences and town halls</li>
  <li>Rewards for a wellness challenge, a sales contest or survey responses</li>
  <li>Picking who presents, hosts the next meeting or takes the next on-call shift</li>
  <li>Choosing which charity gets the team’s donation</li>
</ul>
<h2>For the Christmas or New Year party</h2>
<p>Seasonal themes dress up the draw without changing anyone’s odds. Put every name in a Santa hat for a <a href="/horse-race-name-picker/?theme=christmas">reindeer race</a>, spin a <a href="/random-name-picker/?theme=christmas">Christmas wheel</a>, or close the year with a <a href="/horse-race-name-picker/?theme=newyear">New Year race</a>. For a long list of lucky draw winners, the <a href="/lucky-draw/">lucky draw generator</a> takes thousands of names or ticket numbers and pulls up to 50 winners.</p>
<h2>Remote and hybrid teams</h2>
<p>Everyone sees the same wheel when you share your screen, wherever they are. Turn on the <strong>claim timer</strong> so a winner who has stepped away gets a minute to reply, and press R to redraw if they don’t. People in other time zones who missed it can open the verify link later and check the result themselves.</p>
<h2>Make it look like your company</h2>
<p>In the Style tab, use your brand colours, put your logo in the middle of the wheel and add a background image. Your employee list is never uploaded: it stays in your browser.</p>
<h2>A note on the rules</h2>
<p>Free raffles for employees are usually simple. If people buy tickets, for example for a charity raffle, many countries and states require a licence or permit. In the UK, for example, the Gambling Commission explains <a href="https://www.gamblingcommission.gov.uk/public-and-players/guide/page/types-of-lottery-you-can-run-without-a-licence" rel="noopener">which raffles and lotteries you can run without a licence</a>. Check the rules where you are. This guide isn’t legal advice.</p>`,
    faq: [
      ['Do employees need to sign up?', 'No. Only the organiser opens SpinDraw. Everyone else just watches the shared screen or the projector.'],
      ['Is our employee list uploaded anywhere?', 'No. Names are stored only in the organiser’s browser. They are shared only if you choose to send a verify link or proof file.'],
      ['Can some people get extra entries?', 'Yes. Write “Name x3” to give someone three entries, for example for completing a challenge. The verify page lists every weight, so it stays transparent.'],
      ['Can we draw several prizes in a row?', 'Yes. List the prizes in the Prizes tab. Winners are removed after each draw, so nobody wins twice unless you turn that off.'],
    ],
  },
  {
    slug: 'secret-santa-name-picker',
    cta: [['/random-name-picker/?theme=christmas', 'Draw names on the Christmas wheel']],
    nav: 'Secret Santa & gift exchange',
    title: 'Secret Santa & Gift Exchange Name Picker | SpinDraw',
    description: 'Draw names for Secret Santa, Kris Kringle, Wichteln or Amigo Secreto. A random gift chain where nobody gets themselves. Free and fair, no sign-up.',
    h1: 'A name picker for Secret Santa and gift exchanges',
    lede: 'Draw names for Secret Santa, Kris Kringle, Wichteln, Amigo Secreto or a white elephant swap, for family, friends or the office, in a way nobody can call unfair.',
    body: `
<h2>The easiest fair method: a random gift chain</h2>
<p>Instead of the classic <a href="https://en.wikipedia.org/wiki/Secret_Santa" rel="noopener">Secret Santa</a> draw from a hat (and starting over when someone pulls their own name), let the wheel put everyone in a random order. Then each person gives a gift to the next person in the order, and the last person gives to the first.</p>
<ol>
  <li>Open the <a href="/random-name-picker/">wheel</a> and add everyone’s name, one per line.</li>
  <li>Leave the Prizes tab empty and keep <strong>Remove winners</strong> on.</li>
  <li>Spin until the wheel is empty. Press C after each name to move on.</li>
  <li>Download the <strong>Results CSV</strong>. The draw order is your chain: #1 gives to #2, #2 gives to #3, and the last person gives to #1.</li>
</ol>
<p>Because it’s one big loop, nobody can end up with their own name, and there are never leftover pairs.</p>
<h3>Keeping it secret</h3>
<p>If the pairs should stay secret, the organiser runs the draw alone and then messages each person privately with the name they’re buying for. Click <strong>Finish &amp; create verify link</strong> and keep the link: if anyone questions the draw later, it shows the order came from the locked list and wasn’t arranged.</p>
<h2>White elephant and Yankee swap</h2>
<p>For a white elephant, Yankee swap or “steal” game, the only thing you need is a fair turn order. Spin through everyone on a shared screen or video call, and the draw order is the order people pick gifts.</p>
<h2>What it’s called around the world</h2>
<ul>
  <li><strong>Secret Santa:</strong> the US, the UK, Canada, Australia and beyond</li>
  <li><strong>Kris Kringle:</strong> Ireland and Australia</li>
  <li><strong>Wichteln:</strong> Germany and Austria</li>
  <li><strong>Amigo Secreto / Amigo Invisible:</strong> Brazil, Portugal, Spain and Latin America</li>
  <li><strong>Monito-Monita, Kris Kringle or “exchange gift”:</strong> the Philippines</li>
</ul>
<p>Whatever you call it, the method above works the same way.</p>
<h2>Running a Monito-Monita with themes</h2>
<p>Many Filipino offices, schools and families stretch Monito-Monita over a few weeks, with a small themed gift each round and a bigger exchange gift at the Christmas party. The gift chain works well for this: draw it once, and everyone keeps the same monito or monita until the reveal. Easy themes for the small rounds:</p>
<ul>
  <li>Something soft, something long, or something red</li>
  <li>Something sweet, or something you can share with the team</li>
  <li>Something useful at your desk</li>
  <li>Something handmade</li>
</ul>
<p>Agree on a price limit for the small gifts and a separate one for the final exchange gift, so nobody overspends. If the party also has a raffle, you can <a href="/horse-race-name-picker/?theme=christmas">let the reindeer race for the prizes</a>.</p>
<h2>What SpinDraw doesn’t do</h2>
<p>There are no exclusion rules, such as keeping partners apart, and no automatic private emails to each person. If you need those, use a dedicated Secret Santa app. For a quick, fair draw that anyone can check, the gift chain is the simplest option.</p>`,
    faq: [
      ['Can someone end up with their own name?', 'Not with the gift chain method. Everyone gives to the next person in a random order, and the last gives to the first, so nobody can get themselves.'],
      ['Can I keep the pairs secret?', 'Yes. Run the draw on your own, then message each person their match privately. The names stay in your browser and aren’t uploaded.'],
      ['Can I keep couples apart?', 'There are no exclusion rules. If a pair you’d rather avoid ends up next to each other, start a new raffle and draw again before you share any results.'],
      ['Does it work for a remote team or a family spread across countries?', 'Yes. Share your screen on a video call so everyone can watch, or run it privately and send the results.'],
    ],
  },
  {
    slug: 'classroom-name-picker',
    nav: 'Classroom name picker',
    title: 'Classroom Random Name Picker for Teachers | SpinDraw',
    description: 'A free random name picker for teachers: spin on the projector or in an online class, give every student a turn, and keep class lists on your computer.',
    h1: 'A random name picker for the classroom',
    lede: 'Pick students fairly on the projector, smartboard or in an online class. No accounts, nothing to install, and your class list stays on your computer.',
    body: `
<h2>How to use it in class</h2>
<ol>
  <li>Open the <a href="/random-name-picker/">wheel</a> and paste your class list, one name per line.</li>
  <li>Click <strong>Present</strong> for a clean view of the wheel on the projector or smartboard, or share your screen in your online class.</li>
  <li>Press Space to spin, then C to move on. With <strong>Remove winners</strong> on, each student is picked once. When everyone has had a turn, click <strong>New raffle</strong> in the Draw tab to start again.</li>
  <li>For quick picks, set the spin length to 3 seconds in the Style tab.</li>
</ol>
<p>The list is saved in your browser, so it’s still there next lesson.</p>
<h2>Ideas for teachers</h2>
<ul>
  <li>Pick who answers next, so it isn’t always the same hands in the air</li>
  <li>Set the order for presentations or reading aloud</li>
  <li>Choose team captains or the next classroom helper</li>
  <li>Draw a winner for a reward or a class prize</li>
  <li>Pick a review question or topic: add questions instead of names</li>
</ul>
<h2>Fair, and seen to be fair</h2>
<p>Students quickly suspect favourites. Lock the list before you spin and a code appears on screen; afterwards the verify link shows the result came from the list, not from you. It’s a small lesson in fairness, too.</p>
<h2>Privacy for students</h2>
<p>There are no student accounts and no sign-up. Class lists stay in your own browser and are never uploaded. On a shared classroom computer, use <strong>Clear</strong> in the Entries tab when you’re done.</p>`,
    faq: [
      ['Do students need accounts?', 'No. Only the teacher opens SpinDraw. Students just watch the projector or the shared screen.'],
      ['Are student names uploaded?', 'No. Names stay in your browser. They’re only shared if you choose to send a verify link or proof file.'],
      ['Can I save several classes?', 'SpinDraw keeps one list at a time. Keep each class list in a document and paste the one you need, which only takes a second.'],
      ['Does it work on Chromebooks, iPads and smartboards?', 'It runs in any modern browser, with nothing to install.'],
    ],
  },
  {
    slug: 'facebook-live-raffle',
    nav: 'Facebook Live raffle',
    title: 'Facebook Live Raffle & Comment Picker (Free) | SpinDraw',
    description: 'Run a Facebook Live raffle from your comments: paste them in, filter by keyword, remove duplicates and spin a free raffle wheel on stream. No Facebook login.',
    h1: 'Facebook Live raffle picker that works from your comments',
    lede: 'Copy the comments from your live or post, paste them into SpinDraw and spin. Likes, timestamps and “Reply” are stripped out, duplicates are removed, and only people who typed your keyword get a slice.',
    body: `
<h2>How to run a raffle on Facebook Live</h2>
<ol>
  <li><strong>Announce the keyword.</strong> Ask viewers to comment something like <em>#JOIN</em> or <em>mine</em> to enter.</li>
  <li><strong>Copy the comments.</strong> Expand the comments on the post (choose “All comments” rather than “Most relevant”), select them and copy.</li>
  <li><strong>Paste into SpinDraw.</strong> Choose <em>Copied comments</em>, type the keyword, and keep “One entry per person” on so spam comments don’t add extra chances.</li>
  <li><strong>Lock and spin.</strong> Locking puts a commitment code on screen. Ask chat for a word, type it as the salt, then spin.</li>
  <li><strong>Give the winner time to claim.</strong> The claim timer counts down on the overlay. If nobody answers, press R to log a no-show and redraw.</li>
  <li><strong>Post the proof.</strong> Finish the raffle and paste the verify link as a comment so anyone can re-run the draw.</li>
</ol>
<h2>Why not just use a comment picker app?</h2>
<p>Most Facebook comment pickers connect to your Page through a Facebook login and only support business Pages. SpinDraw doesn't ask for any Facebook access. You paste text you already have, so it works for Pages, profiles, groups and shared posts alike, and your entry list never leaves your browser.</p>
<h2>Giving some people extra entries</h2>
<p>To reward loyal followers, for example people who shared the post, write <em>Maria Santos x3</em> in the one-name-per-line format. Maria gets three entries: her slice is three times bigger, and so are her odds. The verify page lists every weight, so it stays transparent.</p>
<h2>Check the rules before tying entries to purchases</h2>
<p>A free giveaway is usually simple. A raffle where buying something earns entries is a <strong>sales promotion</strong> in many countries, and selling raffle “slots” can be treated as gambling. In the Philippines, sales promotions generally need a DTI permit, applied for before the promo starts, and paid raffles without a license can break gambling laws. Rules differ by country and change over time, so check with the <a href="https://www.dti.gov.ph/dti-consumer-space/dti-newly-accredited-licensed-business/dti-sales-promotion-application" rel="noopener">DTI’s sales promotion application process</a> or a lawyer before you run a purchase-linked raffle. Facebook adds its own rules: Meta’s <a href="https://www.facebook.com/policies_center/pages_groups_events" rel="noopener">Pages, Groups and Events policies</a> say a promotion run from a Page must follow the law where you run it. This guide isn’t legal advice.</p>`,
    faq: [
      ['Do I need to connect my Facebook account?', 'No. SpinDraw never asks for a Facebook login. You copy the comments yourself and paste them in.'],
      ['Can I only count comments with a hashtag?', 'Yes. In the “Copied comments” format, type one or more keywords (comma-separated) and comments without them are skipped. The page tells you how many were skipped.'],
      ['How do I show the wheel on my Facebook Live?', 'Add the overlay URL from the Stream tab as a Browser source in OBS or Streamlabs, then stream to Facebook from there. Without streaming software, open the overlay window and share that screen.'],
      ['What if the winner doesn’t reply?', 'Set a claim timer in the Prizes tab. When it runs out, press R. The no-show is logged and removed, and the wheel spins again.'],
    ],
  },
  {
    slug: 'tiktok-live-giveaway-wheel',
    nav: 'TikTok LIVE giveaway',
    title: 'TikTok LIVE Giveaway Wheel with Vertical Overlay | SpinDraw',
    description: 'A free giveaway wheel made for TikTok LIVE: vertical 9:16 overlay, comment and Google Form entries, claim timer and a proof link your viewers can check.',
    h1: 'The giveaway wheel built for TikTok LIVE',
    lede: 'A 9:16 overlay that fills a vertical stream, keeps clear of TikTok’s comment area, and shows a big winner card your viewers can read on a phone.',
    body: `
<h2>Set it up in TikTok LIVE Studio or OBS</h2>
<ol>
  <li>Open the <a href="/app.html">control panel</a>, go to the <strong>Stream</strong> tab and choose <strong>9:16 (TikTok, Reels, Shorts)</strong>.</li>
  <li>Copy the overlay URL.</li>
  <li>In <strong>TikTok LIVE Studio</strong>, add a <em>Link</em> source and paste the URL at 1080×1920. In <strong>OBS</strong>, add a <a href="https://obsproject.com/kb/browser-source" rel="noopener">Browser source</a> with the same size.</li>
  <li>Keep the control panel open in your browser. The overlay follows every spin automatically.</li>
</ol>
<p>New to going live? TikTok’s help centre explains <a href="https://support.tiktok.com/en/live-gifts-wallet/tiktok-live/tiktok-live" rel="noopener">what TikTok LIVE is and how it works</a>. If a link source shows up blank or tiny in TikTok LIVE Studio, run the overlay in OBS instead and send OBS to TikTok with the OBS Virtual Camera.</p>
<h2>Collecting TikTok entries</h2>
<p>TikTok comments scroll away fast. Two reliable options:</p>
<ul>
  <li><strong>Paste comments:</strong> for a giveaway on a video post, copy the comments from TikTok on the web and use the <em>Copied comments</em> format with your keyword.</li>
  <li><strong>Google Form:</strong> put a form link in your bio, then import the responses as CSV or straight from Google Sheets. Name and ticket columns are detected automatically.</li>
</ul>
<h2>Proof that fits TikTok</h2>
<p>TikTok comments are limited to 150 characters, so a full verify link usually won’t fit. Download the <strong>proof file</strong> instead and share it from your bio link or a story. Anyone can open it on the SpinDraw verify page.</p>`,
    faq: [
      ['Does the overlay work in TikTok LIVE Studio?', 'Yes, as a Link source at 1080×1920. If your version renders link sources badly, use OBS with the Virtual Camera instead.'],
      ['Can viewers see that the draw wasn’t scripted?', 'The commitment code shown before the spin locks the entry list and the secret seed. After the raffle, the verify page re-runs every draw and anyone can compare the code with what they saw live.'],
      ['Is there a limit on entries?', 'No fixed limit. Thousands of names spin smoothly. Very small slices hide their labels, and the ticker under the wheel shows whose slice the pointer is on.'],
    ],
  },
  {
    slug: 'obs-spin-wheel',
    nav: 'OBS spin wheel overlay',
    title: 'Spin the Wheel Overlay for OBS & Streamlabs | SpinDraw',
    description: 'Add a free spin-the-wheel overlay to OBS or Streamlabs as a browser source. Transparent background, 16:9 or 9:16, synced to a control panel. No sign-up.',
    h1: 'A spin-the-wheel overlay for OBS and Streamlabs',
    lede: 'One browser source, transparent background, no account. You run the raffle from a control panel in your normal browser and the wheel, prize, countdown and winner card appear over your stream.',
    body: `
<h2>Add the wheel to OBS in a minute</h2>
<ol>
  <li>Open the <a href="/app.html">control panel</a> and go to the <strong>Stream</strong> tab.</li>
  <li>Pick a layout (16:9 or 9:16) and a background: transparent for OBS/Streamlabs, green for chroma key, dark for screen sharing.</li>
  <li>In <a href="https://obsproject.com/" rel="noopener">OBS Studio</a>: <em>Sources → + → Browser</em>, paste the URL, set 1920×1080 (or 1080×1920). OBS’s own <a href="https://obsproject.com/kb/browser-source" rel="noopener">Browser Source guide</a> explains every setting. In Streamlabs: <em>Add Source → Browser Source</em>.</li>
  <li>The pill at the top of the control panel turns green when the overlay is connected.</li>
</ol>
<h2>What shows on stream</h2>
<ul>
  <li>The wheel, with your colors, logo in the middle and an optional image on the wheel face</li>
  <li>The prize being drawn and an entries countdown (“Entries close in 2:00”)</li>
  <li>A large winner card with confetti, sound and the claim timer</li>
  <li>The commitment code, so viewers can screenshot it before the spin</li>
</ul>
<h2>How the overlay stays in sync</h2>
<p>OBS runs browser sources in their own process, separate from your browser. SpinDraw connects the two peer to peer over WebRTC, so the overlay mirrors the control panel without a server storing your raffle. If you refresh the control panel mid-stream, the overlay reconnects by itself.</p>
<h2>Keyboard-driven</h2>
<p>Space spins, C marks the winner as claimed, R logs a no-show and redraws, O opens a preview window. You never need to look away from your stream to run it.</p>`,
    faq: [
      ['Is the overlay background transparent?', 'Yes, by default. You can also choose a green screen, a dark background or upload your own background image.'],
      ['Do ads show on the overlay?', 'No. The overlay page never shows ads.'],
      ['Does it work with Twitch, YouTube and Kick?', 'Yes. The overlay is just a browser source, so it works with any platform you stream to from OBS or Streamlabs.'],
      ['Can I play sounds through OBS?', 'Yes. The overlay plays the tick and win sounds, so they’re captured with the browser source. You can turn them off in the Stream tab.'],
    ],
  },
  {
    slug: 'youtube-live-giveaway',
    nav: 'YouTube Live giveaway',
    title: 'YouTube Live Chat Giveaway Picker & Raffle Wheel | SpinDraw',
    description: 'Pick a random winner from YouTube Live chat or comments. Paste chat lines, count one entry per viewer, give members extra entries and spin on stream.',
    h1: 'Pick a YouTube Live giveaway winner from chat',
    lede: 'Paste your live chat (“Name: message”) or a comment section, keep only people who typed the keyword, and spin a wheel your audience can watch and verify.',
    body: `
<h2>From live chat to winner</h2>
<ol>
  <li>Tell chat the entry word, for example <em>!join</em>.</li>
  <li>Copy the chat messages and paste them using the <em>Live chat lines</em> format. Timestamps are removed automatically.</li>
  <li>Type <em>!join</em> as the keyword and keep “One entry per person” on, so spamming the word doesn’t add chances.</li>
  <li>Lock, take a salt word from chat, and press Space.</li>
</ol>
<h2>Members and super chats</h2>
<p>To reward channel members or <a href="https://support.google.com/youtube/answer/7288782" rel="noopener">Super Chat</a> supporters, add them on separate lines with a multiplier, such as <em>@gamerjoe x3</em>. Their slice grows and so do their odds. The verify page lists every entry with its weight, so it stays transparent.</p>
<h2>Sharing the result</h2>
<p>YouTube live chat messages are capped at 200 characters, which is too short for most verify links. Post the link in the video description or a pinned comment instead. Regular YouTube comments allow much longer text.</p>
<h2>Follow YouTube’s contest rules</h2>
<p>If you run the giveaway as a contest, read <a href="https://support.google.com/youtube/answer/1620498" rel="noopener">YouTube’s contest policies and guidelines</a> first. Among other things, they ask you to publish official rules for the contest. A locked list and a verify link make the draw itself easy to show was fair.</p>`,
    faq: [
      ['Can it pull YouTube chat automatically?', 'Not yet. For now you paste the chat. Automatic YouTube and Twitch chat import is on the roadmap.'],
      ['Will duplicate names count twice?', 'Not with “One entry per person” on. Names are compared ignoring capital letters and extra spaces.'],
      ['Can I do several prizes in one stream?', 'Yes. List prizes in draw order in the Prizes tab. Winners are removed from the wheel after each draw unless you turn that off.'],
    ],
  },
  {
    slug: 'random-name-picker-alternatives',
    nav: 'Name picker alternatives compared',
    published: '2026-11-05',
    updated: '2026-11-22',
    title: 'Best Random Name Picker Alternatives, Compared (2026) | SpinDraw',
    description: 'Wheel of Names, Picker Wheel, Roulette Rush, Namebrawl, Uplup and more compared: price, limits, games, fair odds, and which one suits your draw.',
    h1: 'Random name picker alternatives, compared',
    lede: 'The right picker depends on the job. Use Wheel of Names for everyday spinning, Picker Wheel for many kinds of wheel, Comment Picker to draw straight from social posts, Roulette Rush or Namebrawl for huge race and battle games, and SpinDraw when every entry needs the same odds and people need to check the draw was fair.',
    body: `
<p class="small"><strong>Who wrote this:</strong> <a href="/about/">we make SpinDraw</a>, so we aren’t neutral. We read each tool’s own pages and linked them below so you can check, but we didn’t run a hands-on test of every tool. “Not mentioned” means we didn’t find it on the pages we read, not that the feature doesn’t exist.</p>
<h2>The best pick for each job</h2>
<ul>
  <li><strong>Everyday spinning, saved and shared wheels:</strong> <a href="https://wheelofnames.com/faq">Wheel of Names</a>. It’s mature, with accounts, cloud saving and an API.</li>
  <li><strong>Lots of different wheels:</strong> <a href="https://pickerwheel.com/">Picker Wheel</a>, with yes/no, team, number, letter and country wheels.</li>
  <li><strong>Drawing directly from a social post:</strong> <a href="https://commentpicker.com/">Comment Picker</a>, with dedicated tools for Instagram, Facebook, YouTube, TikTok, X and more.</li>
  <li><strong>A marble race with a very long list:</strong> <a href="https://rouletterush.app/faq">Roulette Rush</a>, with up to 500 marbles and six maps.</li>
  <li><strong>A pixel battle with a huge list:</strong> <a href="https://namebrawl.com/" rel="noopener">Namebrawl</a>, with up to 1,000 fighters, abilities and a team mode.</li>
  <li><strong>A race you can post as a video:</strong> <a href="https://wavespeed.ai/free-tools/random-name-race">WaveSpeed Random Name Race</a>, which exports an MP4.</li>
  <li><strong>A game where every entry has the same chance, and people can check it:</strong> <a href="/app.html">SpinDraw</a>. The winner comes from a draw locked before anything moves, so the wheel, slot machine, races, pixel battle and bracket all give each entry exactly its share of the odds, and a link replays every pick afterwards.</li>
</ul>
<h2>Side-by-side comparison</h2>
<div class="table-scroll"><table class="compare compare-wide">
  <thead><tr><th>Tool</th><th>Price</th><th>Names</th><th>Ways to pick</th><th>Checking the result</th><th>Streaming and video</th></tr></thead>
  <tbody>
    <tr><td><strong>SpinDraw</strong></td><td>Free, no sign-up</td><td>Thousands on the wheel and slot machine; 100 in the races and battle, 64 in the bracket</td><td>Wheel, slot machine, ball race, horse race, pixel battle, elimination bracket; up to 50 winners per game</td><td>Code shown before the draw; verify link replays every pick</td><td>Transparent overlay for OBS, 16:9 or 9:16; no video export</td></tr>
    <tr><td><strong>Wheel of Names</strong></td><td>Free with ads; takes no payments</td><td>Shows up to 1,000 on the wheel at once</td><td>Wheel, several wheels at once, weighted mode; saved multi-wheels through its new API v3</td><td>Tool that runs up to 10,000 test spins</td><td>Dedicated streaming page for OBS</td></tr>
    <tr><td><strong>Picker Wheel</strong></td><td>Free; paid Premium removes ads</td><td>Limit not mentioned</td><td>Wheel with normal, elimination and tally modes; up to five wheels; added a Truth or Dare wheel, a Mystery Wheel and AI idea suggestions in 2026</td><td>Not mentioned</td><td>Not mentioned; can embed a wheel</td></tr>
    <tr><td><strong>Comment Picker</strong></td><td>Free; Premium $9.99/month</td><td>No limit; suggests under 200 for the wheel</td><td>Name display, wheel, spinning names, countdown or instant; up to 3 winners free, 10 on Premium</td><td>Public results page, certificate, video announcement</td><td>Screen recording of the draw</td></tr>
    <tr><td><strong>Roulette Rush</strong></td><td>Free, no premium tier</td><td>Up to 500 marbles</td><td>Marble race on six maps</td><td>Its own site says equal entries don’t guarantee equal odds and results aren’t audited</td><td>Describes use on Twitch and YouTube</td></tr>
    <tr><td><strong>Namebrawl</strong></td><td>Free, no sign-up</td><td>2 to 1,000</td><td>Pixel arena battle with abilities and a team mode</td><td>Its own site says it isn’t an equal-probability draw; no proof method described</td><td>Not mentioned; download a winner image</td></tr>
    <tr><td><strong>Uplup</strong></td><td>Free, no ads; unlimited names with a free account</td><td>Unlimited with an account</td><td>Wheel with winner tracking</td><td>Picks in your browser, visible in the developer console</td><td>Not mentioned</td></tr>
    <tr><td><strong>WaveSpeed Random Name Race</strong></td><td>Free, no sign-up</td><td>2 to 100</td><td>Marble race with full finishing order</td><td>Seeded starts; no way to check described</td><td>Share your screen or export an MP4</td></tr>
  </tbody>
</table></div>
<p class="small">From each tool’s own pages, last checked on 22 November 2026. Features and prices change, so check before you rely on them.</p>
<h2>“Random” and “provable” aren’t the same thing</h2>
<p>Almost every picker on this page is random enough. The harder question comes when you’re giving away a prize: how does anyone who wasn’t holding the mouse know the host didn’t re-spin until a friend won, or quietly edit the list?</p>
<p>A strong random generator can’t answer that, and neither can a certificate or a screen recording, because both only show the attempt that got published. What helps is a commitment. The tool locks the list and a secret seed behind a code before the draw, the code is shown to everyone, and afterwards the seed is revealed so anyone can recompute the winner. That’s how SpinDraw works, and it’s why we built it.</p>
<h2>Are race and battle pickers fair?</h2>
<p>Games are more fun to watch than a wheel, but check how they pick the winner. Many let the physics or the fight decide, so the outcome depends on the course, the start positions or a fighter’s abilities. Roulette Rush’s own site says equal entries <a href="https://rouletterush.app/" rel="noopener">don’t guarantee equal winning chances</a> and its results aren’t audited, and Namebrawl says its battles <a href="https://namebrawl.com/" rel="noopener">aren’t an equal-probability draw</a>. That’s fine for fun, but not when there’s a prize on the line.</p>
<p>SpinDraw works the other way round. A fair draw picks the winner first, from the locked list, and the race or battle reveals it. So every entry has exactly its share of the chance in every game, and the verify link can prove it. We explain the difference in <a href="/blog/are-name-picker-games-fair/">our guide to fair name picker games</a>.</p>
<p>The commitment has one limit: the host still creates the seed. To make the result hard to steer, ask someone else to pick a word after the list is locked, and mix it in as the public salt.</p>
<h2>Where SpinDraw isn’t the best choice</h2>
<ul>
  <li><strong>No accounts or cloud saving.</strong> Lists stay in your browser, so they don’t follow you to another device.</li>
  <li><strong>The games stop at 100 names.</strong> Roulette Rush goes to 500 marbles and Namebrawl to 1,000 fighters. Our wheel handles longer lists, but it isn’t a race.</li>
  <li><strong>No team battles or fighter abilities.</strong> Namebrawl has both. In SpinDraw every fighter has the same chance, on purpose.</li>
  <li><strong>No direct import from a post.</strong> You copy and paste comments, and SpinDraw cleans them up. Comment Picker’s tools are built around drawing from the post itself.</li>
  <li><strong>No video export.</strong> WaveSpeed exports an MP4; with SpinDraw you’d record your screen.</li>
  <li><strong>It’s new.</strong> SpinDraw launched in October 2026, so it has a much shorter track record than Wheel of Names or Picker Wheel.</li>
</ul>`,
    faq: [
      ['What is the best alternative to Wheel of Names?', 'It depends on the job. Picker Wheel suits people who want many kinds of wheel, Comment Picker suits giveaways drawn from social posts, Roulette Rush and WaveSpeed suit marble races, and SpinDraw suits raffles where people need to check the result.'],
      ['Which random name picker can prove the draw was fair?', 'Of the tools here, SpinDraw is the only one whose pages describe a commitment that anyone can check: a code shown before the draw and a verify link that replays every pick afterwards. Comment Picker offers a public results page and a certificate, and Wheel of Names offers a statistical test of its spins.'],
      ['Is there a free marble race name picker?', 'Yes. Roulette Rush takes up to 500 marbles, WaveSpeed Random Name Race takes up to 100 names and exports video, and SpinDraw’s Ball Race takes up to 100 names with a verify link.'],
      ['Which name picker works best for live streams?', 'Wheel of Names has a dedicated streaming page, and SpinDraw has a transparent overlay for OBS in 16:9 and vertical 9:16. Roulette Rush also describes use on Twitch and YouTube.'],
      ['Are marble race and battle name pickers fair?', 'It depends on the tool. Some let the race or fight decide, so the odds aren’t equal: Roulette Rush and Namebrawl both say so on their own sites. SpinDraw draws the winner fairly first and the game reveals it, so every entry has exactly its share of the chance.'],
      ['Is SpinDraw affiliated with these tools?', 'No. SpinDraw is independent. All product names are trademarks of their owners and are used here only to compare the tools.'],
    ],
  },
  {
    slug: 'picker-wheel-alternative',
    nav: 'Picker Wheel alternative',
    updated: '2026-11-05',
    title: 'Picker Wheel Alternative for Raffles and Name Games | SpinDraw',
    description: 'Comparing Picker Wheel and SpinDraw: wheel modes, ads, saved files, name race games and verifiable draws, plus when you should stay with Picker Wheel.',
    h1: 'A Picker Wheel alternative for raffles and name games',
    lede: 'SpinDraw is a free alternative to Picker Wheel when you’re choosing a winner and people will want to check the result, or when you’d like to reveal it with a race or battle. If you need yes/no, team or number wheels, Picker Wheel is the better tool.',
    body: `
<h2>How they compare</h2>
<div class="table-scroll"><table class="compare">
  <thead><tr><th></th><th>Picker Wheel</th><th>SpinDraw</th></tr></thead>
  <tbody>
    <tr><td>Price</td><td>Free; paid Premium removes ads and adds more</td><td>Free, with no paid tier</td></tr>
    <tr><td>Sign-up</td><td>None to spin; a free account adds cloud saving</td><td>None, and no accounts at all</td></tr>
    <tr><td>Ways to pick</td><td>Wheel in normal, elimination and tally modes</td><td>Wheel, slot machine, ball race, horse race, pixel battle and elimination bracket</td></tr>
    <tr><td>Several wheels</td><td>Up to five</td><td>One</td></tr>
    <tr><td>Other kinds of wheel</td><td>Yes/no, team, number, letter, country and colour</td><td>Names and prizes only (you can type Yes and No as entries)</td></tr>
    <tr><td>Weighted entries</td><td>Yes</td><td>Yes (“Name x3”)</td></tr>
    <tr><td>Removing winners</td><td>Yes (elimination mode)</td><td>Yes</td></tr>
    <tr><td>How the result can be checked</td><td>No method mentioned</td><td>Code shown before the draw; verify link replays every pick</td></tr>
    <tr><td>Prizes and no-shows</td><td>Not mentioned</td><td>Prize list, claim timer and one-key no-show redraw</td></tr>
    <tr><td>Paste raw comments</td><td>Not mentioned</td><td>Parses copied Facebook, TikTok and YouTube comments, with a keyword filter</td></tr>
    <tr><td>Stream overlay</td><td>Not mentioned; can embed a wheel</td><td>Transparent OBS overlay, 16:9 and 9:16</td></tr>
    <tr><td>Saving your work</td><td>Browser, plus cloud files with an account (15 free, up to 120 on Premium)</td><td>Browser only</td></tr>
  </tbody>
</table></div>
<p class="small">From <a href="https://pickerwheel.com/">Picker Wheel’s own site</a> and FAQ, checked on 5 November 2026. “Not mentioned” means we didn’t find it there, not that it’s impossible. Features change, so check both sites.</p>
<h2>When to stay with Picker Wheel</h2>
<p>Picker Wheel covers far more than names. Stay with it if you need team or number wheels, several wheels on one page, or files saved to an account so they follow you between devices.</p>
<h2>When SpinDraw fits better</h2>
<p>SpinDraw does one job: picking winners people can trust. It suits a company raffle, a community giveaway or a live stream, where someone may ask whether the draw was rigged. It shows a code before the draw and gives you a link that lets anyone replay the result.</p>
<p>It’s also more fun to watch. Up to 100 names can race as balls or horses or fight as pixel fighters, with a live board showing who’s winning, while the same locked draw decides the result.</p>
<p>See how these two compare with other tools in our <a href="/random-name-picker-alternatives/">full comparison of name picker alternatives</a>.</p>`,
    faq: [
      ['Is SpinDraw free like Picker Wheel?', 'Yes. SpinDraw is free with no sign-up and has no paid tier. Picker Wheel is also free, and offers a paid Premium plan with an ad-free experience and more saved files.'],
      ['Can I move my list from Picker Wheel to SpinDraw?', 'Yes. Copy your entries and paste them into SpinDraw, one per line. Weights use the format “Name x3”.'],
      ['Does SpinDraw have a yes or no wheel?', 'Not a dedicated one. You can type Yes and No as two entries and spin, but Picker Wheel has a purpose-built yes/no wheel.'],
      ['Is SpinDraw affiliated with Picker Wheel?', 'No. SpinDraw is an independent tool. Picker Wheel is a trademark of its owner.'],
    ],
  },
  {
    slug: 'wheel-of-names-alternative',
    updated: '2026-11-05',
    published: '2026-10-20',
    nav: 'Wheel of Names alternative',
    title: 'Wheel of Names Alternative for Fair Raffles | SpinDraw',
    description: 'A Wheel of Names alternative for raffles people trust: verifiable draws, paste names or comments, several prizes, claim timers and a stream overlay. Free.',
    h1: 'A Wheel of Names alternative made for fair raffles',
    lede: 'SpinDraw is a free Wheel of Names alternative for raffles and giveaways where people need to trust the result. It adds a verify link anyone can check, plus slot machine, ball race, horse race, pixel battle and bracket games. For everyday spinning and wheels saved to an account, Wheel of Names remains the more mature tool.',
    body: `
<h2>How they compare</h2>
<div class="table-scroll"><table class="compare">
  <thead><tr><th></th><th>Wheel of Names</th><th>SpinDraw</th></tr></thead>
  <tbody>
    <tr><td>Price</td><td>Free with ads; takes no payments</td><td>Free, no sign-up</td></tr>
    <tr><td>Ways to pick</td><td>Wheel, several wheels at once, weighted mode</td><td>Wheel, slot machine, ball race, horse race, pixel battle and elimination bracket</td></tr>
    <tr><td>Names on the wheel</td><td>Shows up to 1,000 at once</td><td>Thousands on the wheel; 100 in the games</td></tr>
    <tr><td>Random source</td><td>Browser cryptographic RNG</td><td>HMAC-SHA256 of a committed 256-bit seed</td></tr>
    <tr><td>Proof viewers can check</td><td>Statistical test (“Run 10,000 spins”)</td><td>Commitment shown before the draw + verify link that replays every pick</td></tr>
    <tr><td>Streaming</td><td>Dedicated streaming page</td><td>Transparent OBS overlay, 16:9 and 9:16, synced to a control panel</td></tr>
    <tr><td>Paste raw comments</td><td>Paste a list of names</td><td>Parses copied Facebook, TikTok and YouTube comments; keyword filter; de-duplication</td></tr>
    <tr><td>Weighted entries</td><td>Yes (advanced mode)</td><td>Yes (“Name x3”)</td></tr>
    <tr><td>Google Sheets</td><td>Import after logging in; live-updates</td><td>Import a shared sheet without logging in</td></tr>
    <tr><td>Prize queue &amp; claim timer</td><td>Not mentioned in their FAQ</td><td>Yes, with one-key no-show redraw</td></tr>
    <tr><td>Accounts &amp; cloud saving</td><td>Yes</td><td>No accounts; saved in your browser</td></tr>
  </tbody>
</table></div>
<p class="small">Based on <a href="https://wheelofnames.com/faq">Wheel of Names’ public FAQ</a>, checked on 5 November 2026. Features change, so check both sites.</p>
<h2>When to stay with Wheel of Names</h2>
<p>For classroom spinning, saving many wheels to an account, or sharing wheels with others, Wheel of Names is excellent and more mature.</p>
<h2>When SpinDraw fits better</h2>
<p>When you’re giving something away and people need to trust the result: a company raffle, a family draw, a community giveaway or a live stream. People often suspect draws are rigged. SpinDraw shows a commitment code before the spin, mixes in a word someone else picks, and lets anyone replay the draw afterwards. It also handles the messy parts of real raffles: pasting raw comments, filtering by keyword, several prizes in a row and winners who never reply.</p>
<p>See how these two compare with other tools in our <a href="/random-name-picker-alternatives/">full comparison of name picker alternatives</a>.</p>`,
    faq: [
      ['Is SpinDraw affiliated with Wheel of Names?', 'No. SpinDraw is an independent tool. Wheel of Names is a trademark of its owner.'],
      ['Can I import my list from Wheel of Names?', 'Yes. Copy the names from your wheel and paste them into SpinDraw, one per line.'],
      ['Does SpinDraw have accounts?', 'No. Everything is saved in your browser, so there’s nothing to sign up for.'],
    ],
  },
];

function head({ title, description, path, extra = '', noindex = false, image = null, imageAlt = '', type = 'website', published = null, modified = null }) {
  const url = SITE + path;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script>try{var t=localStorage.getItem('spindraw:theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}</script>
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-Z58QLX9W8M"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-Z58QLX9W8M');
  </script>
  <!-- Contentsquare: marketing pages only. Never on the app, verify page or overlay, which show entrants' names. -->
  <script src="https://t.contentsquare.net/uxa/b5b1532b2b7c1.js" defer></script>${noindex ? '' : `
  <!-- AdSense: content pages only. Never on the app, the game pages, verify, the overlay or noindex pages. -->
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6866671951519182" crossorigin="anonymous"></script>`}
  ${IMPORT_MAP}
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${url}">
  ${noindex ? '<meta name="robots" content="noindex">' : ''}
  <meta property="og:type" content="${type}">
  <meta property="og:site_name" content="SpinDraw">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${image ? SITE + image : SITE + '/og-image.png'}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="${image ? 750 : 630}">
  <meta property="og:image:alt" content="${esc(image ? imageAlt : 'SpinDraw raffle wheel: spin the wheel, prove it was fair')}">
  ${published ? `<meta property="article:published_time" content="${published}">
  <meta property="article:modified_time" content="${modified ?? published}">` : ''}
  <meta property="og:locale" content="en_US">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#ffd23f">
  <link rel="icon" href="/favicon.ico?v=2" sizes="32x32">
  <link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2">
  <link rel="manifest" href="/site.webmanifest?v=2">
  <link rel="alternate" type="application/rss+xml" title="SpinDraw blog" href="${SITE}/blog/feed.xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/style.css">
  <link rel="stylesheet" href="/css/site.css">
  ${extra}
</head>`;
}

const header = `
  <header class="topbar">
    <a class="brand" href="/"><span class="brand-mark"></span>SpinDraw</a>
    <nav class="site-nav" aria-label="Main">
      <a class="link" href="/online-bingo/">Bingo <span class="nav-new">New</span></a>
      <a class="link" href="/#features">Features</a>
      <a class="link" href="/#how">How it works</a>
      <a class="link" href="/#use-cases">Use cases</a>
      <a class="link" href="/blog/">Blog</a>
      <a class="link" href="/#faq">FAQ</a>
      <details class="mnav">
        <summary aria-label="Menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></summary>
        <div class="mnav-panel">
          <a href="/online-bingo/">Online Bingo <span class="nav-new">New</span></a>
          <a href="/#features">Features</a>
          <a href="/#how">How it works</a>
          <a href="/#use-cases">Use cases</a>
          <a href="/blog/">Blog</a>
          <a href="/#faq">FAQ</a>
        </div>
      </details>
      <button class="btn ghost theme-toggle" type="button" data-theme-toggle aria-label="Toggle theme"></button>
      <a class="btn primary" href="/app.html">Start a draw</a>
    </nav>
  </header>`;

const footer = `
  <footer class="site page">
    <div>
      <a class="brand" href="/"><span class="brand-mark"></span>SpinDraw</a>
      <p>The free raffle wheel for every draw: office raffles, family picks, events and live streams. Fair results anyone can check.</p>
      <p style="margin-top:16px">SpinDraw is free. Tips keep it running.</p>
      <div style="margin-top:10px"><a class="kofi-btn" href="https://ko-fi.com/M5P629543M" target="_blank" rel="noopener" data-kofi="footer"><img src="https://storage.ko-fi.com/cdn/cup-border.png" alt="" width="20" height="13">Buy me a coffee</a></div>
    </div>
    <div>
      <h4>Guides</h4>
      <ul>${GUIDES.map(g => `<li><a href="/${g.slug}/">${esc(g.nav)}</a></li>`).join('')}</ul>
    </div>
    <div>
      <h4>Product</h4>
      <ul>
        <li><a href="/app.html">Name picker app</a></li>
        <li><a href="/blog/">Blog and resources</a></li>
        <li><a href="/verify.html">Verify a draw</a></li>
        <li><a href="/patch-notes/">Patch notes</a></li>
        <li><a href="/about/">About</a></li>
        <li><a href="/privacy.html">Privacy</a></li>
      </ul>
    </div>
  </footer>
  <script type="module" src="${jsUrl('theme.js')}"></script>`;

const faqLd = faq => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});
const faqHtml = faq => `<div class="faq">${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>`;

// ---------- patch notes ----------
// Newest first in each mode. Add an entry here when a mode changes; home and /patch-notes/ follow.
const PATCHES = [
  {
    id: 'football-squares', name: 'Football Squares', icon: 'squares', guide: '/football-squares/',
    log: [
      { v: '1.1', date: '2026-12-19', title: 'Winners, no typing', notes: [
        ['new', 'Winners now: the page plays out a made-up game after the draw and shows all four winners by itself.'],
        ['new', 'Real game: tap +7 or +3 as teams score and see who’s winning right now. No more typing scores.'],
        ['improved', 'Type or paste names and go straight to the draw. The squares fill themselves.'],
      ] },
      { v: '1.0', date: '2026-12-19', title: 'Pick your squares', notes: [
        ['new', 'A free 10 × 10 football squares grid. Tap squares to claim them, place a list at random, or share all 100 evenly.'],
        ['new', 'The numbers are drawn only after the names are locked, and the verify link lets anyone draw them again.'],
        ['new', 'Type each quarter’s score to find the winning square, and print the grid filled in or blank.'],
      ] },
    ],
  },
  {
    id: 'online-bingo', name: 'Online Bingo', icon: 'bingo', guide: '/online-bingo/',
    log: [
      { v: '1.1', date: '2026-11-24', title: 'Draw your own pattern', notes: [
        ['new', 'Custom patterns for 75-ball: click squares on a 5 × 5 grid, or start from Letter T, Letter L, Plus, Frame, Diamond or Postage stamp, and name it.'],
        ['new', 'The pattern shows on the big screen, and card checks and the verify link use it.'],
        ['new', 'One card per person: give each player their own card and personal link. Only assigned cards can win.'],
      ] },
      { v: '1.0', date: '2026-11-24', title: 'Eyes down', notes: [
        ['new', 'A free bingo caller for 75-ball and 90-ball games, with a big ball, a called-numbers board, auto-call and numbers read aloud.'],
        ['new', 'Cards on players’ phones from a link or QR code, plus printable numbered cards. Check a winner by typing their card number.'],
        ['new', 'The call order is locked before the first number, and the verify link replays every call and checks each winning card.'],
      ] },
    ],
  },
  {
    id: 'slot-machine', name: 'Slot Machine', icon: 'slot', guide: '/slot-machine-name-picker/',
    log: [
      { v: '1.0', date: '2026-11-22', title: 'Pull the lever', notes: [
        ['new', 'A pixel slot machine with chasing lights, a lever and a big reel of names. The symbol reels stop first, then the name reel lands on the winner, sometimes after a near miss.'],
        ['new', 'Handles lists of any size, with up to 50 winners and one pull each.'],
        ['new', 'Jackpot coin shower, seasonal themes, its own page, and the same verify link as the wheel.'],
      ] },
    ],
  },
  {
    id: 'bracket', name: 'Elimination Bracket', icon: 'bracket', guide: '/random-bracket-generator/',
    log: [
      { v: '1.0', date: '2026-11-22', title: 'Let the bracket decide', notes: [
        ['new', '2 to 64 names face off in a random knockout bracket, with byes handed out when the list isn’t a round number.'],
        ['new', 'Early rounds play side by side, then the semi-finals, a third-place match and the final are full-screen pixel duels with hits, dodges and blocks.'],
        ['new', 'Up to 4 winners: champion, runner-up, third and fourth. The verify page shows the whole bracket, match by match.'],
      ] },
    ],
  },
  {
    id: 'pixel-battle', name: 'Pixel Battle', icon: 'sword', guide: '/battle-royale-name-picker/',
    log: [
      { v: '1.6', date: '2026-11-05', title: 'Smarter around the circle', notes: [
        ['improved', 'Fighters now look before they roll, so they no longer dodge out of the circle to their deaths. If there’s nowhere safe to roll, they block instead.'],
        ['improved', 'They also stop stepping outward near the edge, and stop chasing anyone already outside.'],
      ] },
      { v: '1.5', date: '2026-11-05', title: 'Seasonal themes', notes: [
        ['new', 'Halloween, Christmas, New Year, Valentine’s, Easter and Summer themes you can switch on or off.'],
        ['improved', 'One Sound button now turns all game audio on or off.'],
        ['new', 'Fighters dress for the season: witches and skeletons, Santas and elves, party hats, bunny ears and more, in a matching arena.'],
      ] },
      { v: '1.4', date: '2026-11-05', title: 'Countdown and champion’s finish', notes: [
        ['new', 'A 3, 2, 1 countdown before the start: “Let’s battle!”'],
        ['new', 'A big “ta-dah!” as the winner card appears.'],
        ['improved', 'The Most KOs board is now one slim line that fades when fighters walk under it, so it no longer hides the fight.'],
        ['new', 'A new winner’s scene with a crown, sunburst, pixel sparks and a heroic jingle.'],
      ] },
      { v: '1.3', date: '2026-11-05', title: 'Battle music', notes: [
        ['new', 'Original chiptune music made for the arena, which speeds up for the finish. The Sound button turns it off.'],
      ] },
      { v: '1.2', date: '2026-11-05', title: 'Fighters learned to fight', notes: [
        ['new', 'Fighters now think for themselves: they pick targets, circle, press forward and back off when hurt or outnumbered.'],
        ['new', 'Attacks have a visible wind-up, so opponents can roll out of the way or raise a guard, then counter.'],
        ['new', 'Slash arcs, dodge rolls, knockback, and floating DODGE, BLOCK and MISS text.'],
        ['balance', 'Health retuned so most fighters are knocked out in combat instead of being finished by the zone.'],
        ['improved', 'Smoother movement between frames.'],
        ['new', 'The verify page now has a match report: length, knockouts, dodges, blocks, most KOs and every elimination in order.'],
        ['improved', 'Verify links now stay open for 7 days. After that, they lead to a page explaining the details were removed, while proof files keep working.'],
      ] },
      { v: '1.1', date: '2026-11-04', title: 'Names and more winners', notes: [
        ['improved', 'Every fighter shows their name, with smaller labels in crowded fights.'],
        ['new', '“How many winners?” lets the last few standing all win, up to 50.'],
      ] },
      { v: '1.0', date: '2026-11-04', title: 'Into the arena', notes: [
        ['new', 'Up to 100 pixel fighters in a shrinking zone, with HP bars, a kill feed and a zoom on the final fighters.'],
      ] },
    ],
  },
  {
    id: 'ball-race', name: 'Ball Race', icon: 'race', guide: '/ball-race-name-picker/',
    log: [
      { v: '1.6', date: '2026-11-08', title: 'A new course every draw', notes: [
        ['new', 'Every draw builds its own course: sections come in a new order, each with its own layout, and some are mirrored.'],
        ['new', 'Three new obstacles: a wedge that splits the pack, a field of little windmills and springy bounce pads.'],
        ['improved', 'Courses are built to fit the game length you pick, so every course still runs about as long as Quick, Normal or Epic should.'],
      ] },
      { v: '1.6', date: '2026-11-05', title: 'Seasonal themes', notes: [
        ['new', 'Halloween, Christmas, New Year, Valentine’s, Easter and Summer themes you can switch on or off.'],
        ['improved', 'One Sound button now turns all game audio on or off.'],
        ['new', 'Balls become pumpkins, ornaments, hearts, eggs and beach balls, on a matching course.'],
      ] },
      { v: '1.5', date: '2026-11-05', title: 'Countdown and checkered finish', notes: [
        ['new', 'A 3, 2, 1 countdown before the start: “Let’s roll!”'],
        ['new', 'A big “ta-dah!” as the winner card appears.'],
        ['new', 'A new winner’s scene with checkered flags, bouncing balls and a jingle.'],
      ] },
      { v: '1.4', date: '2026-11-05', title: 'Bouncy new music', notes: [
        ['new', 'Original chiptune music made for the race, which speeds up for the finish. The Sound button turns it off.'],
      ] },
      { v: '1.3', date: '2026-11-05', title: 'Match reports', notes: [
        ['new', 'The verify page now has a match report: finishing order and times, lead changes, and who spent the most time in front.'],
        ['improved', 'Verify links now stay open for 7 days. After that, they lead to a page explaining the details were removed, while proof files keep working.'],
      ] },
      { v: '1.2', date: '2026-11-04', title: 'A name on every ball', notes: [
        ['improved', 'Every ball shows its name, not just the leaders. Labels shrink in big fields, and the leaders’ names stay on top.'],
      ] },
      { v: '1.1', date: '2026-11-04', title: 'More than one winner', notes: [
        ['new', '“How many winners?” lets the first balls across the line all win, up to 50.'],
      ] },
      { v: '1.0', date: '2026-11-04', title: 'Off they drop', notes: [
        ['new', 'Up to 100 balls race through pegs, spinning bars and bumpers, with a live “Who’s winning” board.'],
      ] },
    ],
  },
  {
    id: 'horse-race', name: 'Horse Race', icon: 'horse', guide: '/horse-race-name-picker/',
    log: [
      { v: '1.5', date: '2026-11-05', title: 'Seasonal themes', notes: [
        ['new', 'Halloween, Christmas, New Year, Valentine’s, Easter and Summer themes you can switch on or off.'],
        ['improved', 'One Sound button now turns all game audio on or off.'],
        ['new', 'Reindeer with antlers and red noses for Christmas, skeleton horses for Halloween, and more, on a matching track.'],
      ] },
      { v: '1.4', date: '2026-11-05', title: 'Countdown and winner’s circle', notes: [
        ['new', 'A 3, 2, 1 countdown before the start: “And they’re off!”'],
        ['new', 'A big “ta-dah!” as the winner card appears.'],
        ['new', 'A new winner’s scene with a rosette, rose petals, camera flashes and a bugle call.'],
      ] },
      { v: '1.3', date: '2026-11-05', title: 'Galloping new music', notes: [
        ['new', 'Original chiptune music made for the track, which speeds up for the finish. The Sound button turns it off.'],
      ] },
      { v: '1.2', date: '2026-11-05', title: 'Match reports', notes: [
        ['new', 'The verify page now has a match report: finishing order and times, lead changes, and who spent the most time in front.'],
        ['improved', 'Verify links now stay open for 7 days. After that, they lead to a page explaining the details were removed, while proof files keep working.'],
      ] },
      { v: '1.1', date: '2026-11-04', title: 'A name on every horse', notes: [
        ['improved', 'Every horse shows its name, even in a field of 100. Labels shrink as the field grows, and the leaders’ names stay on top.'],
      ] },
      { v: '1.0', date: '2026-11-04', title: 'And they’re off', notes: [
        ['new', 'A pixel horse and jockey for every name, with lead changes, a grandstand crowd and a checkered finish.'],
        ['new', '“How many winners?” lets the first horses across the line all win, up to 50.'],
      ] },
    ],
  },
  {
    id: 'wheel', name: 'Wheel', icon: 'wheel', guide: '/random-name-picker/',
    log: [
      { v: '1.5', date: '2026-12-18', title: 'Share the winner', notes: [
        ['new', 'Save or share a winner image after every draw, in every game, with the last frame of the game on it and Christmas or New Year colours when a theme is on.'],
        ['improved', 'The start button is always on screen, on phones and laptops, and it says why whenever it’s switched off.'],
        ['new', 'Finish a raffle and copy its verify link in one press, right under the winner.'],
      ] },
      { v: '1.4', date: '2026-11-05', title: 'Seasonal themes', notes: [
        ['new', 'Halloween, Christmas, New Year, Valentine’s, Easter and Summer colours for the wheel. Switch them on or off without losing your own colours.'],
      ] },
      { v: '1.3', date: '2026-11-05', title: 'Ta-dah!', notes: [
        ['improved', 'A big new “ta-dah!” plays as the winner is shown.'],
      ] },
      { v: '1.2', date: '2026-11-05', title: 'Spin details', notes: [
        ['new', 'The verify page now shows each spin’s details: names on the wheel, total entries and the winner’s chance.'],
        ['improved', 'Verify links now stay open for 7 days. After that, they lead to a page explaining the details were removed, while proof files keep working.'],
      ] },
      { v: '1.1', date: '2026-10-20', title: 'Make it yours', notes: [
        ['new', 'Style tab with your own slice, rim, pointer and hub colours, a centre logo, a wheel image and an overlay background.'],
        ['new', 'Light and dark mode.'],
        ['improved', 'Proof files, and a way to compare the commitment code on the verify page.'],
      ] },
      { v: '1.0', date: '2026-10-20', title: 'First spin', notes: [
        ['new', 'A raffle wheel with verifiable draws and an overlay for OBS.'],
      ] },
    ],
  },
];
const PATCH_LABEL = { new: 'New', improved: 'Improved', balance: 'Balance', fix: 'Fix' };
const patchDate = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const patchLatest = PATCHES.flatMap(m => m.log.map(e => e.date)).sort().at(-1);
const patchNotes = notes => `<ul class="patch-notes">${notes.map(([tag, text]) => `<li><span class="patch-tag ${tag}">${PATCH_LABEL[tag]}</span><span>${esc(text)}</span></li>`).join('')}</ul>`;


// ---------- blog ----------
const longDate = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const words = html => html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
const postWords = p => words(p.answer + ' ' + p.body + ' ' + p.faq.flat().join(' '));
const minutes = p => Math.max(1, Math.round(postWords(p) / 220));
// ---------- related pages (scripts/related.mjs) ----------
function relPage(key) {
  if (key.startsWith('blog/')) {
    const p = POSTS.find(x => x.slug === key.slice(5));
    if (!p) throw new Error(`related.mjs: no post ${key}`);
    return { href: `/blog/${p.slug}/`, title: p.h1.replace(/^./, ch => ch.toUpperCase()), desc: p.description, go: 'Read →', post: p };
  }
  const g = GUIDES.find(x => x.slug === key);
  if (!g) throw new Error(`related.mjs: no page ${key}`);
  return { href: `/${g.slug}/`, title: g.nav.replace(/^./, ch => ch.toUpperCase()), desc: g.description, go: g.play ? 'Play →' : 'Read →' };
}
const related = key => {
  if (!RELATED[key]) throw new Error(`related.mjs: add an entry for ${key}`);
  return RELATED[key].map(relPage);
};
const relCard = r => `<a class="card" href="${r.href}"><h3>${esc(r.title)}</h3><p>${esc(r.desc)}</p><span class="go">${r.go}</span></a>`;

const postCard = p => `<a class="card post-card" href="/blog/${p.slug}/"><img src="${p.cover}" alt="" width="1200" height="750" loading="lazy"><p class="post-card-meta"><time datetime="${p.date}">${longDate(p.date)}</time> · ${minutes(p)} min read</p><h3>${esc(p.h1)}</h3><p>${esc(p.description)}</p><span class="go">Read the post →</span></a>`;
const blogLatest = POSTS.map(p => p.updated).sort().at(-1);

// ---------- home ----------
const HOME_FAQ = [
  ['Is SpinDraw free?', 'Yes. SpinDraw is free with no sign-up. Tips help keep it running, and if the website ever shows ads, they’ll never appear on the wheel or the games people watch.'],
  ['Can I use it for an office raffle or a family draw?', 'Yes. Paste the names, put the wheel on a big screen or share your screen in a video call, and spin. Afterwards, send the verify link so anyone can check the result, even people who weren’t there.'],
  ['Who decides the winner in the games?', 'The same locked draw as the wheel, in every game: the Ball Race, Horse Race, Pixel Battle, Slot Machine and Bracket. The races, battle and bracket are real simulations with nothing steered, and the drawn names go on whoever comes out on top. Each person’s chance is exactly their share of the entries, and the verify link works the same way.'],
  ['Can I play bingo online with SpinDraw?', 'Yes. SpinDraw online bingo is a free bingo caller for 75-ball and 90-ball games. Players get a card on their phone from a link or QR code, or you print cards, and you check winners by card number. It works in a room or on Zoom, Teams and Meet, with no money involved.'],
  ['Is there a random name picker game?', 'Yes. SpinDraw has five: a Ball Race (a marble race with names), a Horse Race, a Pixel Battle, a Slot Machine and an Elimination Bracket. Everyone can watch who’s winning as it happens, and they’re free, with no sign-up.'],
  ['Do the games give everyone the same chance?', 'Yes. In many marble race and battle pickers the physics or a fighter’s abilities decide, so the odds aren’t equal. In SpinDraw, a fair draw from the locked list picks the winner first and the game reveals it, so every entry has exactly its share of the chance in every game.'],
  ['Can more than one person win at once?', 'Yes, in every game. Set “How many winners?”, up to 50 (or 4 in the Bracket), and the first ones across the line, the last ones standing or the next pulls of the slot machine win. Each winner is a separate fair draw that the verify link checks.'],
  ['Can I use the wheel in OBS or Streamlabs?', 'Yes. Copy the overlay URL from the Stream tab and add it as a Browser source. It has a transparent background and comes in 16:9 and vertical 9:16.'],
  ['Is the wheel really random?', 'Every pick is computed with HMAC-SHA256 from a secret 256-bit random seed. The seed is committed on screen before the draw and revealed afterwards, so anyone can replay the result.'],
  ['How can people know the draw wasn’t rigged?', 'Before spinning, SpinDraw shows a code that locks the entry list and a secret seed. After the draw, the verify page recomputes every winner, and anyone can compare the code with the one they saw.'],
  ['How long do verify links last?', 'Seven days after the raffle finishes. After that, the link leads to a page explaining that the details were removed. Hosts can download a proof file, which doesn’t expire, to keep a record they can check at any time.'],
  ['Is SpinDraw a Wheel of Names alternative?', 'Yes. It spins like Wheel of Names and adds a fairness proof, pasting names straight from comments or spreadsheets, several prizes with claim timers, and an overlay for live streams.'],
  ['Where are my entries stored?', 'Only in your browser. Nothing is uploaded unless you share a verify link or proof file.'],
  ['Do I need a permit to run a raffle?', 'It depends on where you are and how people enter. Free giveaways are usually simple, but raffles tied to purchases are often regulated as sales promotions (in the Philippines, by the DTI), and selling raffle slots can count as gambling. Check your local rules. SpinDraw picks the winner fairly; it doesn’t make a promotion legal.'],
];

const homeBody = `
  <main class="page">
    <section class="hero">
      <div>
        <span class="eyebrow"><b>Free</b> Random name picker</span>
        <h1>Pick a winner with a wheel, a <span class="mark">race</span> or a battle.</h1>
        <p class="lede">The random name picker people actually want to watch. Spin the wheel, pull a slot machine, race marbles or horses, run a pixel battle or a knockout bracket for your raffle or giveaway. Everyone can see who’s winning live, then check a link that proves it was fair. Now with free <a href="/online-bingo/">online bingo</a> too.</p>
        <div class="cta">
          <a class="btn primary big" href="/app.html">Start a raffle, free</a>
          <a class="btn big" href="#modes">See the games</a>
        </div>
        <p class="fine">No sign-up · Names never leave your browser · Works on any screen</p>
      </div>
      <div class="product" id="heroDemo">
        <div class="demo-tabs" role="group" aria-label="Choose a demo">
          <button type="button" data-demo="wheel" aria-pressed="false">Wheel</button>
          <button type="button" data-demo="race" aria-pressed="true">Ball Race</button>
          <button type="button" data-demo="horse" aria-pressed="false">Horse Race</button>
          <button type="button" data-demo="battle" aria-pressed="false">Pixel Battle</button>
          <button type="button" data-demo="slot" aria-pressed="false">Slot Machine</button>
          <button type="button" data-demo="bracket" aria-pressed="false">Bracket</button>
        </div>
        <div class="demo" id="demoBox" data-mode="race" aria-hidden="true">
          <img class="demo-still" id="demoStill" src="/media/game-race.jpg" alt="" width="1200" height="900">
          <canvas id="demo" hidden></canvas>
          <canvas id="demoGame" class="demo-game" hidden></canvas>
        </div>
        <div class="demo-foot"><span id="demoStatus" aria-live="off">Sample names. Add your own in the app.</span><a href="/app.html">Try it with your names →</a></div>
      </div>
    </section>

    <section class="section bingo-band" id="bingo">
      <div class="bingo-band-text">
        <div class="kicker">New · Online Bingo</div>
        <h2>Host bingo from one screen</h2>
        <p>A free bingo caller for your TV, projector or video call. Players get a card on their phone from a link or QR code, or you print them, and you check a winner by typing their card number.</p>
        <ul class="ticks">
          <li>75-ball and 90-ball, with lines, corners, X, blackout or full house</li>
          <li>Auto-call with numbers read aloud, and a full-screen Present view</li>
          <li>The call order is locked before the first number, with a verify link afterwards</li>
        </ul>
        <div class="cta"><a class="btn primary big" href="/online-bingo/">Play online bingo</a><a class="btn big" href="/online-bingo/#how-to">How it works</a></div>
      </div>
      <a class="bingo-band-shot" href="/online-bingo/"><img src="/media/game-bingo.jpg" alt="SpinDraw online bingo caller: a big bingo ball, the last calls and a board of called numbers" width="1200" height="900" loading="lazy"></a>
    </section>

    <section class="section" id="modes">
      <div class="section-head">
        <div class="kicker">Ways to pick</div>
        <h2>Make picking a winner the fun part</h2>
        <p>Six ways to reveal the same fair draw. The wheel and slot machine take thousands of names, the races and battle up to 100, and the bracket up to 64. In the games you choose how many people win.</p>
      </div>
      <div class="grid two">
        <a class="card game-card" href="/ball-race-name-picker/"><img src="/media/game-race.jpg" alt="Ball Race: named balls dropping through obstacles beside a live Who’s winning board" width="1200" height="900" loading="lazy"><h3>Ball Race</h3><p>A marble race name picker. Every name gets a ball, they drop through obstacles, and the first across the finish line wins.</p><p class="fine-print">The locked draw decides. The race reveals it.</p><span class="go">How the ball race works →</span></a>
        <a class="card game-card" href="/horse-race-name-picker/"><img src="/media/game-horse.jpg" alt="Horse Race: a pack of pixel horses with every entrant’s name on the track" width="1200" height="900" loading="lazy"><h3>Horse Race</h3><p>A horse and jockey for every name, with the lead changing hands all the way to the finish line.</p><p class="fine-print">The locked draw decides. The race reveals it.</p><span class="go">How the horse race works →</span></a>
        <a class="card game-card" href="/battle-royale-name-picker/"><img src="/media/game-battle.jpg" alt="Pixel Battle: named pixel fighters in an arena inside a shrinking zone" width="1200" height="900" loading="lazy"><h3>Pixel Battle</h3><p>A battle royale name picker. Names become pixel fighters in an arena, and the last one standing wins.</p><p class="fine-print">The locked draw decides. The battle reveals it.</p><span class="go">How the battle works →</span></a>
        <a class="card game-card" href="/random-name-picker/"><img src="/media/game-wheel.jpg" alt="Spin the wheel: a colourful name wheel with twelve names" width="1200" height="900" loading="lazy"><h3>Wheel</h3><p>The classic spin the wheel picker. It handles thousands of names, with custom colours and your logo in the middle.</p><p class="fine-print">Locked and verifiable, like every SpinDraw draw.</p><span class="go">How the wheel works →</span></a>
        <a class="card game-card" href="/slot-machine-name-picker/"><img src="/media/game-slot.jpg" alt="Slot Machine: a pixel slot machine with a reel of names and sevens lined up on the pay line" width="1200" height="900" loading="lazy"><h3>Slot Machine</h3><p>Pull the lever and the name reel lands on the winner, with a near miss now and then. Quick, and it handles lists of any size.</p><span class="go">Play the slot machine →</span></a>
        <a class="card game-card" href="/random-bracket-generator/"><img src="/media/game-bracket.jpg" alt="Elimination Bracket: two pixel fighters facing off in a semi-final duel" width="1200" height="900" loading="lazy"><h3>Elimination Bracket</h3><p>Up to 64 names face off one on one until a champion is crowned, with the semi-finals and final fought as pixel duels.</p><span class="go">Run a bracket →</span></a>
      </div>
    </section>

    <section class="section" id="patches">
      <div class="section-head">
        <div class="kicker">Patch notes</div>
        <h2>What’s new in each game</h2>
        <p>We keep tuning these. Here’s the latest update for every way to pick. Updates change how a game looks and plays, never anyone’s odds.</p>
      </div>
      <div class="grid two">
        ${PATCHES.map(m => { const e = m.log[0]; return `<a class="card patch-card" href="/patch-notes/#${m.id}"><div class="patch-head">${icon(m.icon)}<div><h3>${esc(m.name)}</h3><p class="patch-meta">v${e.v} · ${patchDate(e.date)}</p></div></div><p class="patch-title">${esc(e.title)}</p>${patchNotes(e.notes.slice(0, 2))}<span class="go">See all ${esc(m.name)} updates →</span></a>`; }).join('\n        ')}
      </div>
    </section>

    <section class="section" id="video">
      <div class="section-head">
        <div class="kicker">Watch</div>
        <h2>SpinDraw in 25 seconds</h2>
        <p>Spin it, race it or fight it out: the same fair draw, revealed your way.</p>
      </div>
      <div class="video-frame">
        <video id="explainer" src="/media/spindraw-launch.mp4" poster="/media/spindraw-launch-poster.jpg" muted loop playsinline preload="none" controls width="1920" height="1080" aria-label="SpinDraw launch video: the wheel, Ball Race, Horse Race and Pixel Battle each reveal a winner from the same locked draw"></video>
      </div>
      <p class="video-credit">Music: Sascha Ende, <a href="https://ende.app" rel="noopener">ende.app</a> (<a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>)</p>
    </section>

    <section class="section" id="use-cases">
      <div class="section-head">
        <div class="kicker">Use cases</div>
        <h2>For any draw, big or small</h2>
        <p>Whenever a group needs a winner, a name or an order, and everyone wants it to be fair.</p>
      </div>
      <div class="grid">
        <a class="card" href="/office-raffle/">${icon('briefcase')}<h3>Office &amp; company raffles</h3><p>Year-end party prizes, door prizes and team giveaways. Put the wheel on the big screen or share it in a video call.</p><span class="go">Office raffle guide →</span></a>
        <a class="card" href="/secret-santa-name-picker/">${icon('home')}<h3>Friends &amp; family</h3><p>Secret Santa and gift exchanges, who hosts next, who pays for dinner. Settle it in one spin.</p><span class="go">Gift exchange guide →</span></a>
        <a class="card" href="/classroom-name-picker/">${icon('school')}<h3>Classrooms &amp; teams</h3><p>Pick who answers next, set a presentation order or choose the next task owner, with no arguments.</p><span class="go">Classroom guide →</span></a>
        <div class="card">${icon('party')}<h3>Events &amp; parties</h3><p>Weddings, birthdays, fundraisers and lucky draws, with your logo in the middle of the wheel.</p></div>
        <div class="card">${icon('users')}<h3>Online communities</h3><p>Facebook groups, Discord servers and newsletters. Paste comments or Google Form entries and filter by keyword.</p></div>
        <a class="card" href="/obs-spin-wheel/">${icon('broadcast')}<h3>Live streams</h3><p>Facebook Live, TikTok LIVE, YouTube and Twitch, with a transparent overlay for OBS and Streamlabs.</p><span class="go">Streaming guide →</span></a>
      </div>
    </section>

    <section class="section" id="features">
      <div class="section-head">
        <div class="kicker">Features</div>
        <h2>Everything a fair draw needs</h2>
        <p>Wheel of Names-style spinning and games people love to watch, plus the parts that matter when people are counting on a fair result.</p>
      </div>
      <div class="grid">
        <div class="card">${icon('shield')}<h3>Same odds in every game</h3><p>Wheel, slot machine, race, battle or bracket, every entry has exactly its share of the chance. A code is shown before the draw, and a verify link lets anyone replay every pick.</p></div>
        <div class="card">${icon('paste')}<h3>Paste names any way</h3><p>One per line, a spreadsheet, a Google Form, or a copied Facebook, TikTok or YouTube comment section. Duplicates are removed.</p></div>
        <div class="card">${icon('trophy')}<h3>Several prizes in a row</h3><p>Draw 3rd → 1st in one go. Give winners time to claim, and redraw a no-show with one key.</p></div>
        <div class="card">${icon('broadcast')}<h3>Big screen or live stream</h3><p>Present the wheel on a projector or in a video call, or add the transparent overlay to OBS and Streamlabs.</p></div>
        <div class="card">${icon('palette')}<h3>Your brand on the wheel</h3><p>Custom colors, your logo in the center, an image on the wheel and a background of your own.</p></div>
        <div class="card">${icon('lock')}<h3>Private by default</h3><p>No account, no upload. Names, prizes and settings stay in your browser.</p></div>
      </div>
    </section>

    <section class="section" id="how">
      <div class="section-head">
        <div class="kicker">How it works</div>
        <h2>From a list of names to a verified winner in four steps</h2>
      </div>
      <ol class="steps-row">
        <li><h3>Paste the names</h3><p>Type them, paste a list or comments, or import a CSV or Google Sheet.</p></li>
        <li><h3>Lock the list</h3><p>A code appears on screen. Everyone can take a screenshot.</p></li>
        <li><h3>Spin</h3><p>Press Space. Show it on a big screen, a video call or your stream.</p></li>
        <li><h3>Share the proof</h3><p>Send the verify link so anyone can replay the draw.</p></li>
      </ol>
    </section>

    <section class="section" id="blog">
      <div class="section-head">
        <div class="kicker">From the blog</div>
        <h2>Raffle ideas and giveaway tips</h2>
        <p>Practical ideas for office parties, giveaways, gift exchanges and fair draws.</p>
      </div>
      <div class="grid">
        ${POSTS.slice(0, 3).map(postCard).join('\n        ')}
      </div>
      <p class="more-link"><a href="/blog/">See all posts and resources →</a></p>
    </section>

    <section class="section">
      <div class="section-head">
        <div class="kicker">Guides</div>
        <h2>Step-by-step guides</h2>
      </div>
      <div class="grid">
        ${GUIDES.map(g => `<a class="card" href="/${g.slug}/"><h3>${esc(g.nav)}</h3><p>${esc(g.description)}</p><span class="go">Read the guide →</span></a>`).join('\n        ')}
      </div>
    </section>

    <div class="ad-slot ad-wide" aria-label="Advertisement">Ad space</div>

    <section class="section" id="faq">
      <div class="section-head"><div class="kicker">FAQ</div><h2>Questions</h2></div>
      ${faqHtml(HOME_FAQ)}
    </section>

    <div class="cta-band">
      <div><h2>Ready for your next draw?</h2><p>Free, no sign-up, works in your browser.</p></div>
      <a class="btn primary big" href="/app.html">Start a draw</a>
    </div>
  </main>`;

const homeDemo = `
  <script type="module" src="${jsUrl('home-demo.js')}"></script>`;

const homeLd = [
  {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'SpinDraw',
    url: SITE + '/',
    description: 'Free random name picker: spin the wheel, pull a slot machine, or run a race, pixel battle or bracket. For raffles, classrooms, events and streams, provably fair.',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web browser',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    featureList: ['Spin the wheel', 'Ball race name picker', 'Marble race name picker', 'Horse race name picker', 'Battle royale name picker', 'Several winners per game', 'Random name picker', 'Verifiable draws', 'Several prizes with claim timers', 'Comment picker with keyword filter', 'Weighted entries', 'Big-screen and OBS overlay'],
  },
  { '@context': 'https://schema.org', '@type': 'WebSite', name: 'SpinDraw', url: SITE + '/' },
  { '@context': 'https://schema.org', '@type': 'Organization', name: 'SpinDraw', url: SITE + '/', logo: SITE + '/icon-512.png', founder: { '@type': 'Person', name: 'Vincent Carl Benlot', url: 'https://vincentbenlot.site' } },
  faqLd(HOME_FAQ),
  {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: 'SpinDraw in 25 seconds',
    description: 'Don’t just pick a name, put on a show. SpinDraw reveals the same fair, locked draw with a spinning wheel, a slot machine, a race, a pixel battle or a knockout bracket.',
    thumbnailUrl: [SITE + '/media/spindraw-launch-poster.jpg'],
    uploadDate: '2026-11-05',
    duration: 'PT25S',
    contentUrl: SITE + '/media/spindraw-launch.mp4',
  },
];

// Stylesheets get content fingerprints too, so a browser never pairs a new page with an old,
// cached stylesheet (Safari holds on to them).
const CSS_VERSIONS = Object.fromEntries(['style', 'site', 'bingo', 'squares'].map(n => [n, createHash('sha256').update(readFileSync(join(ROOT, `css/${n}.css`))).digest('hex').slice(0, 10)]));
const stampCss = html => html.replace(/(href=")(\/?)css\/(style|site|bingo|squares)\.css(?:\?v=\w+)?(")/g, (_, a, slash, n, z) => `${a}${slash}css/${n}.css?v=${CSS_VERSIONS[n]}${z}`);

// Site-wide announcement banner. Dismissing it once (on any page) hides it everywhere, because
// every page reads the same localStorage key before it paints. Change BANNER_ID for a new one.
// Never on the stream overlay, and not on the bingo pages it points to.
// Each season has its own ID, first day and last day (visitor's local date). Outside those dates no
// banner shows at all. Dismissed IDs pile up in one comma-separated key, so closing the Christmas
// one keeps it closed everywhere without also hiding New Year.
const BANNERS = [
  { id: 'xmas-2026', from: '2026-12-01', to: '2026-12-26', href: '/horse-race-name-picker/?theme=christmas', tag: 'Xmas', text: 'Running a Christmas raffle?', cta: 'Let the reindeer race for it →' },
  { id: 'newyear-2027', from: '2026-12-27', to: '2027-01-02', href: '/horse-race-name-picker/?theme=newyear', tag: '2027', text: 'New Year draw coming up?', cta: 'Race for it with fireworks →' },
  { id: 'squares-2027', from: '2027-01-11', to: '2027-02-14', href: '/football-squares/', tag: 'New', text: 'Watching the big game together?', cta: 'Make a free football squares grid →' },
];
const BANNER_HEAD = `<!--banner-head--><script>try{var d=new Date(),t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2),x=(localStorage.getItem('spindraw:banner')||'').split(',');${JSON.stringify(BANNERS.map(b => [b.id, b.from, b.to]))}.forEach(function(b){if(t>=b[1]&&t<=b[2]&&x.indexOf(b[0])<0)document.documentElement.dataset.banner=b[0]})}catch(e){}</script><!--/banner-head-->`;
const BANNER_BODY = `<!--banner--><div class="site-banner" role="region" aria-label="Announcement">${BANNERS.map(b => `<a class="site-banner-link b-${b.id}" href="${b.href}"><span class="site-banner-tag">${b.tag}</span> ${b.text} <b>${b.cta}</b></a>`).join('')}<button class="site-banner-x" type="button" aria-label="Dismiss announcement" onclick="var h=document.documentElement;try{localStorage.setItem('spindraw:banner',(localStorage.getItem('spindraw:banner')||'')+','+h.dataset.banner)}catch(e){}delete h.dataset.banner">×</button></div><!--/banner-->`;
const NO_BANNER = /(^|\/)(overlay\.html|online-bingo\/|bingo(-card|-print)?\.html|squares\.html)/;
function withBanner(html, rel) {
  html = html.replace(/<!--banner-head-->[\s\S]*?<!--\/banner-head-->/, '').replace(/<!--banner-->[\s\S]*?<!--\/banner-->\n?/, '');
  if (NO_BANNER.test(rel)) return html;
  return html.replace('</head>', `  ${BANNER_HEAD}\n</head>`).replace(/(<body[^>]*>)/, `$1\n  ${BANNER_BODY}`);
}

function write(rel, html) {
  const file = join(ROOT, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, /\.html$/.test(rel) ? withBanner(stampCss(html), rel) : html);
}

write('index.html', `${head({
  title: 'Free Random Name Picker: Spin the Wheel, Race or Battle | SpinDraw',
  description: 'Pick a random winner with a wheel, slot machine, marble race, horse race, pixel battle or bracket. Free name picker for raffles, with proof it was fair.',
  path: '/',
  extra: homeLd.map(ld).join('\n  '),
})}
<body>${header}${homeBody}${footer}${homeDemo}
</body>
</html>
`);

for (const g of GUIDES.filter(x => !x.play)) {
  const path = `/${g.slug}/`;
  const others = GUIDES.filter(o => o !== g);
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'SpinDraw', item: SITE + '/' },
      { '@type': 'ListItem', position: 2, name: g.nav, item: SITE + path },
    ],
  };
  const article = g.updated && {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: g.h1,
    description: g.description,
    url: SITE + path,
    datePublished: g.published ?? g.updated,
    dateModified: g.updated,
    author: { '@type': 'Organization', name: 'SpinDraw', url: SITE + '/' },
    publisher: { '@type': 'Organization', name: 'SpinDraw', logo: { '@type': 'ImageObject', url: SITE + '/icon-512.png' } },
  };
  const more = related(g.slug);
  write(`${g.slug}/index.html`, `${head({ title: g.title, description: g.description, path, extra: [ld(crumbs), ...(article ? [ld(article)] : []), ld(faqLd(g.faq))].join('\n  ') })}
<body>${header}
  <main class="page">
    <section class="page-hero">
      <div class="crumbs"><a href="/">SpinDraw</a> / ${esc(g.nav)}</div>
      <h1>${esc(g.h1)}</h1>
      <p>${esc(g.lede)}</p>
      ${g.updated ? `<p class="small">Last checked <time datetime="${g.updated}">${new Date(`${g.updated}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</time></p>` : ''}
      <div class="cta">${(g.cta ?? [['/random-name-picker/', 'Open the raffle wheel']]).map(([href, label], k) => `<a class="btn${k ? '' : ' primary'} big" href="${href}">${esc(label)}</a>`).join('')}<a class="btn big" href="/#how">How SpinDraw works</a></div>
    </section>
    <article class="prose">${g.body}
      <h2>Questions</h2>
      ${faqHtml(g.faq)}
    </article>
    <section class="section" style="margin-top:48px">
      <div class="section-head"><h2>Related guides and ideas</h2></div>
      <div class="grid${more.length % 2 ? '' : ' two'}">${more.map(relCard).join('')}</div>
    </section>
    <div class="cta-band">
      <div><h2>Run your raffle now</h2><p>Free, no sign-up, nothing to install.</p></div>
      <a class="btn primary big" href="/random-name-picker/">Open the wheel</a>
    </div>
  </main>${footer}
</body>
</html>
`);
}

const aboutLd = {
  '@context': 'https://schema.org',
  '@type': 'AboutPage',
  name: 'About SpinDraw',
  url: `${SITE}/about/`,
  about: { '@type': 'WebApplication', name: 'SpinDraw', url: `${SITE}/` },
  mainEntity: {
    '@type': 'Person',
    name: 'Vincent Carl Benlot',
    alternateName: 'Vincent Benlot',
    url: 'https://vincentbenlot.site',
    jobTitle: 'Marketer and web builder',
    image: `${SITE}/media/vince-pixel.webp`,
    address: { '@type': 'PostalAddress', addressLocality: 'Malaybalay City', addressRegion: 'Bukidnon', addressCountry: 'PH' },
    sameAs: ['https://www.linkedin.com/in/vincent-carl-benlot'],
  },
};
write('about/index.html', `${head({
  title: 'About SpinDraw: Meet Vincent Carl Benlot, the Person Behind It',
  description: 'Hi, I’m Vincent Carl Benlot, a marketer and web builder from the Philippines. I made SpinDraw, the name picker where horses settle your raffle.',
  path: '/about/',
  extra: ld(aboutLd),
})}
<body>${header}
  <main class="page">
    <section class="about-hero">
      <div>
        <div class="crumbs"><a href="/">SpinDraw</a> / About</div>
        <h1>Hi, I’m Vince. Sorry about the <span class="mark">horses</span>.</h1>
        <p class="lede">I’m Vincent Carl Benlot, and I made SpinDraw. It started as a simple idea: build a nicer wheel of names for online raffles. Then things escalated, and now there are up to 100 pixel horses on the track.</p>
      </div>
      <figure class="about-pic">
        <img src="/media/vince-pixel.webp" alt="Pixel-art Vince at a laptop with a coffee, beside a window looking out over Bukidnon" width="1200" height="960">
      </figure>
    </section>

    <section class="section about-grid">
      <div class="prose">
        <h2>So why does this exist?</h2>
        <p>Picking a winner sounds easy until there’s a prize on the line. Someone always asks, “Wait, was that rigged?” Usually as a joke. Usually.</p>
        <p>So SpinDraw locks the list before the draw and gives you a link that lets anyone replay the result. Fewer raised eyebrows, more cheering.</p>
        <p>Then I figured that if everyone’s already watching, the draw might as well be fun. That’s how a tidy little <a href="/random-name-picker/">wheel</a> gained a <a href="/ball-race-name-picker/">ball race</a>, a <a href="/horse-race-name-picker/">horse race</a>, a <a href="/battle-royale-name-picker/">pixel battle</a>, a <a href="/slot-machine-name-picker/">slot machine</a>, a <a href="/random-bracket-generator/">bracket</a> and, most recently, a whole game of <a href="/online-bingo/">bingo</a>. No pixel fighters were permanently harmed. They’re all back for your next raffle.</p>
        <h2>A bit about me</h2>
        <p>I’m a marketer and web builder from Malaybalay City, in Bukidnon, Philippines. I call myself the technician who became a marketer: I studied IT, then spent the last seven years or so working on marketing and the web with clients around the world.</p>
        <p>You can see the full story on <a href="https://vincentbenlot.site">my personal site</a>, which has a little game where you walk my pixel self through my career. Yes, I have a pixel problem.</p>
      </div>
      <aside class="about-facts" aria-label="Quick facts">
        <h2>Quick facts</h2>
        <dl>
          <div><dt>Full name</dt><dd>Vincent Carl Benlot</dd></div>
          <div><dt>Goes by</dt><dd>Vince</dd></div>
          <div><dt>Home base</dt><dd>Bukidnon, Philippines</dd></div>
          <div><dt>Speaks</dt><dd>English and Tagalog</dd></div>
          <div><dt>Horses per race</dt><dd>Up to 100</dd></div>
        </dl>
      </aside>
    </section>

    <section class="section">
      <div class="section-head">
        <div class="kicker">The SpinDraw promise</div>
        <h2>A few house rules</h2>
      </div>
      <div class="grid">
        <div class="card">${icon('lock')}<h3>Your names stay with you</h3><p>No account and no upload. Your list lives in your browser unless you choose to share a verify link or proof file.</p></div>
        <div class="card">${icon('shield')}<h3>Cheating is the hard part</h3><p>That goes for you, me and your cousin who always wins. The draw is locked first, so anyone can check it afterwards.</p></div>
        <div class="card">${icon('party')}<h3>Free, and meant to be fun</h3><p>No sign-up and no paid tier. If it made your raffle better, you can buy me a coffee, but you never have to.</p></div>
      </div>
    </section>

    <div class="cta-band">
      <div><h2>Come say hi</h2><p>Found a bug or have an idea for the next game? I’d love to hear it.</p></div>
      <div class="about-links">
        <a class="btn big" href="https://www.linkedin.com/in/vincent-carl-benlot">LinkedIn</a>
        <a class="btn big" href="https://vincentbenlot.site">My site</a>
        <a class="btn primary big" href="/app.html">Start a draw</a>
      </div>
    </div>
  </main>${footer}
</body>
</html>
`);

write('patch-notes/index.html', `${head({
  title: 'SpinDraw Patch Notes: Updates to Every Name Picker Game',
  description: 'The latest updates to the SpinDraw wheel and its five name picker games: new features, improvements and balance changes for each one.',
  path: '/patch-notes/',
  extra: ld({ '@context': 'https://schema.org', '@type': 'WebPage', name: 'SpinDraw patch notes', url: `${SITE}/patch-notes/`, dateModified: patchLatest }),
})}
<body>${header}
  <main class="page">
    <section class="page-hero">
      <div class="crumbs"><a href="/">SpinDraw</a> / Patch notes</div>
      <h1>Patch notes</h1>
      <p>Every update to each way of picking a winner, newest first. Updates change how a game looks and plays, never anyone’s odds: the locked draw still decides who wins.</p>
      <p class="small">Last update <time datetime="${patchLatest}">${patchDate(patchLatest)}</time></p>
      <nav class="patch-jump" aria-label="Jump to a game">${PATCHES.map(m => `<a class="btn" href="#${m.id}">${esc(m.name)}</a>`).join('')}</nav>
    </section>
    ${PATCHES.map(m => `<section class="section patch-mode" id="${m.id}">
      <div class="patch-head">${icon(m.icon)}<h2>${esc(m.name)}</h2><a class="patch-guide" href="${m.guide}">How it works →</a></div>
      ${m.log.map(e => `<article class="patch-entry"><div class="patch-when"><strong>v${e.v}</strong><time datetime="${e.date}">${patchDate(e.date)}</time></div><div><h3>${esc(e.title)}</h3>${patchNotes(e.notes)}</div></article>`).join('\n      ')}
    </section>`).join('\n    ')}
    <div class="cta-band">
      <div><h2>Try the latest version</h2><p>Free, no sign-up, nothing to install.</p></div>
      <a class="btn primary big" href="/app.html">Start a draw</a>
    </div>
  </main>${footer}
</body>
</html>
`);

write('draw-expired/index.html', `${head({
  title: 'These Draw Details Were Automatically Removed | SpinDraw',
  description: 'SpinDraw verify links stay open for 7 days. After that, the names and results are automatically removed from view. Here’s what that means.',
  path: '/draw-expired/',
  noindex: true,
})}
<body>${header}
  <main class="page">
    <section class="page-hero">
      <div class="kicker">Link expired</div>
      <h1>This draw’s details have been automatically removed</h1>
      <p>Verify links stay open for 7 days after a raffle finishes. This one is older than that, so SpinDraw no longer shows its names, winners or match details.</p>
      <div class="cta"><a class="btn primary big" href="/app.html">Start a new draw</a><a class="btn big" href="/verify.html">Check a proof file</a></div>
    </section>
    <article class="prose">
      <h2>Why did this happen?</h2>
      <p>A raffle’s entry list is full of people’s names. A link can get passed around for a long time, so we don’t want those names on display forever. Seven days gives everyone time to check the result, and then the page closes on its own.</p>
      <h2>Does this change the result?</h2>
      <p>No. The draw and its winners stay exactly as they were. Only this page has stopped showing them.</p>
      <h2>I still need to see this draw. What can I do?</h2>
      <p>Ask the person who ran the raffle. If they saved the proof file when the raffle finished, you can open it on the <a href="/verify.html">verify page</a>, which still re-runs every draw. Neither of us can bring this link back, and SpinDraw has no copy to restore.</p>
      <h2>What exactly was removed?</h2>
      <p>SpinDraw never stored this raffle on a server. Its details were carried inside the link itself, in the part of the address that browsers don’t send to websites. So after 7 days, our verify page simply refuses to open the link.</p>
      <p>That also means we can’t erase copies of a link that people have saved or posted. If you need a link taken down, ask whoever posted it to remove it.</p>
      <h2>Running a raffle?</h2>
      <p>Download the proof file when you finish a raffle, and keep it for as long as you may need to show the result. It stays with you, and it doesn’t expire.</p>
    </article>
    <div class="cta-band" style="margin-top:48px">
      <div><h2>Ready for your next draw?</h2><p>Free, no sign-up, nothing to install.</p></div>
      <a class="btn primary big" href="/app.html">Start a draw</a>
    </div>
  </main>${footer}
</body>
</html>
`);


for (const p of POSTS) {
  const path = `/blog/${p.slug}/`, rel = related(`blog/${p.slug}`), others = rel.filter(r => r.post).slice(0, 3).map(r => r.post), guides = rel.filter(r => !r.post);
  const person = { '@type': 'Person', name: AUTHOR.name, url: SITE + AUTHOR.url };
  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: p.h1,
      description: p.description,
      image: [SITE + p.cover, SITE + p.shot],
      datePublished: p.date,
      dateModified: p.updated,
      author: person,
      publisher: { '@type': 'Organization', name: 'SpinDraw', url: SITE + '/', logo: { '@type': 'ImageObject', url: SITE + '/icon-512.png' } },
      mainEntityOfPage: SITE + path,
      wordCount: postWords(p),
      inLanguage: 'en',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'SpinDraw', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: SITE + '/blog/' },
        { '@type': 'ListItem', position: 3, name: p.h1, item: SITE + path },
      ],
    },
    faqLd(p.faq),
  ];
  write(`blog/${p.slug}/index.html`, `${head({ title: p.title, description: p.description, path, image: p.cover, imageAlt: p.coverAlt, type: 'article', published: p.date, modified: p.updated, extra: schema.map(ld).join('\n  ') })}
<body>${header}
  <main class="page">
    <article class="post">
      <header class="page-hero post-head">
        <div class="crumbs"><a href="/">SpinDraw</a> / <a href="/blog/">Blog</a></div>
        <h1>${esc(p.h1)}</h1>
        <p class="post-meta">By <a href="${AUTHOR.url}" rel="author">${esc(AUTHOR.name)}</a> · <time datetime="${p.date}">${longDate(p.date)}</time>${p.updated !== p.date ? ` · Updated <time datetime="${p.updated}">${longDate(p.updated)}</time>` : ''} · ${minutes(p)} min read</p>
      </header>
      <div class="prose">
        <figure class="post-figure"><img src="${p.cover}" alt="${esc(p.coverAlt)}" width="1200" height="750" fetchpriority="high"></figure>
        <aside class="answer" aria-label="Quick answer"><p class="answer-label">Quick answer</p><p>${esc(p.answer)}</p></aside>
        ${p.body}
        <figure class="post-figure post-shot"><img src="${p.shot}" alt="${esc(p.shotAlt)}" width="1200" height="750" loading="lazy"><figcaption>${esc(p.shotCaption)}</figcaption></figure>
        <h2>Frequently asked questions</h2>
        ${faqHtml(p.faq)}
      </div>
    </article>
    <div class="cta-band">
      <div><h2>${esc(p.cta.heading)}</h2><p>${esc(p.cta.text)}</p></div>
      <div class="about-links">
        <a class="btn big" href="${p.cta.secondary.href}">${esc(p.cta.secondary.label)}</a>
        <a class="btn primary big" href="${p.cta.primary.href}">${esc(p.cta.primary.label)}</a>
      </div>
    </div>
    <section class="section">
      <div class="section-head"><h2>Keep reading</h2></div>
      <div class="grid">${others.map(postCard).join('')}</div>
      ${guides.length ? `<p class="related-links"><span>Related guides:</span> ${guides.map(r => `<a href="${r.href}">${esc(r.title)}</a>`).join(' · ')}</p>` : ''}
      <p class="more-link"><a href="/blog/">All posts and resources →</a></p>
    </section>
  </main>${footer}
</body>
</html>
`);
}

write('blog/index.html', `${head({
  title: 'SpinDraw Blog: Raffle Ideas, Giveaway Tips and Fair Draws',
  description: 'Raffle ideas, giveaway tips and guides to fair draws, from office Christmas raffles to Secret Santa, baby showers and picking a random winner.',
  path: '/blog/',
  extra: [
    ld({ '@context': 'https://schema.org', '@type': 'Blog', name: 'SpinDraw blog', url: SITE + '/blog/', blogPost: POSTS.map(p => ({ '@type': 'BlogPosting', headline: p.h1, url: `${SITE}/blog/${p.slug}/`, datePublished: p.date, dateModified: p.updated, author: { '@type': 'Person', name: AUTHOR.name, url: SITE + AUTHOR.url } })) }),
    ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'SpinDraw', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'Blog', item: SITE + '/blog/' }] }),
  ].join('\n  '),
})}
<body>${header}
  <main class="page">
    <section class="page-hero">
      <div class="crumbs"><a href="/">SpinDraw</a> / Blog</div>
      <h1>Blog and resources</h1>
      <p>Ideas and how-tos for raffles, giveaways, gift exchanges and fair draws, plus step-by-step guides for every way to use SpinDraw.</p>
      <p class="small"><a href="/blog/feed.xml">Follow by RSS</a></p>
    </section>
    <section class="section">
      <div class="section-head"><div class="kicker">Latest posts</div><h2>From the blog</h2></div>
      <div class="grid">${POSTS.map(postCard).join('')}</div>
    </section>
    <section class="section">
      <div class="section-head"><div class="kicker">Resources</div><h2>Step-by-step guides</h2><p>How to run every kind of draw with SpinDraw.</p></div>
      <div class="grid">${GUIDES.map(g => `<a class="card" href="/${g.slug}/"><h3>${esc(g.nav)}</h3><p>${esc(g.description)}</p><span class="go">Read the guide →</span></a>`).join('')}</div>
    </section>
    <section class="section">
      <div class="section-head"><div class="kicker">Updates</div><h2>What’s new</h2></div>
      <div class="grid">
        <a class="card" href="/patch-notes/"><h3>Patch notes</h3><p>Every update to the wheel and all five games, newest first.</p><span class="go">See what’s new →</span></a>
        <a class="card" href="/verify.html"><h3>Verify a draw</h3><p>Check a draw from its verify link or proof file, right in your browser.</p><span class="go">Open the verify page →</span></a>
        <a class="card" href="/about/"><h3>About SpinDraw</h3><p>Who makes SpinDraw, and why every draw can be checked.</p><span class="go">Meet the maker →</span></a>
      </div>
    </section>
    <div class="cta-band">
      <div><h2>Ready for your next draw?</h2><p>Spin the wheel, or race balls or horses. Free, with no sign-up.</p></div>
      <a class="btn primary big" href="/app.html">Start a draw</a>
    </div>
  </main>${footer}
</body>
</html>
`);

const rssDate = d => new Date(`${d}T00:00:00Z`).toUTCString();
const xml = s => esc(s).replace(/'/g, '&apos;');
write('blog/feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>SpinDraw blog</title>
    <link>${SITE}/blog/</link>
    <atom:link href="${SITE}/blog/feed.xml" rel="self" type="application/rss+xml"/>
    <description>Raffle ideas, giveaway tips and guides to fair draws.</description>
    <language>en</language>
    <lastBuildDate>${rssDate(blogLatest)}</lastBuildDate>
${POSTS.map(p => `    <item>
      <title>${xml(p.h1)}</title>
      <link>${SITE}/blog/${p.slug}/</link>
      <guid isPermaLink="true">${SITE}/blog/${p.slug}/</guid>
      <pubDate>${rssDate(p.date)}</pubDate>
      <description>${xml(p.description)}</description>
    </item>`).join('\n')}
  </channel>
</rss>
`);

write('404.html', `${head({ title: 'Page not found | SpinDraw', description: 'This page doesn’t exist. Open the raffle wheel or read a guide.', path: '/404.html', noindex: true })}
<body>${header}
  <main class="page">
    <section class="page-hero">
      <div class="kicker">404</div>
      <h1>That page isn’t on the wheel</h1>
      <p>The link may be mistyped, or the page has moved. Here are the places people usually look for:</p>
      <div class="cta"><a class="btn primary big" href="/random-name-picker/">Open the raffle wheel</a><a class="btn big" href="/">Go to the home page</a></div>
    </section>
    <section class="section">
      <div class="grid">${GUIDES.map(g => `<a class="card" href="/${g.slug}/"><h3>${esc(g.nav)}</h3><p>${esc(g.description)}</p><span class="go">Read →</span></a>`).join('')}</div>
    </section>
  </main>${footer}
</body>
</html>
`);

// llms.txt: a plain-text map of the site for AI assistants and answer engines.
write('llms.txt', `# SpinDraw

> SpinDraw (${SITE}) is a free random name picker and raffle tool. A locked, cryptographically fair draw picks every winner (HMAC-SHA256 of a committed 256-bit seed), and the chosen game only reveals it, so every entry has exactly its share of the chance in every game. Anyone can re-check a draw with its verify link. No sign-up; names are stored only in the browser unless the host shares a verify link or proof file.

## Games (each page is the working tool)
${GUIDES.filter(g => g.play).map(g => `- [${g.nav.replace(/^./, ch => ch.toUpperCase())}](${SITE}/${g.slug}/): ${g.answer}`).join('\n')}

## Guides
${GUIDES.filter(g => !g.play).map(g => `- [${g.nav}](${SITE}/${g.slug}/): ${g.description}`).join('\n')}

## Blog
${POSTS.map(p => `- [${p.h1}](${SITE}/blog/${p.slug}/): ${p.description}`).join('\n')}

## More
- [About SpinDraw](${SITE}/about/)
- [Patch notes](${SITE}/patch-notes/)
- [Privacy](${SITE}/privacy.html)
`);
write('robots.txt', `User-agent: *
Allow: /

Sitemap: ${SITE}/sitemap.xml
`);
// The hand-written pages get the same fingerprints.
for (const page of ['app.html', 'overlay.html', 'verify.html', 'privacy.html', 'bingo.html', 'bingo-card.html', 'bingo-print.html', 'squares.html']) {
  const file = join(ROOT, page);
  writeFileSync(file, withBanner(stampCss(stampScripts(readFileSync(file, 'utf8'), VERSIONS)), page));
}
// The bingo player card and print pages live under /online-bingo/.
write('online-bingo/card/index.html', readFileSync(join(ROOT, 'bingo-card.html'), 'utf8'));
write('online-bingo/print/index.html', readFileSync(join(ROOT, 'bingo-print.html'), 'utf8'));

// Playable game pages: the full app with that game selected, then the guide below. Built from
// app.html (already stamped with script fingerprints), so the app itself is only written once.
const APP_TEMPLATE = readFileSync(join(ROOT, 'app.html'), 'utf8');
const BINGO_TEMPLATE = readFileSync(join(ROOT, 'bingo.html'), 'utf8');
const SQUARES_TEMPLATE = readFileSync(join(ROOT, 'squares.html'), 'utf8');
const plain = h => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const cap = t => t.replace(/^./, ch => ch.toUpperCase());
const prettyDate = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
for (const g of GUIDES.filter(x => x.play)) {
  const path = `/${g.slug}/`, url = SITE + path, others = GUIDES.filter(o => o !== g && o.play);
  const still = `${SITE}/media/game-${g.play}.jpg`;
  const schema = [
    { '@context': 'https://schema.org', '@type': 'WebApplication', name: cap(g.nav), url, description: g.description, image: still, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Web browser', browserRequirements: 'Requires JavaScript', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, featureList: g.glance.map(([k, v]) => `${k}: ${v}`), dateModified: g.updated, ...(g.published ? { datePublished: g.published } : {}), publisher: { '@type': 'Organization', name: 'SpinDraw', url: SITE + '/' } },
    { '@context': 'https://schema.org', '@type': 'HowTo', name: g.stepsTitle, description: g.answer, totalTime: 'PT2M', tool: { '@type': 'HowToTool', name: `SpinDraw ${g.nav}` }, step: g.steps.map((t, k) => ({ '@type': 'HowToStep', position: k + 1, text: plain(t), url: `${url}#how-to` })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'SpinDraw', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: cap(g.nav), item: url }] },
    faqLd(g.faq),
  ];
  const table = `<div class="table-scroll"><table class="compare">
  <thead><tr><th>Game</th><th>Best for</th><th>Names</th><th>Winners per run</th><th>Length</th></tr></thead>
  <tbody>${GAME_TABLE.map(([slug, name, best, names, win, len]) => slug === g.slug
    ? `<tr class="is-current"><td><strong>${esc(name)}</strong> (this page)</td><td>${esc(best)}</td><td>${esc(names)}</td><td>${esc(win)}</td><td>${esc(len)}</td></tr>`
    : `<tr><td><a href="/${slug}/">${esc(name)}</a></td><td>${esc(best)}</td><td>${esc(names)}</td><td>${esc(win)}</td><td>${esc(len)}</td></tr>`).join('\n    ')}</tbody>
</table></div>`;
  let html = { bingo: BINGO_TEMPLATE, squares: SQUARES_TEMPLATE }[g.play] ?? APP_TEMPLATE;
  html = html.replace(/\s*<meta name="robots" content="noindex"><!-- template:[^>]*-->/, '');
  const swap = (re, to) => { if (!re.test(html)) throw new Error(`game page ${g.slug}: ${re}`); html = html.replace(re, to); };
  swap(/<title>[^<]*<\/title>/, `<title>${esc(g.title)}</title>`);
  swap(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(g.description)}">`);
  swap(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`);
  swap(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(g.title)}">`);
  swap(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(g.description)}">`);
  swap(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`);
  swap(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${still}">`);
  swap(/<meta property="og:image:height" content="[^"]*">/, `<meta property="og:image:height" content="900">`);
  swap(/<meta property="og:image:alt" content="[^"]*">/, `<meta property="og:image:alt" content="${esc(`SpinDraw ${g.nav}`)}">`);
  swap(/(<link rel="stylesheet" href="\/css\/style.css(?:\?v=\w+)?">)/, `$1\n  <link rel="stylesheet" href="/css/site.css">\n  ${schema.map(ld).join('\n  ')}`);
  swap(/<body([^>]*)>/, `<body$1 data-start-mode="${g.play}"${g.fill ? ` data-fill="${g.fill}"` : ''}>`);
  html = html.replace(/\s*<h1 class="sr-only">[^<]*<\/h1>/, '');
  swap(/<main class="(app|bingo-app|squares-app)">/, `<div class="game-intro"><div class="crumbs"><a href="/">SpinDraw</a> / ${esc(cap(g.nav))}</div><h1 class="game-intro-title">${esc(g.h1)}</h1><p class="game-intro-lede">${esc(g.lede)}</p></div>\n  <main class="$1">`);
  swap(/<\/main>/, `</main>
  <div class="page game-guide">
    <article class="prose">
      <aside class="answer" aria-label="Quick answer"><p class="answer-label">Quick answer</p><p>${esc(g.answer)}</p></aside>
      <p class="small">Last updated <time datetime="${g.updated}">${prettyDate(g.updated)}</time> by <a href="/about/">Vincent Carl Benlot</a></p>
      <h2>${esc(cap(g.nav))} at a glance</h2>
      <div class="table-scroll"><table class="compare glance"><tbody>${g.glance.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>
      <h2 id="how-to">${esc(g.stepsTitle)}</h2>
      <ol>${g.steps.map(t => `\n        <li>${t}</li>`).join('')}
      </ol>${g.body}
${['bingo', 'squares'].includes(g.play) ? '' : `      <h2>Which SpinDraw game should you use?</h2>
      <p>Every game uses the same locked fair draw, so the odds are identical. Pick the one that suits your list and your crowd.</p>
      ${table}`}
      <h2>Questions</h2>
      ${faqHtml(g.faq)}
    </article>
    <section class="section" style="margin-top:48px">
      <div class="section-head"><h2>More ways to pick a winner</h2></div>
      <div class="grid">${others.map(o => `<a class="card" href="/${o.slug}/"><h3>${esc(cap(o.nav))}</h3><p>${esc(o.description)}</p><span class="go">Play →</span></a>`).join('')}</div>
    </section>
    <section class="section">
      <div class="section-head"><h2>Guides and ideas</h2></div>
      <div class="grid">${related(g.slug).map(relCard).join('')}</div>
    </section>
  </div>${footer.replace(/\s*<script type="module" src="[^"]*theme\.js[^"]*"><\/script>/, '')}`);
  write(`${g.slug}/index.html`, html);
}

// ---------- sitemap ----------
// Written last, once every page exists. Each URL's lastmod is the day its content last changed,
// tracked in scripts/page-dates.json by a fingerprint of the page with the parts that change
// site-wide (header, footer, banner, scripts, file versions) taken out. So a JS fix or a new
// menu link doesn't make every page look "updated", but a real edit to a page does.
const SITEMAP = [
  ['/', '1.0'],
  ['/app.html', '0.9'],
  ['/blog/', '0.7'],
  ...POSTS.map(p => [`/blog/${p.slug}/`, '0.7']),
  ...GUIDES.map(g => [`/${g.slug}/`, '0.8']),
  ['/patch-notes/', '0.5'],
  ['/about/', '0.5'],
  ['/privacy.html', '0.2'],
];
const DATES_FILE = join(ROOT, 'scripts/page-dates.json');
const fileFor = u => join(ROOT, u.endsWith('/') ? `${u}index.html` : u);
const pageKey = html => createHash('sha256').update(html
  .replace(/<header[\s\S]*?<\/header>/g, '').replace(/<footer[\s\S]*?<\/footer>/g, '')
  .replace(/<!--banner(-head)?-->[\s\S]*?<!--\/banner(-head)?-->/g, '')
  .replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')
  .replace(/\?v=[0-9a-f]{6,}/g, '').replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16);
const today = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD in the builder's time zone
let dates = {};
try { dates = JSON.parse(readFileSync(DATES_FILE, 'utf8')); } catch {}
const nextDates = {};
for (const [u] of SITEMAP) {
  const key = pageKey(readFileSync(fileFor(u), 'utf8'));
  nextDates[u] = dates[u]?.key === key ? dates[u] : { key, date: today };
}
writeFileSync(DATES_FILE, `${JSON.stringify(nextDates, null, 2)}\n`);
const urls = SITEMAP.map(([u, p]) => [u, p, nextDates[u].date]);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, p, d]) => `  <url><loc>${SITE}${u}</loc><lastmod>${d}</lastmod><priority>${p}</priority></url>`).join('\n')}
</urlset>
`);
console.log(`built index + ${GUIDES.length} guides + ${POSTS.length} posts + feed + sitemap (${urls.length} urls)`);
