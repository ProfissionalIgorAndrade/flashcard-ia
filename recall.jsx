import { useState, useEffect, useRef, useCallback } from "react";

/* ═══════════════════════════════════════════════
   GLOBAL STYLES
═══════════════════════════════════════════════ */
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500;9..40,600&display=swap');
*{margin:0;padding:0;box-sizing:border-box}
:root{
  --bg:#08080e;--s1:#101018;--s2:#17172a;--s3:#1e1e34;
  --b:rgba(255,255,255,0.07);--b2:rgba(255,255,255,0.12);
  --gold:#e8b84b;--glow:rgba(232,184,75,0.12);--glow2:rgba(232,184,75,0.22);
  --text:#ede9df;--muted:#5a5a78;--muted2:#8888aa;
  --green:#34d399;--red:#f87171;--blue:#93c5fd;--purple:#c4b5fd;--orange:#fb923c;
}
body{background:var(--bg);color:var(--text);font-family:'DM Sans',sans-serif;overflow-x:hidden;-webkit-font-smoothing:antialiased}
input,textarea,select{background:var(--s2);border:1px solid var(--b2);color:var(--text);font-family:inherit;border-radius:10px;padding:11px 14px;font-size:14px;width:100%;outline:none;transition:.2s}
input:focus,textarea:focus,select:focus{border-color:var(--gold);background:var(--s3)}
textarea{resize:vertical;line-height:1.6}
::-webkit-scrollbar{width:4px}::-webkit-scrollbar-thumb{background:var(--muted);border-radius:99px}

.scene{perspective:1200px;width:100%;max-width:620px;height:320px;cursor:pointer;margin:0 auto}
.flipper{width:100%;height:100%;position:relative;transform-style:preserve-3d;transition:transform .6s cubic-bezier(.4,0,.2,1)}
.flipper.flipped{transform:rotateY(180deg)}
.face{position:absolute;inset:0;backface-visibility:hidden;border-radius:20px;display:flex;align-items:center;justify-content:center;padding:48px;font-family:'Cormorant Garamond',serif;font-size:22px;line-height:1.7;text-align:center;border:1px solid var(--b2)}
.face.front{background:linear-gradient(145deg,var(--s2),var(--s3))}
.face.back{background:linear-gradient(145deg,#141428,#1c1c36);border-color:rgba(232,184,75,.25);transform:rotateY(180deg)}
.face::after{content:'';position:absolute;inset:0;border-radius:20px;background:linear-gradient(135deg,rgba(255,255,255,.05) 0%,transparent 55%);pointer-events:none}

@keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes shimmer{0%{background-position:-600px 0}100%{background-position:600px 0}}
@keyframes timerPulse{0%,100%{opacity:1}50%{opacity:.3}}
.anim{animation:fadeUp .32s ease both}
.spin{display:inline-block;animation:spin .9s linear infinite}
.shimmer-bg{background:linear-gradient(90deg,transparent,rgba(232,184,75,.06),transparent);background-size:600px 100%;animation:shimmer 2.5s linear infinite}

.backdrop{position:fixed;inset:0;background:rgba(0,0,0,.82);backdrop-filter:blur(8px);z-index:200;display:flex;align-items:center;justify-content:center;padding:16px;animation:fadeIn .2s ease}
.modal-box{background:var(--s1);border:1px solid var(--b2);border-radius:22px;width:100%;max-width:520px;animation:fadeUp .28s ease;overflow:hidden}

.timer-arc{fill:none;stroke-width:4;stroke-linecap:round;transition:stroke-dashoffset .95s linear,stroke .3s}
.timer-urgent .timer-arc{animation:timerPulse .55s ease infinite}
.timer-urgent .timer-num{color:var(--red)!important}

.hrow{transition:.12s}.hrow:hover{background:var(--s2)!important}
.drop-zone{transition:.2s;cursor:pointer}.drop-zone.drag-over{border-color:var(--gold)!important;background:var(--glow)!important}
`;

/* ═══════════════════════════════════════════════
   SM-2 + UTILS
═══════════════════════════════════════════════ */
function sm2(card, q) {
  let { interval = 1, easeFactor = 2.5, repetitions = 0 } = card;
  if (q === 0) { interval = 1; repetitions = 0; easeFactor = Math.max(1.3, easeFactor - 0.2); }
  else {
    interval = repetitions === 0 ? 1 : repetitions === 1 ? 6 : Math.round(interval * easeFactor);
    easeFactor = Math.max(1.3, easeFactor + 0.1 - (3 - q) * (0.08 + (3 - q) * 0.02));
    repetitions++;
  }
  const due = new Date(); due.setDate(due.getDate() + interval);
  return { ...card, interval, easeFactor: +easeFactor.toFixed(2), repetitions, dueDate: due.toISOString(), lastReview: new Date().toISOString(), lastRating: ["again","hard","good","easy"][q] };
}
const isDue = c => new Date(c.dueDate) <= new Date();
const uid   = () => Math.random().toString(36).slice(2, 10);

/* ═══════════════════════════════════════════════
   STORAGE — auto-save, versioned JSON
═══════════════════════════════════════════════ */
async function loadDB() {
  try { const r = await window.storage.get("recall-v4"); return r ? JSON.parse(r.value) : null; }
  catch { return null; }
}
async function saveDB(d) {
  try { await window.storage.set("recall-v4", JSON.stringify({ ...d, version:"recall-v4", savedAt:new Date().toISOString() })); }
  catch {}
}

/* ═══════════════════════════════════════════════
   SERIALIZATION (export / import)
═══════════════════════════════════════════════ */
const CSV_HEADER = "frente;verso;deck;interval;easeFactor;repetitions;dueDate;lastReview;lastRating";

function buildExportJSON(decks, cards) {
  return JSON.stringify({ version:"recall-v4", exportedAt:new Date().toISOString(),
    decks: decks.map(d=>({id:d.id,name:d.name,icon:d.icon,color:d.color,dailyGoal:d.dailyGoal||0,cardTimer:d.cardTimer||0})),
    cards: cards.map(c=>({ id:c.id, deckId:c.deckId, deckName: decks.find(d=>d.id===c.deckId)?.name||"Importado",
      front:c.front, back:c.back, interval:c.interval, easeFactor:c.easeFactor, repetitions:c.repetitions,
      dueDate:c.dueDate, lastReview:c.lastReview||null, lastRating:c.lastRating||null }))
  }, null, 2);
}

function buildExportCSV(decks, cards) {
  const rows = cards.map(c=>{
    const name = decks.find(d=>d.id===c.deckId)?.name||"Importado";
    return [c.front,c.back,name,c.interval,c.easeFactor,c.repetitions,c.dueDate||"",c.lastReview||"",c.lastRating||""]
      .map(v=>`"${String(v).replace(/"/g,'""')}"`) .join(";");
  });
  return [CSV_HEADER,...rows].join("\n");
}

function buildExportAnki(cards) {
  return cards.map(c=>`"${c.front.replace(/"/g,'""')}";"${c.back.replace(/"/g,'""')}"`).join("\n");
}

function downloadFile(content, filename, mime) {
  const url = URL.createObjectURL(new Blob([content],{type:mime}));
  Object.assign(document.createElement("a"),{href:url,download:filename}).click();
  URL.revokeObjectURL(url);
}

