import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const user = 'rayanakarthikeyan';
const calendar = execFileSync('curl', ['-fsSL', '--retry', '3', '--max-time', '30',
  'https://github.com/users/' + user + '/contributions'], {encoding:'utf8', maxBuffer:4000000});
const cells = [...calendar.matchAll(/data-date="([\d-]+)"[^>]*><\/td>\s*<tool-tip[^>]*>(No|[\d,]+) contributions? on/g)];
const days = cells.map(([,date,n]) => ({date, count:n === 'No' ? 0 : Number(n.replaceAll(',', ''))}))
  .sort((a,b) => a.date.localeCompare(b.date));
const total = days.reduce((sum, day) => sum + day.count, 0);
const heading = calendar.match(/id="js-contribution-activity-description"[^>]*>\s*([\d,]+)\s+contributions?\s+in the last year/);
if (days.length < 365 || !heading || Number(heading[1].replaceAll(',', '')) !== total) {
  throw Error('Unexpected public calendar. Keep the previous artwork.');
}
const repos = JSON.parse(execFileSync('gh', ['api', '--paginate', '--slurp',
  'users/' + user + '/repos?per_page=100&type=owner'],
  {encoding:'utf8',maxBuffer:16000000})).flat().filter(r => !r.fork && !r.private).map(r => r.language);
if (!repos.length) throw Error('Missing repository data');
const counts = new Map();
for (const lang of repos) if (lang) counts.set(lang, (counts.get(lang) || 0) + 1);
const ranked = [...counts].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const languages = ranked.length > 4 ? [...ranked.slice(0,3), ['Other', ranked.slice(3).reduce((n,[,v])=>n+v,0)]] : ranked;
if (!languages.length) throw Error('Missing language data');
const named = [...counts.values()].reduce((a,b) => a+b, 0);
const months = new Map();
for (const {date,count} of days) {
  const key = date.slice(0,7);
  months.set(key, (months.get(key) || 0) + count);
}
const series = [...months].slice(-12);
const maxValue = Math.max(1, ...series.map(([,v])=>v));
const palette = ['#7ce6e1','#b49aff','#ffb598','#f98ec2'];
const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const label = (x,y,value,size,color='#f6f5ff',weight=400,anchor='start') =>
  `<text x="${x}" y="${y}" font-weight="${weight}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${escape(value)}</text>`;
