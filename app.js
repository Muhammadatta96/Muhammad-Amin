import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore, collection, doc, onSnapshot, getDoc, setDoc, deleteDoc, addDoc, writeBatch, query, orderBy, limit } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { firebaseConfig } from './firebase-config.js';

const WA = '923161273945';
const $ = id => document.getElementById(id);
const PAGE = (location.pathname.split('/').pop() || 'index.html').replace('.html', '').toLowerCase() || 'index';
const yearNode = $('year'); if (yearNode) yearNode.textContent = new Date().getFullYear();

/* ---------- Firebase ---------- */
const configured = !!firebaseConfig.apiKey && !String(firebaseConfig.apiKey).startsWith('PASTE');
let db = null, auth = null;
if (configured) {
  try { const app = initializeApp(firebaseConfig); db = getFirestore(app); auth = getAuth(app); }
  catch (e) { console.error('Firebase start nahi hua', e); }
}
const state = { products: null, gallery: null, seeded: false, orders: [], user: null, text: {} };
let editing = false, unsubOrders = null;

/* ---------- Default data (jab tak admin pehli baar login na kare) ---------- */
const SEED_PRODUCTS = [
  {id: 'p1', name: 'Kids Maroon 3-Piece Suit', category: 'Kids 3-Piece', price: 4500, desc: 'Festive maroon 3-piece set for boys, soft lining, sizes 2-12 yrs.', image: 'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=900&q=85'},
  {id: 'p2', name: 'Kids Girls Party 3-Piece', category: 'Kids 3-Piece', price: 4200, desc: 'Elegant party wear 3-piece for girls with matching dupatta.', image: 'https://images.unsplash.com/photo-1598808503746-f34c53b9323e?auto=format&fit=crop&w=900&q=85'},
  {id: 'p3', name: 'Classic Gold Sherwani', category: 'Sherwani', price: 12500, desc: 'Groom-style sherwani with fine gold embroidery, all sizes.', image: 'https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=900&q=85'},
  {id: 'p4', name: 'Wine Velvet Sherwani', category: 'Sherwani', price: 14000, desc: 'Rich velvet finish sherwani, ideal for wedding functions.', image: 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85'},
  {id: 'p5', name: 'Custom 3-Piece (Kids or Adult)', category: 'Custom Stitching', price: 0, desc: 'Fully customized to your fabric, size and design. Price depends on order.', image: ''},
];
const SEED_GALLERY = [{"name": "Kids Maroon 3-Piece Suit", "cat": "Kids 3-Piece", "img": "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=900&q=85"}, {"name": "Classic Gold Sherwani", "cat": "Sherwani", "img": "https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=900&q=85"}, {"name": "Custom Stitched 3-Piece", "cat": "Custom", "img": "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85"}, {"name": "Girls Party 3-Piece", "cat": "Kids 3-Piece", "img": "https://images.unsplash.com/photo-1592878904946-b3cd8ae243d0?auto=format&fit=crop&w=900&q=85"}, {"name": "Wine Velvet Sherwani", "cat": "Sherwani", "img": "https://images.unsplash.com/photo-1598808503746-f34c53b9323e?auto=format&fit=crop&w=900&q=85"}, {"name": "Custom Kids Suit", "cat": "Custom", "img": "https://images.unsplash.com/photo-1603252110481-7ba873bf42ab?auto=format&fit=crop&w=900&q=85"}, {"name": "Festive Boys Set", "cat": "Kids 3-Piece", "img": "https://images.unsplash.com/photo-1591369822096-ffd140ec948f?auto=format&fit=crop&w=900&q=85"}, {"name": "Groom Sherwani", "cat": "Sherwani", "img": "https://images.unsplash.com/photo-1618354691373-d851c5c3a990?auto=format&fit=crop&w=900&q=85"}, {"name": "Custom Adult Suit", "cat": "Custom", "img": "https://images.unsplash.com/photo-1598032895397-b9472444bf93?auto=format&fit=crop&w=900&q=85"}];
const getProducts = () => (db && state.seeded && state.products) ? state.products : SEED_PRODUCTS;
const getGallery = () => (db && state.seeded && state.gallery) ? state.gallery : SEED_GALLERY.map((g, i) => ({id: 'g' + (i + 1), ...g}));

function escapeHtml(str){
  return String(str).replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
}
function placeholderSvg(){
  return `<svg width="70" height="90" viewBox="0 0 70 90" fill="none"><path d="M35 3 L47 15 L57 12 L60 27 L51 33 L51 87 L19 87 L19 33 L10 27 L13 12 L23 15 Z" stroke="#C6992F" stroke-width="1.6" fill="none"/></svg>`;
}
function openModal(id){ const el = $(id); if (el) el.classList.add('show'); }
function closeModal(id){ const el = $(id); if (el) el.classList.remove('show'); }
document.querySelectorAll('.modal-bg').forEach(bg => bg.addEventListener('click', e => { if (e.target === bg) bg.classList.remove('show'); }));
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal-bg.show').forEach(m => m.classList.remove('show')); });

async function resizeImage(file){
  const bmp = await createImageBitmap(file);
  for (const [max, q] of [[800, 0.8], [700, 0.65], [560, 0.55]]) {
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    if (url.length < 700000) return url;
  }
  throw new Error('Photo bohat bari hai, koi choti photo chunein.');
}

/* ---------- Products (customer view) ---------- */
let activeFilter = 'All';
function renderFilters(){
  const row = $('filterRow'); if (!row) return;
  row.innerHTML = '';
  ['All', 'Kids 3-Piece', 'Sherwani', 'Custom Stitching'].forEach(c => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'chip' + (c === activeFilter ? ' active' : ''); el.textContent = c;
    el.onclick = () => { activeFilter = c; renderFilters(); renderProducts(); };
    row.appendChild(el);
  });
}
function renderProducts(){
  const grid = $('productGrid'); if (!grid) return;
  const products = getProducts();
  const list = activeFilter === 'All' ? products : products.filter(p => p.category === activeFilter);
  grid.innerHTML = '';
  if (list.length === 0) { grid.innerHTML = '<div class="empty-note">No products in this category yet.</div>'; return; }
  list.forEach(p => {
    const card = document.createElement('div');
    card.className = 'card';
    const priceLabel = p.price && p.price > 0 ? ('PKR ' + Number(p.price).toLocaleString()) : 'Custom Quote';
    card.innerHTML = `
      <div class="thumb">${p.image ? `<img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" data-cat="${escapeHtml(p.category)}">` : placeholderSvg()}</div>
      <div class="card-body">
        <div class="card-cat">${escapeHtml(p.category.toUpperCase())}</div>
        <h4>${escapeHtml(p.name)}</h4>
        <p class="desc">${escapeHtml(p.desc || '')}</p>
        <div class="card-foot"><span class="price">${priceLabel}</span>
        <button class="btn btn-solid btn-small" onclick="openOrderModal('${escapeHtml(p.id)}')">Order Now</button></div>
      </div>`;
    grid.appendChild(card);
  });
}
document.addEventListener('error', e => {
  const im = e.target;
  if (im.tagName === 'IMG' && im.closest('.thumb')) im.outerHTML = placeholderSvg();
}, true);

/* ---------- Gallery ---------- */
let galleryFilter = 'All';
function applyGalleryFilter(){
  document.querySelectorAll('.gitem').forEach(g => g.classList.toggle('hide', galleryFilter !== 'All' && g.dataset.c !== galleryFilter));
}
document.querySelectorAll('#gFilters .chip').forEach(c => c.onclick = () => {
  document.querySelectorAll('#gFilters .chip').forEach(x => x.classList.remove('active'));
  c.classList.add('active'); galleryFilter = c.dataset.f; applyGalleryFilter();
});
function bindTiles(){
  document.querySelectorAll('.tile[data-img]').forEach(t => t.style.backgroundImage = `url("${t.dataset.img}")`);
  document.querySelectorAll('.tile').forEach(t => {
    const open = () => {
      if ($('lbTitle')) $('lbTitle').textContent = t.dataset.t;
      if ($('lbCat')) $('lbCat').textContent = t.dataset.c;
      if ($('lbWa')) $('lbWa').href = `https://wa.me/${WA}?text=${encodeURIComponent('Assalam o Alaikum, I am interested in: ' + t.dataset.t)}`;
      openModal('lbBg');
    };
    t.onclick = open;
    t.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  });
}
function renderGallery(){
  const grid = $('gGrid'); if (!grid) return;
  grid.innerHTML = getGallery().map(g => `<div class="col-6 col-lg-4 gitem" data-c="${escapeHtml(g.cat)}">
    <div class="tile" role="button" tabindex="0" data-img="${escapeHtml(g.img)}" data-t="${escapeHtml(g.name)}" data-c="${escapeHtml(g.cat)}">
    <div class="cap"><b>${escapeHtml(g.name)}</b>${escapeHtml(g.cat)}</div></div></div>`).join('');
  bindTiles(); applyGalleryFilter();
}

