const L=require(require('path').join(__dirname, '../../vendor/pdf-lib/pdf-lib.min.js'));
(async()=>{const d=await L.PDFDocument.create();
for (const [w,h,rot] of [[2592,1728,0],[1224,792,90]]){const p=d.addPage([w,h]); if(rot)p.setRotation(L.degrees(rot));
const f=await d.embedFont(L.StandardFonts.Helvetica);
for(let x=100;x<w;x+=200)p.drawLine({start:{x,y:50},end:{x,y:h-50},thickness:1,color:L.rgb(.6,.6,.6)});
p.drawRectangle({x:200,y:200,width:800,height:400,borderWidth:3,borderColor:L.rgb(0,0,0)});
p.drawText('PLAN ECLAIRAGE E-201 page rot '+rot,{x:220,y:650,size:30,font:f});}
require('fs').writeFileSync('test.pdf',await d.save());})();
