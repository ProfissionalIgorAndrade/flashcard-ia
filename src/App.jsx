import { useState, useEffect, useRef, useCallback } from "react";

/* ═══════════════════════════════════════════════════════════
   CSS
═══════════════════════════════════════════════════════════ */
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

.scene{perspective:1200px;width:100%;max-width:620px;height:300px;cursor:pointer;margin:0 auto}
.flipper{width:100%;height:100%;position:relative;transform-style:preserve-3d;transition:transform .6s cubic-bezier(.4,0,.2,1)}
.flipper.flipped{transform:rotateY(180deg)}
.face{position:absolute;inset:0;backface-visibility:hidden;border-radius:20px;display:flex;align-items:center;justify-content:center;padding:44px;font-family:'Cormorant Garamond',serif;font-size:20px;line-height:1.7;text-align:center;border:1px solid var(--b2)}
.face.front{background:linear-gradient(145deg,var(--s2),var(--s3))}
.face.back{background:linear-gradient(145deg,#141428,#1c1c36);border-color:rgba(232,184,75,.25);transform:rotateY(180deg)}
.face::after{content:'';position:absolute;inset:0;border-radius:20px;background:linear-gradient(135deg,rgba(255,255,255,.05) 0%,transparent 55%);pointer-events:none}

@keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes shimmer{0%{background-position:-600px 0}100%{background-position:600px 0}}
@keyframes timerPulse{0%,100%{opacity:1}50%{opacity:.3}}
@keyframes loginIn{from{opacity:0;transform:translateY(24px) scale(.97)}to{opacity:1;transform:none}}
.anim{animation:fadeUp .32s ease both}
.spin{display:inline-block;animation:spin .9s linear infinite}
.shimmer-bg{background:linear-gradient(90deg,transparent,rgba(232,184,75,.06),transparent);background-size:600px 100%;animation:shimmer 2.5s linear infinite}

.backdrop{position:fixed;inset:0;background:rgba(0,0,0,.85);backdrop-filter:blur(10px);z-index:200;display:flex;align-items:center;justify-content:center;padding:16px;animation:fadeIn .2s ease}
.modal-box{background:var(--s1);border:1px solid var(--b2);border-radius:22px;width:100%;max-width:520px;animation:fadeUp .28s ease;overflow:hidden}

.timer-arc{fill:none;stroke-width:4;stroke-linecap:round;transition:stroke-dashoffset .95s linear,stroke .3s}
.timer-urgent .timer-arc{animation:timerPulse .55s ease infinite}
.timer-urgent .timer-num{color:var(--red)!important}

.hrow{transition:.12s}.hrow:hover{background:var(--s2)!important}
.drop-zone{transition:.2s;cursor:pointer}.drop-zone.drag-over{border-color:var(--gold)!important;background:var(--glow)!important}
.deck-card{transition:.2s}.deck-card:hover .deck-acts{opacity:1!important}

/* Cloze blanks */
.cloze-blank{display:inline-block;min-width:56px;border-bottom:2.5px solid var(--gold);margin:0 3px;color:transparent;vertical-align:bottom}
.cloze-answer{color:var(--green);font-weight:600;margin:0 3px;border-bottom:2px solid var(--green)}
`;

/* ═══════════════════════════════════════════════════════════
   SM-2 + UTILS
═══════════════════════════════════════════════════════════ */
function sm2(card, q) {
  let { interval=1, easeFactor=2.5, repetitions=0 } = card;
  if (q===0) { interval=1; repetitions=0; easeFactor=Math.max(1.3,easeFactor-0.2); }
  else {
    interval = repetitions===0?1:repetitions===1?6:Math.round(interval*easeFactor);
    easeFactor = Math.max(1.3, easeFactor+0.1-(3-q)*(0.08+(3-q)*0.02));
    repetitions++;
  }
  const due = new Date(); due.setDate(due.getDate()+interval);
  return {...card, interval, easeFactor:+easeFactor.toFixed(2), repetitions, dueDate:due.toISOString(), lastReview:new Date().toISOString(), lastRating:["again","hard","good","easy"][q]};
}
const isDue = c => new Date(c.dueDate) <= new Date();
const uid   = () => Math.random().toString(36).slice(2,10);

// Cloze helpers
function clozeDisplay(text) {
  return text.replace(/\{\{([^}]+)\}\}/g, (_, w) => `__BLANK__${w}__END__`);
}
function clozeAnswers(text) {
  const m = []; text.replace(/\{\{([^}]+)\}\}/g, (_,w)=>m.push(w)); return m;
}
function ClozeText({ text, revealed }) {
  const parts = text.split(/\{\{([^}]+)\}\}/);
  return (
    <span>
      {parts.map((p, i) =>
        i%2===1
          ? revealed
            ? <span key={i} className="cloze-answer">{p}</span>
            : <span key={i} className="cloze-blank">{p}</span>
          : <span key={i}>{p}</span>
      )}
    </span>
  );
}

/* ═══════════════════════════════════════════════════════════
   STORAGE — localStorage
═══════════════════════════════════════════════════════════ */
const DB_KEY   = "recall-v4";
const USER_KEY = "recall-user";

function loadUser()  { try { const r=localStorage.getItem(USER_KEY); return r?JSON.parse(r):null; } catch{return null;} }
function saveUser(u) { try { localStorage.setItem(USER_KEY,JSON.stringify(u)); } catch{} }
function loadDB()    { try { const r=localStorage.getItem(DB_KEY); return r?JSON.parse(r):null; } catch{return null;} }
function saveDB(d)   { try { localStorage.setItem(DB_KEY,JSON.stringify({...d,version:"recall-v4",savedAt:new Date().toISOString()})); } catch{} }

/* ═══════════════════════════════════════════════════════════
   SERIALIZATION — JSON only, full backup
═══════════════════════════════════════════════════════════ */
function buildBackupJSON(decks, cards) {
  return JSON.stringify({
    version:"recall-v4", exportedAt:new Date().toISOString(),
    decks: decks.map(d=>({...d})),
    cards: cards.map(c=>({...c, deckName: decks.find(x=>x.id===c.deckId)?.name||"" })),
  }, null, 2);
}
function downloadFile(content, filename, mime) {
  const url=URL.createObjectURL(new Blob([content],{type:mime}));
  Object.assign(document.createElement("a"),{href:url,download:filename}).click();
  URL.revokeObjectURL(url);
}

/* ═══════════════════════════════════════════════════════════
   SHARED UI
═══════════════════════════════════════════════════════════ */
const Btn=({children,onClick,variant="ghost",style,disabled,...p})=>{
  const base={padding:"9px 18px",borderRadius:10,fontWeight:500,fontSize:14,display:"inline-flex",alignItems:"center",gap:6,transition:".15s",cursor:disabled?"not-allowed":"pointer",opacity:disabled?.5:1,fontFamily:"inherit",border:"none",...style};
  const v={gold:{background:"var(--gold)",color:"#09090f"},ghost:{background:"var(--s2)",color:"var(--text)",border:"1px solid var(--b2)"},danger:{background:"rgba(248,113,113,.1)",color:"var(--red)",border:"1px solid rgba(248,113,113,.25)"},link:{background:"none",color:"var(--muted2)",padding:"6px 10px"}};
  return <button style={{...base,...v[variant]}} onClick={disabled?undefined:onClick} {...p}>{children}</button>;
};
const Label=({children})=><div style={{fontSize:11,fontWeight:600,color:"var(--muted2)",letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:7}}>{children}</div>;
const Surface=({children,style,...p})=><div style={{background:"var(--s1)",border:"1px solid var(--b)",borderRadius:16,...style}} {...p}>{children}</div>;
const Badge=({children,color="#e8b84b"})=><span style={{background:`${color}20`,color,fontSize:11,fontWeight:700,padding:"3px 9px",borderRadius:99,letterSpacing:"0.04em",whiteSpace:"nowrap"}}>{children}</span>;
const Chip=({label,active,color,onClick})=><button onClick={onClick} style={{padding:"5px 14px",borderRadius:99,fontSize:13,fontWeight:active?600:400,background:active?`${color}20`:"transparent",color:active?color:"var(--muted2)",border:`1px solid ${active?color+"40":"var(--b)"}`,cursor:"pointer",transition:".15s",fontFamily:"inherit"}}>{label}</button>;

const TYPE_META = {
  classic:  { label:"Clássico",       color:"var(--muted2)",  icon:"⊟" },
  cloze:    { label:"Lacuna",         color:"var(--purple)",  icon:"⬚" },
  multiple: { label:"Múltipla Escolha",color:"var(--blue)",   icon:"⊞" },
};

/* ═══════════════════════════════════════════════════════════
   LOGIN SCREEN
═══════════════════════════════════════════════════════════ */
function LoginScreen({ onLogin }) {
  const [name, setName] = useState("");
  const ref = useRef();
  useEffect(() => { ref.current?.focus(); }, []);
  const submit = () => {
    const n = name.trim();
    if (!n) return;
    saveUser({ name: n });
    onLogin(n);
  };
  return (
    <div style={{ minHeight:"100vh", background:"var(--bg)", display:"flex", alignItems:"center", justifyContent:"center", padding:24 }}>
      <style>{CSS}</style>
      <div style={{ width:"100%", maxWidth:400, animation:"loginIn .5s ease both" }}>
        {/* Logo */}
        <div style={{ textAlign:"center", marginBottom:48 }}>
          <div style={{ width:64, height:64, borderRadius:18, background:"var(--gold)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:30, color:"#09090f", margin:"0 auto 20px" }}>✦</div>
          <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:42, fontWeight:700, letterSpacing:"-0.01em", lineHeight:1 }}>Recall</div>
          <div style={{ color:"var(--muted2)", fontSize:14, marginTop:8 }}>Sua plataforma de repetição espaçada</div>
        </div>

        {/* Card */}
        <div style={{ background:"var(--s1)", border:"1px solid var(--b2)", borderRadius:20, padding:32 }}>
          <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:24, fontWeight:600, marginBottom:6 }}>Bem-vindo(a)! 👋</div>
          <div style={{ color:"var(--muted2)", fontSize:14, marginBottom:24 }}>Como devemos te chamar?</div>
          <input ref={ref} value={name} onChange={e=>setName(e.target.value)}
            onKeyDown={e=>e.key==="Enter"&&submit()}
            placeholder="Seu nome..." style={{ marginBottom:16, fontSize:16 }} />
          <Btn variant="gold" onClick={submit} disabled={!name.trim()} style={{ width:"100%", justifyContent:"center", padding:"13px", fontSize:15, fontWeight:700 }}>
            Começar a estudar →
          </Btn>
        </div>

        <div style={{ textAlign:"center", marginTop:20, fontSize:12, color:"var(--muted)" }}>
          Seus dados ficam salvos localmente no navegador
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SIDEBAR
═══════════════════════════════════════════════════════════ */
const NAV=[
  {id:"dashboard",icon:"◻",label:"Dashboard"},
  {id:"cards",    icon:"⊟",label:"Cartões"},
  {id:"io",       icon:"⇅",label:"Import / Export"},
  {id:"premium",  icon:"✦",label:"Recursos Plus",isPremium:true},
];

function Sidebar({ view, setView, dueCount, open, userName }) {
  return (
    <aside style={{ position:"fixed", left:0, top:0, bottom:0, width:open?224:64, background:"var(--s1)", borderRight:"1px solid var(--b)", display:"flex", flexDirection:"column", transition:"width .25s ease", zIndex:100, overflow:"hidden" }}>
      <div style={{ padding:"20px 16px 16px", display:"flex", alignItems:"center", gap:12, borderBottom:"1px solid var(--b)", flexShrink:0 }}>
        <div style={{ width:34, height:34, borderRadius:10, background:"var(--gold)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, fontSize:17, color:"#09090f", fontWeight:900 }}>✦</div>
        {open && <span style={{ fontFamily:"'Cormorant Garamond',serif", fontWeight:700, fontSize:22, letterSpacing:"0.02em", whiteSpace:"nowrap" }}>Recall</span>}
      </div>
      <nav style={{ padding:"10px", flex:1, display:"flex", flexDirection:"column", gap:3, overflowY:"auto" }}>
        {NAV.map(n => {
          const active = view===n.id;
          return (
            <button key={n.id} onClick={()=>setView(n.id)} style={{ display:"flex", alignItems:"center", gap:12, padding:"10px 12px", borderRadius:10, border:"none", background:active?"var(--glow)":"transparent", color:active?"var(--gold)":"var(--muted2)", fontWeight:active?600:400, fontSize:14, cursor:"pointer", transition:".15s", whiteSpace:"nowrap", width:"100%", fontFamily:"inherit" }}>
              <span style={{ fontSize:17, flexShrink:0, width:24, textAlign:"center", color:n.isPremium&&!active?"rgba(232,184,75,.4)":undefined }}>{n.icon}</span>
              {open && <span>{n.label}</span>}
              {open && n.id==="dashboard" && dueCount>0 && <span style={{ marginLeft:"auto", background:"var(--gold)", color:"#09090f", fontSize:10, fontWeight:700, borderRadius:99, padding:"2px 7px" }}>{dueCount}</span>}
              {open && n.isPremium && <span style={{ marginLeft:"auto", fontSize:10, fontWeight:700, color:"var(--gold)", background:"var(--glow)", padding:"2px 6px", borderRadius:4, border:"1px solid var(--glow2)" }}>PLUS</span>}
            </button>
          );
        })}
      </nav>
      {open && userName && (
        <div style={{ padding:"12px 14px", borderTop:"1px solid var(--b)", display:"flex", alignItems:"center", gap:10 }}>
          <div style={{ width:28, height:28, borderRadius:"50%", background:"var(--glow)", border:"1px solid var(--glow2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, color:"var(--gold)", flexShrink:0, fontWeight:700 }}>{userName[0].toUpperCase()}</div>
          <span style={{ fontSize:13, color:"var(--muted2)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{userName}</span>
        </div>
      )}
    </aside>
  );
}

/* ═══════════════════════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════════════════════ */
function Dashboard({ decks, cards, startStudy, onNewDeck, onEditDeck, onDeleteDeck, userName }) {
  const due      = cards.filter(isDue);
  const today    = cards.filter(c=>c.lastReview&&new Date(c.lastReview)>new Date(Date.now()-86400000));
  const mastered = cards.filter(c=>(c.repetitions||0)>=4);
  const [confirmDel, setConfirmDel] = useState(null); // deck id

  const stats = [
    { label:"Para revisar", value:due.length,      color:"var(--gold)",  icon:"◷" },
    { label:"Hoje",         value:today.length,    color:"var(--green)", icon:"✓" },
    { label:"Dominados",    value:mastered.length, color:"var(--blue)",  icon:"⬡" },
    { label:"Total",        value:cards.length,    color:"var(--purple)",icon:"⊟" },
  ];

  const hour = new Date().getHours();
  const greet = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  return (
    <div style={{ padding:"40px 40px 60px", maxWidth:980, margin:"0 auto" }} className="anim">
      <div style={{ marginBottom:36 }}>
        <p style={{ color:"var(--muted2)", fontSize:13, marginBottom:6 }}>{greet}, {userName} 👋</p>
        <h1 style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:42, fontWeight:700, lineHeight:1.1 }}>
          {due.length>0 ? <>{due.length} <span style={{color:"var(--gold)"}}>cartões</span> aguardam você</> : <>Em dia! <span style={{color:"var(--green)"}}>🎉</span></>}
        </h1>
      </div>

      {/* Stats */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:12, marginBottom:36 }}>
        {stats.map(s => (
          <Surface key={s.label} style={{ padding:20, textAlign:"center" }}>
            <div style={{ fontSize:20, marginBottom:10, color:s.color }}>{s.icon}</div>
            <div style={{ fontSize:32, fontWeight:700, color:s.color, fontFamily:"'Cormorant Garamond',serif", lineHeight:1 }}>{s.value}</div>
            <div style={{ fontSize:12, color:"var(--muted2)", marginTop:6 }}>{s.label}</div>
          </Surface>
        ))}
      </div>

      {/* Review all CTA */}
      {due.length>0 && (
        <div style={{ padding:"22px 28px", marginBottom:36, borderRadius:18, background:"var(--glow)", border:"1px solid var(--glow2)", display:"flex", alignItems:"center", justifyContent:"space-between", gap:16 }}>
          <div>
            <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:22, fontWeight:600, marginBottom:4 }}>Revisão Geral</div>
            <div style={{ color:"var(--muted2)", fontSize:14 }}>{due.length} cartões · {decks.filter(d=>cards.some(c=>c.deckId===d.id&&isDue(c))).length} deck(s)</div>
          </div>
          <Btn variant="gold" onClick={()=>startStudy(null)} style={{ padding:"13px 28px", fontSize:15, fontWeight:600, flexShrink:0 }}>Estudar Agora →</Btn>
        </div>
      )}

      {/* Decks header */}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:18 }}>
        <h2 style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:24, fontWeight:600 }}>Seus Decks</h2>
        <Btn onClick={onNewDeck} variant="ghost" style={{ fontSize:13 }}>+ Novo Deck</Btn>
      </div>

      {/* Empty state */}
      {decks.length===0 && (
        <div style={{ padding:"56px 40px", textAlign:"center", border:"1.5px dashed var(--b2)", borderRadius:16 }}>
          <div style={{ fontSize:40, marginBottom:16 }}>⊟</div>
          <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:22, marginBottom:8 }}>Nenhum deck ainda</div>
          <div style={{ color:"var(--muted2)", fontSize:14, marginBottom:24 }}>Crie seu primeiro deck para começar a estudar</div>
          <Btn variant="gold" onClick={onNewDeck} style={{ justifyContent:"center" }}>+ Criar Primeiro Deck</Btn>
        </div>
      )}

      {/* Deck grid */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(228px,1fr))", gap:14 }}>
        {decks.map(deck => {
          const dc=cards.filter(c=>c.deckId===deck.id);
          const dd=dc.filter(isDue);
          const pct=dc.length?Math.max(4,Math.round((dc.length-dd.length)/dc.length*100)):0;
          return (
            <div key={deck.id} className="deck-card" style={{ background:"var(--s1)", border:"1px solid var(--b)", borderRadius:16, padding:22, cursor:"pointer", transition:".2s", position:"relative" }}
              onMouseEnter={e=>{e.currentTarget.style.borderColor=deck.color+"50";e.currentTarget.style.background="var(--s2)"}}
              onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--b)";e.currentTarget.style.background="var(--s1)"}}>

              {/* Edit / Delete buttons — appear on hover */}
              <div className="deck-acts" style={{ position:"absolute", top:12, right:12, display:"flex", gap:4, opacity:0, transition:".15s", zIndex:2 }}>
                {[{icon:"✏",fn:(e)=>{e.stopPropagation();onEditDeck(deck);},hc:"var(--blue)"},{icon:"🗑",fn:(e)=>{e.stopPropagation();setConfirmDel(deck.id);},hc:"var(--red)"}].map(b=>(
                  <button key={b.icon} onClick={b.fn} style={{ width:28, height:28, borderRadius:7, background:"var(--s3)", border:"1px solid var(--b2)", color:"var(--muted2)", cursor:"pointer", fontSize:13, transition:".15s", display:"flex", alignItems:"center", justifyContent:"center" }}
                    onMouseEnter={e=>e.currentTarget.style.color=b.hc} onMouseLeave={e=>e.currentTarget.style.color="var(--muted2)"}>{b.icon}</button>
                ))}
              </div>

              <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:14 }}>
                <span style={{ fontSize:28 }}>{deck.icon}</span>
                {dd.length>0 && <Badge color={deck.color}>{dd.length}</Badge>}
              </div>
              <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:19, fontWeight:600, marginBottom:2 }}>{deck.name}</div>
              <div style={{ color:"var(--muted2)", fontSize:12, marginBottom:10 }}>{dc.length} cartões</div>
              <div style={{ display:"flex", gap:6, marginBottom:14, flexWrap:"wrap" }}>
                {deck.dailyGoal>0 && <Badge color="var(--gold)">⏱ {deck.dailyGoal}min</Badge>}
                {deck.cardTimer>0 && <Badge color="var(--blue)">◷ {deck.cardTimer}s</Badge>}
              </div>
              <div style={{ height:4, background:"var(--s3)", borderRadius:99, marginBottom:16, overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${pct}%`, background:deck.color, borderRadius:99, transition:".5s ease" }} />
              </div>
              {dd.length>0
                ? <Btn variant="gold" onClick={()=>startStudy(deck.id)} style={{ width:"100%", justifyContent:"center" }}>Estudar {dd.length} →</Btn>
                : <Btn variant="ghost" style={{ width:"100%", justifyContent:"center", opacity:.4 }}>Em dia ✓</Btn>}
            </div>
          );
        })}

        {/* Add deck placeholder */}
        <div onClick={onNewDeck} style={{ borderRadius:16, border:"1.5px dashed var(--b2)", padding:22, cursor:"pointer", transition:".2s", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:10, minHeight:180, color:"var(--muted)" }}
          onMouseEnter={e=>{e.currentTarget.style.borderColor="var(--gold)";e.currentTarget.style.color="var(--gold)"}}
          onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--b2)";e.currentTarget.style.color="var(--muted)"}}>
          <div style={{ fontSize:28 }}>+</div>
          <div style={{ fontSize:13, fontWeight:500 }}>Novo Deck</div>
        </div>
      </div>

      {/* Delete deck confirm */}
      {confirmDel && (
        <div className="backdrop" onClick={()=>setConfirmDel(null)}>
          <div className="modal-box" style={{ padding:32, maxWidth:400 }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontSize:36, marginBottom:12 }}>🗑</div>
            <h3 style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:24, marginBottom:8 }}>Excluir deck?</h3>
            <p style={{ color:"var(--muted2)", fontSize:14, marginBottom:6 }}>
              Isso também excluirá <strong style={{color:"var(--text)"}}>{cards.filter(c=>c.deckId===confirmDel).length} cartão(ões)</strong> e todo o progresso de revisão.
            </p>
            <p style={{ color:"var(--red)", fontSize:13, marginBottom:24 }}>Esta ação não pode ser desfeita.</p>
            <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={()=>setConfirmDel(null)}>Cancelar</Btn>
              <Btn variant="danger" onClick={()=>{onDeleteDeck(confirmDel);setConfirmDel(null);}}>Excluir Tudo</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   STUDY VIEW