function parseImport(raw, existingDecks, sep=";") {
  const isJSON = raw.trim().startsWith("{") || raw.trim().startsWith("[");
  let rows = [];
  if (isJSON) {
    const d = JSON.parse(raw);
    rows = (Array.isArray(d)?d:d.cards||[]).map(c=>({ front:c.front||"", back:c.back||"", deckName:c.deckName||c.deck||"Importado", interval:c.interval||1, easeFactor:c.easeFactor||2.5, repetitions:c.repetitions||0, dueDate:c.dueDate||new Date().toISOString(), lastReview:c.lastReview||null, lastRating:c.lastRating||null }));
  } else {
    const sc = sep==="\\t"?"\t":sep;
    rows = raw.trim().split("\n").filter(l=>l.trim()).map((line,i)=>{
      if (i===0 && line.toLowerCase().replace(/"/g,"").startsWith("frente")) return null;
      const p = line.split(sc).map(v=>v.replace(/^"|"$/g,"").replace(/""/g,'"').trim());
      if (p.length<2||!p[0]) return null;
      return { front:p[0], back:p[1]||"", deckName:p[2]||"Importado", interval:parseFloat(p[3])||1, easeFactor:parseFloat(p[4])||2.5, repetitions:parseInt(p[5])||0, dueDate:p[6]||new Date().toISOString(), lastReview:p[7]||null, lastRating:p[8]||null };
    }).filter(Boolean);
  }
  const dmap = {}; existingDecks.forEach(d=>{dmap[d.name]=d.id;});
  const newDecks = [];
  const COLS=["#f59e0b","#818cf8","#34d399","#f87171","#60a5fa","#fb923c","#a78bfa","#f472b6","#2dd4bf"];
  const ICOS=["📚","🎯","🔬","🌊","⚡","🧮","🎨","🏆","💡"]; let ci=0;
  rows.forEach(r=>{ if(!dmap[r.deckName]){ const nd={id:`deck-${uid()}`,name:r.deckName,icon:ICOS[ci%ICOS.length],color:COLS[ci%COLS.length],dailyGoal:20,cardTimer:0,createdAt:new Date().toISOString()}; dmap[r.deckName]=nd.id; newDecks.push(nd); ci++; }});
  const newCards = rows.map(r=>({id:`card-${uid()}`,deckId:dmap[r.deckName],front:r.front,back:r.back,interval:r.interval,easeFactor:r.easeFactor,repetitions:r.repetitions,dueDate:r.dueDate,lastReview:r.lastReview,lastRating:r.lastRating}));
  return {newDecks,newCards};
}

/* ═══════════════════════════════════════════════
   SEED DATA
═══════════════════════════════════════════════ */
const T0  = new Date().toISOString();
const AGO = d => new Date(Date.now()-d*86400000).toISOString();
const DECKS0 = [
  {id:"d1",name:"JavaScript",  color:"#f59e0b",icon:"⚡",dailyGoal:20,cardTimer:30,createdAt:T0},
  {id:"d2",name:"Português B2",color:"#818cf8",icon:"🌊",dailyGoal:15,cardTimer:0, createdAt:T0},
  {id:"d3",name:"Algoritmos",  color:"#34d399",icon:"🧮",dailyGoal:30,cardTimer:45,createdAt:T0},
];
const CARDS0 = [
  {id:"c1",deckId:"d1",front:"O que é closure em JavaScript?",back:"Função que mantém acesso ao escopo léxico externo mesmo após o término da função externa.",interval:1,easeFactor:2.5,repetitions:0,dueDate:T0,lastReview:null,lastRating:null},
  {id:"c2",deckId:"d1",front:"Diferença entre == e ===",back:"== compara com coerção de tipo.\n=== compara valor E tipo, sem coerção.",interval:4,easeFactor:2.6,repetitions:2,dueDate:AGO(1),lastReview:AGO(4),lastRating:"good"},
  {id:"c3",deckId:"d1",front:"O que é o Event Loop?",back:"Mecanismo que processa callbacks da fila de tarefas quando a call stack está vazia.",interval:1,easeFactor:2.5,repetitions:0,dueDate:T0,lastReview:null,lastRating:null},
  {id:"c4",deckId:"d2",front:"Subjuntivo imperfeito: 'ter'",back:"tivesse · tivesses · tivesse\ntivéssemos · tivésseis · tivessem",interval:3,easeFactor:2.5,repetitions:1,dueDate:T0,lastReview:AGO(3),lastRating:"hard"},
  {id:"c5",deckId:"d3",front:"Complexidade do QuickSort",back:"Melhor/Médio: O(n log n)\nPior caso: O(n²) — quando o pivô é sempre extremo.",interval:1,easeFactor:2.5,repetitions:0,dueDate:T0,lastReview:null,lastRating:null},
  {id:"c6",deckId:"d3",front:"O que é uma árvore AVL?",back:"BST auto-balanceável. Fator de balanceamento de cada nó: −1, 0 ou +1.",interval:6,easeFactor:2.4,repetitions:2,dueDate:AGO(2),lastReview:AGO(8),lastRating:"easy"},
];

/* ═══════════════════════════════════════════════
   SHARED UI
═══════════════════════════════════════════════ */
const Btn = ({children,onClick,variant="ghost",style,disabled,...p})=>{
  const base={padding:"9px 18px",borderRadius:10,fontWeight:500,fontSize:14,display:"inline-flex",alignItems:"center",gap:6,transition:".15s",cursor:disabled?"not-allowed":"pointer",opacity:disabled?.5:1,fontFamily:"inherit",border:"none",...style};
  const v={gold:{background:"var(--gold)",color:"#09090f"},ghost:{background:"var(--s2)",color:"var(--text)",border:"1px solid var(--b2)"},danger:{background:"rgba(248,113,113,.1)",color:"var(--red)",border:"1px solid rgba(248,113,113,.25)"},link:{background:"none",color:"var(--muted2)",padding:"6px 10px"}};
  return <button style={{...base,...v[variant]}} onClick={disabled?undefined:onClick} {...p}>{children}</button>;
};
const Label=({children})=>(<div style={{fontSize:11,fontWeight:600,color:"var(--muted2)",letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:7}}>{children}</div>);
const Surface=({children,style,...p})=>(<div style={{background:"var(--s1)",border:"1px solid var(--b)",borderRadius:16,...style}} {...p}>{children}</div>);
const Badge=({children,color="#e8b84b"})=>(<span style={{background:`${color}20`,color,fontSize:11,fontWeight:700,padding:"3px 9px",borderRadius:99,letterSpacing:"0.04em",whiteSpace:"nowrap"}}>{children}</span>);
const Chip=({label,active,color,onClick})=>(<button onClick={onClick} style={{padding:"5px 14px",borderRadius:99,fontSize:13,fontWeight:active?600:400,background:active?`${color}20`:"transparent",color:active?color:"var(--muted2)",border:`1px solid ${active?color+"40":"var(--b)"}`,cursor:"pointer",transition:".15s",fontFamily:"inherit"}}>{label}</button>);

/* ═══════════════════════════════════════════════
   SIDEBAR
═══════════════════════════════════════════════ */
const NAV=[
  {id:"dashboard",icon:"◻",label:"Dashboard"},
  {id:"cards",    icon:"⊟",label:"Cartões"},
  {id:"io",       icon:"⇅",label:"Import / Export"},
  {id:"premium",  icon:"✦",label:"Recursos Plus",isPremium:true},
];

function Sidebar({view,setView,dueCount,open}){
  return(
    <aside style={{position:"fixed",left:0,top:0,bottom:0,width:open?224:64,background:"var(--s1)",borderRight:"1px solid var(--b)",display:"flex",flexDirection:"column",transition:"width .25s ease",zIndex:100,overflow:"hidden"}}>
      <div style={{padding:"22px 16px 18px",display:"flex",alignItems:"center",gap:12,borderBottom:"1px solid var(--b)",flexShrink:0}}>
        <div style={{width:34,height:34,borderRadius:10,background:"var(--gold)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,fontSize:17,color:"#09090f",fontWeight:900}}>✦</div>
        {open&&<span style={{fontFamily:"'Cormorant Garamond',serif",fontWeight:700,fontSize:22,letterSpacing:"0.02em",whiteSpace:"nowrap"}}>Recall</span>}
      </div>
      <nav style={{padding:"10px",flex:1,display:"flex",flexDirection:"column",gap:3,overflowY:"auto"}}>
        {NAV.map(n=>{
          const active=view===n.id;
          return(
            <button key={n.id} onClick={()=>setView(n.id)} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 12px",borderRadius:10,border:"none",background:active?"var(--glow)":"transparent",color:active?"var(--gold)":"var(--muted2)",fontWeight:active?600:400,fontSize:14,cursor:"pointer",transition:".15s",whiteSpace:"nowrap",width:"100%",fontFamily:"inherit"}}>
              <span style={{fontSize:17,flexShrink:0,width:24,textAlign:"center",color:n.isPremium&&!active?"rgba(232,184,75,.45)":undefined}}>{n.icon}</span>
              {open&&<span>{n.label}</span>}
              {open&&n.id==="dashboard"&&dueCount>0&&<span style={{marginLeft:"auto",background:"var(--gold)",color:"#09090f",fontSize:10,fontWeight:700,borderRadius:99,padding:"2px 7px"}}>{dueCount}</span>}
              {open&&n.isPremium&&<span style={{marginLeft:"auto",fontSize:10,fontWeight:700,color:"var(--gold)",background:"var(--glow)",padding:"2px 6px",borderRadius:4,border:"1px solid var(--glow2)"}}>PLUS</span>}
            </button>
          );
        })}
      </nav>
      {open&&<div style={{padding:"12px 14px",borderTop:"1px solid var(--b)",fontSize:11,color:"var(--muted)",lineHeight:1.6}}>Auto-salvo · Sem limite de decks ou cartões</div>}
    </aside>
  );
}

/* ═══════════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════════ */
function Dashboard({decks,cards,startStudy,onNewDeck}){
  const due=cards.filter(isDue);
  const today=cards.filter(c=>c.lastReview&&new Date(c.lastReview)>new Date(Date.now()-86400000));
  const mastered=cards.filter(c=>(c.repetitions||0)>=4);
  const stats=[
    {label:"Para revisar",  value:due.length,      color:"var(--gold)",  icon:"◷"},
    {label:"Hoje",          value:today.length,    color:"var(--green)", icon:"✓"},
    {label:"Dominados",     value:mastered.length, color:"var(--blue)",  icon:"⬡"},
    {label:"Total",         value:cards.length,    color:"var(--purple)",icon:"⊟"},
  ];
  return(
    <div style={{padding:"40px 40px 60px",maxWidth:980,margin:"0 auto"}} className="anim">
      <div style={{marginBottom:36}}>
        <p style={{color:"var(--muted2)",fontSize:13,marginBottom:6}}>Pronto para estudar 👋</p>
        <h1 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:42,fontWeight:700,lineHeight:1.1}}>
          {due.length>0?<>{due.length} <span style={{color:"var(--gold)"}}>cartões</span> aguardam você</>:<>Em dia! <span style={{color:"var(--green)"}}>🎉</span></>}
        </h1>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:36}}>
        {stats.map(s=>(
          <Surface key={s.label} style={{padding:20,textAlign:"center"}}>
            <div style={{fontSize:20,marginBottom:10,color:s.color}}>{s.icon}</div>
            <div style={{fontSize:32,fontWeight:700,color:s.color,fontFamily:"'Cormorant Garamond',serif",lineHeight:1}}>{s.value}</div>
            <div style={{fontSize:12,color:"var(--muted2)",marginTop:6}}>{s.label}</div>
          </Surface>
        ))}
      </div>
      {due.length>0&&(
        <div style={{padding:"24px 28px",marginBottom:36,borderRadius:18,background:"var(--glow)",border:"1px solid var(--glow2)",display:"flex",alignItems:"center",justifyContent:"space-between",gap:16}}>
          <div>
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,fontWeight:600,marginBottom:4}}>Revisão Geral</div>
            <div style={{color:"var(--muted2)",fontSize:14}}>{due.length} cartões · {decks.filter(d=>cards.some(c=>c.deckId===d.id&&isDue(c))).length} deck(s)</div>
          </div>
          <Btn variant="gold" onClick={()=>startStudy(null)} style={{padding:"13px 28px",fontSize:15,fontWeight:600,flexShrink:0}}>Estudar Agora →</Btn>
        </div>
      )}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:18}}>
        <h2 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:24,fontWeight:600}}>Seus Decks</h2>
        <Btn onClick={onNewDeck} variant="ghost" style={{fontSize:13}}>+ Novo Deck</Btn>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(228px,1fr))",gap:14}}>
        {decks.map(deck=>{
          const dc=cards.filter(c=>c.deckId===deck.id);
          const dd=dc.filter(isDue);
          const pct=dc.length?Math.max(4,Math.round((dc.length-dd.length)/dc.length*100)):0;
          return(
            <Surface key={deck.id} style={{padding:22,cursor:"pointer",transition:".2s"}}
              onMouseEnter={e=>{e.currentTarget.style.borderColor=deck.color+"50";e.currentTarget.style.background="var(--s2)"}}
              onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--b)";e.currentTarget.style.background="var(--s1)"}}>
              <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",marginBottom:14}}>
                <span style={{fontSize:28}}>{deck.icon}</span>
                {dd.length>0&&<Badge color={deck.color}>{dd.length}</Badge>}
              </div>
              <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:19,fontWeight:600,marginBottom:2}}>{deck.name}</div>
              <div style={{color:"var(--muted2)",fontSize:12,marginBottom:10}}>{dc.length} cartões</div>
              <div style={{display:"flex",gap:6,marginBottom:14,flexWrap:"wrap"}}>
                {deck.dailyGoal>0&&<Badge color="var(--gold)">⏱ {deck.dailyGoal}min</Badge>}
                {deck.cardTimer>0&&<Badge color="var(--blue)">◷ {deck.cardTimer}s</Badge>}
              </div>
              <div style={{height:4,background:"var(--s3)",borderRadius:99,marginBottom:16,overflow:"hidden"}}>
                <div style={{height:"100%",width:`${pct}%`,background:deck.color,borderRadius:99,transition:".5s ease"}}/>
              </div>
              {dd.length>0
                ?<Btn variant="gold" onClick={()=>startStudy(deck.id)} style={{width:"100%",justifyContent:"center"}}>Estudar {dd.length} →</Btn>
                :<Btn variant="ghost" style={{width:"100%",justifyContent:"center",opacity:.4}}>Em dia ✓</Btn>}
            </Surface>
          );
        })}
        <div onClick={onNewDeck} style={{borderRadius:16,border:"1.5px dashed var(--b2)",padding:22,cursor:"pointer",transition:".2s",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:10,minHeight:180,color:"var(--muted)"}}
          onMouseEnter={e=>{e.currentTarget.style.borderColor="var(--gold)";e.currentTarget.style.color="var(--gold)"}}
          onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--b2)";e.currentTarget.style.color="var(--muted)"}}>
          <div style={{fontSize:28}}>+</div>
          <div style={{fontSize:13,fontWeight:500}}>Novo Deck</div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   STUDY VIEW