/* ---------- Page text ---------- */
const editable = [...document.querySelectorAll('main h1, main h2, main h3, main h4, main p, main li, main .lead-sm, main .fact b, main .fact span, main .hero-eyebrow, main .hero-photo-note strong')]
  .filter(el => !el.closest('#productGrid, #gGrid, form, .accordion-header') && !el.querySelector('a,button,div,code'));
const originalText = editable.map(el => el.innerText);
function applyText(){
  if (editing) return;
  editable.forEach((el, i) => {
    const v = state.text[i] !== undefined ? state.text[i] : originalText[i];
    if (el.innerText !== v) el.innerText = v;
  });
}
function startTextEdit(){
  closeModal('adminPanelBg');
  editing = true;
  editable.forEach(el => { el.contentEditable = 'true'; el.style.outline = '2px dashed #b58a36'; });
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2000;display:flex;gap:8px;background:#fff;padding:10px;box-shadow:0 8px 24px rgba(0,0,0,.3)';
  bar.innerHTML = '<button class="btn btn-solid btn-small">Save text</button><button class="btn btn-ghost btn-small">Cancel</button>';
  bar.firstChild.onclick = async () => {
    const text = Object.fromEntries(editable.map((el, i) => [String(i), el.innerText.trim()]));
    try { await setDoc(doc(db, 'pages', PAGE), { text }); location.reload(); }
    catch (e) { alert('Save nahi hua: ' + (e.code || e.message)); }
  };
  bar.lastChild.onclick = () => location.reload();
  document.body.appendChild(bar);
}

