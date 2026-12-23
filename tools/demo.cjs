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
const denseReport=JSON.parse(read('dense.json'));
const denseScores=Object.fromEntries(Object.entries(denseReport.examples).map(([k,v])=>[k,[v.before,v.dense.after]]));
const js = 'const samples='+JSON.stringify(samples)+',scores='+JSON.stringify(scores)+',denseScores='+JSON.stringify(denseScores)+';';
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
const denseRows=[
  ['Existing coding requests',denseReport.results.existing_coding],
  ['Multilingual coding requests',denseReport.results.authored_coding],
  ['English example',denseReport.examples['dense-code']],
  ['French example',denseReport.examples['dense-fr']],
  ['Spanish example',denseReport.examples['dense-es']]
];
const denseBars=denseRows.map(([name,value],i)=>{
  const y=108+i*55, width=350, after=100*value.dense.after/value.before;
  return '<text x="32" y="'+y+'">'+name+'</text>'+
    '<rect x="348" y="'+(y-14)+'" width="'+width+'" height="16" rx="3" fill="#435165"/>'+
    '<rect x="348" y="'+(y-14)+'" width="'+(width*after/100).toFixed(1)+'" height="16" rx="3" fill="#66e4b7"/>'+
    '<text x="926" y="'+y+'" text-anchor="end">'+value.before+' → '+value.dense.after+
    ' · −'+(100-after).toFixed(1)+'%</text>';
}).join('\n');
const denseChart='<svg xmlns="http://www.w3.org/2000/svg" width="960" height="386" viewBox="0 0 960 386">'+
  '<rect width="960" height="386" rx="16" fill="#111a28"/>'+
  '<g font-family="Arial,sans-serif" fill="#f3f5fc" font-size="17">'+
  '<text x="32" y="36" font-size="23" font-weight="bold">Dense Unicode · token counts</text>'+
  '<text x="32" y="64" fill="#adbed0" font-size="14">o200k_base · each bar shows the retained share of original input · authored tests</text>'+
  denseBars+'</g></svg>\n';
fs.writeFileSync(path.join(root,'assets/dense.svg'),denseChart);
if (process.argv[2]) {
  const full = html.replace(/<script src="(plugins\/life\/[\w-]+\.js)"><\/script>/g,
    (_,file)=>'<script>'+read(file).replace(/<\/script/gi,'<\\/script')+'</script>');
  fs.writeFileSync(process.argv[2],full+'\n<!--'+read('plugins/life/LICENSE-Unicode.txt')+'-->');
}
