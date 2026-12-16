// One-off build helper: copies the bundled open-licence fonts into public/fonts so nothing loads from a CDN.
import fs from 'node:fs'; import path from 'node:path';
const LIST = {
  'montserrat':['Montserrat',[400,600,700,900],[400]], 'poppins':['Poppins',[400,600,700,800]], 'inter':['Inter',[400,600,700,900]],
  'playfair-display':['Playfair Display',[400,700,900],[400,700]], 'cinzel':['Cinzel',[400,700,900]],
  'cormorant-garamond':['Cormorant Garamond',[400,600,700],[400,600]], 'bebas-neue':['Bebas Neue',[400]], 'oswald':['Oswald',[400,600,700]],
  'orbitron':['Orbitron',[400,700,900]], 'limelight':['Limelight',[400]], 'monoton':['Monoton',[400]], 'great-vibes':['Great Vibes',[400]],
  'josefin-sans':['Josefin Sans',[400,600,700]], 'dm-serif-display':['DM Serif Display',[400],[400]],
  'noto-sans-tamil':['Noto Sans Tamil',[400,700]], 'noto-sans-sc':['Noto Sans SC',[400,700]], 'noto-sans-jp':['Noto Sans JP',[400,700]], 'noto-sans-kr':['Noto Sans KR',[400,700]] };
const RANGE = { latin:'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  'latin-ext':'U+0100-0130,U+0132-0151,U+0154-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0',
  tamil:'U+0964-0965,U+0B82-0BFA,U+200C-200D,U+20B9,U+25CC', 'chinese-simplified':'U+2E80-2FDF,U+3000-303F,U+3400-4DBF,U+4E00-9FFF,U+F900-FAFF,U+FF00-FFEF',
  japanese:'U+3000-30FF,U+31F0-31FF,U+4E00-9FFF,U+FF00-FFEF', korean:'U+1100-11FF,U+3130-318F,U+A960-A97F,U+AC00-D7FF' };
const SUB = { 'noto-sans-tamil':['tamil'], 'noto-sans-sc':['chinese-simplified'], 'noto-sans-jp':['japanese'], 'noto-sans-kr':['korean'] };
let css='/* Bundled open-licence (OFL) fonts. Served locally, no CDN. */\n', lic='';
for (const [pkg,[fam,ws,its=[]]] of Object.entries(LIST)) {
  const dir=`node_modules/@fontsource/${pkg}`;
  for (const sub of SUB[pkg]||['latin','latin-ext']) for (const [style,arr] of [['normal',ws],['italic',its]]) for (const w of arr) {
    const f=`${pkg}-${sub}-${w}-${style}.woff2`, src=path.join(dir,'files',f); if(!fs.existsSync(src)){console.log('missing',f);continue}
    fs.copyFileSync(src,'public/fonts/'+f);
    css+=`@font-face{font-family:'${fam}';font-style:${style};font-weight:${w};font-display:block;src:url(/fonts/${f}) format('woff2');unicode-range:${RANGE[sub]}}\n`;
  }
  const l=path.join(dir,'LICENSE'); if(fs.existsSync(l)) lic+=`===== ${fam} =====\n${fs.readFileSync(l,'utf8')}\n\n`;
}
fs.writeFileSync('public/fonts/fonts.css',css); fs.writeFileSync('public/fonts/LICENSES.txt',lic);