/* ---------- Orders (customer) ---------- */
let currentOrderProduct = null;
function openOrderModal(productId){
  const p = getProducts().find(x => x.id === productId); if (!p) return;
  currentOrderProduct = p;
  $('orderTitle').textContent = 'Order: ' + p.name;
  $('orderSummary').textContent = p.category + ' — ' + (p.price > 0 ? ('PKR ' + Number(p.price).toLocaleString()) : 'Custom quote, to be confirmed');
  $('formSubject').value = 'New order — ' + p.name;
  $('orderConfirmMsg').style.display = 'none';
  $('orderForm').reset();
  $('fieldItem').value = p.name + ' (' + p.category + ')';
  openModal('orderModalBg');
}
if ($('customOrderBtn')) $('customOrderBtn').onclick = () => {
  currentOrderProduct = {id: 'custom', name: 'Custom 3-Piece Order Request', category: 'Custom Stitching', price: 0};
  $('orderTitle').textContent = 'Request Custom Order';
  $('orderSummary').textContent = 'Tell us your fabric, size and design in the notes field below.';
  $('formSubject').value = 'New custom order request — A.H Collection';
  $('orderConfirmMsg').style.display = 'none';
  $('orderForm').reset();
  $('fieldItem').value = 'Custom 3-Piece Order Request';
  openModal('orderModalBg');
};
if ($('orderForm')) $('orderForm').addEventListener('submit', () => {
  const order = {
    item: currentOrderProduct ? currentOrderProduct.name : 'Unknown item',
    name: $('custName').value, address: $('custAddress').value, phone: $('custPhone').value,
    payment: $('custPayment').value, notes: $('custNotes').value, ts: Date.now()
  };
  if (db) addDoc(collection(db, 'orders'), order).catch(e => console.error('Order save nahi hua', e));
  const waText = encodeURIComponent(`New order — A.H Collection\nItem: ${order.item}\nName: ${order.name}\nAddress: ${order.address}\nPhone: ${order.phone}\nPayment: ${order.payment}\nNotes: ${order.notes || '-'}`);
  window.open(`https://wa.me/${WA}?text=${waText}`, '_blank');
  $('orderConfirmMsg').style.display = 'block';
});

