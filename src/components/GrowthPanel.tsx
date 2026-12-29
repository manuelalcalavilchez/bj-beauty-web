import React, { useEffect, useMemo, useState } from 'react';
import {
  SealPercentIcon as BadgePercent,
  GiftIcon as Gift,
  InstagramLogoIcon as Instagram,
  MegaphoneSimpleIcon as Megaphone,
  PlusIcon as Plus,
  FloppyDiskIcon as Save,
  TrashIcon as Trash2,
  CopyIcon as Copy,
  CheckCircleIcon as CheckCircle2,
  CalendarPlusIcon as CalendarDays,
  WalletIcon as Wallet,
  ArrowsClockwiseIcon as RefreshCw
} from '@phosphor-icons/react';
import { apiService } from '../data/api';

type Section = 'offers' | 'vouchers' | 'campaigns';
type Offer = { id: string; title: string; description: string; badge: string; discountType: string; discountValue: string; startDate: string; endDate: string; active: number; showOnHome: number };
type Voucher = { id: string; code: string; purchaserName: string; recipientName: string; recipientEmail: string; message: string; initialAmount: number; balance: number; status: string; displayStatus?: string; expiresAt: string; createdAt: string };
type Campaign = { id: string; title: string; caption: string; channel: string; status: string; scheduledAt: string; galleryId: string; instagramEnabled: number; consentConfirmed: number };
type Photo = { id: string; title?: string; caption?: string; photoBase64?: string };
const money = (n: number) => `${Number(n || 0).toFixed(2).replace('.', ',')} €`;
const emptyOffer = (): Omit<Offer, 'id'> => ({ title: '', description: '', badge: 'Oferta especial', discountType: 'text', discountValue: '', startDate: new Date().toISOString().slice(0,10), endDate: '', active: 0, showOnHome: 0 });
const emptyCampaign = (): Omit<Campaign, 'id'> => ({ title: '', caption: '', channel: 'Instagram', status: 'Borrador', scheduledAt: '', galleryId: '', instagramEnabled: 0, consentConfirmed: 0 });

