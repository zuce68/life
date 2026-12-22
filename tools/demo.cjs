// Refresh the offline browser demo and optional single-file distribution.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname,'..');
const read = p => fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n');
const report = JSON.parse(read('stats.json'));
const samples = {}, scores = {};
for (const [k,v] of Object.entries(report.examples)) {
  samples[k] = read('examples/'+k+'.txt').trimEnd();
  scores[k] = [v.before,v.after];
}
const js = 'const samples='+JSON.stringify(samples)+',scores='+JSON.stringify(scores)+';';
const html = read('index.html').replace(/\/\/ GENERATED\n[\s\S]*?\/\/ END GENERATED/,
  ()=>'// GENERATED\n'+js.replace(/</g,'\\u003c')+'\n// END GENERATED');
fs.writeFileSync(path.join(root,'index.html'),html);
if (process.argv[2]) {
  const full = html.replace(/<script src="(plugins\/life\/\w+\.js)"><\/script>/g,
    (_,file)=>'<script>'+read(file).replace(/<\/script/gi,'<\\/script')+'</script>');
  fs.writeFileSync(process.argv[2],full+'\n<!--'+read('plugins/life/LICENSE-Unicode.txt')+'-->');
}