/* ---------- Admin panel ---------- */
const tabs = document.querySelector('.admin-tabs');
tabs.style.flexWrap = 'wrap';
tabs.insertAdjacentHTML('beforeend', '<div class="admin-tab" data-tab="gallery" onclick="switchAdminTab(\'gallery\')">Gallery</div><div class="admin-tab" data-tab="pages" onclick="switchAdminTab(\'pages\')">Page Text</div>');
$('tab-settings').innerHTML = `<p>Password badalne ke liye neeche button dabayein. Aap ki admin email par reset link aayega.</p>
  <button class="btn btn-solid" onclick="sendReset()">Password reset email bhejein</button><div class="admin-msg" id="settingsMsg"></div>`;
$('tab-settings').insertAdjacentHTML('afterend', `
<div id="tab-gallery" style="display:none">
  <label>Name</label><input type="text" id="gName">
  <label>Category</label><select id="gCat"><option>Kids 3-Piece</option><option>Sherwani</option><option>Custom</option></select>
  <label>Photo (computer ya mobile se chunein)</label><input type="file" id="gFile" accept="image/*">
  <label>Ya photo ka link</label><input type="text" id="gImg" placeholder="https://...">
  <button class="btn btn-solid" onclick="saveGalleryItem()">Save photo</button>
  <div class="admin-msg" id="galleryMsg"></div>
  <table class="admin-table"><tbody id="gRows"></tbody></table>
</div>
<div id="tab-pages" style="display:none">
  <p>Jis page ka text badalna hai, pehle wo page kholein, phir yeh button dabayein. Save karte hi sab devices par change nazar aayega.</p>
  <button class="btn btn-solid" onclick="startTextEdit()">Is page ka text edit karein</button>
</div>`);
$('pImage').previousElementSibling.insertAdjacentHTML('beforebegin', '<label>Photo (computer ya mobile se chunein)</label><input type="file" id="pFile" accept="image/*">');
$('pImage').previousElementSibling.textContent = 'Ya photo ka link (optional)';

function switchAdminTab(tab){
  ['add', 'manage', 'orders', 'settings', 'gallery', 'pages'].forEach(t => {
    $('tab-' + t).style.display = (t === tab) ? 'block' : 'none';
    document.querySelector(`.admin-tab[data-tab="${t}"]`).classList.toggle('active', t === tab);
  });
  if (tab === 'manage') renderManageTable();
  if (tab === 'orders') renderOrdersTable();
  if (tab === 'gallery') renderGalleryRows();
}
function openPanel(){ refreshStats(); renderManageTable(); renderOrdersTable(); renderGalleryRows(); openModal('adminPanelBg'); }
if ($('adminOpenBtn')) $('adminOpenBtn').onclick = () => state.user ? openPanel() : openModal('adminLoginBg');

async function tryAdminLogin(){
  const msg = $('adminLoginMsg');
  if (!auth) { msg.textContent = 'Firebase setup abhi nahi hua. SETUP_GUIDE.txt dekhein.'; return; }
  try {
    await signInWithEmailAndPassword(auth, $('loginId').value.trim(), $('loginPass').value);
    $('loginId').value = ''; $('loginPass').value = ''; msg.textContent = '';
    closeModal('adminLoginBg'); openPanel();
  } catch (e) { msg.textContent = 'Email ya password ghalat hai.'; }
}
async function logoutAdmin(){ closeModal('adminPanelBg'); if (auth) await signOut(auth); }
async function sendReset(){
  const msg = $('settingsMsg');
  try { await sendPasswordResetEmail(auth, state.user.email); msg.textContent = '✓ Reset email bhej di gayi: ' + state.user.email; }
  catch (e) { msg.textContent = 'Email nahi gayi: ' + (e.code || e.message); }
}

