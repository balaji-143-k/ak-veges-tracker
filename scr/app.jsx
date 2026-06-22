import { useState, useEffect } from "react";

const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyZNxZOwoVoNKSbrn1lW-xwZTiCf37MnQdHLzGxIoCI275rxxELY3TBOrn1dKo4Hpbt_w/exec";

const TODAY = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
const rs = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
const num = (v) => parseFloat(v) || 0;

async function api(params) {
  const url = SCRIPT_URL + "?" + new URLSearchParams(params).toString();
  const res = await fetch(url);
  return res.json();
}

function Toast({ msg, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 2000); return () => clearTimeout(t); }, []);
  return <div style={{ position:"fixed", bottom:80, left:"50%", transform:"translateX(-50%)", background:"#1a1a1a", color:"#fff", padding:"10px 20px", borderRadius:12, fontSize:13, fontWeight:600, zIndex:999 }}>{msg}</div>;
}

function parseVegetables(rows) { return rows.map(r => ({ id: r[0], name: r[1] })); }
function parseStock(rows) { return rows.map(r => ({ id: r[0], date: r[1], vegId: r[2], vegName: r[3], boughtKg: num(r[4]), buyPrice: num(r[5]), remaining: num(r[6]) })); }
function parseBills(rows) { return rows.map(r => ({ id: r[0], date: r[1], customer: r[2], items: JSON.parse(r[3] || "[]"), total: num(r[4]), paid: num(r[5]), payments: JSON.parse(r[6] || "[]") })); }

