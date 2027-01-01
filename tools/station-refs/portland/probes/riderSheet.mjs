import sharp from 'sharp'
// riderSheet.mjs OUT W DIR : every place a row, every view a pair main | PR
const [out,W,dir]=process.argv.slice(2),w=+W,h=Math.round(w*9/16),T=30,G=14,V=[['left','seat, left window'],['right','seat, right window'],['chase','chase'],['high','high']],K=['0.6','3.3','5.0','6.1','9.6','11.3'],o=[]
for(const [r,k] of K.entries())for(const [c,[v,n]] of V.entries())for(const [s,d] of ['main','now'].entries()){const left=c*(2*w+4+G)+s*(w+4),top=r*(h+T);o.push({input:await sharp(`${dir}/${d}/${k}/scan-${(+k).toFixed(3)}-1300-${v}.jpg`).resize(w,h,{fit:'fill'}).toBuffer(),left,top:top+T},{input:Buffer.from(`<svg width="${w}" height="${T}"><text x="6" y="21" font-family="Helvetica" font-size="18" fill="${s?'#8fd6a0':'#fff'}">${s?'PR 916':'main'}: km ${k}, ${n}</text></svg>`),left,top})}
await sharp({create:{width:4*(2*w+4+G)-G,height:K.length*(h+T),channels:3,background:'#181a1c'}}).composite(o).jpeg({quality:88}).toFile(out)