function refreshStats(){
  $('statProducts').textContent = getProducts().length;
  $('statOrders').textContent = state.orders.length;
  const start = new Date(); start.setHours(0, 0, 0, 0);
  $('statToday').textContent = state.orders.filter(o => o.ts >= start.getTime()).length;
}
async function ensureSeeded(){
  const metaRef = doc(db, 'meta', 'seeded');
  if ((await getDoc(metaRef)).exists()) return;
  const batch = writeBatch(db), base = Date.now();
  SEED_PRODUCTS.forEach((p, i) => { const { id, ...rest } = p; batch.set(doc(db, 'products', id), { ...rest, ts: base - i }); });
  SEED_GALLERY.forEach((g, i) => batch.set(doc(db, 'gallery', 'g' + (i + 1)), { ...g, ts: base - i }));
  batch.set(metaRef, { v: 1 });
  await batch.commit();
}
async function addProduct(){
  const msg = $('addProductMsg');
  const name = $('pName').value.trim();
  if (!name) { msg.textContent = 'Product ka naam likhein.'; return; }
  try {
    const f = $('pFile').files[0];
    const image = f ? await resizeImage(f) : $('pImage').value.trim();
    await setDoc(doc(collection(db, 'products')), {
      name, category: $('pCategory').value, price: parseFloat($('pPrice').value) || 0,
      desc: $('pDesc').value.trim(), image, ts: Date.now()
    });
    ['pName', 'pPrice', 'pDesc', 'pImage', 'pFile'].forEach(id => $(id).value = '');
    msg.textContent = '✓ "' + name + '" add ho gaya, sab devices par nazar aayega.';
  } catch (e) { msg.textContent = 'Save nahi hua: ' + (e.code || e.message); }
}
function renderManageTable(){
  const body = $('manageTableBody'); const products = getProducts();
  body.innerHTML = products.length ? '' : '<tr><td colspan="4">Abhi koi product nahi hai.</td></tr>';
  products.forEach(p => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.category)}</td><td>${p.price > 0 ? 'PKR ' + Number(p.price).toLocaleString() : 'Custom'}</td>
      <td class="row-actions"><button class="danger" onclick="deleteProduct('${escapeHtml(p.id)}')">Delete</button></td>`;
    body.appendChild(tr);
  });
}
async function deleteProduct(id){
  if (!confirm('Yeh product delete karein?')) return;
  try { await deleteDoc(doc(db, 'products', id)); } catch (e) { alert('Delete nahi hua: ' + (e.code || e.message)); }
}
function renderOrdersTable(){
  const body = $('ordersTableBody');
  body.innerHTML = state.orders.length ? '' : '<tr><td colspan="4">Abhi koi order nahi aaya.</td></tr>';
  state.orders.forEach(o => {
    body.insertAdjacentHTML('beforeend', `<tr><td>${escapeHtml(o.item)}</td><td>${escapeHtml(o.name)}</td><td>${escapeHtml(o.phone)}</td><td>${escapeHtml(o.payment)}</td></tr>
      <tr><td colspan="4" style="font-size:12px;color:#6b5d54">${escapeHtml(new Date(o.ts).toLocaleString())} · ${escapeHtml(o.address)}${o.notes ? ' · Notes: ' + escapeHtml(o.notes) : ''}</td></tr>`);
  });
}
function renderGalleryRows(){
  $('gRows').innerHTML = getGallery().map(g => `<tr><td>${escapeHtml(g.name)}</td><td class="row-actions">
    <button onclick="editGalleryItem('${escapeHtml(g.id)}')">Edit</button><button class="danger" onclick="deleteGalleryItem('${escapeHtml(g.id)}')">Delete</button></td></tr>`).join('');
}
let editGalleryId = null;
function editGalleryItem(id){
  const g = getGallery().find(x => x.id === id); if (!g) return;
  editGalleryId = id;
  $('gName').value = g.name; $('gCat').value = g.cat; $('gImg').value = g.img.startsWith('data:') ? '' : g.img; $('gFile').value = '';
  $('galleryMsg').textContent = 'Edit mode: naya photo na chunein to purani photo rahegi.';
}
async function deleteGalleryItem(id){
  if (!confirm('Yeh photo delete karein?')) return;
  try { await deleteDoc(doc(db, 'gallery', id)); } catch (e) { alert('Delete nahi hua: ' + (e.code || e.message)); }
}
async function saveGalleryItem(){
  const msg = $('galleryMsg');
  const name = $('gName').value.trim(), file = $('gFile').files[0];
  const old = editGalleryId ? getGallery().find(x => x.id === editGalleryId) : null;
  try {
    let img = file ? await resizeImage(file) : ($('gImg').value.trim() || (old ? old.img : ''));
    if (!name || !img) { msg.textContent = 'Name aur photo dono zaroori hain.'; return; }
    const ref = editGalleryId ? doc(db, 'gallery', editGalleryId) : doc(collection(db, 'gallery'));
    await setDoc(ref, { name, cat: $('gCat').value, img, ts: old && old.ts ? old.ts : Date.now() });
    editGalleryId = null; ['gName', 'gImg', 'gFile'].forEach(id => $(id).value = '');
    msg.textContent = '✓ Save ho gaya, sab devices par nazar aayega.';
  } catch (e) { msg.textContent = 'Save nahi hua: ' + (e.code || e.message); }
}
Object.assign(window, { openOrderModal, openModal, closeModal, tryAdminLogin, logoutAdmin, switchAdminTab, addProduct, deleteProduct, startTextEdit, saveGalleryItem, editGalleryItem, deleteGalleryItem, sendReset });

/* ---------- Contact form, reveal, nav ---------- */
const cf = $('contactForm');
if (cf) cf.addEventListener('submit', e => {
  e.preventDefault(); cf.classList.add('was-validated'); if (!cf.checkValidity()) return;
  const d = Object.fromEntries(new FormData(cf));
  const msg = `New enquiry — A.H Collection\nName: ${d.name}\nPhone: ${d.phone}\nTopic: ${d.topic}\nMessage: ${d.message}`;
  fetch('https://formsubmit.co/ajax/aminnote05@gmail.com', {method: 'POST', headers: {'Content-Type': 'application/json', Accept: 'application/json'}, body: JSON.stringify({_subject: 'New enquiry — A.H Collection', _captcha: 'false', ...d})}).catch(() => {});
  window.open(`https://wa.me/${WA}?text=${encodeURIComponent(msg)}`, '_blank');
  $('ok').classList.remove('d-none'); cf.reset(); cf.classList.remove('was-validated');
});
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), {threshold: .12});
  document.querySelectorAll('.reveal').forEach((el, i) => { el.style.transitionDelay = (i % 4) * 90 + 'ms'; io.observe(el); });
} else document.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
document.querySelectorAll('.nav-links a').forEach(a => {
  if ((a.getAttribute('href') || '').split('#')[0].toLowerCase() === PAGE + '.html') a.setAttribute('aria-current', 'page');
});

