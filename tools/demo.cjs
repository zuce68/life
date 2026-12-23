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
const labels={diff:'Git diff', records:'JSON fields', window:'Stack trace', demo:'Filtered log', lines:'Source lines', short:'One word'};
const rows=Object.entries(labels);
const scale=500/Math.max(...rows.map(([k])=>scores[k][0]));
const bars=rows.map(([key,label],i)=>{
  const [before,after]=scores[key];
  const y=106+48*i;
  return '<text x="34" y="'+y+'" fill="#f3f5fc">'+label+'</text>'+
    '<rect x="250" y="'+(y-15)+'" width="'+(scale*before).toFixed(1)+'" height="16" rx="3" fill="#435165"/>'+
    '<rect x="250" y="'+(y-15)+'" width="'+(scale*after).toFixed(1)+'" height="16" rx="3" fill="#66e4b7"/>'+
    '<text x="924" y="'+y+'" text-anchor="end" fill="#f3f5fc">'+before+' → '+after+'</text>';
}).join('\n');
const chart=read('assets/measure.svg').split('<text x="34" y="106"')[0]+bars+'</g></svg>\n';
fs.writeFileSync(path.join(root,'assets/measure.svg'),chart);
if (process.argv[2]) {
  const full = html.replace(/<script src="(plugins\/life\/\w+\.js)"><\/script>/g,
    (_,file)=>'<script>'+read(file).replace(/<\/script/gi,'<\\/script')+'</script>');
  fs.writeFileSync(process.argv[2],full+'\n<!--'+read('plugins/life/LICENSE-Unicode.txt')+'-->');
}
