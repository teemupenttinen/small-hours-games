// The papers and signs, drawn by below-paper.js in a browser (needs macOS fonts). LIB=<path of the test browser module with open()> node below-paper.mjs, in this folder
// -> paper.png (make it assets/woods/below-paper.webp, quality 80) and paper.json (the table A in below.js)
const {open}=await import(process.env.LIB);import fs from 'fs';
const {page,logs,close}=await open('about:blank');await page.addScriptTag({path:'below-paper.js'});await page.evaluate(()=>Promise.all(['28px "Bradley Hand"','28px Noteworthy','28px "Marker Felt"','28px "DIN Condensed"'].map(f=>document.fonts.load(f))));
const o=await page.evaluate(()=>makePaper());fs.writeFileSync('paper.png',Buffer.from(o.png.split(',')[1],'base64'));fs.writeFileSync('paper.json',JSON.stringify(o.A));console.log(logs,JSON.stringify(o.A));await close();process.exit(0);
