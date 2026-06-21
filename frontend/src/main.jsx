import React, { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Boxes, LayoutDashboard, Package, ShoppingCart, Users, X } from "lucide-react";
import { api } from "./api";
import "./styles.css";

const money = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value);
const emptyProduct = { name: "", sku: "", price: "", quantity: "" };
const emptyCustomer = { full_name: "", email: "", phone: "" };

function App() {
  const [tab, setTab] = useState("dashboard");
  const [data, setData] = useState({ products: [], customers: [], orders: [], dashboard: {} });
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [products, customers, orders, dashboard] = await Promise.all([
        api("/products"), api("/customers"), api("/orders"), api("/dashboard"),
      ]);
      setData({ products, customers, orders, dashboard });
    } catch (error) { setNotice({ type: "error", text: error.message }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const run = async (action, success) => {
    try { await action(); setNotice({ type: "success", text: success }); await refresh(); return true; }
    catch (error) { setNotice({ type: "error", text: error.message }); return false; }
  };

  const nav = [
    ["dashboard", LayoutDashboard, "Dashboard"], ["products", Package, "Products"],
    ["customers", Users, "Customers"], ["orders", ShoppingCart, "Orders"],
  ];
  return <div className="shell">
    <aside><div className="brand"><Boxes/><span>Stockroom</span></div><nav>{nav.map(([id, Icon, label]) =>
      <button className={tab === id ? "active" : ""} onClick={() => setTab(id)} key={id}><Icon size={19}/>{label}</button>)}</nav>
      <small>Inventory, in order.</small></aside>
    <main><header><div><p className="eyebrow">OPERATIONS</p><h1>{nav.find(([id]) => id === tab)[2]}</h1></div><div className="status"><i/> API connected</div></header>
      {notice && <div className={`notice ${notice.type}`}>{notice.text}<button onClick={() => setNotice(null)}><X size={17}/></button></div>}
      {loading ? <div className="loading">Loading workspace…</div> : <>
        {tab === "dashboard" && <Dashboard data={data}/>} 
        {tab === "products" && <Products products={data.products} run={run}/>} 
        {tab === "customers" && <Customers customers={data.customers} run={run}/>} 
        {tab === "orders" && <Orders data={data} run={run}/>} 
      </>}
    </main>
  </div>;
}

function Dashboard({ data }) {
  const cards = [["Products", data.dashboard.total_products], ["Customers", data.dashboard.total_customers], ["Orders", data.dashboard.total_orders], ["Low stock", data.dashboard.low_stock_products]];
  const low = data.products.filter((p) => p.quantity <= 5);
  return <><section className="stats">{cards.map(([label, value], i) => <article key={label}><span>{label}</span><strong>{value ?? 0}</strong><em className={`accent a${i}`}/></article>)}</section>
    <section className="panel"><div className="panel-head"><div><h2>Stock watch</h2><p>Products at or below five units</p></div></div>
      {low.length ? <div className="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Available</th></tr></thead><tbody>{low.map((p) => <tr key={p.id}><td>{p.name}</td><td><code>{p.sku}</code></td><td><span className="pill danger">{p.quantity} left</span></td></tr>)}</tbody></table></div> : <Empty text="Everything is comfortably stocked."/>}</section></>;
}

function Products({ products, run }) {
  const [form, setForm] = useState(emptyProduct); const [editing, setEditing] = useState(null);
  const submit = async (e) => { e.preventDefault(); const payload = {...form, price: Number(form.price), quantity: Number(form.quantity)};
    const ok = await run(() => api(editing ? `/products/${editing}` : "/products", {method: editing ? "PUT" : "POST", body: JSON.stringify(payload)}), editing ? "Product updated." : "Product added.");
    if (ok) { setForm(emptyProduct); setEditing(null); }};
  const edit = (p) => { setEditing(p.id); setForm({name:p.name, sku:p.sku, price:p.price, quantity:p.quantity}); };
  return <div className="split"><Form title={editing ? "Update product" : "Add product"} onSubmit={submit} submit={editing ? "Save changes" : "Add product"} cancel={editing && (() => {setEditing(null);setForm(emptyProduct);})}>
      <Field label="Product name"><input required maxLength="160" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field>
      <Field label="SKU / code"><input required maxLength="64" value={form.sku} onChange={e=>setForm({...form,sku:e.target.value})}/></Field>
      <div className="row"><Field label="Price"><input required min="0.01" step="0.01" type="number" value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/></Field><Field label="Stock"><input required min="0" type="number" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></Field></div>
    </Form><ListPanel title="Product catalog" count={products.length}>{products.length ? <div className="table-wrap"><table><thead><tr><th>Product</th><th>Price</th><th>Stock</th><th/></tr></thead><tbody>{products.map(p=><tr key={p.id}><td><b>{p.name}</b><small>{p.sku}</small></td><td>{money(p.price)}</td><td>{p.quantity}</td><td className="actions"><button onClick={()=>edit(p)}>Edit</button><button className="red" onClick={()=>confirm("Delete this product?")&&run(()=>api(`/products/${p.id}`,{method:"DELETE"}),"Product deleted.")}>Delete</button></td></tr>)}</tbody></table></div>:<Empty text="Add your first product."/>}</ListPanel></div>;
}

function Customers({ customers, run }) {
  const [form,setForm]=useState(emptyCustomer);
  const submit=async(e)=>{e.preventDefault();if(await run(()=>api("/customers",{method:"POST",body:JSON.stringify(form)}),"Customer added."))setForm(emptyCustomer);};
  return <div className="split"><Form title="Add customer" onSubmit={submit} submit="Add customer"><Field label="Full name"><input required value={form.full_name} onChange={e=>setForm({...form,full_name:e.target.value})}/></Field><Field label="Email"><input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></Field><Field label="Phone"><input required minLength="5" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></Field></Form>
    <ListPanel title="Customers" count={customers.length}>{customers.length?<div className="table-wrap"><table><thead><tr><th>Name</th><th>Phone</th><th/></tr></thead><tbody>{customers.map(c=><tr key={c.id}><td><b>{c.full_name}</b><small>{c.email}</small></td><td>{c.phone}</td><td className="actions"><button className="red" onClick={()=>confirm("Delete this customer?")&&run(()=>api(`/customers/${c.id}`,{method:"DELETE"}),"Customer deleted.")}>Delete</button></td></tr>)}</tbody></table></div>:<Empty text="Add your first customer."/>}</ListPanel></div>;
}

function Orders({ data, run }) {
  const [form,setForm]=useState({customer_id:"",product_id:"",quantity:1}); const [selected,setSelected]=useState(null);
  const submit=async(e)=>{e.preventDefault();const payload={customer_id:Number(form.customer_id),items:[{product_id:Number(form.product_id),quantity:Number(form.quantity)}]};if(await run(()=>api("/orders",{method:"POST",body:JSON.stringify(payload)}),"Order placed and stock updated."))setForm({customer_id:"",product_id:"",quantity:1});};
  return <div className="split"><Form title="Create order" onSubmit={submit} submit="Place order"><Field label="Customer"><select required value={form.customer_id} onChange={e=>setForm({...form,customer_id:e.target.value})}><option value="">Select customer</option>{data.customers.map(c=><option value={c.id} key={c.id}>{c.full_name}</option>)}</select></Field><Field label="Product"><select required value={form.product_id} onChange={e=>setForm({...form,product_id:e.target.value})}><option value="">Select product</option>{data.products.map(p=><option value={p.id} key={p.id} disabled={!p.quantity}>{p.name} — {p.quantity} available</option>)}</select></Field><Field label="Quantity"><input required min="1" type="number" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></Field></Form>
    <ListPanel title="Recent orders" count={data.orders.length}>{data.orders.length?<div className="table-wrap"><table><thead><tr><th>Order</th><th>Total</th><th/></tr></thead><tbody>{data.orders.map(o=><tr key={o.id}><td><b>#{o.id} · {o.customer.full_name}</b><small>{new Date(o.created_at).toLocaleString()}</small></td><td>{money(o.total_amount)}</td><td className="actions"><button onClick={()=>setSelected(o)}>View</button><button className="red" onClick={()=>confirm("Cancel order and restore its stock?")&&run(()=>api(`/orders/${o.id}`,{method:"DELETE"}),"Order cancelled; stock restored.")}>Cancel</button></td></tr>)}</tbody></table></div>:<Empty text="No orders placed yet."/>}</ListPanel>
    {selected&&<div className="modal-bg" onClick={()=>setSelected(null)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setSelected(null)}><X/></button><p className="eyebrow">ORDER #{selected.id}</p><h2>{selected.customer.full_name}</h2>{selected.items.map(i=><div className="line" key={i.id}><span>{i.product.name} × {i.quantity}</span><b>{money(i.unit_price*i.quantity)}</b></div>)}<div className="line total"><span>Total</span><b>{money(selected.total_amount)}</b></div></div></div>}</div>;
}

function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function Form({title,onSubmit,submit,cancel,children}){return <section className="panel form-panel"><h2>{title}</h2><form onSubmit={onSubmit}>{children}<button className="primary">{submit}</button>{cancel&&<button type="button" className="secondary" onClick={cancel}>Cancel</button>}</form></section>}
function ListPanel({title,count,children}){return <section className="panel grow"><div className="panel-head"><h2>{title}</h2><span className="count">{count}</span></div>{children}</section>}
function Empty({text}){return <div className="empty"><Boxes size={30}/><p>{text}</p></div>}

createRoot(document.getElementById("root")).render(<React.StrictMode><App/></React.StrictMode>);