═══════════════════════════════════════════════ */
const RATINGS=[
  {key:"again",q:0,label:"Errei",  hint:"< 1d",color:"var(--red)"},
  {key:"hard", q:1,label:"Difícil",hint:"< 2d",color:"var(--orange)"},
  {key:"good", q:2,label:"Bom",    hint:"< 4d",color:"var(--green)"},
  {key:"easy", q:3,label:"Fácil",  hint:"< 8d",color:"var(--blue)"},
];

function TimerRing({timeLeft,total,size=58}){
  const R=(size-8)/2,CIRC=2*Math.PI*R;
  const pct=total>0?timeLeft/total:1;
  const urgent=timeLeft<=5&&timeLeft>0;
  const stroke=urgent?"var(--red)":pct>.5?"var(--green)":"var(--gold)";
  return(
    <div className={urgent?"timer-urgent":""} style={{position:"relative",width:size,height:size,flexShrink:0}}>
      <svg width={size} height={size}>
        <circle fill="none" stroke="var(--s3)" strokeWidth={4} cx={size/2} cy={size/2} r={R}/>
        <circle className="timer-arc" stroke={stroke} strokeDasharray={CIRC} strokeDashoffset={CIRC*(1-pct)} cx={size/2} cy={size/2} r={R} transform={`rotate(-90 ${size/2} ${size/2})`}/>
      </svg>
      <div className="timer-num" style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,fontWeight:700,color:stroke,transition:"color .3s"}}>{timeLeft}</div>
    </div>
  );
}