export default function App() {
  const [tab, setTab] = useState("stock");
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [vegetables, setVegetables] = useState([]);
  const [stock, setStock] = useState([]);
  const [bills, setBills] = useState([]);
  const toast$ = (msg) => setToast(msg);

  const loadAll = async () => {
    setLoading(true);
    try {
      const data = await api({ action: "getAll" });
      setVegetables(parseVegetables(data.vegetables || []));
      setStock(parseStock(data.stock || []));
      setBills(parseBills(data.bills || []));
    } catch { toast$("Load failed"); }
    setLoading(false);
  };

  useEffect(() => { loadAll(); }, []);

  const addVeg = async (name) => {
    const veg = { id: Date.now().toString(), name: name.trim() };
    await api({ action: "saveVegetable", data: JSON.stringify(veg) });
    setVegetables(v => [...v, veg]);
    toast$("Added ✓");
  };
  const delVeg = async (id) => {
    await api({ action: "deleteVegetable", id });
    setVegetables(v => v.filter(x => x.id !== id));
  };
  const addStock = async (entry) => {
    const s = { ...entry, id: Date.now().toString(), date: TODAY, remaining: entry.boughtKg };
    await api({ action: "saveStock", data: JSON.stringify(s) });
    setStock(st => [...st, s]);
    toast$("Stock saved ✓");
  };
  const addBill = async (bill) => {
    const b = { ...bill, id: Date.now().toString(), date: TODAY, paid: 0, payments: [] };
    let updatedStock = [...stock];
    for (const item of bill.items) {
      let need = item.kg;
      for (let i = 0; i < updatedStock.length; i++) {
        if (updatedStock[i].vegId !== item.vegId || need <= 0) continue;
        const use = Math.min(updatedStock[i].remaining, need);
        need -= use;
        const newRem = updatedStock[i].remaining - use;
        updatedStock[i] = { ...updatedStock[i], remaining: newRem };
        await api({ action: "updateRemaining", id: updatedStock[i].id, remaining: newRem });
      }
    }
    setStock(updatedStock);
    await api({ action: "saveBill", data: JSON.stringify(b) });
    setBills(bl => [...bl, b]);
    toast$("Bill saved ✓");
  };
  const addPayment = async (billId, amount, note) => {
    const updated = bills.map(x => {
      if (x.id !== billId) return x;
      return { ...x, paid: x.paid + amount, payments: [...x.payments, { amount, note, date: TODAY }] };
    });
    setBills(updated);
    const bill = updated.find(x => x.id === billId);
    await api({ action: "updateBill", data: JSON.stringify({ id: billId, paid: bill.paid, payments: bill.payments }) });
    toast$("Payment recorded ✓");
  };

  const totalRevenue = bills.reduce((s, b) => s + b.total, 0);
  const totalCollected = bills.reduce((s, b) => s + b.paid, 0);
  const totalDue = bills.reduce((s, b) => s + (b.total - b.paid), 0);
  const totalStockCost = stock.reduce((s, x) => s + x.boughtKg * x.buyPrice, 0);
  const profit = totalRevenue - totalStockCost;

  const TABS = [
    { id:"stock", label:"Stock", icon:"📦" },
    { id:"bill", label:"Bill", icon:"🧾" },
    { id:"ledger", label:"Ledger", icon:"💰" },
    { id:"summary", label:"Summary", icon:"📊" },
    { id:"settings", label:"Items", icon:"⚙️" },
  ];

  return (
    <div style={{ minHeight:"100vh", background:"#f5f5f5", fontFamily:"system-ui, sans-serif", maxWidth:480, margin:"0 auto" }}>
      <div style={{ background:"#16a34a", padding:"16px 16px 12px", color:"#fff" }}>
        <div style={{ fontSize:17, fontWeight:700 }}>AK Vege's 🥬</div>
        <div style={{ fontSize:11, opacity:0.8 }}>Kubendiran Vegetables · {TODAY}</div>
        <div style={{ display:"flex", gap:8, marginTop:10 }}>
          {[{ label:"Revenue", val:rs(totalRevenue) },{ label:"Collected", val:rs(totalCollected) },{ label:"Due", val:rs(totalDue) }].map(c => (
            <div key={c.label} style={{ flex:1, background:"rgba(255,255,255,0.15)", borderRadius:10, padding:"6px 8px", textAlign:"center" }}>
              <div style={{ fontSize:13, fontWeight:700 }}>{c.val}</div>
              <div style={{ fontSize:10, opacity:0.85 }}>{c.label}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ padding:"12px 12px 80px" }}>
        {loading ? <div style={{ textAlign:"center", padding:60, color:"#9ca3af" }}>Loading...</div> : (
          <>
            {tab==="stock" && <StockTab vegetables={vegetables} stock={stock} addStock={addStock} />}
            {tab==="bill" && <BillTab vegetables={vegetables} stock={stock} addBill={addBill} />}
            {tab==="ledger" && <LedgerTab bills={bills} addPayment={addPayment} />}
            {tab==="summary" && <SummaryTab stock={stock} bills={bills} profit={profit} totalStockCost={totalStockCost} totalRevenue={totalRevenue} totalCollected={totalCollected} totalDue={totalDue} />}
            {tab==="settings" && <SettingsTab vegetables={vegetables} addVeg={addVeg} delVeg={delVeg} />}
          </>
        )}
      </div>
      <div style={{ position:"fixed", bottom:0, left:"50%", transform:"translateX(-50%)", width:"100%", maxWidth:480, background:"#fff", borderTop:"1px solid #e5e7eb", display:"flex" }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{ flex:1, padding:"8px 0", border:"none", background:"none", cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", gap:2, color:tab===t.id?"#16a34a":"#9ca3af" }}>
            <span style={{ fontSize:18 }}>{t.icon}</span>
            <span style={{ fontSize:10, fontWeight:600 }}>{t.label}</span>
          </button>
        ))}
      </div>
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </div>
  );
}