const background = `<rect width="520" height="342" rx="22" fill="url(#night)"/>
<path d="M32 84H488" stroke="#4d497c"/>
<g fill="#fff1d4" opacity=".75"><circle cx="473" cy="48" r="2"/><circle cx="402" cy="34" r="1.8"/><circle cx="374" cy="50" r="1.2"/></g>
<path class="star" fill="#ffd3a8" d="M446 18q-2 11-12 12 10 2 12 12 2-10 12-12-10-1-12-12Z"/>
<path d="M0 313h32v-6h12v6h29v-9h18v9h27v-5h19v5h35v-10h27v10h35v-8h16v8h26v-5h31v5h24v-9h21v9h30v-7h19v7h23v-5h36v5h50v7H0Z" fill="#6554a0" opacity=".48"/>
<g fill="#111635"><path d="M0 316H520V320Q520 342 498 342H22Q0 342 0 320Z"/><path d="M427 319v-42h7v17h32v-17h7v42h-14v-9q0-6-9-10-9 4-9 10v9Zm-2-40q0-6 5.5-10 5.5 4 5.5 10Zm39 0q0-6 5.5-10 5.5 4 5.5 10Z" fill-rule="evenodd"/></g>
<path d="M426 285h9m30 0h9m-48 6h9m30 0h9" stroke="#141638" stroke-width="3"/>
<path class="water" d="M396 323h62m-26 6h52m-60 6h22M33 328h102m-62 6h32m197-9h28" stroke="#e994ac" stroke-width="2" stroke-linecap="round" opacity=".7"/>`;
function contributions() {
  const active = days.filter(d => d.count > 0).length;
  let streak = 0;
  // The latest calendar day may still be in progress.
  const end = days.at(-1).count ? days.length - 1 : days.length - 2;
  for (let i = end; i >= 0 && days[i].count > 0; i--) streak++;
  const points = [];
  const bars = series.map(([date,n],i) => {
    const x = 32 + i * 38;
    const height = n ? Math.max(7,Math.round(80*n/maxValue)) : 2;
    points.push([x+14, 246-height]);
    const month = new Date(date+'-01T00:00:00Z').toLocaleString('en-US',{month:'short',timeZone:'UTC'});
    let windows = '';
    for (let row = 0; row < Math.floor((height-4)/9); row++) {
      for (let col = 0; col < 3; col++) {
        if ((row + 2*col + i) % 4 === 0) continue;
        windows += `<rect x="${x+4+col*8}" y="${238-row*9}" width="4" height="4" rx=".6" fill="#ffedc4"/>`;
      }
    }
    return `<g class="bar" style="animation-delay:${i*45}ms"><title>${date} · ${n}</title>
      <rect x="${x}" y="${246-height}" width="28" height="${height}" rx="2" fill="${n?'url(#bar)':'#605d90'}"/>
      <g class="star">${windows}</g></g>` +
      (n ? '<rect x="'+(x-2)+'" y="'+(216-height)+'" width="33" height="21" rx="6" fill="#252358"/>'+label(x+14,232-height,n,16,'#f5f6ff',600,'middle') : '') +
      (i%3===0 || i===11 ? label(x+14,268,month,17,'#d1d4f6',400,'middle') : '');
  }).join('\n');
  // A single pass traces the monthly totals after the buildings rise.
  const line = 'M'+points.map(p=>p.join(' ')).join(' L');
  const trend = `<g class="trend" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="${line}" stroke="#87eada" stroke-opacity=".68" stroke-width="2.5"/>
    <path class="trace" d="${line}" pathLength="100" stroke="#f2fffa" stroke-width="3.5" opacity="0"/>
    ${points.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4" stroke="#172644" stroke-width="1.5" fill="#96fcec"/>`).join('')}
  </g>`;
  return background + label(30,39,'Contributions',29,'#fff',700) + label(30,68,'Past year · monthly trend',20,'#c3c7f9') +
    label(30,123,total.toLocaleString('en-US'),43,'#85f5e6',700) +
    label(488,119,active+' active days',21,'#edeaff',600,'end') + bars + trend +
    label(30,299,'Current streak · '+streak+(streak===1?' day':' days'),20,'#ffe1b1',600);
}
function breakdown() {
  let offset=0;
  let card=background + label(30,39,'Languages',29,'#fff',700) +
    label(30,68,'Primary language · public repos',20,'#c3c7f9');
  const circumference=2*Math.PI*71;
  for (const [i,[name,n]] of languages.entries()) {
    const len=circumference*n/named;
    const y=191+(i-(languages.length-1)/2)*42;
    card+=`<circle cx="124" cy="190" r="71" transform="rotate(-90 124 190)" fill="none" stroke="${palette[i]}" stroke-width="21" stroke-dasharray="${Math.max(.1,len-Math.min(5,len*.1))} ${circumference}" stroke-dashoffset="${-offset}"/>`;
    offset+=len;
    card+=`<circle cx="244" cy="${y-7}" r="6.5" fill="${palette[i]}"/>`+
      label(262,y,name,Math.min(21,246/name.length),'#f6f5ff',500)+label(490,y,(100*n/named).toFixed(1)+'%',21,palette[i],700,'end');
  }
  return card + `<g transform="translate(124 190)"><circle class="orbit" r="92" fill="none" stroke="#a5e6ff" stroke-width="3" stroke-dasharray="17 561" stroke-linecap="round"/></g>` +
    label(124,196,named,39,'#fff',700,'middle') + label(124,220,'repos',19,'#c3c7f9',400,'middle');
}
for (const mobile of [true,false]) {
  const w=mobile?520:1056,h=mobile?700:342;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial,Helvetica,sans-serif">
<title>${total} contributions over the past year. Primary languages of public non-fork repositories with a detected language: ${escape(languages.map(([key,v])=>key+' '+v).join(', '))}.</title>
<defs>
<linearGradient id="night" x2=".82" y2="1"><stop stop-color="#101535"/><stop offset=".73" stop-color="#28235e"/><stop offset="1" stop-color="#523377"/></linearGradient>
<linearGradient id="bar" x2="0" y2="1"><stop stop-color="#499dba"/><stop offset="1" stop-color="#6249ba"/></linearGradient>
</defs>
<style>
@keyframes reveal{from{opacity:0}to{opacity:1}}
@keyframes plot{0%{stroke-dashoffset:16;opacity:0}15%,80%{opacity:1}100%{stroke-dashoffset:-104;opacity:0}}
@keyframes rise{from{transform:scaleY(.08)}to{transform:scaleY(1)}}
@keyframes orbit{to{transform:rotate(360deg)}}
@keyframes shine{0%,100%{opacity:.4}50%{opacity:1}}
@keyframes reflect{from{transform:translateX(-6px);opacity:.35}to{transform:translateX(8px);opacity:.9}}
@media(prefers-reduced-motion:no-preference){
 .trend{animation:reveal .5s 1.3s ease-out backwards}
 .trace{animation:plot 3s 1.8s ease-in-out both;stroke-dasharray:14 124}
 .bar{transform-box:fill-box;transform-origin:center bottom;animation:rise 850ms cubic-bezier(.2,.7,.2,1) backwards}
 .orbit{animation:orbit 15s linear infinite}
 .star{animation:shine 4s ease-in-out infinite}
 .water{animation:reflect 3.8s ease-in-out alternate infinite}
}
</style>
<g>${contributions()}</g>
<g transform="translate(${mobile?'0 358':'536 0'})">${breakdown()}</g>
</svg>\n`;
  writeFileSync('assets/insights'+(mobile?'-mobile':'')+'.svg',svg);
}
console.log({total,languages});