/* ---------- Live sync ---------- */
function refreshAll(){
  renderProducts(); renderGallery();
  if (state.user) { refreshStats(); renderManageTable(); renderGalleryRows(); renderOrdersTable(); }
}
renderFilters(); refreshAll();
if (db) {
  const fail = e => console.error('Firestore error', e);
  onSnapshot(doc(db, 'meta', 'seeded'), s => { state.seeded = s.exists(); refreshAll(); }, fail);
  onSnapshot(query(collection(db, 'products'), orderBy('ts', 'desc')), s => { state.products = s.docs.map(d => ({id: d.id, ...d.data()})); refreshAll(); }, fail);
  onSnapshot(query(collection(db, 'gallery'), orderBy('ts', 'desc')), s => { state.gallery = s.docs.map(d => ({id: d.id, ...d.data()})); refreshAll(); }, fail);
  onSnapshot(doc(db, 'pages', PAGE), s => { state.text = s.exists() ? (s.data().text || {}) : {}; applyText(); }, fail);
  onAuthStateChanged(auth, user => {
    state.user = user;
    if (unsubOrders) { unsubOrders(); unsubOrders = null; }
    state.orders = [];
    if (user) {
      ensureSeeded().catch(fail);
      unsubOrders = onSnapshot(query(collection(db, 'orders'), orderBy('ts', 'desc'), limit(200)),
        s => { state.orders = s.docs.map(d => d.data()); refreshStats(); renderOrdersTable(); }, fail);
    } else closeModal('adminPanelBg');
  });
}