function StockTab({ vegetables, stock, addStock }) {
  const [vegId, setVegId] = useState(""); const [kg, setKg] = useState(""); const [buyP, setBuyP] = useState(""); const [saving, setSaving] = useState(false);
  const handle = async () => {
    if (!vegId || !kg || !buyP) return alert("Fill all fields");
    const veg = vegetables.find(v => v.id === vegId);
    setSaving(true);
    await addStock({ vegId, vegName: veg.name, boughtKg: num(kg), buyPrice: num(buyP) });
    setKg(""); setBuyP(""); setVegId(""); setSaving(false);
  };
  const remaining = {};
  stock.forEach(s => { if (!remaining[s.vegId]) remaining[s.vegId] = { name:s.vegName, kg:0 }; remaining[s.vegId].kg += s.remaining; });
  return (
    <div>
      <Section title="Today's Stock Entry">
        <Row label="Vegetable"><select style={sel} value={vegId} onChange={e => setVegId(e.target.value)}><option value="">Select</option>{vegetables.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Row>
        <Row label="Bought (kg)"><input style={inp} type="number" placeholder="e.g. 200" value={kg} onChange={e => setKg(e.target.value)} /></Row>
        <Row label="Buy Price ₹/kg"><input style={inp} type="number" placeholder="e.g. 20" value={buyP} onChange={e => setBuyP(e.target.value)} /></Row>
        <Btn onClick={handle}>{saving ? "Saving..." : "Save Stock"}</Btn>
      </Section>
      <Section title="Remaining Stock">
        {Object.keys(remaining).length === 0 && <Empty text="No stock yet" />}
        {Object.entries(remaining).map(([id, r]) => (
          <div key={id} style={{ display:"flex", justifyContent:"space-between", padding:"10px 0", borderBottom:"1px solid #f3f4f6" }}>
            <span style={{ fontWeight:600 }}>{r.name}</span>
            <span style={{ fontWeight:700, color:r.kg<20?"#dc2626":"#16a34a" }}>{r.kg} kg</span>
          </div>
        ))}
      </Section>
      <Section title="Stock History">
        {stock.length===0 && <Empty text="No entries" />}
        {[...stock].reverse().map(s => (
          <div key={s.id} style={{ padding:"8px 0", borderBottom:"1px solid #f3f4f6", fontSize:13 }}>
            <div style={{ display:"flex", justifyContent:"space-between" }}><span style={{ fontWeight:600 }}>{s.vegName}</span><span style={{ color:"#6b7280" }}>{s.date}</span></div>
            <div style={{ display:"flex", justifyContent:"space-between", marginTop:2, color:"#6b7280" }}><span>Bought: {s.boughtKg}kg @ {rs(s.buyPrice)}/kg</span><span style={{ color:s.remaining<20?"#dc2626":"#16a34a", fontWeight:600 }}>Left: {s.remaining}kg</span></div>
          </div>
        ))}
      </Section>
    </div>
  );
}

function BillTab({ vegetables, stock, addBill }) {
  const [customer, setCustomer] = useState(""); const [items, setItems] = useState([{ vegId:"", kg:"", price:"" }]); const [saving, setSaving] = useState(false);
  const setItem = (i, field, val) => setItems(prev => prev.map((x, idx) => idx!==i ? x : { ...x, [field]:val }));
  const total = items.reduce((s, x) => s + num(x.kg)*num(x.price), 0);
  const handle = async () => {
    if (!customer.trim()) return alert("Enter customer name");
    const valid = items.filter(x => x.vegId && x.kg && x.price);
    if (!valid.length) return alert("Add at least one item");
    for (const item of valid) {
      const avail = stock.filter(s => s.vegId===item.vegId).reduce((s,x) => s+x.remaining, 0);
      const veg = vegetables.find(v => v.id===item.vegId);
      if (num(item.kg) > avail) { alert(Not enough ${veg?.name} — only ${avail}kg left); return; }
    }
    setSaving(true);
    await addBill({ customer:customer.trim(), items:valid.map(x => ({ vegId:x.vegId, name:vegetables.find(v=>v.id===x.vegId)?.name||"", kg:num(x.kg), price:num(x.price) })), total });
    setCustomer(""); setItems([{ vegId:"", kg:"", price:"" }]); setSaving(false);
  };
  return (
    <div>
      <Section title="New Bill">
        <Row label="Customer Name"><input style={inp} placeholder="e.g. Ravi Store" value={customer} onChange={e => setCustomer(e.target.value)} /></Row>
        {items.map((item, i) => (
          <div key={i} style={{ background:"#f9fafb", borderRadius:10, padding:10, marginBottom:8 }}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
              <span style={{ fontSize:12, fontWeight:600, color:"#6b7280" }}>Item {i+1}</span>
              {items.length>1 && <button onClick={() => setItems(items.filter((_,idx)=>idx!==i))} style={{ fontSize:11, color:"#dc2626", background:"none", border:"none", cursor:"pointer" }}>Remove</button>}
            </div>
            <select style={{ ...sel, marginBottom:6 }} value={item.vegId} onChange={e => setItem(i,"vegId",e.target.value)}>
              <option value="">Select vegetable</option>
              {vegetables.map(v => { const avail=stock.filter(s=>s.vegId===v.id).reduce((s,x)=>s+x.remaining,0); return <option key={v.id} value={v.id}>{v.name} ({avail}kg)</option>; })}
            </select>
            <div style={{ display:"flex", gap:6 }}>
              <input style={{ ...inp, flex:1 }} type="number" placeholder="Qty kg" value={item.kg} onChange={e => setItem(i,"kg",e.target.value)} />
              <input style={{ ...inp, flex:1 }} type="number" placeholder="₹/kg" value={item.price} onChange={e => setItem(i,"price",e.target.value)} />
            </div>
            {item.kg && item.price && <div style={{ textAlign:"right", fontSize:13, color:"#16a34a", fontWeight:700, marginTop:4 }}>= {rs(num(item.kg)*num(item.price))}</div>}
          </div>
        ))}
        <button onClick={() => setItems([...items,{vegId:"",kg:"",price:""}])} style={{ width:"100%", background:"none", border:"1px dashed #d1d5db", borderRadius:10, padding:"8px", fontSize:13, color:"#6b7280", cursor:"pointer", marginBottom:10 }}>+ Add item</button>
        <div style={{ display:"flex", justifyContent:"space-between", padding:"10px 0", fontSize:16, fontWeight:700, borderTop:"2px solid #e5e7eb" }}><span>Total</span><span style={{ color:"#16a34a" }}>{rs(total)}</span></div>
        <Btn onClick={handle}>{saving ? "Saving..." : "Save Bill"}</Btn>
      </Section>
    </div>
  );
}

function LedgerTab({ bills, addPayment }) {
  const [open, setOpen] = useState(null); const [payAmt, setPayAmt] = useState(""); const [payNote, setPayNote] = useState(""); const [filter, setFilter] = useState("all"); const [saving, setSaving] = useState(false);
  const filtered = bills.filter(b => filter==="due" ? b.paid<b.total : filter==="done" ? b.paid>=b.total : true);
  const handlePay = async (id) => {
    const amt = num(payAmt); if (!amt) return alert("Enter amount");
    setSaving(true); await addPayment(id, amt, payNote.trim()||"Cash"); setPayAmt(""); setPayNote(""); setSaving(false);
  };
  return (
    <div>
      <div style={{ display:"flex", gap:6, marginBottom:12 }}>
        {["all","due","done"].map(f => <button key={f} onClick={() => setFilter(f)} style={{ flex:1, padding:"7px 0", borderRadius:10, border:"1px solid", cursor:"pointer", fontSize:12, fontWeight:700, background:filter===f?"#16a34a":"#fff", color:filter===f?"#fff":"#6b7280", borderColor:filter===f?"#16a34a":"#e5e7eb" }}>{f==="all"?"All":f==="due"?"⏳ Due":"✅ Paid"}</button>)}
      </div>
      {filtered.length===0 && <Empty text="No bills yet" />}
      {[...filtered].reverse().map(b => {
        const due = b.total-b.paid; const pct = Math.min(100,Math.round((b.paid/b.total)*100)); const isOpen = open===b.id;
        return (
          <div key={b.id} style={{ background:"#fff", borderRadius:14, marginBottom:10, overflow:"hidden", border:isOpen?"2px solid #16a34a":"1px solid #e5e7eb" }}>
            <div onClick={() => setOpen(isOpen?null:b.id)} style={{ padding:"12px 14px", cursor:"pointer" }}>
              <div style={{ display:"flex", justifyContent:"space-between" }}>
                <div><div style={{ fontWeight:700 }}>{b.customer}</div><div style={{ fontSize:11, color:"#9ca3af" }}>{b.date}</div></div>
                <div style={{ textAlign:"right" }}><div style={{ fontWeight:700 }}>{rs(b.total)}</div><div style={{ fontSize:11, fontWeight:700, color:due===0?"#16a34a":"#dc2626" }}>{due===0?"✓ Paid":Due ${rs(due)}}</div></div>
              </div>
              <div style={{ marginTop:8 }}>
                <div style={{ height:4, background:"#f3f4f6", borderRadius:4 }}><div style={{ height:4, width:${pct}%, background:"#16a34a", borderRadius:4 }} /></div>
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:10, color:"#9ca3af", marginTop:2 }}><span>Paid {rs(b.paid)}</span><span>{pct}%</span></div>
              </div>
            </div>
            {isOpen && (
              <div style={{ padding:"0 14px 14px", borderTop:"1px solid #f3f4f6" }}>
                <div style={{ marginTop:10, marginBottom:8 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:"#9ca3af", marginBottom:4 }}>ITEMS</div>
                  {b.items.map((item,i) => <div key={i} style={{ display:"flex", justifyContent:"space-between", fontSize:13, padding:"3px 0" }}><span>{item.name} · {item.kg}kg @ {rs(item.price)}</span><span style={{ fontWeight:600 }}>{rs(item.kg*item.price)}</span></div>)}
                </div>
                {b.payments.length>0 && <div style={{ marginBottom:10 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:"#9ca3af", marginBottom:4 }}>PAYMENTS</div>
                  {b.payments.map((p,i) => <div key={i} style={{ display:"flex", justifyContent:"space-between", fontSize:13, color:"#16a34a", padding:"2px 0" }}><span>{p.date} · {p.note}</span><span style={{ fontWeight:700 }}>+{rs(p.amount)}</span></div>)}
                </div>}
                {due>0 && <div style={{ background:"#fefce8", borderRadius:10, padding:10, border:"1px solid #fef08a" }}>
                  <div style={{ fontSize:12, fontWeight:700, color:"#854d0e", marginBottom:8 }}>Collect · Due {rs(due)}</div>
                  <div style={{ display:"flex", gap:6, marginBottom:6 }}>
                    <input style={{ ...inp, flex:1 }} type="number" placeholder="Amount" value={payAmt} onChange={e => setPayAmt(e.target.value)} />
                    <input style={{ ...inp, flex:1 }} placeholder="Cash/UPI" value={payNote} onChange={e => setPayNote(e.target.value)} />
                  </div>
                  <Btn color="#ca8a04" onClick={() => handlePay(b.id)}>{saving?"Saving...":"Record Payment"}</Btn>
                </div>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SummaryTab({ stock, bills, profit, totalStockCost, totalRevenue, totalCollected, totalDue }) {
  const vegStats = {};
  stock.forEach(s => { if (!vegStats[s.vegName]) vegStats[s.vegName]={bought:0,cost:0,sold:0,revenue:0,remaining:0}; vegStats[s.vegName].bought+=s.boughtKg; vegStats[s.vegName].cost+=s.boughtKg*s.buyPrice; vegStats[s.vegName].remaining+=s.remaining; });
  bills.forEach(b => { b.items.forEach(item => { if (!vegStats[item.name]) vegStats[item.name]={bought:0,cost:0,sold:0,revenue:0,remaining:0}; vegStats[item.name].sold+=item.kg; vegStats[item.name].revenue+=item.kg*item.price; }); });
  return (
    <div>
      <Section title="Overall Summary">
        <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
          {[{label:"Stock Cost",val:rs(totalStockCost),color:"#1d4ed8"},{label:"Revenue",val:rs(totalRevenue),color:"#16a34a"},{label:"Collected",val:rs(totalCollected),color:"#16a34a"},{label:"Due",val:rs(totalDue),color:"#dc2626"},{label:"Profit",val:rs(profit),color:profit>=0?"#16a34a":"#dc2626"},{label:"Bills",val:bills.length,color:"#7c3aed"}].map(c => (
            <div key={c.label} style={{ background:"#fff", borderRadius:12, padding:"12px 14px", flex:1, minWidth:"45%", border:"1px solid #e5e7eb" }}>
              <div style={{ fontSize:18, fontWeight:800, color:c.color }}>{c.val}</div>
              <div style={{ fontSize:11, color:"#9ca3af", marginTop:2 }}>{c.label}</div>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Per Vegetable">
        {Object.keys(vegStats).length===0 && <Empty text="No data yet" />}
        {Object.entries(vegStats).map(([name,v]) => { const p=v.revenue-v.cost; return (
          <div key={name} style={{ padding:"10px 0", borderBottom:"1px solid #f3f4f6" }}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:4 }}><span style={{ fontWeight:700 }}>{name}</span><span style={{ fontWeight:700, color:p>=0?"#16a34a":"#dc2626" }}>{p>=0?"+":""}{rs(p)}</span></div>
            <div style={{ display:"flex", gap:12, fontSize:12, color:"#6b7280" }}><span>Bought: {v.bought}kg</span><span>Sold: {v.sold}kg</span><span style={{ color:v.remaining<20?"#dc2626":"#16a34a" }}>Left: {v.remaining}kg</span></div>
          </div>
        ); })}
