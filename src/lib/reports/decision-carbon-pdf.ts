import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { buildCarbonPortfolio, CarbonSelection } from "@/lib/business-overview";

export async function buildDecisionCarbonPdf({portfolio,selection,company,facilityLabel,demo,generatedAt}:{portfolio:ReturnType<typeof buildCarbonPortfolio>;selection:CarbonSelection;company:string;facilityLabel:string;demo:boolean;generatedAt:string}) {
  const doc=await PDFDocument.create();
  const regular=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const page=doc.addPage([595.28,841.89]);
  const color=rgb(.12,.16,.13),muted=rgb(.36,.43,.38),green=rgb(.27,.49,.2),light=rgb(.93,.96,.91);
  const safe=(text:string)=>Array.from(text.replace(/₂/g,"2").replace(/₃/g,"3").replace(/[\r\n\t]/g," ")).map(c=>{try{regular.encodeText(c);return c;}catch{return "?";}}).join("");
  const draw=(text:string,x:number,y:number,size=10,isBold=false,c=color,max=499)=>{
    const font=isBold?bold:regular;let s=safe(text);
    if(font.widthOfTextAtSize(s,size)>max){while(s.length>1&&font.widthOfTextAtSize(s+"...",size)>max)s=s.slice(0,-1);s+="...";}
    page.drawText(s,{x,y,size,font,color:c});
  };
  const fmt=(n:number|null)=>n===null?"Not calculated":n.toLocaleString("en-IE",{minimumFractionDigits:2,maximumFractionDigits:3})+" tCO2e";
  const basis=selection.basis==="location_based"?"Location-based":selection.basis==="market_based"?"Market-based":"Other recorded methods";
  page.drawRectangle({x:0,y:833,width:595.28,height:9,color:rgb(.51,.84,.33)});
  let logoOffset=0;
  try {const r=await fetch("/logo-mark.png");if(r.ok){const im=await doc.embedPng(await r.arrayBuffer());page.drawImage(im,{x:48,y:773,width:30,height:30});logoOffset=39;}} catch { /* Wordmark is retained if icon cannot be loaded. */ }
  draw("Qlimwelt",48+logoOffset,788,17,true,green);
  draw("Recorded carbon inventory",48,745,23,true);
  draw(demo?"ILLUSTRATIVE DEMO - NOT COMPANY DATA":"DRAFT - NOT ASSURED OR CERTIFIED",48,721,10,true,green);
  draw(company,48,695,13,true);
  draw("Generated UTC: "+generatedAt,48,676,9,false,muted);
  draw("Selection: "+(selection.year==="all"?"All recorded years":selection.year)+" | "+facilityLabel+" | "+(selection.scope==="all"?"All scopes":selection.scope),48,658,10);
  draw("Scope 2 basis: "+basis,48,641,10);
  page.drawRectangle({x:48,y:557,width:499,height:65,color:light});
  draw("CALCULATED RECORDED EMISSIONS",62,600,9,true,green);
  draw(fmt(portfolio.total),62,572,23,true);
  let y=533;
  draw("Scope breakdown",48,y,13,true);y-=23;
  for(const r of portfolio.scopeRows){draw(r.scope.replace("scope","Scope ")+" ("+r.records+" records)",48,y,10);draw(fmt(r.tonnes),365,y,10,true, color,182);y-=22;}
  y-=7;draw("Evidence and calculation checks",48,y,13,true);y-=22;
  draw("Records in selection: "+portfolio.rows.length+"   |   Evidence marked verified: "+portfolio.verifiedCount,48,y,10);y-=19;
  draw("Estimated records: "+portfolio.estimatedCount+"   |   Review flags: "+portfolio.qualityReviewCount,48,y,10);y-=19;
  draw("Invalid calculations: "+portfolio.invalidCount+"   |   Other Scope 2 basis excluded: "+portfolio.excludedBasis,48,y,10);y-=21;
  draw("Largest recorded categories",48,y,13,true);y-=22;
  for(const r of portfolio.categories.slice(0,4)){draw(r.name,48,y,10,false,color,302);draw(fmt(r.tonnes),365,y,10,true,color,182);y-=19;}
  if(portfolio.categories.length>4){draw("Top 4 of "+portfolio.categories.length+" categories. Full rows in the inventory CSV.",48,y,9,false,muted);y-=17;}
  y-=10;
  draw("Interpretation",48,y,11,true);y-=18;
  for(const line of [
    "Inventory only; missing sources or excluded records are not zero emissions.",
    "Calculated totals exclude invalid inputs; flagged factors with numeric inputs may remain.",
    "Scope 2 methods are not added together; coverage and duplicates must be reviewed.",
    "Evidence status does not certify calculations or compliance. No supplier master totals are added.",
    "Full record identifiers, exact source labels and factors are available in the inventory CSV."
  ]){draw(line,48,y,9,false,muted);y-=15;}
  page.drawLine({start:{x:48,y:45},end:{x:547,y:45},thickness:.7,color:light});
  draw("Qlimwelt | Recorded emissions summary",48,29,8,false,muted);
  draw("1 / 1",516,29,8,false,muted);
  return await doc.save();
}
