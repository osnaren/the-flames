import { chromium } from 'playwright';

// Run from the project root with node scripts/print-flames.mjs.
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 794, height: 1122 } });
  await page.setContent(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>FLAMES on paper | Two ways to play</title>
<style>
@page {size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;padding:48px 54px 0;color:#28223b;font:16px/1.44 Arial,sans-serif}
header,footer,.names,.choices,.row{display:flex;justify-content:space-between;align-items:center}
header,footer{border-bottom:2px solid #28223b;padding-bottom:12px}
header,small{font:bold 13px Arial;letter-spacing:2px;text-transform:uppercase}
header span,b,small,a{color:#9b244a}
h1{font:bold 45px/1 Georgia;margin:23px 0 10px;letter-spacing:-2px}
p{margin:6px 0} h2{font:bold 24px Georgia;margin:0 0 6px}
section{margin-top:20px} .example{padding:16px 21px;border:1px solid #b9aaba;border-radius:16px;background:#fff6f8}
.example p{margin:3px 0} .example strong{letter-spacing:3px} s{color:#9b244a;text-decoration-thickness:2px}
.names,.choices{gap:26px;align-items:stretch}
.names div,.choices div{flex:1}
.names div{padding:12px 0 34px;border-bottom:1px solid #665f72;font-weight:bold}
.line{display:inline-block;min-width:64px;border-bottom:1px solid #665f72;height:1.5em;vertical-align:bottom}
.choices div{padding:0 0 0 14px;border-left:3px solid #a62e51}
.row{margin-top:15px;gap:16px}
.row span{display:grid;place-items:center;border:1.6px solid #4c435e;border-radius:50%;height:58px;width:58px;font:bold 32px Georgia}
.row i{font:22px Arial;color:#625b71}
.steps{display:flex;gap:10px;margin-top:14px;align-items:center}
.steps span{height:43px;width:43px;border:1px solid #605972;border-radius:8px}
.steps b{margin:0 8px 0 16px}
.key{border-top:1px solid #ccc3cb;padding:14px 0 8px;font-size:15px}
footer{border-bottom:none;border-top:2px solid #28223b;font-size:14px;padding:14px 0 0}
</style></head>
<body><header><span>THE FLAMES APP</span>Paper games &nbsp; / &nbsp; 01</header>
<h1>Same names, different endings</h1>
<p>Grab a pencil and try both ways of playing FLAMES. Made-up names work too.</p>
<section class="example">
<small>Practice round &nbsp; / &nbsp; Ria + Sam</small>
<p><strong>RI<s>A</s> &nbsp; S<s>A</s>M</strong> &nbsp; Cross out one A from each name. Four letters remain.</p>
<p><b>Stop at four.</b> Count F, L, A, M. Your answer is M.</p>
<p><b>Play to the end.</b> Cross out M. Count E, S, F, L and cross out L. Keep counting by fours to remove F, A and S. Your answer is E.</p>
</section>
<section><h2>1. Find your count</h2>
<p>Write two names. Cross out matching letters in pairs, one from each name. Ignore spaces and punctuation. If every letter cancels, try a different pair for this game.</p>
<div class="names"><div>First name</div><div>Second name</div></div>
<p>Letters left in the first name <span class="line"></span> &nbsp; + &nbsp; second <span class="line"></span> &nbsp; = &nbsp; count <span class="line"></span></p>
</section>
<section><h2>2. Count from F and wrap around after S</h2>
<div class="row">${[...'FLAMES'].map((l) => '<span>' + l + '</span>').join('<i>→</i>')}</div>
</section>
<section class="choices">
<div><small>Rule A &nbsp; / &nbsp; Stop</small><p>Count F as one. When you reach your count, write down that letter.</p><b>First landing</b> <span class="line"></span></div>
<div><small>Rule B &nbsp; / &nbsp; Eliminate</small><p>Cross out that letter. Start at one on the next surviving letter. Repeat with the same count until one is left.</p></div>
</section>
<div class="steps">Crossed out in order &nbsp; <span></span><span></span><span></span><span></span><span></span><b>Last left</b><span></span></div>
<section class="key"><b>Our key</b> &nbsp; F Friends &nbsp; · &nbsp; L Love &nbsp; · &nbsp; A Affection &nbsp; · &nbsp; M Marriage &nbsp; · &nbsp; E Enemies &nbsp; · &nbsp; S Siblings
<p><strong>Try it with a friend.</strong> Can both rules ever finish on the same letter? Look at what Rule B crosses out first.</p></section>
<footer>Just a game. Your friendships are yours to decide.<a href="https://theflames.app/how-it-works#paper-game">theflames.app/how-it-works</a></footer></body></html>`);
  await page.emulateMedia({ media: 'print' });
  const height = await page.locator('footer').evaluate((el) => el.getBoundingClientRect().bottom);
  if (height > 1092) throw new Error('Worksheet exceeds the print margin at ' + height);
  await page.pdf({ path: 'public/flames-worksheet.pdf', format: 'A4', printBackground: true, tagged: true });
} finally {
  await browser.close();
}