═══════════════════════════════════════════════════════════ */
const RATINGS=[
  {key:"again",q:0,label:"Errei",  hint:"< 1d",color:"var(--red)"},
  {key:"hard", q:1,label:"Difícil",hint:"< 2d",color:"var(--orange)"},
  {key:"good", q:2,label:"Bom",    hint:"< 4d",color:"var(--green)"},
  {key:"easy", q:3,label:"Fácil",  hint:"< 8d",color:"var(--blue)"},
];

function TimerRing({ timeLeft, total, size=56 }) {
  const R=(size-8)/2, CIRC=2*Math.PI*R;
  const pct=total>0?timeLeft/total:1;
  const urgent=timeLeft<=5&&timeLeft>0;
  const stroke=urgent?"var(--red)":pct>.5?"var(--green)":"var(--gold)";
  return (
    <div className={urgent?"timer-urgent":""} style={{ position:"relative", width:size, height:size, flexShrink:0 }}>
      <svg width={size} height={size}>
        <circle fill="none" stroke="var(--s3)" strokeWidth={4} cx={size/2} cy={size/2} r={R}/>
        <circle className="timer-arc" stroke={stroke} strokeDasharray={CIRC} strokeDashoffset={CIRC*(1-pct)} cx={size/2} cy={size/2} r={R} transform={`rotate(-90 ${size/2} ${size/2})`}/>
      </svg>
      <div className="timer-num" style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, fontWeight:700, color:stroke, transition:"color .3s" }}>{timeLeft}</div>
    </div>
  );
}