function SessionClock({startTime,goalMinutes}){
  const [elapsed,setElapsed]=useState(0);
  useEffect(()=>{const t=setInterval(()=>setElapsed(Math.floor((Date.now()-startTime)/1000)),1000);return()=>clearInterval(t);},[startTime]);
  const m=Math.floor(elapsed/60),s=elapsed%60;
  const reached=goalMinutes&&elapsed>=goalMinutes*60;
  return(
    <div style={{display:"flex",alignItems:"center",gap:9}}>
      {goalMinutes>0&&<div style={{width:64,height:3,background:"var(--s2)",borderRadius:99,overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min(100,(elapsed/(goalMinutes*60))*100)}%`,background:reached?"var(--green)":"var(--gold)",borderRadius:99,transition:"width 1s linear"}}/></div>}
      <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:15,color:reached?"var(--green)":"var(--muted2)",fontWeight:600}}>
        {reached?"✓ ":""}{String(m).padStart(2,"0")}:{String(s).padStart(2,"0")}
        {goalMinutes>0&&<span style={{opacity:.4,fontWeight:400}}> / {goalMinutes}min</span>}
      </span>
    </div>
  );
}

function StudyView({card,flipped,setFlipped,rate,index,total,done,stats,onBack,deckName,cardTimer,dailyGoal,sessionStart,sessionElapsed}){
  const [timeLeft,setTimeLeft]=useState(cardTimer||0);
  const timerRef=useRef(null);
  useEffect(()=>{
    if(!cardTimer||flipped||done)return;
    setTimeLeft(cardTimer);clearInterval(timerRef.current);
    timerRef.current=setInterval(()=>setTimeLeft(p=>{if(p<=1){clearInterval(timerRef.current);setFlipped(true);return 0;}return p-1;}),1000);
    return()=>clearInterval(timerRef.current);
  },[card?.id,cardTimer,done]);
  useEffect(()=>{if(flipped)clearInterval(timerRef.current);},[flipped]);

  if(done){
    const m=Math.floor(sessionElapsed/60),s=sessionElapsed%60;
    const gr=dailyGoal&&sessionElapsed>=dailyGoal*60;
    return(
      <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",minHeight:"calc(100vh - 40px)",padding:40}} className="anim">
        <div style={{width:80,height:80,borderRadius:"50%",background:"var(--glow)",border:"1px solid var(--glow2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:40,marginBottom:24}}>🎯</div>
        <h2 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:40,fontWeight:700,marginBottom:8}}>Sessão Concluída!</h2>
        <p style={{color:"var(--muted2)",marginBottom:28,fontSize:15}}>{total} cartões revisados</p>
        <div style={{display:"flex",gap:12,marginBottom:32,padding:"16px 24px",background:"var(--s1)",border:"1px solid var(--b)",borderRadius:14,alignItems:"center"}}>
          <div style={{textAlign:"center",paddingRight:16,borderRight:"1px solid var(--b)"}}>
            <div style={{fontSize:28,fontWeight:700,fontFamily:"'Cormorant Garamond',serif",color:"var(--gold)"}}>{String(m).padStart(2,"0")}:{String(s).padStart(2,"0")}</div>
            <div style={{fontSize:12,color:"var(--muted2)"}}>tempo de estudo</div>
          </div>
          {dailyGoal>0&&<div style={{textAlign:"center"}}><div style={{fontSize:28,fontWeight:700,fontFamily:"'Cormorant Garamond',serif",color:gr?"var(--green)":"var(--muted2)"}}>{gr?"✓":`${Math.round((sessionElapsed/(dailyGoal*60))*100)}%`}</div><div style={{fontSize:12,color:"var(--muted2)"}}>{gr?"meta atingida!":`da meta de ${dailyGoal}min`}</div></div>}
        </div>
        <div style={{display:"flex",gap:10,marginBottom:40}}>
          {RATINGS.map(r=>(
            <div key={r.key} style={{textAlign:"center",padding:"18px 22px",background:"var(--s1)",border:`1px solid ${r.color}30`,borderRadius:14}}>
              <div style={{fontSize:26,fontWeight:700,color:r.color,fontFamily:"'Cormorant Garamond',serif"}}>{stats[r.key]}</div>
              <div style={{fontSize:12,color:"var(--muted2)",marginTop:3}}>{r.label}</div>
            </div>
          ))}
        </div>
        <Btn variant="gold" onClick={onBack} style={{padding:"13px 32px",fontSize:15,fontWeight:600}}>← Voltar ao Dashboard</Btn>
      </div>
    );
  }
  if(!card)return null;
  return(
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",padding:"36px 24px"}} className="anim">
      <div style={{width:"100%",maxWidth:620,marginBottom:28}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <button onClick={onBack} style={{background:"none",border:"none",color:"var(--muted2)",fontSize:13,cursor:"pointer"}}>← Sair</button>
          <div style={{display:"flex",alignItems:"center",gap:16}}>
            <SessionClock startTime={sessionStart} goalMinutes={dailyGoal||0}/>
            <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:"var(--muted2)"}}>{deckName&&<>{deckName} · </>}{index+1}<span style={{opacity:.4}}> / {total}</span></span>
          </div>
        </div>
        <div style={{height:4,background:"var(--s2)",borderRadius:99,overflow:"hidden"}}><div style={{height:"100%",width:`${(index/total)*100}%`,background:"var(--gold)",borderRadius:99,transition:"width .4s ease"}}/></div>
      </div>
      <div style={{position:"relative",width:"100%",maxWidth:620}}>
        <div className="scene" style={{maxWidth:"100%"}} onClick={()=>!flipped&&setFlipped(true)}>
          <div className={`flipper ${flipped?"flipped":""}`}>
            <div className="face front"><div><div style={{fontSize:10,letterSpacing:"0.12em",color:"var(--muted)",textTransform:"uppercase",marginBottom:18,fontFamily:"'DM Sans',sans-serif"}}>{cardTimer?"Timer ativo · clique para revelar":"Frente · clique para revelar"}</div><div style={{whiteSpace:"pre-line"}}>{card.front}</div></div></div>
            <div className="face back"><div><div style={{fontSize:10,letterSpacing:"0.12em",color:"rgba(232,184,75,.5)",textTransform:"uppercase",marginBottom:18,fontFamily:"'DM Sans',sans-serif"}}>Resposta</div><div style={{whiteSpace:"pre-line"}}>{card.back}</div></div></div>
          </div>
        </div>
        {cardTimer>0&&!flipped&&<div style={{position:"absolute",top:14,right:14,zIndex:10}}><TimerRing timeLeft={timeLeft} total={cardTimer}/></div>}
      </div>
      {!flipped&&<p style={{color:"var(--muted)",fontSize:12,marginTop:18,letterSpacing:"0.04em"}}>{cardTimer>0?`Resposta em ${timeLeft}s — ou clique para revelar`:"Clique para revelar a resposta"}</p>}
      {flipped&&(
        <div style={{display:"flex",gap:10,marginTop:28,flexWrap:"wrap",justifyContent:"center"}} className="anim">
          {RATINGS.map(r=>(
            <button key={r.key} onClick={()=>rate(r.q)} style={{padding:"14px 22px",borderRadius:14,background:`${r.color}12`,border:`1px solid ${r.color}35`,color:r.color,fontWeight:600,fontSize:14,cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:5,transition:".15s",fontFamily:"inherit"}}
              onMouseEnter={e=>{e.currentTarget.style.background=`${r.color}25`;e.currentTarget.style.transform="translateY(-2px)"}}
              onMouseLeave={e=>{e.currentTarget.style.background=`${r.color}12`;e.currentTarget.style.transform="translateY(0)"}}>
              {r.label}<span style={{fontSize:11,opacity:.6,fontWeight:400}}>{r.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════
   CARDS VIEW
═══════════════════════════════════════════════ */
function CardsView({cards,decks,onDelete,onEdit,onAdd}){
  const [search,setSearch]=useState("");
  const [deckFilter,setDeckFilter]=useState("all");
  const [confirm,setConfirm]=useState(null);
  const filtered=cards.filter(c=>{
    if(deckFilter!=="all"&&c.deckId!==deckFilter)return false;
    if(!search)return true;
    const q=search.toLowerCase();
    return c.front.toLowerCase().includes(q)||c.back.toLowerCase().includes(q);
  });
  const RC={easy:"var(--green)",good:"var(--blue)",hard:"var(--orange)",again:"var(--red)"};
  return(
    <div style={{padding:"40px",maxWidth:980,margin:"0 auto"}} className="anim">
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:28,flexWrap:"wrap",gap:12}}>
        <h1 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:34,fontWeight:700}}>Biblioteca de Cartões</h1>
        <Btn onClick={onAdd} variant="gold" style={{fontSize:13}}>+ Novo Cartão</Btn>
      </div>
      <div style={{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap",alignItems:"center"}}>
        <input placeholder="🔍  Buscar cartões..." value={search} onChange={e=>setSearch(e.target.value)} style={{maxWidth:280}}/>
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          <Chip label="Todos" active={deckFilter==="all"} color="var(--gold)" onClick={()=>setDeckFilter("all")}/>
          {decks.map(d=><Chip key={d.id} label={`${d.icon} ${d.name}`} active={deckFilter===d.id} color={d.color} onClick={()=>setDeckFilter(d.id)}/>)}
        </div>
      </div>
      <div style={{padding:"11px 18px",background:"var(--s1)",border:"1px solid var(--b)",borderRadius:10,marginBottom:18,display:"flex",gap:16,fontSize:13}}>
        <span style={{color:"var(--muted2)"}}>{filtered.length} cartões</span>
        <span style={{color:"var(--muted)"}}>·</span>
        <span style={{color:"var(--gold)"}}>{filtered.filter(isDue).length} pendentes</span>
        <span style={{color:"var(--muted)"}}>·</span>
        <span style={{color:"var(--green)"}}>{filtered.filter(c=>c.repetitions>0).length} estudados</span>
      </div>
      <Surface style={{overflow:"hidden"}}>
        {filtered.length===0?(
          <div style={{padding:56,textAlign:"center"}}><div style={{fontSize:36,marginBottom:12,opacity:.4}}>⊟</div><div style={{color:"var(--muted2)",marginBottom:20}}>Nenhum cartão encontrado.</div><Btn onClick={onAdd} variant="gold">+ Adicionar Cartão</Btn></div>
        ):filtered.map((card,i)=>{
          const deck=decks.find(d=>d.id===card.deckId);
          return(
            <div key={card.id} className="hrow" style={{display:"flex",alignItems:"center",gap:12,padding:"13px 20px",borderBottom:i<filtered.length-1?"1px solid var(--b)":"none",background:"transparent"}}>
              <div style={{width:8,height:8,borderRadius:"50%",background:deck?.color||"var(--muted)",flexShrink:0}}/>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontWeight:500,marginBottom:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontSize:14}}>{card.front}</div>
                <div style={{color:"var(--muted2)",fontSize:12,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{card.back}</div>
              </div>
              {deck&&<Badge color={deck.color}>{deck.icon} {deck.name}</Badge>}
              {card.lastRating&&<Badge color={RC[card.lastRating]}>{card.lastRating}</Badge>}
              <div style={{flexShrink:0,minWidth:60,textAlign:"right"}}>{isDue(card)?<Badge color="var(--gold)">Pendente</Badge>:<span style={{fontSize:12,color:"var(--muted2)"}}>em {card.interval}d</span>}</div>
              <div style={{display:"flex",gap:2,flexShrink:0}}>
                {[{icon:"✏",action:()=>onEdit(card),hc:"var(--blue)"},{icon:"✕",action:()=>setConfirm(card.id),hc:"var(--red)"}].map(btn=>(
                  <button key={btn.icon} onClick={btn.action} style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",padding:6,borderRadius:6,fontSize:14,transition:".15s"}}
                    onMouseEnter={e=>e.currentTarget.style.color=btn.hc} onMouseLeave={e=>e.currentTarget.style.color="var(--muted)"}>{btn.icon}</button>
                ))}
              </div>
            </div>
          );
        })}
      </Surface>
      {confirm&&(
        <div className="backdrop" onClick={()=>setConfirm(null)}>
          <div className="modal-box" style={{padding:32,maxWidth:380}} onClick={e=>e.stopPropagation()}>
            <div style={{fontSize:32,marginBottom:12}}>🗑</div>
            <h3 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,marginBottom:8}}>Excluir cartão?</h3>
            <p style={{color:"var(--muted2)",fontSize:14,marginBottom:24}}>Esta ação não pode ser desfeita. O progresso SM-2 será perdido.</p>
            <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}><Btn variant="ghost" onClick={()=>setConfirm(null)}>Cancelar</Btn><Btn variant="danger" onClick={()=>{onDelete(confirm);setConfirm(null)}}>Excluir</Btn></div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════
   IMPORT / EXPORT VIEW
═══════════════════════════════════════════════ */
function IOView({decks,cards,onMerge,onReplace}){
  const [tab,setTab]=useState("import");
  const [importSub,setImportSub]=useState("drop");
  const [sep,setSep]=useState(";");
  const [rawText,setRawText]=useState("");
  const [filename,setFilename]=useState("");
  const [preview,setPreview]=useState(null);
  const [parseErr,setParseErr]=useState("");
  const [mergeMode,setMergeMode]=useState("merge");
  const [successMsg,setSuccessMsg]=useState("");
  const [drag,setDrag]=useState(false);
  const fileRef=useRef();
  const [exportFmt,setExportFmt]=useState("json");
  const [exportFilter,setExportFilter]=useState("all");
  const [showPrev,setShowPrev]=useState(false);

  const doParse=useCallback((raw)=>{
    setParseErr("");setPreview(null);
    if(!raw.trim())return;
    try{
      const r=parseImport(raw,decks,sep);
      if(!r.newCards.length){setParseErr("Nenhum cartão encontrado. Verifique o formato e o separador.");return;}
      setPreview(r);
    }catch(e){setParseErr("Erro ao processar: "+e.message);}
  },[sep,decks]);

  const handleFile=f=>{if(!f)return;setFilename(f.name);const r=new FileReader();r.onload=e=>{setRawText(e.target.result);doParse(e.target.result);};r.readAsText(f);};

  const doImport=()=>{
    if(!preview)return;
    const{newDecks,newCards}=preview;
    if(mergeMode==="replace"){onReplace(newDecks,newCards);setSuccessMsg(`✓ Substituição completa: ${newCards.length} cartões, ${newDecks.length} deck(s).`);}
    else{
      const keys=new Set(cards.map(c=>`${c.front}||${c.deckId}`));
      const fresh=newCards.filter(c=>!keys.has(`${c.front}||${c.deckId}`));
      onMerge(newDecks,fresh);
      setSuccessMsg(`✓ ${fresh.length} cartões importados${newCards.length-fresh.length>0?` · ${newCards.length-fresh.length} duplicata(s) ignorada(s)`:""}${newDecks.length>0?` · ${newDecks.length} deck(s) criado(s)`:""}.`);
    }
    setPreview(null);setRawText("");setFilename("");
  };

  const filtered=cards.filter(c=>{
    if(exportFilter==="due")return isDue(c);
    if(exportFilter==="mastered")return(c.repetitions||0)>=4;
    if(exportFilter==="new")return(c.repetitions||0)===0;
    if(exportFilter==="studied")return(c.repetitions||0)>0;
    return true;
  });

  const doExport=()=>{
    const ts=new Date().toISOString().slice(0,10);
    if(exportFmt==="json")downloadFile(buildExportJSON(decks,filtered),`recall-${ts}.json`,"application/json");
    if(exportFmt==="csv") downloadFile(buildExportCSV(decks,filtered), `recall-${ts}.csv`, "text/csv");
    if(exportFmt==="anki")downloadFile(buildExportAnki(filtered),      `recall-anki-${ts}.txt`,"text/plain");
  };

  const prevText=exportFmt==="json"?buildExportJSON(decks,filtered.slice(0,2)):exportFmt==="csv"?buildExportCSV(decks,filtered.slice(0,4)):buildExportAnki(filtered.slice(0,4));
  const EFMTS=[{id:"json",icon:"{ }",label:"JSON",desc:"Backup completo · progresso SM-2",color:"var(--blue)"},{id:"csv",icon:"≡",label:"CSV",desc:"Excel · Google Sheets",color:"var(--green)"},{id:"anki",icon:"🎴",label:"Anki",desc:"Frente;verso para o Anki",color:"var(--purple)"}];
  const EFILTS=[{id:"all",l:`Todos (${cards.length})`},{id:"due",l:`Pendentes (${cards.filter(isDue).length})`},{id:"mastered",l:`Dominados (${cards.filter(c=>(c.repetitions||0)>=4).length})`},{id:"new",l:`Novos (${cards.filter(c=>(c.repetitions||0)===0).length})`},{id:"studied",l:`Estudados (${cards.filter(c=>(c.repetitions||0)>0).length})`}];

  return(
    <div style={{padding:"40px 40px 60px",maxWidth:900,margin:"0 auto"}} className="anim">
      <div style={{marginBottom:28}}>
        <h1 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:36,fontWeight:700,marginBottom:6}}>Import / Export</h1>
        <p style={{color:"var(--muted2)",fontSize:14,lineHeight:1.7,maxWidth:580}}>Todo o progresso — intervalo, repetições, avaliações — viaja junto com os cartões. Importe ou exporte a qualquer momento, sem precisar de banco de dados.</p>
      </div>
      <div style={{padding:"13px 18px",background:"var(--glow)",border:"1px solid var(--glow2)",borderRadius:12,marginBottom:28,fontSize:13,color:"var(--muted2)"}}>
        ⇅ Auto-salvo: <strong style={{color:"var(--text)"}}>{cards.length} cartões</strong> em <strong style={{color:"var(--text)"}}>{decks.length} deck(s)</strong>
      </div>
      <div style={{display:"flex",gap:4,background:"var(--s1)",border:"1px solid var(--b)",borderRadius:12,padding:4,marginBottom:28,width:"fit-content"}}>
        {[{id:"import",l:"⇣ Importar"},{id:"export",l:"⇡ Exportar"}].map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} style={{padding:"9px 24px",borderRadius:9,border:"none",fontFamily:"inherit",fontSize:14,fontWeight:tab===t.id?600:400,background:tab===t.id?"var(--s2)":"transparent",color:tab===t.id?"var(--gold)":"var(--muted2)",cursor:"pointer",transition:".15s"}}>{t.l}</button>
        ))}
      </div>

      {tab==="import"&&(
        <div className="anim">
          {successMsg&&<div style={{padding:"12px 16px",background:"rgba(52,211,153,.1)",border:"1px solid rgba(52,211,153,.25)",borderRadius:10,marginBottom:18,display:"flex",justifyContent:"space-between",alignItems:"center"}}><span style={{color:"var(--green)",fontSize:14}}>{successMsg}</span><button onClick={()=>setSuccessMsg("")} style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",fontSize:16}}>✕</button></div>}
          <div style={{display:"flex",gap:6,marginBottom:20}}>
            {[{id:"drop",l:"📂 Arquivo"},{id:"paste",l:"✍ Colar texto"},{id:"guide",l:"📋 Formato"}].map(t=>(
              <button key={t.id} onClick={()=>setImportSub(t.id)} style={{padding:"7px 16px",borderRadius:8,border:`1px solid ${importSub===t.id?"var(--gold)":"var(--b)"}`,background:importSub===t.id?"var(--glow)":"transparent",color:importSub===t.id?"var(--gold)":"var(--muted2)",fontFamily:"inherit",fontSize:13,fontWeight:importSub===t.id?600:400,cursor:"pointer",transition:".15s"}}>{t.l}</button>
            ))}
          </div>

          {importSub==="drop"&&(
            <div className="anim">
              <div className={`drop-zone${drag?" drag-over":""}`} style={{border:"1.5px dashed var(--b2)",borderRadius:14,padding:"48px 24px",textAlign:"center",background:"var(--s1)"}}
                onClick={()=>fileRef.current.click()}
                onDragOver={e=>{e.preventDefault();setDrag(true)}}
                onDragLeave={()=>setDrag(false)}
                onDrop={e=>{e.preventDefault();setDrag(false);handleFile(e.dataTransfer.files[0])}}>
                <input ref={fileRef} type="file" accept=".csv,.json,.txt" style={{display:"none"}} onChange={e=>handleFile(e.target.files[0])}/>
                <div style={{fontSize:40,marginBottom:14,color:drag?"var(--gold)":"var(--muted)"}}>⇣</div>
                <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,fontWeight:600,marginBottom:8,color:drag?"var(--gold)":"var(--text)"}}>{drag?"Solte aqui":"Arraste ou clique para selecionar"}</div>
                <div style={{color:"var(--muted2)",fontSize:13}}>Formatos: <strong>.json</strong> (Recall nativo) · <strong>.csv</strong> · <strong>.txt</strong></div>
                {filename&&<div style={{marginTop:14,fontSize:13,color:"var(--gold)"}}>📄 {filename}</div>}
              </div>
            </div>
          )}

          {importSub==="paste"&&(
            <div className="anim">
              <div style={{marginBottom:12}}>
                <Label>Separador CSV</Label>
                <select value={sep} onChange={e=>{setSep(e.target.value);if(rawText)doParse(rawText)}} style={{maxWidth:240}}>
                  <option value=";">Ponto e vírgula (;)</option>
                  <option value=",">Vírgula (,)</option>
                  <option value="\\t">Tab</option>
                  <option value="|">Pipe (|)</option>
                </select>
              </div>
              <textarea value={rawText} onChange={e=>{setRawText(e.target.value);doParse(e.target.value)}}
                placeholder={"O que é closure?;Função que retém escopo externo;JavaScript\nDiferença == e ===;== tem coerção, === não tem;JavaScript"}
                style={{fontFamily:"monospace",fontSize:13,minHeight:160}}/>
            </div>
          )}

          {importSub==="guide"&&(
            <div className="anim" style={{display:"flex",flexDirection:"column",gap:14}}>
              <Surface style={{padding:20}}>
                <div style={{fontSize:12,fontWeight:700,color:"var(--gold)",textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:10}}>CSV — Simples</div>
                <pre style={{background:"var(--s3)",borderRadius:9,padding:"12px 14px",fontSize:12.5,color:"var(--muted2)",lineHeight:2,overflowX:"auto"}}>{"frente;verso;deck (deck é opcional)\nO que é closure?;Função que retém escopo externo;JavaScript"}</pre>
              </Surface>
              <Surface style={{padding:20}}>
                <div style={{fontSize:12,fontWeight:700,color:"var(--blue)",textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:10}}>CSV — Com progresso SM-2 completo</div>
                <pre style={{background:"var(--s3)",borderRadius:9,padding:"12px 14px",fontSize:12.5,color:"var(--muted2)",lineHeight:2,overflowX:"auto"}}>{CSV_HEADER}</pre>
                <div style={{fontSize:12,color:"var(--muted)",marginTop:8}}>✓ Restaura exatamente o estado de revisão de cada cartão</div>
              </Surface>
              <Surface style={{padding:20}}>
                <div style={{fontSize:12,fontWeight:700,color:"var(--green)",textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:10}}>JSON — Formato nativo Recall</div>
                <pre style={{background:"var(--s3)",borderRadius:9,padding:"12px 14px",fontSize:12.5,color:"var(--muted2)",lineHeight:1.9,overflowX:"auto"}}>{'{ "version":"recall-v4", "decks":[...], "cards":[...] }'}</pre>
                <div style={{fontSize:12,color:"var(--muted)",marginTop:8}}>✓ Melhor formato para backup e migração completa</div>
              </Surface>
              <div style={{padding:"12px 16px",background:"var(--glow)",border:"1px solid var(--glow2)",borderRadius:10,fontSize:13,color:"var(--muted2)"}}>
                💡 Campos de progresso são <strong style={{color:"var(--text)"}}>opcionais</strong>. Um CSV simples com só frente e verso funciona perfeitamente — os cartões começam do zero.
              </div>
            </div>
          )}

          {parseErr&&<div style={{marginTop:14,padding:"10px 14px",background:"rgba(248,113,113,.08)",border:"1px solid rgba(248,113,113,.2)",borderRadius:9,color:"var(--red)",fontSize:13}}>⚠ {parseErr}</div>}

          {preview&&(
            <div style={{marginTop:22}} className="anim">
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14,flexWrap:"wrap",gap:10}}>
                <div style={{fontFamily:"'Cormorant Garamond',serif",fontWeight:600,fontSize:20}}>
                  Prévia — <span style={{color:"var(--gold)"}}>{preview.newCards.length} cartões</span>
                  {preview.newDecks.length>0&&<span style={{color:"var(--muted2)",fontSize:14,fontWeight:400}}> · {preview.newDecks.length} deck(s) novos</span>}
                </div>
                <div style={{display:"flex",gap:6}}>
                  {[{v:"merge",l:"Mesclar"},{v:"replace",l:"Substituir tudo"}].map(o=>(
                    <button key={o.v} onClick={()=>setMergeMode(o.v)} style={{padding:"7px 14px",borderRadius:8,border:`1px solid ${mergeMode===o.v?"var(--gold)":"var(--b)"}`,background:mergeMode===o.v?"var(--glow)":"transparent",color:mergeMode===o.v?"var(--gold)":"var(--muted2)",fontFamily:"inherit",fontSize:13,fontWeight:mergeMode===o.v?600:400,cursor:"pointer",transition:".15s"}}>{o.l}</button>
                  ))}
                </div>
              </div>
              <Surface style={{overflow:"hidden",marginBottom:14}}>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr auto auto",padding:"9px 18px",background:"var(--s3)",borderBottom:"1px solid var(--b)",fontSize:11,fontWeight:600,color:"var(--muted2)",textTransform:"uppercase",letterSpacing:"0.06em",gap:12}}>
                  <span>Frente</span><span>Verso</span><span>Deck</span><span>Progresso</span>
                </div>
                {preview.newCards.slice(0,8).map((c,i)=>{
                  const dn=[...decks,...preview.newDecks].find(d=>d.id===c.deckId)?.name||"?";
                  return(
                    <div key={i} className="hrow" style={{display:"grid",gridTemplateColumns:"1fr 1fr auto auto",gap:12,padding:"11px 18px",borderBottom:i<Math.min(7,preview.newCards.length-1)?"1px solid var(--b)":"none",fontSize:13,alignItems:"center"}}>
                      <span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontWeight:500}}>{c.front}</span>
                      <span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",color:"var(--muted2)"}}>{c.back}</span>
                      <Badge color="var(--muted2)">{dn}</Badge>
                      <Badge color={c.repetitions>0?"var(--green)":"var(--muted)"}>{c.repetitions>0?`×${c.repetitions}`:"Novo"}</Badge>
                    </div>
                  );
                })}
                {preview.newCards.length>8&&<div style={{padding:"10px 18px",color:"var(--muted2)",fontSize:12,background:"var(--s2)"}}>+ {preview.newCards.length-8} cartões adicionais</div>}
              </Surface>
              {mergeMode==="replace"&&<div style={{padding:"10px 14px",background:"rgba(248,113,113,.07)",border:"1px solid rgba(248,113,113,.2)",borderRadius:9,marginBottom:14,fontSize:13,color:"var(--red)"}}>⚠ Modo substituir: os {cards.length} cartões e {decks.length} decks atuais serão removidos.</div>}
              <Btn variant="gold" onClick={doImport} style={{padding:"12px 28px",fontWeight:700,fontSize:14}}>⇣ Importar {preview.newCards.length} cartões {mergeMode==="replace"?"(substituir)":"(mesclar)"}</Btn>
            </div>
          )}
        </div>
      )}

      {tab==="export"&&(
        <div className="anim">
          {cards.length===0?(
            <Surface style={{padding:"56px 40px",textAlign:"center"}}><div style={{fontSize:36,marginBottom:12,opacity:.4}}>⇡</div><div style={{color:"var(--muted2)"}}>Nenhum cartão para exportar ainda.</div></Surface>
          ):(
            <>
              <div style={{marginBottom:22}}>
                <Label>Seus decks</Label>
                <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                  {decks.map(d=>{const dc=cards.filter(c=>c.deckId===d.id),dd=dc.filter(isDue);return(
                    <div key={d.id} style={{padding:"9px 14px",background:"var(--s2)",border:"1px solid var(--b)",borderRadius:9,fontSize:13,display:"flex",alignItems:"center",gap:8}}>
                      <span>{d.icon}</span><span style={{fontWeight:500}}>{d.name}</span><span style={{color:"var(--muted2)"}}>{dc.length}</span>
                      {dd.length>0&&<Badge color="var(--gold)">{dd.length}</Badge>}
                    </div>
                  );})}
                </div>
              </div>
              <div style={{marginBottom:22}}>
                <Label>Formato</Label>
                <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10}}>
                  {EFMTS.map(f=>(
                    <button key={f.id} onClick={()=>setExportFmt(f.id)} style={{padding:"16px",borderRadius:12,cursor:"pointer",textAlign:"left",fontFamily:"inherit",background:exportFmt===f.id?"var(--s3)":"var(--s2)",border:`1px solid ${exportFmt===f.id?f.color+"60":"var(--b)"}`,transition:".15s"}}>
                      <div style={{fontSize:22,marginBottom:10,color:exportFmt===f.id?f.color:"var(--muted)"}}>{f.icon}</div>
                      <div style={{fontFamily:"'Cormorant Garamond',serif",fontWeight:700,fontSize:17,color:exportFmt===f.id?"var(--text)":"var(--muted2)",marginBottom:3}}>{f.label}</div>
                      <div style={{fontSize:12,color:"var(--muted)",lineHeight:1.4}}>{f.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div style={{marginBottom:22}}>
                <Label>Filtrar cartões</Label>
                <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                  {EFILTS.map(f=><Chip key={f.id} label={f.l} active={exportFilter===f.id} color="var(--gold)" onClick={()=>setExportFilter(f.id)}/>)}
                </div>
              </div>
              <Surface style={{padding:"14px 18px",marginBottom:20}}>
                <div style={{fontSize:12.5,color:"var(--muted2)",lineHeight:1.8}}>
                  <strong style={{color:"var(--text)"}}>Campos exportados: </strong>frente · verso · deck · <span style={{color:"var(--gold)"}}>interval · easeFactor · repetitions · dueDate · lastReview · lastRating</span>
                  {exportFmt==="anki"&&<span style={{color:"var(--orange)"}}> · (Anki: apenas frente e verso)</span>}
                </div>
              </Surface>
              <button onClick={()=>setShowPrev(p=>!p)} style={{background:"none",border:"none",color:"var(--muted2)",fontSize:13,cursor:"pointer",display:"flex",alignItems:"center",gap:6,marginBottom:14,fontFamily:"inherit"}}>
                <span style={{transform:showPrev?"rotate(90deg)":"rotate(0)",transition:".2s",display:"inline-block"}}>›</span>
                {showPrev?"Ocultar prévia":"Ver prévia do arquivo"}
              </button>
              {showPrev&&<div className="anim" style={{marginBottom:20}}><pre style={{background:"var(--s3)",border:"1px solid var(--b)",borderRadius:10,padding:"14px 16px",fontSize:12,color:"var(--muted2)",overflowX:"auto",lineHeight:1.8,maxHeight:220,overflowY:"auto"}}>{prevText}{filtered.length>4&&`\n... +${filtered.length-4} registros`}</pre></div>}
              <div style={{display:"flex",alignItems:"center",gap:14,flexWrap:"wrap"}}>
                <Btn variant="gold" onClick={doExport} style={{padding:"12px 28px",fontWeight:700,fontSize:14}}>⇡ Baixar {filtered.length} cartões (.{exportFmt})</Btn>
                <span style={{fontSize:12,color:"var(--muted2)"}}>
                  {exportFmt==="json"&&"✓ Progresso SM-2 completo preservado"}
                  {exportFmt==="csv" &&"✓ Compatível com Excel e Google Sheets"}
                  {exportFmt==="anki"&&"✓ Pronto para importar no Anki"}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════
   PREMIUM VIEW
═══════════════════════════════════════════════ */
function PremiumView({decks,onAddCards}){
  const [aiText,setAiText]=useState("");
  const [deckId,setDeckId]=useState(decks[0]?.id||"");
  const [loading,setLoading]=useState(false);
  const [aiErr,setAiErr]=useState("");
  const [aiPreview,setAiPreview]=useState(null);
  const [aiOk,setAiOk]=useState(0);

  const generate=async()=>{
    if(!aiText.trim()||!deckId)return;
    setLoading(true);setAiErr("");setAiPreview(null);
    try{
      const res=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"claude-sonnet-4-20250514",max_tokens:1000,system:`Você é especialista em criar flashcards para repetição espaçada. Analise o texto, extraia 6 a 14 conceitos importantes e crie flashcards didáticos. Retorne APENAS JSON puro sem markdown: {"cards":[{"front":"pergunta clara","back":"resposta concisa"},...]}`,messages:[{role:"user",content:`Crie flashcards:\n\n${aiText}`}]})});
      const data=await res.json();
      const raw=data.content?.find(b=>b.type==="text")?.text||"";
      const parsed=JSON.parse(raw.replace(/```json|```/g,"").trim());
      setAiPreview(parsed.cards||[]);
    }catch(e){setAiErr("Erro ao gerar. Verifique sua conexão e tente novamente.");}
    setLoading(false);
  };

  const addGenerated=()=>{
    if(!aiPreview)return;
    onAddCards(aiPreview.map(c=>({id:`card-${uid()}`,deckId,front:c.front,back:c.back,interval:1,easeFactor:2.5,repetitions:0,dueDate:new Date().toISOString(),lastReview:null,lastRating:null})));
    setAiOk(aiPreview.length);setAiPreview(null);setAiText("");
  };

  const LOCKED=[
    {icon:"📊",title:"Analytics avançados",desc:"Gráficos de retenção, curva do esquecimento e heatmap de atividade."},
    {icon:"🎨",title:"Temas personalizados",desc:"Customize cores, tipografia e visual com temas exclusivos."},
    {icon:"🔔",title:"Lembretes inteligentes",desc:"Notificações baseadas no seu padrão de estudo e agenda."},
    {icon:"📱",title:"Sync multi-dispositivo",desc:"Dados sincronizados entre todos os seus dispositivos automaticamente."},
  ];

  return(
    <div style={{padding:"40px 40px 60px",maxWidth:900,margin:"0 auto"}} className="anim">
      <div style={{marginBottom:32}}>
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}><span style={{color:"var(--gold)",fontSize:20}}>✦</span><h1 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:36,fontWeight:700}}>Recursos <span style={{color:"var(--gold)"}}>Plus</span></h1></div>
        <p style={{color:"var(--muted2)",fontSize:14}}>Funcionalidades premium que elevam sua experiência de aprendizado.</p>
      </div>

      {/* AI Generator */}
      <div style={{marginBottom:28}}>
        <div style={{padding:"18px 24px",background:"var(--glow)",border:"1px solid var(--glow2)",borderRadius:"14px 14px 0 0",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div style={{display:"flex",alignItems:"center",gap:12}}>
            <div style={{width:38,height:38,borderRadius:10,background:"var(--gold)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:17,color:"#09090f"}}>✦</div>
            <div><div style={{fontFamily:"'Cormorant Garamond',serif",fontWeight:700,fontSize:20}}>Geração de Cartões por IA</div><div style={{fontSize:13,color:"var(--muted2)"}}>Cole qualquer texto — a IA extrai os conceitos automaticamente</div></div>
          </div>
          <Badge color="var(--gold)">PLUS</Badge>
        </div>
        <Surface style={{borderRadius:"0 0 14px 14px",borderTop:"none",padding:24}}>
          {aiOk>0&&<div style={{padding:"12px 16px",background:"rgba(52,211,153,.1)",border:"1px solid rgba(52,211,153,.25)",borderRadius:10,marginBottom:18,display:"flex",justifyContent:"space-between",alignItems:"center"}}><span style={{color:"var(--green)",fontSize:14}}>✓ {aiOk} cartões adicionados!</span><button onClick={()=>setAiOk(0)} style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",fontSize:16}}>✕</button></div>}
          <div style={{marginBottom:16}}>
            <Label>Deck de destino</Label>
            <select value={deckId} onChange={e=>setDeckId(e.target.value)} disabled={!decks.length} style={{maxWidth:280}}>
              {decks.map(d=><option key={d.id} value={d.id}>{d.icon} {d.name}</option>)}
              {!decks.length&&<option>Crie um deck primeiro</option>}
            </select>
          </div>
          <Label>Texto de origem</Label>
          <textarea value={aiText} onChange={e=>setAiText(e.target.value)} placeholder={"Cole aqui um artigo, capítulo de livro, anotações de aula, transcrição...\n\nA IA identificará os conceitos mais importantes e criará flashcards prontos para revisão espaçada."} style={{minHeight:200,marginBottom:16,fontSize:13.5,lineHeight:1.7}}/>
          {aiErr&&<div style={{color:"var(--red)",fontSize:13,marginBottom:14,padding:"9px 13px",background:"rgba(248,113,113,.08)",borderRadius:8,border:"1px solid rgba(248,113,113,.18)"}}>⚠ {aiErr}</div>}
          <Btn variant="gold" onClick={generate} disabled={!aiText.trim()||loading||!decks.length} style={{gap:10,fontWeight:700}}>
            {loading?<><span className="spin">◌</span> Analisando texto...</>:"✦ Gerar Flashcards com IA"}
          </Btn>
          {aiPreview&&(
            <div style={{marginTop:24}} className="anim">
              <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:20,fontWeight:600,marginBottom:14}}><span style={{color:"var(--gold)"}}>{aiPreview.length} cartões</span> gerados — revise antes de adicionar</div>
              <Surface style={{overflow:"hidden",marginBottom:16}}>
                {aiPreview.map((c,i)=>(
                  <div key={i} className="hrow" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,padding:"13px 18px",borderBottom:i<aiPreview.length-1?"1px solid var(--b)":"none",fontSize:13}}>
                    <div style={{fontWeight:500}}>{c.front}</div>
                    <div style={{color:"var(--muted2)"}}>{c.back}</div>
                  </div>
                ))}
              </Surface>
              <div style={{display:"flex",gap:10}}>
                <Btn variant="gold" onClick={addGenerated} style={{fontWeight:700}}>+ Adicionar {aiPreview.length} cartões</Btn>
                <Btn variant="ghost" onClick={()=>setAiPreview(null)}>Descartar</Btn>
              </div>
            </div>
          )}
        </Surface>
      </div>

      {/* Pricing */}
      <div style={{padding:"28px 32px",background:"var(--s1)",border:"1px solid var(--glow2)",borderRadius:18,marginBottom:28,display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:24}}>
        <div>
          <div style={{fontFamily:"'Cormorant Garamond',serif",fontWeight:700,fontSize:28,marginBottom:4}}>Recall <span style={{color:"var(--gold)"}}>Plus</span></div>
          <div style={{display:"flex",alignItems:"baseline",gap:8,marginBottom:8}}><span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:40,fontWeight:700,color:"var(--gold)"}}>R$19</span><span style={{color:"var(--muted2)",fontSize:14}}>/mês</span><Badge color="var(--green)">7 dias grátis</Badge></div>
          <div style={{fontSize:13,color:"var(--muted2)"}}>Cancele a qualquer momento · Sem cobranças no trial</div>
        </div>
        <Btn variant="gold" style={{padding:"14px 32px",fontSize:16,fontWeight:700}}>Começar trial gratuito →</Btn>
      </div>

      {/* Locked features */}
      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,fontWeight:600,marginBottom:16}}>Também incluídos no Plus</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:14}}>
        {LOCKED.map(f=>(
          <Surface key={f.title} style={{padding:22,position:"relative",overflow:"hidden"}}>
            <div className="shimmer-bg" style={{position:"absolute",inset:0,pointerEvents:"none",opacity:.5}}/>
            <div style={{position:"relative"}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}><span style={{fontSize:24}}>{f.icon}</span><span style={{fontSize:16,color:"var(--muted)"}}>🔒</span></div>
              <div style={{fontFamily:"'Cormorant Garamond',serif",fontWeight:600,fontSize:17,marginBottom:6}}>{f.title}</div>
              <div style={{fontSize:13,color:"var(--muted2)",lineHeight:1.5}}>{f.desc}</div>
            </div>
          </Surface>
        ))}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   MODALS
═══════════════════════════════════════════════ */
function CardModal({card,decks,onSave,onClose}){
  const [front,setFront]=useState(card?.front||"");
  const [back,setBack]=useState(card?.back||"");
  const [deckId,setDeckId]=useState(card?.deckId||decks[0]?.id||"");
  return(
    <div className="backdrop" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal-box" style={{padding:32}}>
        <h2 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:26,fontWeight:700,marginBottom:24}}>{card?"Editar Cartão":"Novo Cartão"}</h2>
        <div style={{marginBottom:14}}><Label>Deck</Label><select value={deckId} onChange={e=>setDeckId(e.target.value)}>{decks.map(d=><option key={d.id} value={d.id}>{d.icon} {d.name}</option>)}</select></div>
        <div style={{marginBottom:14}}><Label>Frente</Label><textarea value={front} onChange={e=>setFront(e.target.value)} placeholder="Pergunta ou conceito..."/></div>
        <div style={{marginBottom:26}}><Label>Verso</Label><textarea value={back} onChange={e=>setBack(e.target.value)} placeholder="Resposta ou explicação..."/></div>
        <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn variant="gold" disabled={!front||!back||!deckId} onClick={()=>front&&back&&deckId&&onSave({...card,front,back,deckId})}>{card?"Salvar":"Criar Cartão"}</Btn></div>
      </div>
    </div>
  );
}

const ICONS_LIST=["⚡","🌊","🧮","📚","🎯","🔬","🎨","🏆","💡","🌍","🔤","🎵","🧬","⚗","🏛","🌿","🦋","🚀","🎲","🏔"];
const COLORS_LIST=["#f59e0b","#818cf8","#34d399","#f87171","#60a5fa","#fb923c","#a78bfa","#f472b6","#2dd4bf","#facc15","#e879f9","#4ade80"];
const GOAL_OPTS=[5,10,15,20,30,45,60];
const TIMER_OPTS=[{v:0,l:"Sem timer"},{v:15,l:"15s"},{v:30,l:"30s"},{v:45,l:"45s"},{v:60,l:"1min"},{v:90,l:"1:30"}];

function DeckModal({onSave,onClose}){
  const [name,setName]=useState("");
  const [icon,setIcon]=useState("⚡");
  const [color,setColor]=useState("#f59e0b");
  const [dailyGoal,setDailyGoal]=useState(20);
  const [cardTimer,setCardTimer]=useState(0);
  return(
    <div className="backdrop" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal-box" style={{padding:32,maxWidth:500,maxHeight:"90vh",overflowY:"auto"}}>
        <h2 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:26,fontWeight:700,marginBottom:24}}>Novo Deck</h2>
        <div style={{marginBottom:14}}><Label>Nome</Label><input value={name} onChange={e=>setName(e.target.value)} placeholder="ex: Inglês B2, Cálculo, React..."/></div>
        <div style={{marginBottom:14}}><Label>Ícone</Label><div style={{display:"flex",gap:7,flexWrap:"wrap"}}>{ICONS_LIST.map(ic=><button key={ic} onClick={()=>setIcon(ic)} style={{width:38,height:38,borderRadius:8,fontSize:18,background:icon===ic?"var(--glow)":"var(--s2)",border:`1px solid ${icon===ic?"var(--gold)":"var(--b)"}`,cursor:"pointer",transition:".15s"}}>{ic}</button>)}</div></div>
        <div style={{marginBottom:22}}><Label>Cor</Label><div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{COLORS_LIST.map(c=><button key={c} onClick={()=>setColor(c)} style={{width:26,height:26,borderRadius:"50%",background:c,border:"none",cursor:"pointer",outline:color===c?`3px solid ${c}`:"none",outlineOffset:2,transition:".15s"}}/>)}</div></div>
        <div style={{borderTop:"1px solid var(--b)",margin:"0 -32px 20px",padding:"20px 32px 0"}}>
          <div style={{fontSize:12,fontWeight:600,color:"var(--gold)",textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:16}}>⏱ Tempo de Estudo</div>
          <div style={{marginBottom:14}}><Label>Meta diária</Label><div style={{display:"flex",gap:7,flexWrap:"wrap"}}>{GOAL_OPTS.map(v=><button key={v} onClick={()=>setDailyGoal(v)} style={{padding:"7px 12px",borderRadius:8,fontSize:13,background:dailyGoal===v?"var(--glow)":"var(--s2)",border:`1px solid ${dailyGoal===v?"var(--gold)":"var(--b)"}`,color:dailyGoal===v?"var(--gold)":"var(--muted2)",cursor:"pointer",transition:".15s",fontFamily:"inherit",fontWeight:dailyGoal===v?600:400}}>{v}min</button>)}</div></div>
          <div style={{marginBottom:24}}><Label>Timer por cartão</Label><div style={{display:"flex",gap:7,flexWrap:"wrap"}}>{TIMER_OPTS.map(t=><button key={t.v} onClick={()=>setCardTimer(t.v)} style={{padding:"7px 12px",borderRadius:8,fontSize:13,background:cardTimer===t.v?"rgba(147,197,253,.1)":"var(--s2)",border:`1px solid ${cardTimer===t.v?"rgba(147,197,253,.4)":"var(--b)"}`,color:cardTimer===t.v?"var(--blue)":"var(--muted2)",cursor:"pointer",transition:".15s",fontFamily:"inherit",fontWeight:cardTimer===t.v?600:400}}>{t.l}</button>)}</div><div style={{fontSize:12,color:"var(--muted)",marginTop:7}}>{cardTimer>0?`Anel de ${cardTimer}s por cartão — ao zerar, resposta revelada automaticamente.`:"Sem limite de tempo por cartão."}</div></div>
        </div>
        <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn variant="gold" disabled={!name} onClick={()=>name&&onSave({name,icon,color,dailyGoal,cardTimer})}>Criar Deck</Btn></div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   ROOT APP
═══════════════════════════════════════════════ */
export default function App(){
  const [decks,setDecks]=useState([]);
  const [cards,setCards]=useState([]);
  const [view,setView]=useState("dashboard");
  const [sidebarOpen,setSidebarOpen]=useState(true);
  const [loaded,setLoaded]=useState(false);

  const [studyQueue,setStudyQueue]=useState([]);
  const [studyIndex,setStudyIndex]=useState(0);
  const [isFlipped,setIsFlipped]=useState(false);
  const [studyDone,setStudyDone]=useState(false);
  const [studyStats,setStudyStats]=useState({again:0,hard:0,good:0,easy:0});
  const [studyDeckId,setStudyDeckId]=useState(null);
  const [sessionStart,setSessionStart]=useState(null);
  const [sessionElapsed,setSessionElapsed]=useState(0);
  const sessionRef=useRef(null);

  const [showCardModal,setShowCardModal]=useState(false);
  const [editCard,setEditCard]=useState(null);
  const [showDeckModal,setShowDeckModal]=useState(false);

  useEffect(()=>{
    (async()=>{ const d=await loadDB(); setDecks(d?.decks||DECKS0); setCards(d?.cards||CARDS0); setLoaded(true); })();
  },[]);

  useEffect(()=>{ if(loaded) saveDB({decks,cards}); },[decks,cards,loaded]);

  const startStudy=deckId=>{
    const queue=deckId?cards.filter(c=>c.deckId===deckId&&isDue(c)):cards.filter(isDue);
    if(!queue.length)return;
    setStudyQueue([...queue].sort(()=>Math.random()-.5));
    setStudyIndex(0);setIsFlipped(false);setStudyDone(false);
    setStudyStats({again:0,hard:0,good:0,easy:0});
    setStudyDeckId(deckId);
    const t0=Date.now();setSessionStart(t0);setSessionElapsed(0);
    clearInterval(sessionRef.current);
    sessionRef.current=setInterval(()=>setSessionElapsed(Math.floor((Date.now()-t0)/1000)),1000);
    setView("study");
  };

  const rate=q=>{
    const card=studyQueue[studyIndex];
    setCards(prev=>prev.map(c=>c.id===card.id?sm2(card,q):c));
    const key=["again","hard","good","easy"][q];
    setStudyStats(prev=>({...prev,[key]:prev[key]+1}));
    if(studyIndex+1>=studyQueue.length){clearInterval(sessionRef.current);setStudyDone(true);}
    else{setStudyIndex(p=>p+1);setIsFlipped(false);}
  };

  const addDeck=d=>setDecks(prev=>[...prev,{...d,id:`deck-${uid()}`,createdAt:new Date().toISOString()}]);
  const addCard=c=>setCards(prev=>[...prev,{...c,id:`card-${uid()}`,interval:1,easeFactor:2.5,repetitions:0,dueDate:new Date().toISOString(),lastReview:null,lastRating:null}]);
  const updCard=c=>setCards(prev=>prev.map(x=>x.id===c.id?c:x));
  const delCard=id=>setCards(prev=>prev.filter(c=>c.id!==id));

  const handleMerge=(newDecks,newCards)=>{
    setDecks(prev=>{const ids=new Set(prev.map(d=>d.id));return[...prev,...newDecks.filter(d=>!ids.has(d.id))];});
    setCards(prev=>[...prev,...newCards]);
  };
  const handleReplace=(newDecks,newCards)=>{setDecks(newDecks);setCards(newCards);};

  const ml=sidebarOpen?224:64;
  const studyDeck=studyDeckId?decks.find(d=>d.id===studyDeckId):null;

  if(!loaded)return(<div style={{background:"var(--bg)",height:"100vh",display:"flex",alignItems:"center",justifyContent:"center"}}><style>{CSS}</style><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:28,color:"var(--gold)"}}>✦ Recall</div></div>);

  return(
    <div style={{background:"var(--bg)",minHeight:"100vh"}}>
      <style>{CSS}</style>
      <Sidebar view={view} setView={setView} dueCount={cards.filter(isDue).length} open={sidebarOpen}/>
      <button onClick={()=>setSidebarOpen(o=>!o)} style={{position:"fixed",left:sidebarOpen?202:42,top:26,zIndex:150,background:"var(--s2)",border:"1px solid var(--b2)",borderRadius:8,width:26,height:26,cursor:"pointer",color:"var(--muted2)",fontSize:14,display:"flex",alignItems:"center",justifyContent:"center",transition:"left .25s ease"}}>
        {sidebarOpen?"‹":"›"}
      </button>
      <div style={{marginLeft:ml,transition:"margin-left .25s ease",minHeight:"100vh"}}>
        {view==="dashboard"&&<Dashboard decks={decks} cards={cards} startStudy={startStudy} onNewDeck={()=>setShowDeckModal(true)}/>}
        {view==="study"&&studyQueue.length>0&&(
          <StudyView card={studyQueue[studyIndex]} flipped={isFlipped} setFlipped={setIsFlipped} rate={rate} index={studyIndex} total={studyQueue.length} done={studyDone} stats={studyStats} onBack={()=>{clearInterval(sessionRef.current);setView("dashboard");}} deckName={studyDeck?.name||null} cardTimer={studyDeck?.cardTimer||0} dailyGoal={studyDeck?.dailyGoal||0} sessionStart={sessionStart} sessionElapsed={sessionElapsed}/>
        )}
        {view==="cards"&&<CardsView cards={cards} decks={decks} onDelete={delCard} onEdit={c=>setEditCard(c)} onAdd={()=>setShowCardModal(true)}/>}
        {view==="io"&&<IOView decks={decks} cards={cards} onMerge={handleMerge} onReplace={handleReplace}/>}
        {view==="premium"&&<PremiumView decks={decks} onAddCards={newCards=>setCards(prev=>[...prev,...newCards])}/>}
      </div>
      {(showCardModal||editCard)&&<CardModal card={editCard} decks={decks} onSave={c=>{if(editCard)updCard(c);else addCard(c);setShowCardModal(false);setEditCard(null);}} onClose={()=>{setShowCardModal(false);setEditCard(null);}}/>}
      {showDeckModal&&<DeckModal onSave={d=>{addDeck(d);setShowDeckModal(false);}} onClose={()=>setShowDeckModal(false)}/>}
    </div>
  );
}
