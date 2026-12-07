import { bands, datesFor, days, forecast, today, weeks } from './model.js';
const view = document.querySelector('#view');
const status = document.querySelector('#status');
const say = (value) => { status.textContent = value; };
const h = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const input = (name, label, type = 'text', value = '', required = true) => `<label>${label}<input name="${name}" type="${type}" value="${h(value)}" ${required ? 'required' : ''}></label>`;
const area = (label, value = '') => `<label>${label}<textarea name="note">${h(value)}</textarea></label>`;
const button = (action, label) => `<button type="button" data-action="${h(action)}">${label}</button>`;
const submit = (label) => `<button class="primary">${label}</button>`;
const uid = () => crypto.randomUUID();
const hosted = location.pathname.startsWith('/invite/');
const pages = ['Overview', 'Cycle', 'Timeline', 'Journal', 'Scrapbook', 'Slideshow', 'Settings', ...(hosted ? ['Partner'] : [])];
let page = 'Overview', edit = '', linked = '', query = '', selectedWeek = 0, hypothetical = false, pendingDue = '', playing = false, slide = 0, timer = 0;
let items = [];
const urls = [];
const url = (blob) => { const value = URL.createObjectURL(blob); urls.push(value); return value; };
const db = new Promise((resolve, reject) => {
    const req = indexedDB.open('kinleaf', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('records', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
});
async function tx(mode, fn) {
    const transaction = (await db).transaction('records', mode);
    const result = fn(transaction.objectStore('records'));
    return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve(result.result);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
}
async function load() { items = await tx('readonly', s => s.getAll()); }
async function save(value) { await tx('readwrite', s => s.put(value)); await load(); }
const records = (kind) => items.filter((x) => 'kind' in x && x.kind === kind);
const find = (id) => items.find((x) => x.id === id && 'kind' in x);
const timeline = () => items.find((x) => 'due' in x);
const title = (s) => `<div class="row"><span class="badge">Private · This device</span></div><h1>${s}</h1>`;
const empty = (s) => `<p class="muted">${s}</p>`;
function card(item, extra = '') {
    return `<article><h3>${h(item.title)}</h3><small>${h(item.date)}${item.end ? ' to ' + h(item.end) : ''}</small>${item.link ? ` <span class="badge">${h(find(item.link)?.title ?? (item.link.startsWith('week:') ? 'Week ' + item.link.split(':').at(-1) : 'Linked item'))}</span>` : ''}${item.note ? `<p class="record-note">${h(item.note)}</p>` : ''}${extra}<div class="row">${button('edit:' + item.id, 'Edit')}${button('delete:' + item.id, 'Delete')}${hosted && ['media', 'journal', 'appointment', 'task'].includes(item.kind) ? button('share:' + item.id, 'Share a copy') : ''}</div></article>`;
}
function form(kind, label, fields) { return `<form data-form="${kind}">${fields}${submit(label)}</form>`; }
function basic(kind, label, field = 'Title') {
    const item = find(edit);
    return form(kind, label, input('title', field, 'text', item?.title) + input('date', 'Date', 'date', item?.date ?? today()) + area('Notes', item?.note));
}
function cycle() {
    const enabled = items.some(x => 'enabled' in x && x.enabled), periods = records('period'), f = forecast(periods), item = find(edit);
    return title('Cycle tracking') + `<section>${button('cycle', enabled ? 'Turn off cycle tracking' : 'Enable cycle tracking')}${enabled ? '' : empty('Cycle tracking is optional. Your records stay on this device.')}</section>` + (enabled ? `<div class="grid"><section><h2>${item ? 'Edit period' : 'Log a period'}</h2>${form('period', 'Save period', input('date', 'Start date', 'date', item?.date ?? today()) + input('end', 'End date', 'date', item?.end ?? '', false) + area('Optional observations', item?.note))}</section><section class="estimate"><h2>Planning estimates</h2>${f ? `<p>Estimated next period: ${f.next}</p>` : empty('Add at least three distinct period starts. Estimates stay hidden when the recorded cycles vary substantially.')}${button('hypothetical', 'What if this cycle?')}${hypothetical ? (f ? `<p>Hypothetical conception window: <strong>${f.from} to ${f.to}</strong></p><p>Estimated due dates: ${f.dueFrom} to ${f.dueTo}</p>` : empty('A hypothetical window needs more consistent history.')) : ''}<small>Calendar estimates are for planning only. Do not use them for contraception or diagnosis.</small></section></div><div class="list">${periods.sort((a, b) => b.date.localeCompare(a.date)).map(p => card(p)).join('')}</div>` : '');
}
function pregnancy() {
    const t = timeline();
    let body = title('Family timeline') + `<section><h2>${t ? 'Revise due date' : 'Start a pregnancy timeline'}</h2>${form('due', 'Preview due date', input('due', 'Estimated due date', 'date', pendingDue || t?.due || ''))}`;
    if (pendingDue) {
        const dates = datesFor(pendingDue, t?.dates), changes = weeks.filter(w => t?.dates[w] !== dates[w]);
        body += `<p>${changes.length} estimated milestones will ${t ? 'move' : 'be added'}. Reached milestones and personal records keep their dates.</p><details><summary>Preview dates</summary><ul>${changes.map(w => `<li>Week ${w}: ${t ? h(t.dates[w]) + ' → ' : ''}${dates[w]}</li>`).join('')}</ul></details><div class="row">${button('save-due', 'Save due date')}${button('cancel-due', 'Cancel preview')}</div>`;
    }
    body += '</section>';
    if (t) {
        const progress = Math.max(0, days(today(), t.due));
        const calculated = Math.max(1, Math.min(40, Math.floor((280 - progress) / 7)));
        const week = selectedWeek || calculated;
        const data = bands.find(([end]) => week <= end);
        body += `<section><div class="row">${button('pause', t.paused ? 'Resume reminders' : 'Pause reminders')}${button('archive', t.archived ? 'Restore timeline' : 'Archive timeline')}</div><p>${t.archived ? 'Archived timeline' : t.birth ? `Early parenthood · Birth date ${h(t.birth)}` : `Estimated progress · Week ${calculated}`}. Reminders ${t.paused ? 'paused' : 'enabled while the app is open'}.</p>${form('birth', 'Save birth date', input('birth', 'Birth date', 'date', t.birth ?? '', false))}</section>`;
        if (!t.archived && !t.birth)
            body += `<section class="estimate"><div class="row"><h2>Development · Week ${week}</h2><label>Browse weeks<select id="week">${weeks.map(w => `<option ${w === week ? 'selected' : ''}>${w}</option>`).join('')}</select></label></div><img src="./illustration.svg" width="280" height="96" alt="Abstract leaf placeholder"><p>Estimated milestone · ${h(t.dates[week])}</p><h3>Physical development</h3><p>${data[1]}</p><h3>Sensory development</h3><p>${data[2]}</p><small>Sources: <a href="https://medlineplus.gov/ency/article/002398.htm" target="_blank" rel="noreferrer">MedlinePlus</a> · <a href="https://www.webmd.com/baby/interactive-pregnancy-tool-fetal-development" target="_blank" rel="noreferrer">WebMD pregnancy timeline</a> · Reviewed November 29, 2026</small><p>${button('reflect:week:' + t.id + ':' + week, 'Write a private reflection')}</p></section>`;
        if (!t.archived && !t.birth && !t.paused && Object.values(t.dates).includes(today()))
            body += `<p role="status">You have a timeline update today.</p>`;
    }
    return body + `<div class="grid">${['appointment', 'milestone', 'task'].map(k => `<section><h2>${k === 'task' ? 'Private tasks' : k === 'milestone' ? 'Custom milestones' : 'Private appointments'}</h2>${!edit || find(edit)?.kind === k ? basic(k, 'Save ' + k) : ''}<div class="list">${records(k).sort((a, b) => a.date.localeCompare(b.date)).map(x => card(x, k === 'milestone' ? button('reflect:' + x.id, 'Reflect') : k === 'task' ? button('local-task:' + x.id, x.end ? 'Reopen task' : 'Complete task') : '')).join('')}</div></section>`).join('')}</div>`;
}
function journal() {
    const item = find(edit);
    const link = linked || item?.link || '';
    return title('Journal') + `<div class="grid"><section><h2>${item ? 'Edit reflection' : 'New reflection'}</h2>${link ? `<p class="badge">${h(find(link)?.title ?? 'Development week ' + link.split(':').at(-1))}</p>` : ''}<details><summary>Optional writing prompts</summary><p>How did you feel? What changed in your appetite or body? What was stressful? What do you want to remember?</p></details>${basic('journal', 'Save reflection')}</section><section><h2>Find a reflection</h2>${form('search', 'Search', input('query', 'Search journal', 'search', query, false))}<div class="list">${records('journal').sort((a, b) => b.date.localeCompare(a.date)).filter(x => [x.title, x.note, x.date].join(' ').toLowerCase().includes(query.toLowerCase())).map(x => card(x)).join('') || empty('No matching reflections.')}</div></section></div>`;
}
function links(value = '') {
    const t = timeline();
    return `<label>Linked record<select name="link"><option value="">None</option>${items.filter((x) => 'kind' in x && ['journal', 'appointment', 'milestone'].includes(x.kind)).map(x => `<option value="${h(x.id)}" ${x.id === value ? 'selected' : ''}>${h(x.title)} · ${h(x.date)}</option>`).join('')}${t ? weeks.map(w => `<option value="week:${t.id}:${w}" ${value === 'week:' + t.id + ':' + w ? 'selected' : ''}>Week ${w}</option>`).join('') : ''}</select></label>`;
}
let captured, pendingMedia;
const preview = (x) => x.bytes ? (x.mime === 'application/pdf' ? `<p><a href="${url(x.bytes)}" target="_blank" rel="noreferrer">Open PDF preview</a></p>` : `<img src="${url(x.bytes)}" alt="${h(x.title)}">`) : '';
function scrapbook() {
    const item = find(edit);
    return title('Scrapbook') + `<section><h2>${item ? 'Edit media' : 'Add a photo or document'}</h2>${form('media', 'Save media', input('title', 'Caption', 'text', item?.title) + input('date', 'Date', 'date', item?.date ?? today()) + input('order', 'Order', 'number', String(item?.order ?? 0)) + links(item?.link) + `<label>Local photo or PDF<input type="file" id="media-file" accept="image/jpeg,image/png,image/webp,application/pdf"></label><label>Camera capture<input type="file" id="capture-file" accept="image/*" capture="environment"></label><div id="media-preview"></div><div class="row">${button('rotate', 'Rotate image 90°')}${button('crop', 'Crop image')}</div>` + input('left', 'Crop left (%)', 'number', '0') + input('top', 'Crop top (%)', 'number', '0') + input('width', 'Crop width (%)', 'number', '100') + input('height', 'Crop height (%)', 'number', '100'))}</section><div class="grid">${records('media').sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map(x => card(x, preview(x))).join('')}</div>`;
}
function slides() {
    return records('slide').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}
function updateStage() {
    const stage = document.querySelector('#stage');
    if (!stage)
        return;
    const all = slides();
    const current = all[slide % Math.max(1, all.length)];
    stage.className = current?.transition ?? '';
    stage.innerHTML = current ? `<div>${current.layout === 'caption' ? '' : preview(find(current.link ?? '') ?? current)}${current.layout === 'photo' ? '' : `<p>${h(current.title)}</p>`}</div>` : empty('Add a slide to begin.');
    clearTimeout(timer);
    if (playing && current)
        timer = window.setTimeout(() => { slide++; updateStage(); }, (current.seconds ?? 5) * 1000);
}
function slideshow() {
    const item = find(edit);
    const select = (name, label, values, selected) => `<label>${label}<select name="${name}">${values.map(s => `<option ${s === selected ? 'selected' : ''}>${s}</option>`).join('')}</select></label>`;
    return title('Slideshow') + `<section><div id="stage"></div><div class="row">${button('prev', 'Previous')}${button('play', 'Play')}${button('stop', 'Pause')}${button('next', 'Next')}${button('fullscreen', 'Full screen')}</div></section><div class="grid"><section><h2>Slide editor</h2>${form('slide', 'Save slide', input('title', 'Caption', 'text', item?.title) + `<label>Photo<select name="link"><option value="">None</option>${records('media').filter(x => x.mime?.startsWith('image/')).map(x => `<option value="${h(x.id)}" ${x.id === item?.link ? 'selected' : ''}>${h(x.title)}</option>`).join('')}</select></label>` + input('order', 'Slide order', 'number', String(item?.order ?? slides().length + 1)) + input('seconds', 'Seconds', 'number', String(item?.seconds ?? 5)) + select('layout', 'Layout', ['photo and caption', 'photo', 'caption'], item?.layout) + select('transition', 'Transition', ['cut', 'fade'], item?.transition))}</section><section><h2>Slides</h2>${slides().map(x => card(x, `<p>Position ${x.order} · ${x.seconds}s · ${h(x.layout)}</p>`)).join('')}</section></div>`;
}
function settings() {
    return title('Settings') + `<section><h2>Device storage and backups</h2><p>Private records and original media live in this browser profile on this device. Clearing site data removes them. Download a backup before switching devices or browsers. The backup contains readable private data and media. Store it securely.</p><div class="row">${button('backup', 'Export portable archive')}${button('readable', 'Export readable journal')}${button('persist', 'Request persistent storage')}</div><label>Restore portable archive<input type="file" id="restore" accept=".json,application/json"></label><p>Restore merges by record ID. A matching ID is replaced with the archived version.</p>${button('erase', 'Delete all device records')}</section>`;
}
let account = '', active = '', workspaces = [], shared = [], shareId = '', inviteCode = '';
async function api(path, body) {
    const res = await fetch('/api/' + path, { method: body === undefined ? 'GET' : 'POST', headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
    const data = await res.json();
    if (!res.ok)
        throw new Error(data.error ?? 'Request failed.');
    return data;
}
async function refresh() {
    const data = await api('account');
    account = data.account;
    workspaces = data.workspaces;
    if (!workspaces.some(w => w.id === active))
        active = workspaces[0]?.id ?? '';
    shared = active ? await api('workspace/' + active) : [];
}
function partner() {
    if (!account)
        return '<h1>Partner coordination</h1><div class="grid">' + ['register', 'login'].map(action => `<section><h2>${action === 'register' ? 'Create account' : 'Sign in'}</h2>${form(action, action === 'register' ? 'Create account' : 'Sign in', input('handle', 'Account handle') + input('password', 'Password', 'password'))}</section>`).join('') + '</div>';
    const w = workspaces.find(x => x.id === active), owner = w?.owner === account, item = find(shareId);
    return `<span class="badge">Shared workspace</span><h1>Partner coordination</h1><section><h2>Account settings</h2><p>Signed in as ${h(account)}</p><label>Active workspace<select id="workspace"><option value="">Choose a workspace</option>${workspaces.map(x => `<option value="${x.id}" ${x.id === active ? 'selected' : ''}>${h(x.name)} · ${h(x.owner)}</option>`).join('')}</select></label><div class="row">${button('refresh', 'Refresh workspace')}${button('logout', 'Sign out')}</div><div class="grid"><div>${form('workspace', 'Create workspace', input('name', 'Workspace name'))}</div><div>${form('redeem', 'Accept invitation', input('code', 'Invitation code'))}</div></div></section>` + (w ? `<section><h2>${h(w.name)}</h2><p>Partner: ${h(w.partner || 'No partner connected')}</p>${owner ? `<div class="grid"><div>${form('invite', 'Create invitation', input('handle', 'Partner account handle') + input('minutes', 'Expires in minutes', 'number', '60'))}${inviteCode ? `<p>Send this single-use code privately: <code>${h(inviteCode)}</code></p>` : ''}</div><div>${form('permissions', 'Save appointment permissions', ['create', 'edit', 'cancel'].map(k => `<label><input type="checkbox" name="${k}" ${w[k] ? 'checked' : ''}> Allow partner to ${k} appointments</label>`).join(''))}${w.partner ? button('disconnect', 'Disconnect partner') : ''}<p>Previously exported copies can remain with the recipient.</p></div></div>` : ''}</section>${item ? `<section><h2>Preview shared copy</h2><p>${h(item.title)} · ${h(item.date)}</p><p class="record-note">${h(item.note)}</p>${preview(item)}<p>This copy includes the fields shown above and any attached file. Linked private records stay on this device. Image copies are re-encoded without location metadata.</p>${button('confirm-share', 'Share this copy')}${button('cancel-share', 'Cancel sharing')}</section>` : ''}<div class="grid">${[['message', 'Conversation'], ['appointment', 'Shared calendar'], ['task', 'Task board'], ['journal', 'Shared reflections'], ['media', 'Shared attachments']].map(([kind, label]) => `<section><h2>${label}</h2>${(kind === 'message' || kind === 'task' || kind === 'appointment' && (owner || w.create)) ? form('shared-' + kind, kind === 'message' ? 'Send message' : 'Add ' + kind, kind === 'message' ? input('title', 'Message') : input('title', 'Title') + input('date', 'Date', 'date', today()) + area('Notes')) : ''}${shared.filter(x => x.kind === kind).map(x => `<article><h3>${h(x.title)}</h3><small>${h(x.actor)} · ${h(x.date)}</small><p class="record-note">${h(x.note)}</p>${x.mime ? `<a href="/api/attachment/${w.id}/${x.id}" download>Download attachment</a>` : ''}${kind === 'task' ? `<p>${x.done ? 'Completed' : x.claimed ? 'Claimed by ' + h(x.claimed) : 'Unclaimed'}</p>${!x.claimed ? button('claim:' + x.id, 'Claim task') : x.claimed === account && !x.done ? button('complete:' + x.id, 'Complete task') : ''}` : ''}${kind === 'appointment' ? `<div class="row">${owner || w.edit ? button('shared-edit:' + x.id, 'Edit appointment') : ''}${owner || w.cancel ? button('shared-delete:' + x.id, 'Cancel appointment') : ''}</div>${edit === x.id ? form('shared-update', 'Save appointment', input('title', 'Title', 'text', x.title) + input('date', 'Date', 'date', x.date) + area('Notes', x.note)) : ''}` : ''}${['journal', 'media', 'message', 'task'].includes(kind) && (owner || x.actor === account) ? button('shared-delete:' + x.id, 'Remove shared item') : ''}</article>`).join('') || empty('Nothing here yet.')}</section>`).join('')}</div>` : '');
}
function render() {
    for (const value of urls.splice(0))
        URL.revokeObjectURL(value);
    clearTimeout(timer);
    document.querySelector('#edition').textContent = hosted ? 'Invite edition' : 'Local edition';
    document.querySelector('#connection').textContent = navigator.onLine ? '' : 'Offline';
    document.querySelector('#nav').innerHTML = pages.map(p => `<button ${page === p ? 'aria-current="page"' : ''} data-action="page:${p}">${p}</button>`).join('');
    view.innerHTML = ({ Overview: () => `<section class="hero">${title('A place for your family story')}<p>Track cycles if you choose, keep a private journal, and follow your timeline from pregnancy into early parenthood.</p><div class="row">${button('page:Timeline', 'Open timeline')}${button('page:Journal', 'Write a reflection')}</div></section><div class="grid"><section><h2>Plan</h2><p>Log appointments and milestones as your plans take shape.</p>${button('page:Cycle', 'Cycle tracking')}</section><section><h2>Remember</h2><p>Collect photos and documents, then make a slideshow.</p>${button('page:Scrapbook', 'Open scrapbook')}</section></div>`, Cycle: cycle, Timeline: pregnancy, Journal: journal, Scrapbook: scrapbook, Slideshow: slideshow, Settings: settings, Partner: partner }[page])();
    if (page === 'Slideshow')
        updateStage();
}
const read64 = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1]); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
const from64 = (s, mime) => new Blob([Uint8Array.from(atob(s), char => char.charCodeAt(0))], { type: mime });
function download(name, blob) { const a = document.createElement('a'); const uri = URL.createObjectURL(blob); a.href = uri; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(uri), 15000); }
async function validate(blob) {
    if (blob.size > 10 * 1024 * 1024)
        throw Error('Each file must be 10 MiB or smaller.');
    const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    const ascii = new TextDecoder().decode(bytes);
    if (blob.type === 'application/pdf' && ascii.startsWith('%PDF-'))
        return;
    const image = blob.type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 || blob.type === 'image/png' && bytes[0] === 137 && ascii.slice(1, 4) === 'PNG' || blob.type === 'image/webp' && ascii.startsWith('RIFF') && ascii.slice(8) === 'WEBP';
    if (!image)
        throw Error('Choose a valid JPEG, PNG, WebP, or PDF file.');
    const bitmap = await createImageBitmap(blob);
    const tooLarge = bitmap.width * bitmap.height > 40000000;
    bitmap.close();
    if (tooLarge)
        throw Error('Images must be 40 megapixels or smaller.');
}
async function transform(blob, mode) {
    if (!blob.type.startsWith('image/'))
        throw Error('Image editing is available for photos and document images.');
    const image = await createImageBitmap(blob);
    try {
        const form = document.querySelector('form[data-form=media]');
        const f = form ? new FormData(form) : null;
        const [left, top, width, height] = mode === 'crop' ? ['left', 'top', 'width', 'height'].map(k => Number(f?.get(k))) : [0, 0, 100, 100];
        if (left < 0 || top < 0 || width <= 0 || height <= 0 || left + width > 100 || top + height > 100)
            throw Error('Crop must fit within the image.');
        const w = Math.max(1, Math.round(image.width * width / 100)), hh = Math.max(1, Math.round(image.height * height / 100));
        const c = document.createElement('canvas');
        c.width = mode === 'rotate' ? hh : w;
        c.height = mode === 'rotate' ? w : hh;
        const ctx = c.getContext('2d');
        if (mode === 'rotate') {
            ctx.translate(hh, 0);
            ctx.rotate(Math.PI / 2);
        }
        ctx.drawImage(image, image.width * left / 100, image.height * top / 100, w, hh, 0, 0, w, hh);
        return await new Promise((ok, fail) => c.toBlob(b => b ? ok(b) : fail(Error('Image could not be encoded.')), 'image/png'));
    }
    finally {
        image.close();
    }
}
const get = (f, k) => String(f.get(k) ?? '');
const validDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const workspacePath = () => 'workspace/' + active;
const go = (p) => { page = p; edit = ''; linked = ''; shareId = ''; playing = false; pendingMedia = captured = undefined; };
async function action(a) {
    const [key, ...rest] = a.split(':'), id = rest.join(':'), item = find(id), t = timeline();
    switch (key) {
        case 'page':
            go(id);
            if (page === 'Partner')
                await refresh();
            break;
        case 'cycle':
            await save({ id: 'cycle', enabled: !items.some(x => 'enabled' in x && x.enabled) });
            break;
        case 'hypothetical':
            hypothetical = !hypothetical;
            break;
        case 'save-due':
            if (pendingDue) {
                await save({ ...t, id: t?.id ?? uid(), due: pendingDue, dates: datesFor(pendingDue, t?.dates), archived: t?.archived ?? false, paused: t?.paused ?? false });
                pendingDue = '';
                selectedWeek = 0;
            }
            break;
        case 'cancel-due':
            pendingDue = '';
            break;
        case 'pause':
            if (t)
                await save({ ...t, paused: !t.paused });
            break;
        case 'archive':
            if (t)
                await save({ ...t, archived: !t.archived });
            break;
        case 'reflect':
            go('Journal');
            linked = id;
            break;
        case 'edit':
            edit = id;
            pendingMedia = captured = undefined;
            break;
        case 'delete':
            if (confirm('Delete this device record?')) {
                await tx('readwrite', s => s.delete(id));
                await load();
                edit = '';
            }
            break;
        case 'local-task':
            if (item)
                await save({ ...item, end: item.end ? undefined : today() });
            break;
        case 'rotate':
        case 'crop': {
            const blob = pendingMedia ?? captured ?? find(edit)?.bytes;
            if (!blob)
                throw Error('Choose a photo first.');
            pendingMedia = await transform(blob, key);
            await validate(pendingMedia);
            document.querySelector('#media-preview').innerHTML = preview({ id: 'preview', kind: 'media', title: 'Edited preview', date: today(), mime: pendingMedia.type, bytes: pendingMedia });
            return;
        }
        case 'play':
            playing = true;
            updateStage();
            return;
        case 'stop':
            playing = false;
            updateStage();
            return;
        case 'prev':
            slide = (slide + Math.max(1, slides().length) - 1) % Math.max(1, slides().length);
            updateStage();
            return;
        case 'next':
            slide++;
            updateStage();
            return;
        case 'fullscreen':
            await document.querySelector('#stage').requestFullscreen();
            return;
        case 'persist':
            say(await navigator.storage?.persist?.() ? 'Persistent storage granted.' : 'The browser declined persistence. Keep a backup.');
            return;
        case 'erase':
            if (confirm('Permanently delete all private records on this device?')) {
                await tx('readwrite', s => s.clear());
                await load();
            }
            break;
        case 'readable':
            download('kinleaf-journal.txt', new Blob([records('journal').map(x => `${x.date} | ${x.title}\n${x.link ? 'Linked record: ' + x.link + '\n' : ''}${x.note ?? ''}`).join('\n\n')], { type: 'text/plain' }));
            return;
        case 'backup': {
            await load();
            const rows = await Promise.all(items.map(async (x) => 'bytes' in x && x.bytes ? { ...x, bytes: await read64(x.bytes) } : x));
            download('kinleaf-archive.json', new Blob([JSON.stringify({ format: 'kinleaf', version: 1, records: rows })], { type: 'application/json' }));
            return;
        }
        case 'refresh':
            await refresh();
            break;
        case 'logout':
            await api('logout', {});
            account = '';
            active = '';
            shared = [];
            workspaces = [];
            inviteCode = '';
            break;
        case 'disconnect':
            if (confirm('Disconnect this partner and revoke shared access?')) {
                await api(workspacePath() + '/disconnect', {});
                inviteCode = '';
                await refresh();
            }
            break;
        case 'share':
            go('Partner');
            shareId = id;
            await refresh();
            break;
        case 'cancel-share':
            shareId = '';
            break;
        case 'confirm-share': {
            const value = find(shareId);
            if (!value || !active)
                throw Error('Choose an active workspace first.');
            let blob = value.bytes;
            if (blob?.type.startsWith('image/'))
                blob = await transform(blob, 'clean');
            if (blob)
                await validate(blob);
            await api(workspacePath() + '/add', { kind: value.kind, title: value.title, date: value.date, note: value.note, mime: blob?.type, bytes: blob ? await read64(blob) : undefined });
            shareId = '';
            await refresh();
            say('Copy shared.');
            break;
        }
        case 'claim':
        case 'complete':
        case 'shared-delete':
            await api(workspacePath() + '/' + key, { id });
            await refresh();
            break;
        case 'shared-edit':
            edit = id;
            break;
    }
    render();
}
async function submitForm(kind, f) {
    const previous = find(edit), t = timeline(), v = (key) => get(f, key);
    if (kind === 'search') {
        query = v('query');
        render();
        return;
    }
    if (kind === 'due') {
        if (!validDate(v('due')) || Number(v('due').slice(0, 4)) < 1901)
            throw Error('Enter a valid due date.');
        pendingDue = v('due');
        render();
        return;
    }
    if (kind === 'birth') {
        if (t)
            await save({ ...t, birth: v('birth') || undefined });
        render();
        return;
    }
    if (['register', 'login', 'workspace', 'redeem', 'invite', 'permissions', 'shared-message', 'shared-task', 'shared-appointment', 'shared-update'].includes(kind)) {
        const body = Object.fromEntries(f);
        if (kind === 'invite' || kind === 'permissions') {
            const result = await api(workspacePath() + '/' + kind, body);
            if (kind === 'invite')
                inviteCode = result.code;
        }
        else if (kind.startsWith('shared-')) {
            await api(workspacePath() + (kind === 'shared-update' ? '/update' : '/add'), { ...body, kind: kind.slice(7), id: edit, date: body.date || today() });
            edit = '';
        }
        else {
            const result = await api(kind, body);
            if (result.id)
                active = result.id;
        }
        await refresh();
        render();
        return;
    }
    const date = v('date') || today(), end = v('end');
    if (!validDate(date) || end && (!validDate(end) || end < date))
        throw Error('Enter a valid date range.');
    if (kind === 'period' && date > today())
        throw Error('Record period starts on or before today.');
    const record = { id: previous?.kind === kind ? previous.id : uid(), kind, title: kind === 'period' ? 'Recorded period' : v('title').trim(), date, note: v('note') };
    if (!record.title)
        throw Error('Enter a title.');
    if (kind === 'period')
        record.end = end || undefined;
    if (kind === 'task')
        record.end = previous?.end;
    if (kind === 'journal')
        record.link = linked || previous?.link;
    if (kind === 'media') {
        const blob = pendingMedia ?? captured ?? previous?.bytes;
        if (!blob)
            throw Error('Choose a photo or PDF first.');
        await validate(blob);
        if (records('media').filter(x => x.id !== record.id).reduce((n, x) => n + (x.bytes?.size ?? 0), blob.size) > 100 * 1024 * 1024)
            throw Error('The scrapbook limit is 100 MiB.');
        Object.assign(record, { bytes: blob, mime: blob.type, link: v('link') || undefined, order: Number(v('order')) });
    }
    if (kind === 'slide') {
        const seconds = Number(v('seconds'));
        if (seconds < 1 || seconds > 300)
            throw Error('Slide timing must be between 1 and 300 seconds.');
        Object.assign(record, { order: Number(v('order')), seconds, link: v('link') || undefined, layout: v('layout'), transition: v('transition') });
    }
    await save(record);
    edit = '';
    linked = '';
    pendingMedia = captured = undefined;
    render();
    say('Saved on this device.');
}
async function restore(file) {
    if (file.size > 150 * 1024 * 1024)
        throw Error('Archive exceeds 150 MiB.');
    const archive = JSON.parse(await file.text());
    if (archive.format !== 'kinleaf' || archive.version !== 1 || !Array.isArray(archive.records) || archive.records.length > 25000)
        throw Error('Unsupported archive.');
    const restored = [];
    const ids = new Set();
    for (const row of archive.records) {
        if (!row || typeof row.id !== 'string' || ids.has(row.id) || row.id.length > 100)
            throw Error('Archive contains invalid record IDs.');
        ids.add(row.id);
        if ('kind' in row) {
            if (!['period', 'appointment', 'milestone', 'task', 'journal', 'media', 'slide'].includes(row.kind) || typeof row.title !== 'string' || !validDate(row.date) || ['note', 'link', 'end'].some(k => row[k] !== undefined && typeof row[k] !== 'string'))
                throw Error('Archive contains an invalid item.');
            if (row.kind === 'media') {
                if (typeof row.bytes !== 'string' || typeof row.mime !== 'string')
                    throw Error('Missing media.');
                row.bytes = from64(row.bytes, row.mime);
                await validate(row.bytes);
            }
            else if (row.bytes !== undefined)
                throw Error('Unexpected attachment.');
            if (row.kind === 'slide' && (!Number.isFinite(row.seconds) || row.seconds < 1 || row.seconds > 300))
                throw Error('Invalid slide timing.');
        }
        else if ('due' in row) {
            if (!validDate(row.due) || !row.dates || weeks.some(w => !validDate(row.dates[w])) || typeof row.paused !== 'boolean' || typeof row.archived !== 'boolean')
                throw Error('Archive contains an invalid timeline.');
        }
        else if (row.id !== 'cycle' || typeof row.enabled !== 'boolean')
            throw Error('Invalid cycle settings.');
        restored.push(row);
    }
    if (restored.some(x => 'due' in x) && items.some(x => 'due' in x && !ids.has(x.id)))
        throw Error('This archive contains a different timeline. Back up this device and clear it before restoring.');
    const mediaSize = [...items.filter(x => !ids.has(x.id)), ...restored].reduce((sum, x) => sum + ('bytes' in x ? (x.bytes?.size ?? 0) : 0), 0);
    if (mediaSize > 100 * 1024 * 1024)
        throw Error('Restored media would exceed the 100 MiB scrapbook limit.');
    if (!confirm('Restore archive records and replace matching IDs?'))
        return;
    const transaction = (await db).transaction('records', 'readwrite');
    const completion = new Promise((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onerror = transaction.onabort = () => reject(transaction.error); });
    for (const entry of restored)
        transaction.objectStore('records').put(entry);
    await completion;
    await load();
    render();
    say('Archive restored.');
}
const fail = (e) => say(e instanceof Error ? e.message : 'Operation failed.');
document.addEventListener('click', e => { const target = e.target.closest('button[data-action]'); if (target) {
    say('');
    void action(target.dataset.action).catch(fail);
} });
document.addEventListener('submit', e => { const f = e.target; if (f.dataset.form) {
    e.preventDefault();
    say('');
    void submitForm(f.dataset.form, new FormData(f)).catch(fail);
} });
document.addEventListener('change', e => {
    const target = e.target;
    if (target.id === 'week') {
        selectedWeek = Number(target.value);
        render();
    }
    if (target.id === 'workspace') {
        active = target.value;
        inviteCode = '';
        shared = [];
        void refresh().then(render).catch(fail);
    }
    const file = target.files?.[0];
    if (!file)
        return;
    if (target.id === 'restore')
        void restore(file).catch(fail);
    if (['media-file', 'capture-file'].includes(target.id)) {
        captured = pendingMedia = undefined;
        document.querySelector('#media-preview').textContent = 'Validating file…';
        void validate(file).then(() => { captured = file; document.querySelector('#media-preview').innerHTML = preview({ id: 'preview', kind: 'media', title: 'Selected preview', date: today(), mime: file.type, bytes: file }); }).catch(e => { document.querySelector('#media-preview').textContent = ''; fail(e); });
    }
});
window.addEventListener('online', () => { document.querySelector('#connection').textContent = ''; });
window.addEventListener('offline', () => { document.querySelector('#connection').textContent = 'Offline'; });
document.querySelector('#brand').addEventListener('click', e => { e.preventDefault(); go('Overview'); render(); });
void load().then(render).catch(fail);
if ('serviceWorker' in navigator)
    void navigator.serviceWorker.register('./sw.js').catch(() => say('Offline setup is unavailable.'));