function SessionClock({ startTime, goalMinutes }) {
  const [elapsed,setElapsed]=useState(0);
  useEffect(()=>{const t=setInterval(()=>setElapsed(Math.floor((Date.now()-startTime)/1000)),1000);return()=>clearInterval(t);},[startTime]);
  const m=Math.floor(elapsed/60), s=elapsed%60;
  const reached=goalMinutes&&elapsed>=goalMinutes*60;
  return (
    <div style={{ display:"flex", alignItems:"center", gap:9 }}>
      {goalMinutes>0 && <div style={{ width:60, height:3, background:"var(--s2)", borderRadius:99, overflow:"hidden" }}><div style={{ height:"100%", width:`${Math.min(100,(elapsed/(goalMinutes*60))*100)}%`, background:reached?"var(--green)":"var(--gold)", borderRadius:99, transition:"width 1s linear" }}/></div>}
      <span style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:15, color:reached?"var(--green)":"var(--muted2)", fontWeight:600 }}>
        {reached?"✓ ":""}{String(m).padStart(2,"0")}:{String(s).padStart(2,"0")}
        {goalMinutes>0 && <span style={{opacity:.4,fontWeight:400}}> / {goalMinutes}min</span>}
      </span>
    </div>
  );
}

function StudyView({ card, flipped, setFlipped, rate, index, total, done, stats, onBack, deckName, cardTimer, dailyGoal, sessionStart, sessionElapsed }) {
  const [timeLeft, setTimeLeft] = useState(cardTimer||0);
  const [selectedOpt, setSelectedOpt] = useState(null);
  const timerRef = useRef(null);
  const cardType = card?.type || "classic";

  // Reset per-card state when card changes
  useEffect(()=>{
    setSelectedOpt(null);
    if (!card) return;
    if (!cardTimer || cardType!=="classic") return;
    setTimeLeft(cardTimer);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(()=>setTimeLeft(p=>{if(p<=1){clearInterval(timerRef.current);setFlipped(true);return 0;}return p-1;}),1000);
    return ()=>clearInterval(timerRef.current);
  },[card?.id]);

  useEffect(()=>{ if(flipped) clearInterval(timerRef.current); },[flipped]);

  // Shared progress bar
  const ProgressBar = () => (
    <div style={{ width:"100%", maxWidth:680, marginBottom:28 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
        <button onClick={onBack} style={{ background:"none", border:"none", color:"var(--muted2)", fontSize:13, cursor:"pointer" }}>← Sair</button>
        <div style={{ display:"flex", alignItems:"center", gap:16 }}>
          <SessionClock startTime={sessionStart} goalMinutes={dailyGoal||0}/>
          <span style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:15, color:"var(--muted2)" }}>
            {deckName&&<>{deckName} · </>}{index+1}<span style={{opacity:.4}}> / {total}</span>
          </span>
        </div>
      </div>
      <div style={{ height:4, background:"var(--s2)", borderRadius:99, overflow:"hidden" }}>
        <div style={{ height:"100%", width:`${(index/total)*100}%`, background:"var(--gold)", borderRadius:99, transition:"width .4s ease" }}/>
      </div>
    </div>
  );

  // Rating buttons (shared)
  const RatingButtons = ({ skipAgain=false }) => (
    <div style={{ display:"flex", gap:10, marginTop:24, flexWrap:"wrap", justifyContent:"center" }} className="anim">
      {RATINGS.filter(r=>!(skipAgain&&r.q===0)).map(r=>(
        <button key={r.key} onClick={()=>rate(r.q)} style={{ padding:"13px 20px", borderRadius:14, background:`${r.color}12`, border:`1px solid ${r.color}35`, color:r.color, fontWeight:600, fontSize:14, cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", gap:4, transition:".15s", fontFamily:"inherit" }}
          onMouseEnter={e=>{e.currentTarget.style.background=`${r.color}25`;e.currentTarget.style.transform="translateY(-2px)"}}
          onMouseLeave={e=>{e.currentTarget.style.background=`${r.color}12`;e.currentTarget.style.transform="translateY(0)"}}>
          {r.label}<span style={{ fontSize:11, opacity:.6, fontWeight:400 }}>{r.hint}</span>
        </button>
      ))}
    </div>
  );

  // Done screen
  if (done) {
    const m=Math.floor(sessionElapsed/60), s=sessionElapsed%60;
    const gr=dailyGoal&&sessionElapsed>=dailyGoal*60;
    return (
      <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", minHeight:"calc(100vh - 40px)", padding:40 }} className="anim">
        <div style={{ width:80, height:80, borderRadius:"50%", background:"var(--glow)", border:"1px solid var(--glow2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:40, marginBottom:24 }}>🎯</div>
        <h2 style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:40, fontWeight:700, marginBottom:8 }}>Sessão Concluída!</h2>
        <p style={{ color:"var(--muted2)", marginBottom:28, fontSize:15 }}>{total} cartões revisados</p>
        <div style={{ display:"flex", gap:12, marginBottom:32, padding:"16px 24px", background:"var(--s1)", border:"1px solid var(--b)", borderRadius:14, alignItems:"center" }}>
          <div style={{ textAlign:"center", paddingRight:16, borderRight:"1px solid var(--b)" }}>
            <div style={{ fontSize:26, fontWeight:700, fontFamily:"'Cormorant Garamond',serif", color:"var(--gold)" }}>{String(m).padStart(2,"0")}:{String(s).padStart(2,"0")}</div>
            <div style={{ fontSize:12, color:"var(--muted2)" }}>tempo de estudo</div>
          </div>
          {dailyGoal>0 && <div style={{ textAlign:"center" }}><div style={{ fontSize:26, fontWeight:700, fontFamily:"'Cormorant Garamond',serif", color:gr?"var(--green)":"var(--muted2)" }}>{gr?"✓":`${Math.round((sessionElapsed/(dailyGoal*60))*100)}%`}</div><div style={{ fontSize:12, color:"var(--muted2)" }}>{gr?"meta atingida!":`meta: ${dailyGoal}min`}</div></div>}
        </div>
        <div style={{ display:"flex", gap:10, marginBottom:40 }}>
          {RATINGS.map(r=>(
            <div key={r.key} style={{ textAlign:"center", padding:"16px 20px", background:"var(--s1)", border:`1px solid ${r.color}30`, borderRadius:14 }}>
              <div style={{ fontSize:24, fontWeight:700, color:r.color, fontFamily:"'Cormorant Garamond',serif" }}>{stats[r.key]}</div>
              <div style={{ fontSize:12, color:"var(--muted2)", marginTop:3 }}>{r.label}</div>
            </div>
          ))}
        </div>
        <Btn variant="gold" onClick={onBack} style={{ padding:"13px 32px", fontSize:15, fontWeight:600 }}>← Voltar ao Dashboard</Btn>
      </div>
    );
  }

  if (!card) return null;

  // ── MULTIPLE CHOICE ──
  if (cardType === "multiple") {
    const isCorrect = selectedOpt !== null && selectedOpt === card.correctIndex;
    const isWrong   = selectedOpt !== null && selectedOpt !== card.correctIndex;
    const selectOption = (i) => {
      if (flipped) return;
      setSelectedOpt(i);
      setFlipped(true);
    };
    return (
      <div style={{ display:"flex", flexDirection:"column", alignItems:"center", padding:"36px 24px" }} className="anim">
        <ProgressBar />
        {/* Question */}
        <div style={{ width:"100%", maxWidth:680, background:"linear-gradient(145deg,var(--s2),var(--s3))", border:"1px solid var(--b2)", borderRadius:20, padding:"36px 44px", fontFamily:"'Cormorant Garamond',serif", fontSize:22, lineHeight:1.7, textAlign:"center", marginBottom:20 }}>
          <div style={{ fontSize:10, letterSpacing:"0.12em", color:"var(--muted)", textTransform:"uppercase", marginBottom:14, fontFamily:"'DM Sans',sans-serif" }}>Múltipla Escolha · escolha a resposta</div>
          {card.front}
        </div>
        {/* Options */}
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, width:"100%", maxWidth:680 }}>
          {(card.options||[]).map((opt, i) => {
            let bg="var(--s2)", bc="var(--b2)", tc="var(--text)";
            if (flipped) {
              if (i===card.correctIndex) { bg="rgba(52,211,153,.12)"; bc="var(--green)"; tc="var(--green)"; }
              else if (i===selectedOpt)  { bg="rgba(248,113,113,.12)"; bc="var(--red)";   tc="var(--red)"; }
              else { bg="var(--s1)"; tc="var(--muted2)"; }
            }
            return (
              <button key={i} onClick={()=>selectOption(i)} style={{ padding:"16px 20px", borderRadius:12, background:bg, border:`1px solid ${bc}`, color:tc, fontWeight:500, fontSize:14, cursor:flipped?"default":"pointer", textAlign:"left", display:"flex", alignItems:"center", gap:12, transition:".2s", fontFamily:"inherit" }}>
                <span style={{ width:26, height:26, borderRadius:"50%", background:flipped?(i===card.correctIndex?"var(--green)":i===selectedOpt?"var(--red)":"var(--s3)"):"var(--s3)", border:`1px solid ${bc}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, fontWeight:700, flexShrink:0, color:flipped&&(i===card.correctIndex||i===selectedOpt)?bc:"var(--muted2)" }}>{String.fromCharCode(65+i)}</span>
                {opt}
              </button>
            );
          })}
        </div>
        {/* Feedback */}
        {flipped && (
          <div style={{ marginTop:20, textAlign:"center" }} className="anim">
            {isCorrect && <><div style={{ color:"var(--green)", fontWeight:600, fontSize:16, marginBottom:8 }}>✓ Correto!</div><RatingButtons skipAgain={false}/></>}
            {isWrong   && (
              <div>
                <div style={{ color:"var(--red)", fontWeight:600, fontSize:16, marginBottom:6 }}>✗ Errado</div>
                <div style={{ color:"var(--muted2)", fontSize:13, marginBottom:16 }}>A resposta correta é <strong style={{color:"var(--green)"}}>{card.options[card.correctIndex]}</strong></div>
                <Btn variant="ghost" onClick={()=>{rate(0);setSelectedOpt(null);}} style={{ fontWeight:600 }}>Continuar →</Btn>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ── CLOZE ──
  if (cardType === "cloze") {
    const blanksCount = clozeAnswers(card.front).length;
    return (
      <div style={{ display:"flex", flexDirection:"column", alignItems:"center", padding:"36px 24px" }} className="anim">
        <ProgressBar />
        <div className="scene" style={{ maxWidth:680, height:"auto", minHeight:220 }} onClick={()=>!flipped&&setFlipped(true)}>
          <div style={{ width:"100%", minHeight:220, background:"linear-gradient(145deg,var(--s2),var(--s3))", border:`1px solid ${flipped?"rgba(52,211,153,.3)":"var(--b2)"}`, borderRadius:20, display:"flex", alignItems:"center", justifyContent:"center", padding:"44px", fontFamily:"'Cormorant Garamond',serif", fontSize:21, lineHeight:1.8, textAlign:"center", transition:"border .3s", cursor:flipped?"default":"pointer", position:"relative" }}>
            <div>
              <div style={{ fontSize:10, letterSpacing:"0.12em", color:flipped?"rgba(52,211,153,.5)":"var(--muted)", textTransform:"uppercase", marginBottom:18, fontFamily:"'DM Sans',sans-serif" }}>
                {flipped ? "Lacunas reveladas" : `${blanksCount} lacuna(s) · clique para revelar`}
              </div>
              <ClozeText text={card.front} revealed={flipped} />
            </div>
          </div>
        </div>
        {!flipped && <p style={{ color:"var(--muted)", fontSize:12, marginTop:18 }}>Clique para revelar as lacunas</p>}
        {flipped && <RatingButtons />}
      </div>
    );
  }

  // ── CLASSIC (default) ──
  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", padding:"36px 24px" }} className="anim">
      <ProgressBar />
      <div style={{ position:"relative", width:"100%", maxWidth:680 }}>
        <div className="scene" style={{ maxWidth:"100%" }} onClick={()=>!flipped&&setFlipped(true)}>
          <div className={`flipper ${flipped?"flipped":""}`}>
            <div className="face front"><div>
              <div style={{ fontSize:10, letterSpacing:"0.12em", color:"var(--muted)", textTransform:"uppercase", marginBottom:18, fontFamily:"'DM Sans',sans-serif" }}>{cardTimer?"Timer ativo · clique para revelar":"Frente · clique para revelar"}</div>
              <div style={{ whiteSpace:"pre-line" }}>{card.front}</div>
            </div></div>
            <div className="face back"><div>
              <div style={{ fontSize:10, letterSpacing:"0.12em", color:"rgba(232,184,75,.5)", textTransform:"uppercase", marginBottom:18, fontFamily:"'DM Sans',sans-serif" }}>Resposta</div>
              <div style={{ whiteSpace:"pre-line" }}>{card.back}</div>
            </div></div>
          </div>
        </div>
        {cardTimer>0 && !flipped && <div style={{ position:"absolute", top:14, right:14, zIndex:10 }}><TimerRing timeLeft={timeLeft} total={cardTimer}/></div>}
      </div>
      {!flipped && <p style={{ color:"var(--muted)", fontSize:12, marginTop:18 }}>{cardTimer>0?`Resposta em ${timeLeft}s`:"Clique para revelar a resposta"}</p>}
      {flipped && <RatingButtons />}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   CARDS VIEW
═══════════════════════════════════════════════════════════ */
function CardsView({ cards, decks, onDelete, onEdit, onAdd }) {
  const [search, setSearch] = useState("");
  const [deckFilter, setDeckFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [confirm, setConfirm] = useState(null);

  const filtered = cards.filter(c => {
    if (deckFilter!=="all" && c.deckId!==deckFilter) return false;
    if (typeFilter!=="all" && (c.type||"classic")!==typeFilter) return false;
    if (!search) return true;
    const q=search.toLowerCase();
    return c.front.toLowerCase().includes(q)||(c.back||"").toLowerCase().includes(q);
  });

  const RC={easy:"var(--green)",good:"var(--blue)",hard:"var(--orange)",again:"var(--red)"};

  return (
    <div style={{ padding:"40px", maxWidth:980, margin:"0 auto" }} className="anim">
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:28, flexWrap:"wrap", gap:12 }}>
        <h1 style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:34, fontWeight:700 }}>Biblioteca de Cartões</h1>
        <Btn onClick={onAdd} variant="gold" style={{ fontSize:13 }}>+ Novo Cartão</Btn>
      </div>

      <div style={{ display:"flex", gap:10, marginBottom:14, flexWrap:"wrap", alignItems:"center" }}>
        <input placeholder="🔍  Buscar..." value={search} onChange={e=>setSearch(e.target.value)} style={{ maxWidth:260 }}/>
        <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
          <Chip label="Todos os decks" active={deckFilter==="all"} color="var(--gold)" onClick={()=>setDeckFilter("all")}/>
          {decks.map(d=><Chip key={d.id} label={`${d.icon} ${d.name}`} active={deckFilter===d.id} color={d.color} onClick={()=>setDeckFilter(d.id)}/>)}
        </div>
      </div>

      {/* Type filter */}
      <div style={{ display:"flex", gap:6, marginBottom:16, flexWrap:"wrap" }}>
        {[{id:"all",l:"Todos os tipos"},{id:"classic",l:"⊟ Clássico"},{id:"cloze",l:"⬚ Lacuna"},{id:"multiple",l:"⊞ Múltipla Escolha"}].map(t=>(
          <Chip key={t.id} label={t.l} active={typeFilter===t.id} color="var(--muted2)" onClick={()=>setTypeFilter(t.id)}/>
        ))}
      </div>

      <div style={{ padding:"11px 18px", background:"var(--s1)", border:"1px solid var(--b)", borderRadius:10, marginBottom:18, display:"flex", gap:16, fontSize:13 }}>
        <span style={{color:"var(--muted2)"}}>{filtered.length} cartões</span>
        <span style={{color:"var(--muted)"}}>·</span>
        <span style={{color:"var(--gold)"}}>{filtered.filter(isDue).length} pendentes</span>
        <span style={{color:"var(--muted)"}}>·</span>
        <span style={{color:"var(--green)"}}>{filtered.filter(c=>c.repetitions>0).length} estudados</span>
      </div>

      <Surface style={{ overflow:"hidden" }}>
        {filtered.length===0 ? (
          <div style={{ padding:56, textAlign:"center" }}>
            <div style={{ fontSize:36, marginBottom:12, opacity:.4 }}>⊟</div>
            <div style={{ color:"var(--muted2)", marginBottom:20 }}>Nenhum cartão encontrado.</div>
            <Btn onClick={onAdd} variant="gold">+ Adicionar Cartão</Btn>
          </div>
        ) : filtered.map((card, i) => {
          const deck=decks.find(d=>d.id===card.deckId);
          const type=card.type||"classic";
          const tm=TYPE_META[type]||TYPE_META.classic;
          const frontPreview = type==="cloze"
            ? card.front.replace(/\{\{([^}]+)\}\}/g,"___")
            : card.front;
          const backPreview = type==="multiple"
            ? `${card.options?.length||0} opções · ✓ ${card.options?.[card.correctIndex]||""}`
            : card.back||"";
          return (
            <div key={card.id} className="hrow" style={{ display:"flex", alignItems:"center", gap:12, padding:"13px 20px", borderBottom:i<filtered.length-1?"1px solid var(--b)":"none", background:"transparent" }}>
              <div style={{ width:8, height:8, borderRadius:"50%", background:deck?.color||"var(--muted)", flexShrink:0 }}/>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontWeight:500, marginBottom:2, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", fontSize:14 }}>{frontPreview}</div>
                <div style={{ color:"var(--muted2)", fontSize:12, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{backPreview}</div>
              </div>
              <Badge color={tm.color}>{tm.label}</Badge>
              {deck && <Badge color={deck.color}>{deck.icon} {deck.name}</Badge>}
              {card.lastRating && <Badge color={RC[card.lastRating]}>{card.lastRating}</Badge>}
              <div style={{ flexShrink:0, minWidth:60, textAlign:"right" }}>{isDue(card)?<Badge color="var(--gold)">Pendente</Badge>:<span style={{fontSize:12,color:"var(--muted2)"}}>em {card.interval}d</span>}</div>
              <div style={{ display:"flex", gap:2, flexShrink:0 }}>
                {[{icon:"✏",action:()=>onEdit(card),hc:"var(--blue)"},{icon:"✕",action:()=>setConfirm(card.id),hc:"var(--red)"}].map(btn=>(
                  <button key={btn.icon} onClick={btn.action} style={{ background:"none", border:"none", color:"var(--muted)", cursor:"pointer", padding:6, borderRadius:6, fontSize:14, transition:".15s" }}
                    onMouseEnter={e=>e.currentTarget.style.color=btn.hc} onMouseLeave={e=>e.currentTarget.style.color="var(--muted)"}>{btn.icon}</button>
                ))}
              </div>
            </div>
          );
        })}
      </Surface>

      {confirm && (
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

/* ═══════════════════════════════════════════════════════════
   IMPORT / EXPORT — simplified (JSON only, full replace)
═══════════════════════════════════════════════════════════ */
function IOView({ decks, cards, onReplace }) {
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [confirmImport, setConfirmImport] = useState(null); // parsed data waiting for confirm
  const fileRef = useRef();

  const doExport = () => {
    const ts = new Date().toISOString().slice(0,10);
    downloadFile(buildBackupJSON(decks, cards), `recall-backup-${ts}.json`, "application/json");
  };

  const handleFile = (f) => {
    if (!f) return;
    setError(""); setSuccess(false);
    const r = new FileReader();
    r.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (!Array.isArray(data.cards) || !Array.isArray(data.decks)) throw new Error();
        setConfirmImport(data);
      } catch { setError("Arquivo inválido. Use apenas backups gerados pelo Recall (.json)."); }
    };
    r.readAsText(f);
  };

  const doImport = () => {
    if (!confirmImport) return;
    onReplace(confirmImport.decks, confirmImport.cards);
    setConfirmImport(null);
    setSuccess(true);
  };

  return (
    <div style={{ padding:"40px 40px 60px", maxWidth:760, margin:"0 auto" }} className="anim">
      <div style={{ marginBottom:32 }}>
        <h1 style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:36, fontWeight:700, marginBottom:6 }}>Import / Export</h1>
        <p style={{ color:"var(--muted2)", fontSize:14, lineHeight:1.7 }}>Seu progresso fica salvo no navegador, mas é recomendado exportar um backup regularmente.</p>
      </div>

      {/* ── EXPORT ── */}
      <Surface style={{ padding:28, marginBottom:20 }}>
        <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:20 }}>
          <div style={{ width:44, height:44, borderRadius:12, background:"var(--glow)", border:"1px solid var(--glow2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:20, flexShrink:0 }}>⇡</div>
          <div>
            <div style={{ fontFamily:"'Cormorant Garamond',serif", fontWeight:700, fontSize:20, marginBottom:2 }}>Exportar Progresso Completo</div>
            <div style={{ color:"var(--muted2)", fontSize:13 }}>Gera um arquivo .json com todos os decks, cartões e progresso de revisão</div>
          </div>
        </div>

        {/* Summary */}
        <div style={{ display:"flex", gap:10, marginBottom:22, flexWrap:"wrap" }}>
          {decks.map(d => {
            const dc=cards.filter(c=>c.deckId===d.id);
            return (
              <div key={d.id} style={{ padding:"8px 14px", background:"var(--s2)", border:"1px solid var(--b)", borderRadius:9, fontSize:13, display:"flex", alignItems:"center", gap:7 }}>
                <span>{d.icon}</span><span style={{fontWeight:500}}>{d.name}</span><span style={{color:"var(--muted2)"}}>{dc.length} cartões</span>
              </div>
            );
          })}
          {decks.length===0 && <span style={{color:"var(--muted2)",fontSize:13}}>Nenhum deck ainda</span>}
        </div>

        <div style={{ padding:"12px 16px", background:"var(--s2)", border:"1px solid var(--b)", borderRadius:9, marginBottom:20, fontSize:12.5, color:"var(--muted2)", lineHeight:1.8 }}>
          <strong style={{color:"var(--text)"}}>Incluído no backup: </strong>
          decks (nome, ícone, cor, timers) · cartões · frente · verso · tipo · <span style={{color:"var(--gold)"}}>interval · easeFactor · repetitions · dueDate · lastReview · lastRating</span>
        </div>

        <Btn variant="gold" onClick={doExport} disabled={cards.length===0&&decks.length===0} style={{ padding:"12px 28px", fontWeight:700, fontSize:14 }}>
          ⇡ Exportar backup ({cards.length} cartões)
        </Btn>
      </Surface>

      {/* ── IMPORT ── */}
      <Surface style={{ padding:28 }}>
        <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:20 }}>
          <div style={{ width:44, height:44, borderRadius:12, background:"var(--s2)", border:"1px solid var(--b2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:20, flexShrink:0 }}>⇣</div>
          <div>
            <div style={{ fontFamily:"'Cormorant Garamond',serif", fontWeight:700, fontSize:20, marginBottom:2 }}>Restaurar Backup</div>
            <div style={{ color:"var(--muted2)", fontSize:13 }}>Carrega um backup exportado pelo Recall — substitui todos os dados atuais</div>
          </div>
        </div>

        {success && (
          <div style={{ padding:"12px 16px", background:"rgba(52,211,153,.1)", border:"1px solid rgba(52,211,153,.25)", borderRadius:10, marginBottom:18, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <span style={{ color:"var(--green)", fontSize:14 }}>✓ Backup restaurado com sucesso!</span>
            <button onClick={()=>setSuccess(false)} style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",fontSize:16}}>✕</button>
          </div>
        )}

        {/* Drop zone */}
        <div className={`drop-zone${drag?" drag-over":""}`}
          style={{ border:"1.5px dashed var(--b2)", borderRadius:12, padding:"40px 24px", textAlign:"center", background:"var(--s2)", marginBottom:error?12:0 }}
          onClick={()=>fileRef.current.click()}
          onDragOver={e=>{e.preventDefault();setDrag(true)}}
          onDragLeave={()=>setDrag(false)}
          onDrop={e=>{e.preventDefault();setDrag(false);handleFile(e.dataTransfer.files[0])}}>
          <input ref={fileRef} type="file" accept=".json" style={{display:"none"}} onChange={e=>handleFile(e.target.files[0])}/>
          <div style={{ fontSize:36, marginBottom:12, color:drag?"var(--gold)":"var(--muted)" }}>⇣</div>
          <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:20, fontWeight:600, marginBottom:6, color:drag?"var(--gold)":"var(--text)" }}>{drag?"Solte aqui":"Arraste ou clique para selecionar"}</div>
          <div style={{ color:"var(--muted2)", fontSize:13 }}>Apenas arquivos <strong>.json</strong> exportados pelo Recall</div>
        </div>

        {error && <div style={{ marginTop:12, padding:"10px 14px", background:"rgba(248,113,113,.08)", border:"1px solid rgba(248,113,113,.2)", borderRadius:9, color:"var(--red)", fontSize:13 }}>⚠ {error}</div>}

        <div style={{ marginTop:16, padding:"11px 16px", background:"rgba(248,113,113,.06)", border:"1px solid rgba(248,113,113,.15)", borderRadius:9, fontSize:12.5, color:"var(--muted2)" }}>
          ⚠ Importar um backup <strong style={{color:"var(--text)"}}>substitui completamente</strong> os dados atuais — decks, cartões e todo o progresso.
        </div>
      </Surface>

      {/* Confirm import modal */}
      {confirmImport && (
        <div className="backdrop" onClick={()=>setConfirmImport(null)}>
          <div className="modal-box" style={{padding:32,maxWidth:420}} onClick={e=>e.stopPropagation()}>
            <div style={{fontSize:36,marginBottom:14}}>⇣</div>
            <h3 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:24,marginBottom:8}}>Confirmar restauração?</h3>
            <div style={{padding:"12px 16px",background:"var(--s2)",borderRadius:10,marginBottom:16,fontSize:13,color:"var(--muted2)"}}>
              <div><strong style={{color:"var(--text)"}}>{confirmImport.decks.length}</strong> deck(s) e <strong style={{color:"var(--text)"}}>{confirmImport.cards.length}</strong> cartão(ões) serão carregados.</div>
              {confirmImport.exportedAt && <div style={{marginTop:4}}>Backup de: {new Date(confirmImport.exportedAt).toLocaleString("pt-BR")}</div>}
            </div>
            <p style={{color:"var(--red)",fontSize:13,marginBottom:24}}>⚠ Seus {decks.length} deck(s) e {cards.length} cartão(ões) atuais serão substituídos.</p>
            <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}>
              <Btn variant="ghost" onClick={()=>setConfirmImport(null)}>Cancelar</Btn>
              <Btn variant="gold" onClick={doImport} style={{fontWeight:700}}>Restaurar Backup</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   PREMIUM VIEW
═══════════════════════════════════════════════════════════ */
function PremiumView({ decks, onAddCards }) {
  const [aiText,setAiText]=useState("");
  const [deckId,setDeckId]=useState(decks[0]?.id||"");
  const [loading,setLoading]=useState(false);
  const [aiErr,setAiErr]=useState("");
  const [aiPreview,setAiPreview]=useState(null);
  const [aiOk,setAiOk]=useState(0);

  useEffect(()=>{ if(decks.length&&!deckId) setDeckId(decks[0].id); },[decks]);

  const generate=async()=>{
    if(!aiText.trim()||!deckId)return;
    setLoading(true);setAiErr("");setAiPreview(null);
    try{
      const res=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"claude-sonnet-4-20250514",max_tokens:1000,system:`Especialista em flashcards para repetição espaçada. Analise o texto e crie entre 6 e 14 flashcards didáticos. Retorne APENAS JSON: {"cards":[{"front":"pergunta","back":"resposta"},...]}`,messages:[{role:"user",content:`Crie flashcards:\n\n${aiText}`}]})});
      const data=await res.json();
      const raw=data.content?.find(b=>b.type==="text")?.text||"";
      const parsed=JSON.parse(raw.replace(/```json|```/g,"").trim());
      setAiPreview(parsed.cards||[]);
    }catch(e){setAiErr("Erro ao gerar. Verifique sua conexão e tente novamente.");}
    setLoading(false);
  };

  const addGenerated=()=>{
    if(!aiPreview)return;
    onAddCards(aiPreview.map(c=>({id:`card-${uid()}`,deckId,type:"classic",front:c.front,back:c.back,interval:1,easeFactor:2.5,repetitions:0,dueDate:new Date().toISOString(),lastReview:null,lastRating:null})));
    setAiOk(aiPreview.length);setAiPreview(null);setAiText("");
  };

  const LOCKED=[
    {icon:"📊",title:"Analytics avançados",desc:"Curva do esquecimento, heatmap de atividade e gráficos de retenção."},
    {icon:"🎨",title:"Temas personalizados",desc:"Customize cores e tipografia do app com temas exclusivos."},
    {icon:"🔔",title:"Lembretes inteligentes",desc:"Notificações push baseadas no seu padrão de estudo."},
    {icon:"📱",title:"Sync multi-dispositivo",desc:"Dados sincronizados automaticamente entre todos os seus dispositivos."},
  ];

  return (
    <div style={{ padding:"40px 40px 60px", maxWidth:900, margin:"0 auto" }} className="anim">
      <div style={{ marginBottom:32 }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:8 }}>
          <span style={{ color:"var(--gold)", fontSize:20 }}>✦</span>
          <h1 style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:36, fontWeight:700 }}>Recursos <span style={{color:"var(--gold)"}}>Plus</span></h1>
        </div>
        <p style={{ color:"var(--muted2)", fontSize:14 }}>Funcionalidades premium para elevar seu aprendizado.</p>
      </div>

      {/* AI Generator */}
      <div style={{ marginBottom:28 }}>
        <div style={{ padding:"18px 24px", background:"var(--glow)", border:"1px solid var(--glow2)", borderRadius:"14px 14px 0 0", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          <div style={{ display:"flex", alignItems:"center", gap:12 }}>
            <div style={{ width:38, height:38, borderRadius:10, background:"var(--gold)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:17, color:"#09090f" }}>✦</div>
            <div>
              <div style={{ fontFamily:"'Cormorant Garamond',serif", fontWeight:700, fontSize:20 }}>Geração de Cartões por IA</div>
              <div style={{ fontSize:13, color:"var(--muted2)" }}>Cole qualquer texto — a IA extrai os conceitos automaticamente</div>
            </div>
          </div>
          <Badge color="var(--gold)">PLUS</Badge>
        </div>
        <Surface style={{ borderRadius:"0 0 14px 14px", borderTop:"none", padding:24 }}>
          {aiOk>0 && <div style={{ padding:"12px 16px", background:"rgba(52,211,153,.1)", border:"1px solid rgba(52,211,153,.25)", borderRadius:10, marginBottom:18, display:"flex", justifyContent:"space-between", alignItems:"center" }}><span style={{color:"var(--green)",fontSize:14}}>✓ {aiOk} cartões adicionados!</span><button onClick={()=>setAiOk(0)} style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",fontSize:16}}>✕</button></div>}
          <div style={{ marginBottom:16 }}>
            <Label>Deck de destino</Label>
            <select value={deckId} onChange={e=>setDeckId(e.target.value)} disabled={!decks.length} style={{maxWidth:280}}>
              {decks.map(d=><option key={d.id} value={d.id}>{d.icon} {d.name}</option>)}
              {!decks.length&&<option>Crie um deck primeiro</option>}
            </select>
          </div>
          <Label>Texto de origem</Label>
          <textarea value={aiText} onChange={e=>setAiText(e.target.value)} placeholder={"Cole aqui um artigo, capítulo, anotações de aula...\n\nA IA identificará os conceitos e criará flashcards prontos para revisão espaçada."} style={{ minHeight:200, marginBottom:16, fontSize:13.5, lineHeight:1.7 }}/>
          {aiErr && <div style={{ color:"var(--red)", fontSize:13, marginBottom:14, padding:"9px 13px", background:"rgba(248,113,113,.08)", borderRadius:8, border:"1px solid rgba(248,113,113,.18)" }}>⚠ {aiErr}</div>}
          <Btn variant="gold" onClick={generate} disabled={!aiText.trim()||loading||!decks.length} style={{gap:10,fontWeight:700}}>
            {loading?<><span className="spin">◌</span> Analisando...</>:"✦ Gerar Flashcards com IA"}
          </Btn>
          {aiPreview && (
            <div style={{marginTop:24}} className="anim">
              <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:20,fontWeight:600,marginBottom:14}}><span style={{color:"var(--gold)"}}>{aiPreview.length} cartões</span> gerados</div>
              <Surface style={{overflow:"hidden",marginBottom:16}}>
                {aiPreview.map((c,i)=>(<div key={i} className="hrow" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,padding:"13px 18px",borderBottom:i<aiPreview.length-1?"1px solid var(--b)":"none",fontSize:13}}><div style={{fontWeight:500}}>{c.front}</div><div style={{color:"var(--muted2)"}}>{c.back}</div></div>))}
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
      <div style={{ padding:"28px 32px", background:"var(--s1)", border:"1px solid var(--glow2)", borderRadius:18, marginBottom:28, display:"flex", alignItems:"center", justifyContent:"space-between", flexWrap:"wrap", gap:24 }}>
        <div>
          <div style={{fontFamily:"'Cormorant Garamond',serif",fontWeight:700,fontSize:28,marginBottom:4}}>Recall <span style={{color:"var(--gold)"}}>Plus</span></div>
          <div style={{display:"flex",alignItems:"baseline",gap:8,marginBottom:8}}><span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:40,fontWeight:700,color:"var(--gold)"}}>R$19</span><span style={{color:"var(--muted2)",fontSize:14}}>/mês</span><Badge color="var(--green)">7 dias grátis</Badge></div>
          <div style={{fontSize:13,color:"var(--muted2)"}}>Cancele a qualquer momento · Sem cobranças no trial</div>
        </div>
        <Btn variant="gold" style={{padding:"14px 32px",fontSize:16,fontWeight:700}}>Começar trial gratuito →</Btn>
      </div>

      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,fontWeight:600,marginBottom:16}}>Também incluídos</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:14}}>
        {LOCKED.map(f=>(<Surface key={f.title} style={{padding:22,position:"relative",overflow:"hidden"}}><div className="shimmer-bg" style={{position:"absolute",inset:0,pointerEvents:"none",opacity:.5}}/><div style={{position:"relative"}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}><span style={{fontSize:24}}>{f.icon}</span><span style={{fontSize:16,color:"var(--muted)"}}>🔒</span></div><div style={{fontFamily:"'Cormorant Garamond',serif",fontWeight:600,fontSize:17,marginBottom:6}}>{f.title}</div><div style={{fontSize:13,color:"var(--muted2)",lineHeight:1.5}}>{f.desc}</div></div></Surface>))}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   CARD MODAL — with type selector
═══════════════════════════════════════════════════════════ */
function CardModal({ card, decks, onSave, onClose }) {
  const [cardType, setCardType] = useState(card?.type||"classic");
  const [deckId,   setDeckId]   = useState(card?.deckId||decks[0]?.id||"");

  // Classic
  const [front, setFront] = useState(card?.front||"");
  const [back,  setBack]  = useState(card?.type==="multiple"?"":card?.back||"");

  // Cloze
  const [clozeText, setClozeText] = useState(card?.type==="cloze"?card.front:"");

  // Multiple choice
  const [mcQuestion, setMcQuestion] = useState(card?.type==="multiple"?card.front:"");
  const [mcOptions,  setMcOptions]  = useState(card?.type==="multiple"?card.options:["","","",""]);
  const [mcCorrect,  setMcCorrect]  = useState(card?.type==="multiple"?card.correctIndex:0);

  const clozeAnswerPreview = clozeAnswers(clozeText);
  const clozeValid = clozeText.trim() && clozeAnswerPreview.length > 0;

  const handleSave = () => {
    let data = { deckId, type: cardType };
    if (cardType==="classic") {
      if (!front.trim()||!back.trim()) return;
      data = {...data, front: front.trim(), back: back.trim()};
    } else if (cardType==="cloze") {
      if (!clozeValid) return;
      data = {...data, front: clozeText.trim(), back: clozeAnswerPreview.join(", ")};
    } else if (cardType==="multiple") {
      if (!mcQuestion.trim()||mcOptions.filter(o=>o.trim()).length<2) return;
      const opts = mcOptions.map(o=>o.trim());
      data = {...data, front: mcQuestion.trim(), options: opts, correctIndex: mcCorrect, back: opts[mcCorrect]||""};
    }
    onSave({...card, ...data});
  };

  const TABS = [
    { id:"classic",  label:"⊟ Clássico",        desc:"Frente e verso" },
    { id:"cloze",    label:"⬚ Lacuna",           desc:"Preencha os espaços" },
    { id:"multiple", label:"⊞ Múltipla Escolha", desc:"4 alternativas" },
  ];

  const canSave =
    (cardType==="classic"  && front.trim() && back.trim() && deckId) ||
    (cardType==="cloze"    && clozeValid && deckId) ||
    (cardType==="multiple" && mcQuestion.trim() && mcOptions.filter(o=>o.trim()).length>=2 && deckId);

  return (
    <div className="backdrop" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal-box" style={{ maxWidth:560, maxHeight:"92vh", overflowY:"auto" }}>
        <div style={{ padding:"28px 28px 0" }}>
          <h2 style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:26, fontWeight:700, marginBottom:20 }}>{card?"Editar Cartão":"Novo Cartão"}</h2>

          {/* Deck selector */}
          <div style={{ marginBottom:18 }}>
            <Label>Deck</Label>
            <select value={deckId} onChange={e=>setDeckId(e.target.value)}>
              {decks.map(d=><option key={d.id} value={d.id}>{d.icon} {d.name}</option>)}
            </select>
          </div>

          {/* Type tabs (only for new cards) */}
          {!card && (
            <div style={{ marginBottom:22 }}>
              <Label>Tipo de Cartão</Label>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:8 }}>
                {TABS.map(t=>(
                  <button key={t.id} onClick={()=>setCardType(t.id)} style={{ padding:"12px 10px", borderRadius:10, border:`1px solid ${cardType===t.id?"var(--gold)":"var(--b)"}`, background:cardType===t.id?"var(--glow)":"var(--s2)", cursor:"pointer", fontFamily:"inherit", transition:".15s", textAlign:"center" }}>
                    <div style={{ fontSize:13, fontWeight:600, color:cardType===t.id?"var(--gold)":"var(--text)", marginBottom:3 }}>{t.label}</div>
                    <div style={{ fontSize:11, color:"var(--muted2)" }}>{t.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Classic fields ── */}
        {cardType==="classic" && (
          <div style={{ padding:"0 28px 28px" }}>
            <div style={{ marginBottom:14 }}>
              <Label>Frente (Pergunta)</Label>
              <textarea value={front} onChange={e=>setFront(e.target.value)} placeholder="Pergunta ou conceito..." style={{ minHeight:80 }}/>
            </div>
            <div style={{ marginBottom:20 }}>
              <Label>Verso (Resposta)</Label>
              <textarea value={back} onChange={e=>setBack(e.target.value)} placeholder="Resposta ou explicação..." style={{ minHeight:80 }}/>
            </div>
            <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
              <Btn variant="gold" disabled={!canSave} onClick={handleSave}>{card?"Salvar":"Criar Cartão"}</Btn>
            </div>
          </div>
        )}

        {/* ── Cloze fields ── */}
        {cardType==="cloze" && (
          <div style={{ padding:"0 28px 28px" }}>
            <div style={{ marginBottom:8 }}>
              <Label>Texto com lacunas</Label>
              <textarea value={clozeText} onChange={e=>setClozeText(e.target.value)}
                placeholder={"Use {{palavra}} para marcar as lacunas.\n\nExemplo: O {{JavaScript}} é uma linguagem {{dinâmica}} criada em {{1995}}."}
                style={{ minHeight:120, fontFamily:"monospace", fontSize:13.5 }}/>
            </div>
            {/* Preview */}
            {clozeText.trim() && (
              <div style={{ marginBottom:18, padding:"14px 16px", background:"var(--s3)", borderRadius:10, fontSize:14, fontFamily:"'Cormorant Garamond',serif", lineHeight:1.9 }}>
                <div style={{ fontSize:11, color:"var(--muted2)", fontFamily:"'DM Sans',sans-serif", marginBottom:8, textTransform:"uppercase", letterSpacing:"0.07em" }}>Prévia</div>
                <ClozeText text={clozeText} revealed={false}/>
                {clozeAnswerPreview.length>0 && <div style={{ marginTop:10, fontSize:12, color:"var(--muted2)", fontFamily:"'DM Sans',sans-serif" }}>{clozeAnswerPreview.length} lacuna(s): <strong style={{color:"var(--gold)"}}>{clozeAnswerPreview.join(" · ")}</strong></div>}
              </div>
            )}
            {clozeText.trim() && !clozeAnswerPreview.length && (
              <div style={{ marginBottom:14, fontSize:12.5, color:"var(--orange)" }}>⚠ Adicione pelo menos uma lacuna com {"{{duplas chaves}}"}</div>
            )}
            <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
              <Btn variant="gold" disabled={!canSave} onClick={handleSave}>{card?"Salvar":"Criar Cartão"}</Btn>
            </div>
          </div>
        )}

        {/* ── Multiple choice fields ── */}
        {cardType==="multiple" && (
          <div style={{ padding:"0 28px 28px" }}>
            <div style={{ marginBottom:18 }}>
              <Label>Pergunta</Label>
              <textarea value={mcQuestion} onChange={e=>setMcQuestion(e.target.value)} placeholder="Digite a pergunta..." style={{ minHeight:80 }}/>
            </div>
            <div style={{ marginBottom:6 }}>
              <Label>Alternativas · marque a correta</Label>
              <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                {mcOptions.map((opt, i) => (
                  <div key={i} style={{ display:"flex", alignItems:"center", gap:10 }}>
                    {/* Correct marker */}
                    <button onClick={()=>setMcCorrect(i)} style={{ width:32, height:32, borderRadius:"50%", border:`2px solid ${mcCorrect===i?"var(--green)":"var(--b2)"}`, background:mcCorrect===i?"rgba(52,211,153,.15)":"transparent", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, fontWeight:700, color:mcCorrect===i?"var(--green)":"var(--muted)", flexShrink:0, transition:".15s" }}>
                      {String.fromCharCode(65+i)}
                    </button>
                    <input value={opt} onChange={e=>{const n=[...mcOptions];n[i]=e.target.value;setMcOptions(n);}} placeholder={`Alternativa ${String.fromCharCode(65+i)}...`} style={{ flex:1 }}/>
                  </div>
                ))}
              </div>
              <div style={{ fontSize:12, color:"var(--muted2)", marginTop:8 }}>Clique na letra para marcar a resposta correta ({String.fromCharCode(65+mcCorrect)} selecionada)</div>
            </div>
            <div style={{ display:"flex", gap:10, justifyContent:"flex-end", marginTop:20 }}>
              <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
              <Btn variant="gold" disabled={!canSave} onClick={handleSave}>{card?"Salvar":"Criar Cartão"}</Btn>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   DECK MODAL — create + edit
═══════════════════════════════════════════════════════════ */
const ICONS_LIST=["⚡","🌊","🧮","📚","🎯","🔬","🎨","🏆","💡","🌍","🔤","🎵","🧬","⚗","🏛","🌿","🦋","🚀","🎲","🏔"];
const COLORS_LIST=["#f59e0b","#818cf8","#34d399","#f87171","#60a5fa","#fb923c","#a78bfa","#f472b6","#2dd4bf","#facc15","#e879f9","#4ade80"];
const GOAL_OPTS=[5,10,15,20,30,45,60];
const TIMER_OPTS=[{v:0,l:"Sem timer"},{v:15,l:"15s"},{v:30,l:"30s"},{v:45,l:"45s"},{v:60,l:"1min"},{v:90,l:"1:30"}];

function DeckModal({ deck, onSave, onClose }) {
  const isEdit = !!deck;
  const [name,       setName]       = useState(deck?.name||"");
  const [icon,       setIcon]       = useState(deck?.icon||"⚡");
  const [color,      setColor]      = useState(deck?.color||"#f59e0b");
  const [dailyGoal,  setDailyGoal]  = useState(deck?.dailyGoal??20);
  const [cardTimer,  setCardTimer]  = useState(deck?.cardTimer??0);

  return (
    <div className="backdrop" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal-box" style={{ padding:32, maxWidth:500, maxHeight:"92vh", overflowY:"auto" }}>
        <h2 style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:26, fontWeight:700, marginBottom:24 }}>{isEdit?"Editar Deck":"Novo Deck"}</h2>

        <div style={{ marginBottom:14 }}><Label>Nome</Label><input value={name} onChange={e=>setName(e.target.value)} placeholder="ex: Inglês B2, Cálculo, React..."/></div>

        <div style={{ marginBottom:14 }}><Label>Ícone</Label>
          <div style={{ display:"flex", gap:7, flexWrap:"wrap" }}>
            {ICONS_LIST.map(ic=>(
              <button key={ic} onClick={()=>setIcon(ic)} style={{ width:38, height:38, borderRadius:8, fontSize:18, background:icon===ic?"var(--glow)":"var(--s2)", border:`1px solid ${icon===ic?"var(--gold)":"var(--b)"}`, cursor:"pointer", transition:".15s" }}>{ic}</button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom:22 }}><Label>Cor</Label>
          <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
            {COLORS_LIST.map(c=>(
              <button key={c} onClick={()=>setColor(c)} style={{ width:26, height:26, borderRadius:"50%", background:c, border:"none", cursor:"pointer", outline:color===c?`3px solid ${c}`:"none", outlineOffset:2, transition:".15s" }}/>
            ))}
          </div>
        </div>

        <div style={{ borderTop:"1px solid var(--b)", margin:"0 -32px 20px", padding:"20px 32px 0" }}>
          <div style={{ fontSize:12, fontWeight:600, color:"var(--gold)", textTransform:"uppercase", letterSpacing:"0.07em", marginBottom:16 }}>⏱ Tempo de Estudo</div>
          <div style={{ marginBottom:14 }}><Label>Meta diária</Label>
            <div style={{ display:"flex", gap:7, flexWrap:"wrap" }}>
              {GOAL_OPTS.map(v=>(
                <button key={v} onClick={()=>setDailyGoal(v)} style={{ padding:"7px 12px", borderRadius:8, fontSize:13, background:dailyGoal===v?"var(--glow)":"var(--s2)", border:`1px solid ${dailyGoal===v?"var(--gold)":"var(--b)"}`, color:dailyGoal===v?"var(--gold)":"var(--muted2)", cursor:"pointer", transition:".15s", fontFamily:"inherit", fontWeight:dailyGoal===v?600:400 }}>{v}min</button>
              ))}
            </div>
          </div>
          <div style={{ marginBottom:24 }}><Label>Timer por cartão</Label>
            <div style={{ display:"flex", gap:7, flexWrap:"wrap" }}>
              {TIMER_OPTS.map(t=>(
                <button key={t.v} onClick={()=>setCardTimer(t.v)} style={{ padding:"7px 12px", borderRadius:8, fontSize:13, background:cardTimer===t.v?"rgba(147,197,253,.1)":"var(--s2)", border:`1px solid ${cardTimer===t.v?"rgba(147,197,253,.4)":"var(--b)"}`, color:cardTimer===t.v?"var(--blue)":"var(--muted2)", cursor:"pointer", transition:".15s", fontFamily:"inherit", fontWeight:cardTimer===t.v?600:400 }}>{t.l}</button>
              ))}
            </div>
            <div style={{ fontSize:12, color:"var(--muted)", marginTop:7 }}>{cardTimer>0?`Anel de ${cardTimer}s por cartão.`:"Sem limite de tempo por cartão."}</div>
          </div>
        </div>

        <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
          <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
          <Btn variant="gold" disabled={!name.trim()} onClick={()=>name.trim()&&onSave({...(deck||{}), name:name.trim(), icon, color, dailyGoal, cardTimer})}>{isEdit?"Salvar Alterações":"Criar Deck"}</Btn>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   ROOT APP
═══════════════════════════════════════════════════════════ */
export default function App() {
  const [userName,    setUserName]    = useState(null);
  const [decks,       setDecks]       = useState([]);
  const [cards,       setCards]       = useState([]);
  const [view,        setView]        = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [loaded,      setLoaded]      = useState(false);

  // Study state
  const [studyQueue,      setStudyQueue]      = useState([]);
  const [studyIndex,      setStudyIndex]      = useState(0);
  const [isFlipped,       setIsFlipped]       = useState(false);
  const [studyDone,       setStudyDone]       = useState(false);
  const [studyStats,      setStudyStats]      = useState({again:0,hard:0,good:0,easy:0});
  const [studyDeckId,     setStudyDeckId]     = useState(null);
  const [sessionStart,    setSessionStart]    = useState(null);
  const [sessionElapsed,  setSessionElapsed]  = useState(0);
  const sessionRef = useRef(null);

  // Modal state
  const [showCardModal, setShowCardModal] = useState(false);
  const [editCard,      setEditCard]      = useState(null);
  const [showDeckModal, setShowDeckModal] = useState(false);
  const [editDeck,      setEditDeck]      = useState(null);

  // ── Load ──
  useEffect(() => {
    const user = loadUser();
    const db   = loadDB();
    if (user?.name) {
      setUserName(user.name);
      setDecks(db?.decks || []);
      setCards(db?.cards || []);
    }
    // If no user → show login (userName stays null)
    setLoaded(true);
  }, []);

  // ── Auto-save on every state change ──
  useEffect(() => { if (loaded && userName) saveDB({ decks, cards }); }, [decks, cards, loaded, userName]);

  // ── Study ──
  const startStudy = (deckId) => {
    const queue = deckId ? cards.filter(c=>c.deckId===deckId&&isDue(c)) : cards.filter(isDue);
    if (!queue.length) return;
    setStudyQueue([...queue].sort(()=>Math.random()-.5));
    setStudyIndex(0); setIsFlipped(false); setStudyDone(false);
    setStudyStats({again:0,hard:0,good:0,easy:0});
    setStudyDeckId(deckId);
    const t0=Date.now(); setSessionStart(t0); setSessionElapsed(0);
    clearInterval(sessionRef.current);
    sessionRef.current = setInterval(()=>setSessionElapsed(Math.floor((Date.now()-t0)/1000)), 1000);
    setView("study");
  };

  const rate = (q) => {
    const card = studyQueue[studyIndex];
    setCards(prev=>prev.map(c=>c.id===card.id?sm2(card,q):c));
    const key=["again","hard","good","easy"][q];
    setStudyStats(prev=>({...prev,[key]:prev[key]+1}));
    if (studyIndex+1>=studyQueue.length) { clearInterval(sessionRef.current); setStudyDone(true); }
    else { setStudyIndex(p=>p+1); setIsFlipped(false); }
  };

  // ── Deck ops ──
  const addDeck  = d => setDecks(prev=>[...prev, {...d, id:`deck-${uid()}`, createdAt:new Date().toISOString()}]);
  const saveDeck = d => setDecks(prev=>prev.map(x=>x.id===d.id?{...x,...d}:x));
  const delDeck  = id => { setDecks(prev=>prev.filter(d=>d.id!==id)); setCards(prev=>prev.filter(c=>c.deckId!==id)); };

  // ── Card ops ──
  const addCard = c => setCards(prev=>[...prev, {...c, id:`card-${uid()}`, interval:1, easeFactor:2.5, repetitions:0, dueDate:new Date().toISOString(), lastReview:null, lastRating:null}]);
  const updCard = c => setCards(prev=>prev.map(x=>x.id===c.id?c:x));
  const delCard = id => setCards(prev=>prev.filter(c=>c.id!==id));

  // ── Import ──
  const handleReplace = (newDecks, newCards) => { setDecks(newDecks); setCards(newCards); };

  const ml = sidebarOpen ? 224 : 64;
  const studyDeck = studyDeckId ? decks.find(d=>d.id===studyDeckId) : null;

  // ── Loading splash ──
  if (!loaded) return (
    <div style={{ background:"var(--bg)", height:"100vh", display:"flex", alignItems:"center", justifyContent:"center" }}>
      <style>{CSS}</style>
      <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:28, color:"var(--gold)" }}>✦</div>
    </div>
  );

  // ── Login screen (first time) ──
  if (!userName) return <LoginScreen onLogin={name=>{setUserName(name);setDecks([]);setCards([]);}} />;

  // ── Main app ──
  return (
    <div style={{ background:"var(--bg)", minHeight:"100vh" }}>
      <style>{CSS}</style>

      <Sidebar view={view} setView={setView} dueCount={cards.filter(isDue).length} open={sidebarOpen} userName={userName}/>

      <button onClick={()=>setSidebarOpen(o=>!o)} style={{ position:"fixed", left:sidebarOpen?202:42, top:26, zIndex:150, background:"var(--s2)", border:"1px solid var(--b2)", borderRadius:8, width:26, height:26, cursor:"pointer", color:"var(--muted2)", fontSize:14, display:"flex", alignItems:"center", justifyContent:"center", transition:"left .25s ease" }}>
        {sidebarOpen?"‹":"›"}
      </button>

      <div style={{ marginLeft:ml, transition:"margin-left .25s ease", minHeight:"100vh" }}>
        {view==="dashboard" && (
          <Dashboard decks={decks} cards={cards} startStudy={startStudy}
            onNewDeck={()=>{ setEditDeck(null); setShowDeckModal(true); }}
            onEditDeck={d=>{ setEditDeck(d); setShowDeckModal(true); }}
            onDeleteDeck={delDeck}
            userName={userName}
          />
        )}
        {view==="study" && studyQueue.length>0 && (
          <StudyView
            card={studyQueue[studyIndex]} flipped={isFlipped} setFlipped={setIsFlipped}
            rate={rate} index={studyIndex} total={studyQueue.length}
            done={studyDone} stats={studyStats}
            onBack={()=>{ clearInterval(sessionRef.current); setView("dashboard"); }}
            deckName={studyDeck?.name||null}
            cardTimer={studyDeck?.cardTimer||0}
            dailyGoal={studyDeck?.dailyGoal||0}
            sessionStart={sessionStart}
            sessionElapsed={sessionElapsed}
          />
        )}
        {view==="cards" && (
          <CardsView cards={cards} decks={decks} onDelete={delCard} onEdit={c=>setEditCard(c)} onAdd={()=>setShowCardModal(true)}/>
        )}
        {view==="io" && (
          <IOView decks={decks} cards={cards} onReplace={handleReplace}/>
        )}
        {view==="premium" && (
          <PremiumView decks={decks} onAddCards={nc=>setCards(prev=>[...prev,...nc])}/>
        )}
      </div>

      {/* Modals */}
      {(showCardModal||editCard) && (
        <CardModal card={editCard} decks={decks}
          onSave={c=>{ if(editCard) updCard(c); else addCard(c); setShowCardModal(false); setEditCard(null); }}
          onClose={()=>{ setShowCardModal(false); setEditCard(null); }}
        />
      )}
      {showDeckModal && (
        <DeckModal deck={editDeck}
          onSave={d=>{ if(editDeck) saveDeck(d); else addDeck(d); setShowDeckModal(false); setEditDeck(null); }}
          onClose={()=>{ setShowDeckModal(false); setEditDeck(null); }}
        />
      )}
    </div>
  );
}