export const GrowthPanel: React.FC = () => {
  const [section, setSection] = useState<Section>('offers');
  const [offers, setOffers] = useState<Offer[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [offerForm, setOfferForm] = useState<any>(emptyOffer());
  const [editingOfferId, setEditingOfferId] = useState('');
  const [voucherForm, setVoucherForm] = useState({ purchaserName: '', recipientName: '', recipientEmail: '', message: '', amount: '30', expiresAt: '' });
  const [campaignForm, setCampaignForm] = useState<any>(emptyCampaign());
  const [editingCampaignId, setEditingCampaignId] = useState('');
  const [redeemTarget, setRedeemTarget] = useState<Voucher | null>(null);
  const [redeemAmount, setRedeemAmount] = useState('');
  const [redeemNote, setRedeemNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const refresh = async () => {
    const [o, v, c, g, crm] = await Promise.all([apiService.getStaffOffers(), apiService.getVouchers(), apiService.getCampaigns(), apiService.getGallery(), apiService.getCrmCustomers()]);
    setOffers(Array.isArray(o) ? o : []); setVouchers(Array.isArray(v) ? v : []); setCampaigns(Array.isArray(c) ? c : []); setPhotos(Array.isArray(g) ? g : []); setCustomers(Array.isArray(crm) ? crm : []);
  };
  useEffect(() => { refresh(); }, []);
  const publishedOffers = offers.filter(o => o.active && o.showOnHome);
  const activeVouchers = vouchers.filter(v => (v.displayStatus || v.status) === 'Activo');
  const approvedCampaigns = campaigns.filter(c => (c.status === 'Aprobada' || (c.status === 'Programada' && c.scheduledAt && new Date(c.scheduledAt) <= new Date())) && c.instagramEnabled && c.consentConfirmed);
  const optedInCustomers = customers.filter(customer => customer.marketingConsent === 1 || customer.marketingConsent === true);
  const photoOptions = useMemo(() => photos.filter(p => p.photoBase64), [photos]);

  const saveOffer = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMessage('');
    const result = await apiService.saveOffer(offerForm, editingOfferId || undefined);
    setBusy(false);
    if (result?.success) { setMessage('Oferta guardada. Si está activa y marcada para portada, aparecerá automáticamente en la web.'); setOfferForm(emptyOffer()); setEditingOfferId(''); await refresh(); }
    else setMessage(result?.error || 'No se pudo guardar la oferta.');
  };
  const editOffer = (offer: Offer) => { setEditingOfferId(offer.id); setOfferForm({ ...offer, active: Boolean(offer.active), showOnHome: Boolean(offer.showOnHome) }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const removeOffer = async (offer: Offer) => { if (!window.confirm(`¿Eliminar la oferta «${offer.title}»?`)) return; const result = await apiService.deleteOffer(offer.id); if (result?.success) { setMessage('Oferta eliminada.'); await refresh(); } else setMessage(result?.error || 'No se pudo eliminar.'); };

  const createVoucher = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMessage('');
    const result = await apiService.createVoucher({ ...voucherForm, amount: Number(voucherForm.amount) });
    setBusy(false);
    if (result?.success) { setMessage(`Bono emitido: ${result.code}. Copia y entrega el código a la persona destinataria.`); setVoucherForm({ purchaserName: '', recipientName: '', recipientEmail: '', message: '', amount: '30', expiresAt: '' }); await refresh(); }
    else setMessage(result?.error || 'No se pudo emitir el bono.');
  };
  const redeem = async (e: React.FormEvent) => {
    e.preventDefault(); if (!redeemTarget) return; setBusy(true);
    const result = await apiService.redeemVoucher(redeemTarget.id, Number(redeemAmount), redeemNote);
    setBusy(false);
    if (result?.success) { setMessage(`Canje registrado. Saldo restante: ${money(result.balance)}.`); setRedeemTarget(null); setRedeemAmount(''); setRedeemNote(''); await refresh(); }
    else setMessage(result?.error || 'No se pudo registrar el canje.');
  };

  const saveCampaign = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMessage('');
    const result = await apiService.saveCampaign(campaignForm, editingCampaignId || undefined);
    setBusy(false);
    if (result?.success) { setMessage('Campaña guardada. Para entrar en el feed de Instagram debe estar Aprobada, tener una foto y consentimiento confirmado.'); setCampaignForm(emptyCampaign()); setEditingCampaignId(''); await refresh(); }
    else setMessage(result?.error || 'No se pudo guardar la campaña.');
  };
  const editCampaign = (campaign: Campaign) => { setEditingCampaignId(campaign.id); setCampaignForm({ ...campaign, instagramEnabled: Boolean(campaign.instagramEnabled), consentConfirmed: Boolean(campaign.consentConfirmed) }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const removeCampaign = async (campaign: Campaign) => { if (!window.confirm(`¿Eliminar la campaña «${campaign.title}»?`)) return; const result = await apiService.deleteCampaign(campaign.id); if (result?.success) { setMessage('Campaña eliminada.'); await refresh(); } else setMessage(result?.error || 'No se pudo eliminar.'); };

  const printVoucher = (v: Voucher) => {
    const esc=(x:unknown)=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]||''));
    const pop=window.open('','_blank','width=900,height=700');if(!pop){setMessage('Permite las ventanas emergentes para imprimir el bono.');return;}
    const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Bono regalo Bettynails</title><style>body{margin:0;padding:36px;background:#fff9f3;font-family:Arial;color:#551526}.voucher{max-width:760px;margin:20px auto;padding:44px;border:1px solid #c59285;border-radius:26px;background:linear-gradient(135deg,#fff,#f9ece7)}.brand{text-align:center;letter-spacing:5px;color:#8b2450}.eyebrow{text-align:center;margin-top:40px;color:#b8923a;letter-spacing:4px;text-transform:uppercase}.title{text-align:center;font:48px Georgia}.amount{text-align:center;font:58px Georgia;color:#8b2450}.recipient{text-align:center;font-size:20px}.message{text-align:center;font:italic 18px/1.6 Georgia;color:#6b344c}.code{text-align:center;margin-top:35px;padding:15px;border-top:1px dashed #c5a45d;border-bottom:1px dashed #c5a45d;letter-spacing:4px;font-weight:bold}.meta{display:flex;justify-content:space-between;margin-top:24px;color:#77636d;font-size:11px}.footer{text-align:center;margin-top:30px;font-size:10px;letter-spacing:2px;color:#8b2450}@media print{body{padding:0;background:#fff}.voucher{margin:0;min-height:180mm;print-color-adjust:exact}}</style></head><body><main class="voucher"><div class="brand">✦ Bettynails · ESTÉTICA Y BIENESTAR ✦</div><div class="eyebrow">Un regalo para cuidarte</div><h1 class="title">Bono Regalo</h1><div class="amount">'+esc(money(v.initialAmount))+'</div><p class="recipient">Para: <strong>'+esc(v.recipientName||'Una persona especial')+'</strong></p><p class="message">'+esc(v.message||'Disfruta de un momento solo para ti.')+'</p><div class="code">CÓDIGO · '+esc(v.code)+'</div><div class="meta"><span>Saldo: '+esc(money(v.balance))+'</span><span>'+(v.expiresAt?'Válido hasta: '+esc(v.expiresAt):'Sin caducidad indicada')+'</span></div><div class="footer">TU BELLEZA, NUESTRA PASIÓN</div></main><script>window.onload=()=>window.print()<\/script></body></html>';
    pop.document.write(html);pop.document.close();
  };
  const sendVoucher = async (v: Voucher) => {if(!v.recipientEmail){setMessage('Añade un email al destinatario.');return;}setBusy(true);setMessage('');const r=await apiService.sendVoucherEmail(v.id);setBusy(false);setMessage(r?.success?(r.dev?'SMTP no configurado: el servidor está en modo prueba; no se ha enviado ningún correo.':'Bono enviado a '+v.recipientEmail+'.'):(r?.error||'No se pudo enviar el bono.'));};
  const copyText = async (value: string) => { try { await navigator.clipboard.writeText(value); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { setMessage('No se pudo copiar automáticamente. Selecciona y copia el texto.'); } };
  const feedUrl = `${window.location.origin}/api/public/content-feed`;
  const exportConsentedContacts = () => {
    const rows = optedInCustomers.filter(customer => customer.phone || customer.email);
    if (!rows.length) { setMessage('No hay clientes con consentimiento y datos de contacto exportables.'); return; }
    const columns = ['Nombre', 'Telefono', 'Email', 'Consentimiento registrado', 'Origen del consentimiento'];
    const quote = (value: unknown) => { const raw = String(value ?? ''); const safe = /^[=+@\-\t\r]/.test(raw) ? `'${raw}` : raw; return `"${safe.replace(/"/g, '""')}"`; };
    const csv = '\uFEFF' + [columns, ...rows.map(customer => [customer.name, customer.phone, customer.email, customer.marketingConsentAt, customer.marketingConsentSource])].map(row => row.map(quote).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'bettynails-clientes-con-consentimiento.csv'; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <div className="space-y-5">
    <section className="rounded-3xl bg-gradient-to-br from-[#551526] to-[#8B2450] p-5 sm:p-7 text-white">
      <p className="text-[10px] font-bold uppercase tracking-[.22em] text-pink-200">Bettynails · Crecimiento</p>
      <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">Promociones, bonos y campañas</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mt-5">
        <div className="rounded-2xl bg-white/10 p-3"><BadgePercent className="w-4 h-4 mb-2"/><strong className="block text-2xl">{publishedOffers.length}</strong><span className="text-[10px] text-pink-100">Ofertas en portada</span></div>
        <div className="rounded-2xl bg-white/10 p-3"><Gift className="w-4 h-4 mb-2"/><strong className="block text-2xl">{activeVouchers.length}</strong><span className="text-[10px] text-pink-100">Bonos activos</span></div>
        <div className="rounded-2xl bg-white/10 p-3"><Instagram className="w-4 h-4 mb-2"/><strong className="block text-2xl">{approvedCampaigns.length}</strong><span className="text-[10px] text-pink-100">En feed autorizado</span></div>
        <div className="rounded-2xl bg-white/10 p-3"><CheckCircle2 className="w-4 h-4 mb-2"/><strong className="block text-2xl">{optedInCustomers.length}</strong><span className="text-[10px] text-pink-100">Clientes con consentimiento</span></div>
      </div>
    </section>

    <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-2 border border-pink-100">
      {([{id:'offers',label:'Ofertas',Icon:BadgePercent},{id:'vouchers',label:'Bonos regalo',Icon:Gift},{id:'campaigns',label:'Instagram',Icon:Instagram}] as const).map(item => <button key={item.id} onClick={() => {setSection(item.id);setMessage('');}} className={`min-h-12 rounded-xl px-2 py-2 text-[11px] sm:text-sm font-bold flex flex-col sm:flex-row items-center justify-center gap-1.5 ${section===item.id?'bg-[#551526] text-white':'text-[#551526]/70 hover:bg-pink-50'}`}><item.Icon className="w-4 h-4"/>{item.label}</button>)}
    </div>
    {message && <div className="rounded-xl border border-pink-200 bg-pink-50 p-3 text-xs text-[#551526]">{message}</div>}

    {section === 'offers' && <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <form onSubmit={saveOffer} className="rounded-3xl bg-white border border-pink-100 p-5 space-y-3">
        <div><h3 className="font-display text-xl font-bold text-[#551526]">{editingOfferId ? 'Editar oferta' : 'Crear oferta'}</h3><p className="text-xs text-neutral-500 mt-1">Las ofertas activas se publican en la portada dentro de sus fechas.</p></div>
        <label className="block text-xs font-semibold">Título<input required maxLength={120} value={offerForm.title} onChange={e=>setOfferForm((v:any)=>({...v,title:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm" placeholder="Ej. Semana de manicura"/></label>
        <label className="block text-xs font-semibold">Descripción<textarea maxLength={500} rows={3} value={offerForm.description} onChange={e=>setOfferForm((v:any)=>({...v,description:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm" placeholder="Explica qué incluye y condiciones."/></label>
        <div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold">Etiqueta<input value={offerForm.badge} onChange={e=>setOfferForm((v:any)=>({...v,badge:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm" placeholder="Oferta especial"/></label><label className="text-xs font-semibold">Precio / descuento<input value={offerForm.discountValue} onChange={e=>setOfferForm((v:any)=>({...v,discountValue:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm" placeholder="-15 % / 25 €"/></label></div>
        <div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold">Desde<input type="date" value={offerForm.startDate} onChange={e=>setOfferForm((v:any)=>({...v,startDate:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label><label className="text-xs font-semibold">Hasta<input type="date" value={offerForm.endDate} onChange={e=>setOfferForm((v:any)=>({...v,endDate:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label></div>
        <div className="space-y-2 text-xs"><label className="flex items-center gap-2"><input type="checkbox" checked={!!offerForm.active} onChange={e=>setOfferForm((v:any)=>({...v,active:e.target.checked}))}/> Oferta activa</label><label className="flex items-center gap-2"><input type="checkbox" checked={!!offerForm.showOnHome} onChange={e=>setOfferForm((v:any)=>({...v,showOnHome:e.target.checked}))}/> Mostrar en portada</label></div>
        <div className="flex gap-2"><button disabled={busy} className="flex-1 rounded-xl bg-[#551526] text-white p-3 text-sm font-bold flex justify-center gap-2"><Save className="w-4 h-4"/>{busy?'Guardando…':editingOfferId?'Guardar cambios':'Crear oferta'}</button>{editingOfferId && <button type="button" onClick={()=>{setEditingOfferId('');setOfferForm(emptyOffer());}} className="rounded-xl border px-4 text-sm">Cancelar</button>}</div>
      </form>
      <div className="space-y-3"><h3 className="font-bold text-[#551526]">Ofertas creadas ({offers.length})</h3>{offers.length===0?<p className="rounded-2xl bg-white p-5 text-sm text-neutral-500">Todavía no hay ofertas.</p>:offers.map(o=><article key={o.id} className="rounded-2xl bg-white border border-pink-100 p-4"><div className="flex items-start gap-3"><div className="rounded-xl bg-pink-50 p-3 text-[#92243B]"><BadgePercent className="w-5 h-5"/></div><div className="min-w-0 flex-1"><div className="flex flex-wrap gap-2 items-center"><strong className="text-sm text-[#551526]">{o.title}</strong><span className={`text-[9px] px-2 py-1 rounded-full ${o.active?'bg-emerald-100 text-emerald-800':'bg-neutral-100 text-neutral-500'}`}>{o.active?'Activa':'Pausada'}</span></div><p className="text-xs text-neutral-500 mt-1">{o.description}</p><p className="text-[10px] text-neutral-400 mt-2">{o.startDate||'Sin inicio'} → {o.endDate||'Sin caducidad'} · {o.showOnHome?'En portada':'Oculta'}</p></div></div><div className="flex justify-end gap-2 mt-3"><button onClick={()=>editOffer(o)} className="rounded-lg border px-3 py-2 text-xs">Editar</button><button onClick={()=>removeOffer(o)} className="rounded-lg border border-rose-100 px-3 py-2 text-xs text-rose-600"><Trash2 className="w-3.5 h-3.5"/></button></div></article>)}</div>
    </div>}

    {section === 'vouchers' && <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <form onSubmit={createVoucher} className="rounded-3xl bg-white border border-pink-100 p-5 space-y-3"><div><h3 className="font-display text-xl font-bold text-[#551526]">Emitir bono regalo</h3><p className="text-xs text-neutral-500 mt-1">Genera un código único y registra el saldo para canjes en el salón.</p></div>
        <label className="block text-xs font-semibold">Comprador/a<input value={voucherForm.purchaserName} onChange={e=>setVoucherForm(v=>({...v,purchaserName:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label>
        <label className="block text-xs font-semibold">Persona destinataria<input value={voucherForm.recipientName} onChange={e=>setVoucherForm(v=>({...v,recipientName:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label>
        <label className="block text-xs font-semibold">Email destinatario (opcional)<input type="email" value={voucherForm.recipientEmail} onChange={e=>setVoucherForm(v=>({...v,recipientEmail:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label>
        <div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold">Importe (€)<input type="number" min="0.01" max="5000" step="0.01" required value={voucherForm.amount} onChange={e=>setVoucherForm(v=>({...v,amount:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label><label className="text-xs font-semibold">Caducidad (opcional)<input type="date" value={voucherForm.expiresAt} onChange={e=>setVoucherForm(v=>({...v,expiresAt:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label></div>
        <label className="block text-xs font-semibold">Dedicatoria<textarea rows={2} maxLength={300} value={voucherForm.message} onChange={e=>setVoucherForm(v=>({...v,message:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label>
        <button disabled={busy} className="w-full rounded-xl bg-[#551526] text-white p-3 text-sm font-bold flex items-center justify-center gap-2"><Gift className="w-4 h-4"/>{busy?'Emitiendo…':'Emitir bono regalo'}</button>
        <p className="text-[10px] text-amber-700 bg-amber-50 rounded-xl p-3">La emisión aquí es manual: no cobra online. Registra el pago por separado antes de entregar el código. Los canjes reducen el saldo de forma segura.</p>
      </form>
      <div className="space-y-3"><h3 className="font-bold text-[#551526]">Bonos emitidos ({vouchers.length})</h3>{vouchers.length===0?<p className="rounded-2xl bg-white p-5 text-sm text-neutral-500">Aún no hay bonos regalo.</p>:vouchers.map(v=><article key={v.id} className="rounded-2xl bg-white border border-pink-100 p-4"><div className="flex justify-between gap-3"><div><strong className="font-mono text-sm text-[#551526]">{v.code}</strong><p className="text-xs text-neutral-500 mt-1">{v.recipientName||'Sin destinatario'} · {v.purchaserName||'Sin comprador'}</p></div><span className={`h-fit rounded-full px-2 py-1 text-[10px] ${(v.displayStatus || v.status)==='Activo'?'bg-emerald-100 text-emerald-800':'bg-neutral-100 text-neutral-500'}`}>{v.displayStatus || v.status}</span></div><div className="grid grid-cols-2 gap-2 mt-3"><div className="rounded-xl bg-pink-50 p-3"><span className="text-[10px] text-neutral-500">Saldo</span><strong className="block text-lg text-[#551526]">{money(v.balance)}</strong></div><div className="rounded-xl bg-neutral-50 p-3"><span className="text-[10px] text-neutral-500">Emitido</span><strong className="block text-lg text-[#551526]">{money(v.initialAmount)}</strong></div></div><div className="flex flex-wrap justify-end gap-2 mt-3"><button onClick={()=>printVoucher(v)} className="rounded-lg border border-[#D5B66B] bg-[#FFF9EC] px-3 py-2 text-xs">Imprimir / PDF</button><button disabled={busy||!v.recipientEmail} onClick={()=>sendVoucher(v)} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-40">Enviar email</button><button onClick={()=>copyText('Bono regalo Bettynails\nCódigo: '+v.code+'\nImporte: '+money(v.initialAmount)+'\nSaldo: '+money(v.balance))} className="rounded-lg border px-3 py-2 text-xs">Copiar</button>{(v.displayStatus || v.status)==='Activo' && <button onClick={()=>{setRedeemTarget(v);setRedeemAmount('');setRedeemNote('');}} className="rounded-lg bg-[#551526] px-3 py-2 text-xs text-white">Registrar canje</button>}</div></article>)}</div>
    </div>}

    {section === 'campaigns' && <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <form onSubmit={saveCampaign} className="rounded-3xl bg-white border border-pink-100 p-5 space-y-3"><div><h3 className="font-display text-xl font-bold text-[#551526]">{editingCampaignId?'Editar campaña':'Preparar publicación'}</h3><p className="text-xs text-neutral-500 mt-1">Prepara el contenido y autoriza expresamente su inclusión en el feed de Instagram Autopilot.</p></div>
        <label className="block text-xs font-semibold">Título interno<input required maxLength={120} value={campaignForm.title} onChange={e=>setCampaignForm((v:any)=>({...v,title:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label>
        <label className="block text-xs font-semibold">Texto de publicación<textarea required rows={5} maxLength={2000} value={campaignForm.caption} onChange={e=>setCampaignForm((v:any)=>({...v,caption:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm" placeholder="Texto, llamada a la acción y hashtags…"/></label>
        <label className="block text-xs font-semibold">Fotografía de la galería<select value={campaignForm.galleryId} onChange={e=>setCampaignForm((v:any)=>({...v,galleryId:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"><option value="">Seleccionar foto (obligatoria para Instagram)</option>{photoOptions.map(photo=><option key={photo.id} value={photo.id}>{photo.title||photo.caption||photo.id}</option>)}</select></label>
        {campaignForm.galleryId && <img src={photoOptions.find(p=>p.id===campaignForm.galleryId)?.photoBase64} alt="Vista previa de publicación" className="w-full max-h-48 rounded-xl object-cover"/>}
        <div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold">Canal<select value={campaignForm.channel} onChange={e=>setCampaignForm((v:any)=>({...v,channel:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"><option>Instagram</option><option>Facebook</option><option>Instagram y Facebook</option><option>WhatsApp (clientes autorizados)</option><option>Email (clientes autorizados)</option></select></label><label className="text-xs font-semibold">Estado<select value={campaignForm.status} onChange={e=>setCampaignForm((v:any)=>({...v,status:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"><option>Borrador</option><option>Aprobada</option><option>Programada</option><option>Archivada</option></select></label></div>
        <label className="block text-xs font-semibold">Fecha/hora prevista (opcional)<input type="datetime-local" value={campaignForm.scheduledAt} onChange={e=>setCampaignForm((v:any)=>({...v,scheduledAt:e.target.value}))} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label>
        <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900"><input type="checkbox" checked={!!campaignForm.consentConfirmed} onChange={e=>setCampaignForm((v:any)=>({...v,consentConfirmed:e.target.checked}))} className="mt-0.5"/><span>Confirmo que tenemos autorización para publicar esta fotografía y que no contiene datos personales ni imágenes de clientes sin consentimiento.</span></label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" disabled={!String(campaignForm.channel).toLowerCase().includes('instagram')} checked={!!campaignForm.instagramEnabled} onChange={e=>setCampaignForm((v:any)=>({...v,instagramEnabled:e.target.checked}))}/> Incluir en el feed de Instagram Autopilot</label>
        <div className="rounded-xl bg-pink-50 p-3 text-[11px] text-[#6B344C]">Audiencia disponible para comunicaciones comerciales: <strong>{optedInCustomers.length} clientes con consentimiento registrado</strong>. El módulo prepara el contenido; no envía WhatsApp ni email automáticamente. No se debe contactar a personas sin autorización.</div>
        <div className="flex gap-2"><button disabled={busy} className="flex-1 rounded-xl bg-[#551526] text-white p-3 text-sm font-bold flex items-center justify-center gap-2"><Save className="w-4 h-4"/>{busy?'Guardando…':'Guardar campaña'}</button>{editingCampaignId&&<button type="button" onClick={()=>{setEditingCampaignId('');setCampaignForm(emptyCampaign());}} className="rounded-xl border px-4 text-sm">Cancelar</button>}</div>
      </form>
      <div className="space-y-3"><h3 className="font-bold text-[#551526]">Campañas ({campaigns.length})</h3>{campaigns.length===0?<p className="rounded-2xl bg-white p-5 text-sm text-neutral-500">Todavía no hay campañas preparadas.</p>:campaigns.map(c=><article key={c.id} className="rounded-2xl bg-white border border-pink-100 p-4"><div className="flex justify-between gap-2"><strong className="text-sm text-[#551526]">{c.title}</strong><span className="rounded-full bg-pink-50 px-2 py-1 text-[10px]">{c.status}</span></div><p className="text-xs text-neutral-500 mt-2 whitespace-pre-wrap line-clamp-4">{c.caption}</p><p className="text-[10px] text-neutral-400 mt-2">{c.channel} · {c.instagramEnabled&&c.consentConfirmed&&c.status==='Aprobada'?'Incluida en feed':'No publicada en feed'}</p><div className="flex justify-end gap-2 mt-3"><button onClick={()=>editCampaign(c)} className="rounded-lg border px-3 py-2 text-xs">Editar</button><button onClick={()=>removeCampaign(c)} className="rounded-lg border border-rose-100 px-3 py-2 text-xs text-rose-600"><Trash2 className="w-3.5 h-3.5"/></button></div></article>)}</div>
      <div className="xl:col-span-2 rounded-2xl border border-pink-100 bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2 mb-4"><div><h4 className="font-bold text-sm text-[#551526]">Audiencia autorizada para campañas</h4><p className="text-xs text-neutral-500 mt-1">Exporta únicamente contactos que tienen consentimiento comercial registrado en CRM.</p></div><button onClick={exportConsentedContacts} className="rounded-xl bg-[#551526] px-3 py-2 text-xs font-bold text-white">Exportar {optedInCustomers.length} contactos autorizados</button></div><div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-bold text-sm text-[#551526]">Conexión con Instagram Autopilot</h4><p className="text-xs text-neutral-500 mt-1">Feed JSON protegido por CONTENT_FEED_API_KEY. Solo incluye campañas aprobadas, con foto y consentimiento.</p></div><button onClick={()=>copyText(feedUrl)} className="rounded-xl border px-3 py-2 text-xs flex items-center gap-2"><Copy className="w-3.5 h-3.5"/>{copied?'Copiado':'Copiar URL del feed'}</button></div><code className="block mt-3 break-all rounded-lg bg-neutral-50 p-3 text-[11px]">{feedUrl}</code><p className="mt-2 text-[10px] text-amber-700">Esto prepara y expone el contenido; no publica por sí solo en Instagram. La publicación efectiva depende de que Autopilot esté conectado y configurado con las credenciales de Meta.</p></div>
    </div>}

    {redeemTarget && <div className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4"><form onSubmit={redeem} className="w-full max-w-sm rounded-3xl bg-white p-5 space-y-3"><h3 className="font-display text-xl font-bold text-[#551526]">Canjear {redeemTarget.code}</h3><p className="text-xs text-neutral-500">Saldo actual: {money(redeemTarget.balance)}</p><label className="block text-xs font-semibold">Importe a descontar (€)<input type="number" min="0.01" max={redeemTarget.balance} step="0.01" required value={redeemAmount} onChange={e=>setRedeemAmount(e.target.value)} className="mt-1 w-full rounded-xl border p-3 text-sm"/></label><label className="block text-xs font-semibold">Nota (opcional)<input value={redeemNote} onChange={e=>setRedeemNote(e.target.value)} className="mt-1 w-full rounded-xl border p-3 text-sm" placeholder="Servicio realizado"/></label><div className="flex gap-2"><button type="button" onClick={()=>setRedeemTarget(null)} className="flex-1 rounded-xl border p-3 text-sm">Cancelar</button><button disabled={busy} className="flex-1 rounded-xl bg-[#551526] p-3 text-sm font-bold text-white">Confirmar canje</button></div></form></div>}
  </div>;
};