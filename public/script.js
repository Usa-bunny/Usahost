'use strict';

// ══════════════════════════════════════════════════════════════════════════════
//  CONFIGURATION
//  The frontend never touches Client ID / Client Secret.
//  All it does is redirect to /auth/github and then call /auth/me on load.
// ══════════════════════════════════════════════════════════════════════════════
const STORE='usahost_v4_projects',CFG_KEY='usahost_v4_cfg',ACT_KEY='usahost_v4_activity';
let user=null,repos=[],selRepo=null,selBranch=null,availBranches=[],detectedFw='vanilla',checking=false;
let activeSlug=null,uploadFile=null,deployType='github';
let sidebarCollapsed=false;

// CFG
let cfg=Object.assign({theme:'midnight',fwDetect:true,allBranches:true,animations:true,confetti:true,notifs:true,notifDur:3500,reduceMotion:false},JSON.parse(localStorage.getItem(CFG_KEY)||'{}'));
const saveCfg=()=>localStorage.setItem(CFG_KEY,JSON.stringify(cfg));

const BRANCHES_ORDER=['main','master','gh-pages','dev','preview'];
const FW_DATA=[
  {id:'next',label:'Next.js',icon:'▲',badge:'fw-next',files:['next.config.js','next.config.ts','next.config.mjs']},
  {id:'astro',label:'Astro',icon:'🚀',badge:'fw-astro',files:['astro.config.mjs','astro.config.js']},
  {id:'vite',label:'Vite',icon:'⚡',badge:'fw-vite',files:['vite.config.js','vite.config.ts']},
  {id:'vue',label:'Vue',icon:'💚',badge:'fw-vue',files:['vue.config.js']},
  {id:'react',label:'React',icon:'⚛',badge:'fw-react',files:['src/index.jsx','src/App.jsx','src/App.tsx']},
  {id:'vanilla',label:'Vanilla HTML',icon:'🌐',badge:'fw-vanilla',files:[]}
];

// ══ THEME ══
function applyTheme(t){
  cfg.theme=t;document.documentElement.setAttribute('data-theme',t);
  document.querySelectorAll('.td').forEach(d=>d.classList.toggle('active',d.dataset.theme===t));
  document.querySelectorAll('.theme-tile').forEach(d=>d.classList.toggle('active',d.dataset.theme===t));
  saveCfg();
}
applyTheme(cfg.theme);

// ══ NOTIFICATIONS ══
function notify(title,msg='',type='info',dur=-1){
  if(!cfg.notifs)return;
  const d=dur<0?cfg.notifDur:dur;
  const icons={success:'✓',error:'✕',info:'ℹ',warning:'⚠'};
  const el=document.createElement('div');
  el.className=`notif ${type}`;
  el.style.setProperty('--dur',d+'ms');
  el.innerHTML=`<div class="notif-icon">${icons[type]}</div><div><div class="notif-title">${title}</div>${msg?`<div class="notif-msg">${msg}</div>`:''}</div>${d>0?'<div class="notif-prog"></div>':''}`;
  el.onclick=()=>dismissNotif(el);
  document.getElementById('notif-zone').prepend(el);
  if(d>0)setTimeout(()=>dismissNotif(el),d);
}
function dismissNotif(el){el.style.animation='nOut .3s ease forwards';setTimeout(()=>el.remove(),300)}

// ══ CONFETTI ══
function launchConfetti(){
  if(!cfg.confetti||cfg.reduceMotion)return;
  const colors=['var(--accent)','var(--purple)','var(--cyan)','var(--green)','var(--yellow)'];
  for(let i=0;i<45;i++){
    setTimeout(()=>{
      const c=document.createElement('div');c.className='confetti';
      c.style.cssText=`left:${Math.random()*100}vw;top:-20px;background:${colors[Math.floor(Math.random()*colors.length)]};animation-duration:${1.5+Math.random()*2}s;width:${6+Math.random()*8}px;height:${6+Math.random()*8}px;border-radius:${Math.random()>.5?'50%':'2px'}`;
      document.body.appendChild(c);setTimeout(()=>c.remove(),3500);
    },i*80);
  }
}

// ══ SIDEBAR ══
function isMobile(){return window.innerWidth<=768}
function setSidebarState(){
  const sb=document.getElementById('sidebar');const main=document.getElementById('main');const newBadge=document.querySelector('.new-badge');const countBadge=document.querySelector('.nav-badge')
  if(isMobile()){main.className='main no-sidebar';main.style.marginLeft='';return}
  sb.classList.remove('open');
  if(user){
    if(sidebarCollapsed){sb.classList.add('collapsed');sb.classList.remove('hidden');main.className='main sidebar-collapsed';document.getElementById('sb-toggle-icon').setAttribute('href','#ico-chevron-right');newBadge.classList.add('display-none');countBadge.classList.add('display-none')}
    else{sb.classList.remove('collapsed');main.className='main';document.getElementById('sb-toggle-icon').setAttribute('href','#ico-chevron-left');newBadge.classList.remove('display-none');countBadge.classList.remove('display-none')}
  } else {sb.classList.remove('collapsed');main.className='main'}
}
function toggleSidebarCollapse(){sidebarCollapsed=!sidebarCollapsed;setSidebarState()}
function openMobileSidebar(){document.getElementById('sidebar').classList.add('open');document.getElementById('sidebar-overlay').classList.add('show')}
function closeMobileSidebar(){document.getElementById('sidebar').classList.remove('open');document.getElementById('sidebar-overlay').classList.remove('show')}

document.getElementById('sb-toggle').addEventListener('click',()=>{if(isMobile())closeMobileSidebar();else toggleSidebarCollapse()});
document.getElementById('hamburger').addEventListener('click',()=>{document.getElementById('sidebar').classList.contains('open')?closeMobileSidebar():openMobileSidebar()});
document.getElementById('sidebar-overlay').addEventListener('click',closeMobileSidebar);
window.addEventListener('resize',()=>setSidebarState());

// ══ AUTH UI ══
function showLoggedInUI(){
  document.getElementById('auth-nav').classList.remove('hidden');
  document.getElementById('user-card').classList.remove('hidden');
  document.getElementById('logout-btn').classList.remove('hidden');
  document.getElementById('sb-login-btn').classList.add('hidden');
  document.getElementById('tb-login').classList.add('hidden');
  document.getElementById('app-footer').classList.remove('hidden');
  updateSidebarUser();updateProjBadge();setSidebarState();
}
function hideLoggedInUI(){
  document.getElementById('auth-nav').classList.add('hidden');
  document.getElementById('user-card').classList.add('hidden');
  document.getElementById('logout-btn').classList.add('hidden');
  document.getElementById('sb-login-btn').classList.remove('hidden');
  document.getElementById('tb-login').classList.remove('hidden');
  document.getElementById('app-footer').classList.add('hidden');
  sidebarCollapsed=false;setSidebarState();
}
function updateSidebarUser(){
  if(!user)return;
  const $av=document.getElementById('sb-av');
  if(user.avatar){$av.innerHTML=`<img src="${user.avatar}" alt="${user.username}">`;}
  else{$av.textContent=user.username[0].toUpperCase()}
  document.getElementById('sb-name').textContent=user.name||user.username;
  document.getElementById('sb-handle').textContent='github.com/'+user.username;
  document.getElementById('settings-user').textContent='@'+user.username;
}

// ══════════════════════════════════════════════════════════════════════════════
//  GITHUB OAUTH LOGIN
//  The entire login flow is a simple browser redirect.
//  No username input. No password. No token stored in JS.
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Redirects the browser to the backend's OAuth start endpoint.
 * The backend will redirect the browser to:
 *   https://github.com/login/oauth/authorize?client_id=...&scope=read:user+user:email
 * After the user approves, GitHub sends them to /auth/github/callback.
 */
function redirectToGitHubLogin(){
  // Optionally save where the user was trying to go
  sessionStorage.setItem('usahost_post_login_action', window.location.pathname);
  window.location.href='/auth/github';
}

/**
 * Calls GET /auth/me to check if there is a valid session cookie.
 * Returns the user object or null.
 */
async function fetchCurrentUser(){
  try{
    const res=await fetch('/auth/me',{credentials:'include'});
    if(!res.ok)return null;
    return await res.json();
  }catch{return null}
}

/**
 * POST /auth/logout — clears the httpOnly cookie server-side.
 */
async function serverLogout(){
  try{await fetch('/auth/logout',{method:'POST',credentials:'include'})}catch{}
}

// ══ PAGES ══
const PAGES=['home','github','slug','upload','loading','success','projects','analytics','docs','settings'];
function showPage(name){
  PAGES.forEach(p=>{const el=document.getElementById(`pg-${p}`);if(el)el.classList.toggle('hidden',p!==name)});
  const footer=document.getElementById('app-footer');
  if(footer)footer.classList.toggle('hidden',!user||['home','loading','success'].includes(name));
  window.scrollTo(0,0);
}
function setNav(id){
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
  const el=document.getElementById(id);if(el)el.classList.add('active');
}

// ══ STORAGE ══
const getProjects=()=>JSON.parse(localStorage.getItem(STORE)||'[]');
const saveProjects=arr=>localStorage.setItem(STORE,JSON.stringify(arr));
const getUserProjects=()=>getProjects().filter(p=>p.uid===(user?.username||''));
const isSlugTaken=s=>getProjects().some(p=>p.slug===s);
const updateProjBadge=()=>{const n=getUserProjects().length;document.getElementById('nb-proj').textContent=n};
const getActivity=()=>JSON.parse(localStorage.getItem(ACT_KEY)||'[]');
function logActivity(type,title,desc,slug=''){
  const acts=getActivity();acts.unshift({type,title,desc,slug,ts:new Date().toISOString()});
  if(acts.length>50)acts.pop();localStorage.setItem(ACT_KEY,JSON.stringify(acts));
}
function updateStorageInfo(){
  const bytes=new Blob([localStorage.getItem(STORE)||'']).size;
  document.getElementById('storage-info').textContent=bytes>1024?(bytes/1024).toFixed(1)+'KB':bytes+'B';
  const projs=getUserProjects().length;
  document.getElementById('settings-proj-count').textContent=projs+' project'+(projs!==1?'s':'');
}
function uuid(){return crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36)}

// ══ GITHUB API ══
// Use the access token returned by /auth/me (stored server-side in JWT, forwarded safely here)
function apiHeaders(){
  const h={'Accept':'application/vnd.github.v3+json'};
  if(user?.ghToken)h['Authorization']=`token ${user.ghToken}`;
  return h;
}
async function ghFetch(url){const r=await fetch(url,{headers:apiHeaders()});if(r.status===403||r.status===429)notify('Rate limit reached','','warning');return r}
async function fetchRepos(u){const r=await ghFetch(`https://api.github.com/users/${u}/repos?per_page=100&sort=updated`);if(!r.ok)throw new Error('Failed to load repositories');return r.json()}
async function findBranches(full,def){
  const order=[...new Set([def,...BRANCHES_ORDER])];const valid=[];
  await Promise.all(order.map(async b=>{try{const r=await fetch(`https://raw.githubusercontent.com/${full}/${b}/index.html`,{method:'HEAD'});if(r.ok)valid.push(b)}catch(e){}}));
  return valid.length?valid.sort((a,b)=>order.indexOf(a)-order.indexOf(b)):null;
}
async function detectFw(full,branch){
  if(!cfg.fwDetect)return'vanilla';
  for(const fw of FW_DATA.slice(0,-1)){for(const f of fw.files){try{const r=await fetch(`https://raw.githubusercontent.com/${full}/${branch}/${f}`,{method:'HEAD'});if(r.ok)return fw.id}catch(e){}}}
  return'vanilla';
}
function buildPreview(full,branch){return`https://htmlpreview.github.io/?https://github.com/${full}/blob/${branch}/index.html`}
function buildShortUrl(slug){return`https://usahost.io/${slug}`}

// ══ LOGIN WIRING ══
// All login buttons simply redirect to GitHub OAuth
function wireLoginButtons(){
  ['home-login-btn','sb-login-btn','tb-login','home-start-btn'].forEach(id=>{
    const el=document.getElementById(id);
    if(el)el.addEventListener('click',()=>redirectToGitHubLogin());
  });
}
wireLoginButtons();

// Logout: clear server cookie + reset UI
document.getElementById('logout-btn').addEventListener('click',async()=>{
  await serverLogout();
  user=null;repos=[];selRepo=null;
  sessionStorage.removeItem('usahost_repo_cache');
  hideLoggedInUI();showPage('home');setNav('nav-home');
  notify('Signed out','See you next time!','info');
});

// Re-auth from settings
document.getElementById('reauth-btn')?.addEventListener('click',()=>redirectToGitHubLogin());

document.getElementById('logo-nav').addEventListener('click',()=>{if(user)goDashboard();else{showPage('home');setNav('nav-home')}});

// ══ DASHBOARD / REPOS ══
async function goDashboard(){
  deployType='github';showPage('github');setNav('nav-github');closeMobileSidebar();
  selRepo=null;selBranch=null;availBranches=[];
  document.getElementById('repo-status').innerHTML='';
  document.getElementById('branch-row').style.display='none';
  document.getElementById('branch-row').classList.add('hidden');
  document.getElementById('gh-next').classList.add('hidden');
  document.getElementById('search-repo').value='';
  showSkeletons();
  const cache=JSON.parse(sessionStorage.getItem('usahost_repo_cache')||'null');
  if(cache&&cache.user===user?.username){repos=cache.repos;document.getElementById('repo-count').textContent=repos.length;renderRepos(repos);return}
  try{
    repos=await fetchRepos(user.username);
    sessionStorage.setItem('usahost_repo_cache',JSON.stringify({user:user.username,repos}));
    document.getElementById('repo-count').textContent=repos.length;renderRepos(repos);
  }catch(e){
    document.getElementById('repo-list').innerHTML=`<div class="repo-row"><div><div class="repo-name" style="color:var(--red)">⚠ ${e.message}</div><div class="repo-desc">Check connection.</div></div></div>`;
    notify('Error',e.message,'error');
  }
}

function showSkeletons(){
  document.getElementById('repo-list').innerHTML=Array(5).fill('').map(()=>`<div class="repo-row"><div class="skel" style="width:16px;height:16px;border-radius:4px;flex-shrink:0"></div><div style="flex:1"><div class="skel" style="height:12px;width:45%;margin-bottom:5px"></div><div class="skel" style="height:10px;width:65%"></div></div><div class="skel" style="height:18px;width:42px;border-radius:6px;flex-shrink:0"></div></div>`).join('');
}

function renderRepos(list){
  const $c=document.getElementById('repo-list');$c.innerHTML='';
  if(!list.length){$c.innerHTML='<div class="repo-row"><span style="color:var(--text2);font-size:13px">No repositories found.</span></div>';return}
  list.forEach(r=>{
    const sel=selRepo&&selRepo.id===r.id;
    const d=document.createElement('div');d.className=`repo-row ${sel?'selected':''}`;d.dataset.id=r.id;
    d.innerHTML=`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text3)" stroke-width="2" style="flex-shrink:0"><use href="#ico-folder"/></svg>
      <div style="flex:1;min-width:0"><div class="repo-name">${r.name}</div><div class="repo-desc">${r.description||'No description'}</div></div>
      <span class="repo-tag">${r.default_branch||'main'}</span>`;
    d.addEventListener('click',()=>selectRepo(r,d));$c.appendChild(d);
  });
}

async function selectRepo(repo,el){
  if(checking)return;
  checking=true;selRepo=repo;selBranch=null;availBranches=[];
  document.querySelectorAll('.repo-row').forEach(r=>{r.classList.add('locked');r.classList.remove('selected','checking')});
  el.classList.remove('locked');el.classList.add('checking');
  const tagEl=el.querySelector('.repo-tag');if(tagEl)tagEl.outerHTML='<div class="mini-spin"></div>';
  document.getElementById('repo-status').innerHTML='<div class="chip info" style="width:100%"><span class="dot"></span>Scanning branches for index.html…</div>';
  document.getElementById('branch-row').style.display='none';document.getElementById('branch-row').classList.add('hidden');
  document.getElementById('gh-next').classList.add('hidden');
  try{
    const branches=await findBranches(repo.full_name,repo.default_branch);
    if(!branches){
      document.getElementById('repo-status').innerHTML=`<div class="chip err" style="width:100%"><span class="dot"></span>No <code>index.html</code> found. Add it to the repository root.</div>`;
      el.classList.remove('checking');el.classList.add('selected');
      const sp=el.querySelector('.mini-spin');if(sp)sp.outerHTML=`<span class="repo-tag">${repo.default_branch}</span>`;
      document.querySelectorAll('.repo-row').forEach(r=>r.classList.remove('locked'));
      checking=false;return;
    }
    availBranches=branches;selBranch=branches[0];
    detectedFw=await detectFw(repo.full_name,selBranch);
    const fw=FW_DATA.find(f=>f.id===detectedFw)||FW_DATA[5];
    const sel=document.getElementById('branch-select');sel.innerHTML='';
    branches.forEach(b=>{const o=document.createElement('option');o.value=b;o.textContent=b;sel.appendChild(o)});
    sel.value=selBranch;
    document.getElementById('fw-slot').innerHTML=`<span class="fw-badge ${fw.badge}">${fw.icon} ${fw.label}</span>`;
    document.getElementById('branch-row').classList.remove('hidden');document.getElementById('branch-row').style.display='flex';
    const extra=branches.length>1?` · <strong>${branches.length}</strong> branches`:'';
    document.getElementById('repo-status').innerHTML=`<div class="chip ok" style="width:100%"><span class="dot"></span>index.html found on <strong>${selBranch}</strong>${extra}</div>`;
    el.classList.remove('checking');el.classList.add('selected');
    const sp2=el.querySelector('.mini-spin');if(sp2)sp2.outerHTML=`<span class="repo-tag">${repo.default_branch}</span>`;
    document.querySelectorAll('.repo-row').forEach(r=>r.classList.remove('locked'));
    document.getElementById('gh-next').disabled=false;document.getElementById('gh-next').classList.remove('hidden');
  }catch(e){
    document.getElementById('repo-status').innerHTML=`<div class="chip err" style="width:100%"><span class="dot"></span>${e.message}</div>`;
    el.classList.remove('checking');el.classList.add('selected');
    const sp3=el.querySelector('.mini-spin');if(sp3)sp3.outerHTML=`<span class="repo-tag">${repo.default_branch}</span>`;
    document.querySelectorAll('.repo-row').forEach(r=>r.classList.remove('locked'));
  }
  checking=false;
}

document.getElementById('branch-select').addEventListener('change',function(){selBranch=this.value;updateSlugPreview()});
document.getElementById('search-repo').addEventListener('input',function(){
  const kw=this.value.toLowerCase();
  const f=repos.filter(r=>r.name.toLowerCase().includes(kw)||r.full_name.toLowerCase().includes(kw));
  document.getElementById('repo-count').textContent=`${f.length}/${repos.length}`;renderRepos(f);
});
document.getElementById('gh-next').addEventListener('click',()=>{
  if(!selRepo||!selBranch)return;
  const auto=selRepo.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  document.getElementById('slug-inp').value=auto;updateSlugPreview();
  document.getElementById('slug-error').classList.add('hidden');showPage('slug');
});
document.getElementById('gh-back').addEventListener('click',()=>{showPage('home');setNav('nav-home')});

// ══ SLUG ══
function updateSlugPreview(){
  const v=document.getElementById('slug-inp').value.trim()||'your-site';
  document.getElementById('sp-slug').textContent=v;
  if(selRepo)document.getElementById('sp-repo').textContent=selRepo.full_name;
  if(selBranch)document.getElementById('sp-branch').textContent=selBranch;
  const icon=document.getElementById('slug-avail-icon');
  if(!v||v==='your-site'){icon.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text3)" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg>';return}
  if(isSlugTaken(v)){icon.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--red)" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>'}
  else{icon.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--green)" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="9 12 11 14 15 10"/></svg>'}
}
document.getElementById('slug-inp').addEventListener('input',()=>{document.getElementById('slug-error').classList.add('hidden');updateSlugPreview()});
document.getElementById('slug-inp').addEventListener('keydown',e=>{if(e.key==='Enter')triggerDeploy()});
document.getElementById('slug-back').addEventListener('click',()=>showPage('github'));
document.getElementById('deploy-btn').addEventListener('click',triggerDeploy);
document.getElementById('copy-short-btn').addEventListener('click',()=>{
  const slug=document.getElementById('slug-inp').value.trim();
  if(slug)navigator.clipboard.writeText(`https://usahost.io/${slug}`).then(()=>notify('Copied!','','success',1500));
});

async function triggerDeploy(){
  const slug=document.getElementById('slug-inp').value.trim().toLowerCase();
  const $err=document.getElementById('slug-error'),$row=document.getElementById('slug-inp-row');
  $err.classList.add('hidden');
  const err=msg=>{$err.innerHTML=`<span class="dot"></span>${msg}`;$err.classList.remove('hidden');$row.classList.add('err');setTimeout(()=>$row.classList.remove('err'),500)};
  if(!slug)return err('Please enter a site slug.');
  if(slug.length<3)return err('Slug must be at least 3 characters.');
  if(slug.length>48)return err('Slug must be 48 characters or fewer.');
  if(!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug)&&slug.length>1)return err('Only lowercase letters, numbers, hyphens. No leading/trailing hyphens.');
  if(isSlugTaken(slug))return err('This slug is taken — try a different name.');
  const preview=buildPreview(selRepo.full_name,selBranch);
  const proj={id:uuid(),uid:user.username,slug,repo:selRepo.full_name,branch:selBranch,fw:detectedFw,type:'github',preview,short:buildShortUrl(slug),created:new Date().toISOString()};
  const all=getProjects();all.push(proj);saveProjects(all);
  updateProjBadge();logActivity('deploy','Deployed site',`/${slug} → GitHub/${proj.repo}`,slug);
  await runDeploy(proj);
}

// ══ UPLOAD ══
const dropZone=document.getElementById('drop-zone');
const fileInput=document.getElementById('file-input');

function goUpload(){showPage('upload');setNav('nav-upload');closeMobileSidebar();uploadFile=null;renderFileList()}
dropZone.addEventListener('click',()=>fileInput.click());
dropZone.addEventListener('dragover',e=>{e.preventDefault();dropZone.classList.add('dragover')});
dropZone.addEventListener('dragleave',()=>dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop',e=>{e.preventDefault();dropZone.classList.remove('dragover');handleFile(e.dataTransfer.files[0])});
fileInput.addEventListener('change',e=>{if(e.target.files[0])handleFile(e.target.files[0])});

function handleFile(f){
  if(!f)return;
  if(!f.name.toLowerCase().endsWith('.html')){notify('Invalid file','Only .html files are supported.','warning');return}
  uploadFile=f;renderFileList();
  const slug=f.name.replace(/\.html$/,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'my-site';
  document.getElementById('upload-slug').value=slug.toLowerCase();updateUploadAvail();
}

function renderFileList(){
  const hasFile=!!uploadFile;
  document.getElementById('upload-filelist').classList.toggle('hidden',!hasFile);
  document.getElementById('upload-slug-section').classList.toggle('hidden',!hasFile);
  if(!hasFile)return;
  const sizeStr=uploadFile.size>1024*1024?(uploadFile.size/1024/1024).toFixed(1)+'MB':uploadFile.size>1024?(uploadFile.size/1024).toFixed(1)+'KB':uploadFile.size+'B';
  document.getElementById('file-list').innerHTML=`<div class="file-item main-file">
    <div class="file-icon"><svg viewBox="0 0 24 24"><use href="#ico-file"/></svg></div>
    <span class="file-name">${uploadFile.name}</span>
    <span class="file-size">${sizeStr}</span>
    <span class="main-badge">HTML</span>
    <button class="file-remove" id="remove-file-btn"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><use href="#ico-x"/></svg></button>
  </div>`;
  document.getElementById('remove-file-btn').addEventListener('click',()=>{uploadFile=null;fileInput.value='';renderFileList()});
}

document.getElementById('clear-files-btn').addEventListener('click',()=>{uploadFile=null;fileInput.value='';renderFileList()});
document.getElementById('upload-back').addEventListener('click',()=>{showPage('home');setNav('nav-home')});
document.getElementById('upload-slug').addEventListener('input',()=>{document.getElementById('upload-slug-error').classList.add('hidden');updateUploadAvail()});

function updateUploadAvail(){
  const v=document.getElementById('upload-slug').value.trim();
  const icon=document.getElementById('upload-avail-icon');
  if(!v){icon.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text3)" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg>';return}
  if(isSlugTaken(v)){icon.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--red)" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>'}
  else{icon.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--green)" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="9 12 11 14 15 10"/></svg>'}
}

document.getElementById('upload-deploy-btn').addEventListener('click',async()=>{
  const slug=document.getElementById('upload-slug').value.trim().toLowerCase();
  const $err=document.getElementById('upload-slug-error'),$row=document.getElementById('upload-slug-row');
  $err.classList.add('hidden');
  if(!uploadFile){notify('No file','Please select an HTML file first.','warning');return}
  if(!slug||slug.length<3){$err.innerHTML='<span class="dot"></span>Slug must be at least 3 characters.';$err.classList.remove('hidden');$row.classList.add('err');setTimeout(()=>$row.classList.remove('err'),500);return}
  if(isSlugTaken(slug)){$err.innerHTML='<span class="dot"></span>This slug is already taken.';$err.classList.remove('hidden');return}
  const reader=new FileReader();
  reader.onload=async e=>{
    const previewData=e.target.result;
    const proj={id:uuid(),uid:user.username,slug,type:'upload',fw:'vanilla',preview:previewData,short:buildShortUrl(slug),created:new Date().toISOString()};
    const all=getProjects();all.push(proj);saveProjects(all);
    updateProjBadge();logActivity('upload','Uploaded site',`/${slug}`,slug);
    await runDeploy(proj);
  };
  reader.readAsDataURL(uploadFile);
});

// ══ DEPLOY ANIMATION ══
async function runDeploy(proj){
  showPage('loading');await animateDeploy();
  const isUpload=proj.type==='upload';
  const $short=document.getElementById('suc-short');const $prev=document.getElementById('suc-preview');
  const previewUrl=proj.preview;
  $short.textContent=`usahost.io/${proj.slug}`;$short.href=isUpload?'#':previewUrl;$short.dataset.url=isUpload?'':previewUrl;
  $prev.textContent=isUpload?`Uploaded HTML (local preview)`:(previewUrl.length>60?previewUrl.substring(0,60)+'…':previewUrl);
  $prev.href=isUpload?'#':previewUrl;$prev.dataset.url=isUpload?'':previewUrl;
  showPage('success');if(cfg.animations&&cfg.confetti)launchConfetti();
  notify('🎉 Deployed!',`usahost.io/${proj.slug} is live`,'success');
}

function animateDeploy(){
  return new Promise(res=>{
    if(!cfg.animations||cfg.reduceMotion){res();return}
    const steps=['ds1','ds2','ds3','ds4','ds5'];
    const bar=document.getElementById('prog-bar');bar.style.width='0%';
    steps.forEach(s=>document.getElementById(s).className='step-item');
    let i=0;
    function nxt(){
      if(i<steps.length){
        if(i>0){const prev=document.getElementById(steps[i-1]);prev.classList.remove('active');prev.classList.add('done')}
        document.getElementById(steps[i]).classList.add('active');
        bar.style.width=Math.round((i+1)/steps.length*100)+'%';i++;setTimeout(nxt,420+Math.random()*200);
      } else {
        const last=document.getElementById(steps[steps.length-1]);last.classList.remove('active');last.classList.add('done');
        bar.style.width='100%';setTimeout(res,320);
      }
    }
    setTimeout(nxt,180);
  });
}

// Success buttons
document.getElementById('copy-short-suc').addEventListener('click',()=>{const url=document.getElementById('suc-short').dataset.url;if(!url){notify('Cannot copy','Upload previews are stored locally.','info');return}navigator.clipboard.writeText(url).then(()=>notify('Copied!','','success',1500))});
document.getElementById('copy-prev-suc').addEventListener('click',()=>{const url=document.getElementById('suc-preview').dataset.url;if(!url){notify('Cannot copy','Upload previews are stored locally.','info');return}navigator.clipboard.writeText(url).then(()=>notify('Copied!','','success',1500))});
document.getElementById('suc-dash').addEventListener('click',goDashboard);
document.getElementById('suc-proj').addEventListener('click',goProjects);
document.getElementById('suc-share').addEventListener('click',()=>{const url=document.getElementById('suc-short').dataset.url;if(navigator.share&&url)navigator.share({title:'My Site',url});else notify('Share','Copy the link above to share!','info')});

// ══ PROJECTS ══
let projFilter='all';
function goProjects(){showPage('projects');setNav('nav-projects');closeMobileSidebar();renderProjects()}
function renderProjects(){
  if(!user)return;
  let items=getUserProjects().reverse();
  if(projFilter==='github')items=items.filter(p=>p.type==='github'||!p.type);
  else if(projFilter==='upload')items=items.filter(p=>p.type==='upload');
  updateProjBadge();
  const $c=document.getElementById('proj-container');$c.innerHTML='';
  if(!items.length){
    $c.innerHTML=`<div class="card" style="text-align:center;padding:52px 28px"><div style="font-size:44px;opacity:.3;margin-bottom:14px">📭</div><div style="font-family:var(--display);font-size:17px;font-weight:700;color:var(--text2);margin-bottom:7px">No projects yet</div><div style="font-size:13px;color:var(--text3);margin-bottom:18px">Deploy your first site from GitHub or upload an HTML file.</div><div style="display:flex;gap:9px;justify-content:center;flex-wrap:wrap"><button class="btn btn-soft btn-sm" id="empty-github">GitHub Deploy</button><button class="btn btn-primary btn-sm" id="empty-upload">Upload File</button></div></div>`;
    document.getElementById('empty-github')?.addEventListener('click',goDashboard);
    document.getElementById('empty-upload')?.addEventListener('click',goUpload);
    return;
  }
  const grid=document.createElement('div');grid.className='proj-grid';
  items.forEach(p=>{
    const fw=FW_DATA.find(f=>f.id===p.fw)||FW_DATA[5];
    const isUpload=p.type==='upload';
    const fwBadge=isUpload?`<span class="fw-badge fw-upload">📤 Uploaded</span>`:`<span class="fw-badge ${fw.badge}">${fw.icon} ${fw.label}</span>`;
    const date=p.created?new Date(p.created).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—';
    const card=document.createElement('div');card.className='proj-card';card.dataset.slug=p.slug;
    card.innerHTML=`<div style="display:flex;gap:11px;align-items:flex-start;margin-bottom:12px"><div class="proj-av"><svg viewBox="0 0 24 24"><use href="${isUpload?'#ico-upload':'#ico-globe'}"/></svg></div><div style="flex:1;min-width:0"><div class="proj-name">${p.slug}</div><div class="proj-date">${date}</div></div>${fwBadge}</div>${!isUpload?`<div class="proj-repo" style="margin-bottom:9px"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:4px;flex-shrink:0"><use href="#ico-folder"/></svg>${p.repo||'—'} @ ${p.branch||'—'}</div>`:''}<div style="display:flex;align-items:center;gap:6px;margin-bottom:12px"><span class="live-pill"><span class="status-dot live"></span>live</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--mono);font-size:11px;color:var(--accent-b)">usahost.io/${p.slug}</span></div><div style="display:flex;gap:7px"><button class="btn btn-soft btn-sm visit-btn" data-slug="${p.slug}" style="flex:1"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><use href="#ico-eye"/></svg> Visit</button><button class="btn btn-ghost btn-sm" data-manage="${p.slug}"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><use href="#ico-gear"/></svg> Manage</button></div>`;
    grid.appendChild(card);
  });
  $c.appendChild(grid);
  $c.querySelectorAll('.visit-btn').forEach(btn=>{btn.addEventListener('click',()=>{const p=getProjects().find(x=>x.slug===btn.dataset.slug);if(!p)return;if(p.type==='upload'){try{const win=window.open();win.document.write(atob(p.preview.split(',')[1]));win.document.close()}catch(e){notify('Preview error','Could not open upload preview.','error')}}else window.open(p.preview,'_blank')})});
  $c.querySelectorAll('[data-manage]').forEach(btn=>{btn.addEventListener('click',e=>{e.stopPropagation();openProjModal(btn.dataset.manage)})});
}
document.querySelectorAll('.filter-btn').forEach(btn=>{btn.addEventListener('click',function(){projFilter=this.dataset.filter;document.querySelectorAll('.filter-btn').forEach(b=>{b.classList.toggle('active',b===this);b.classList.toggle('btn-soft',b===this);b.classList.toggle('btn-ghost',b!==this)});renderProjects()})});
document.getElementById('refresh-proj-btn').addEventListener('click',()=>{renderProjects();notify('Refreshed','','info',1800)});
document.getElementById('new-proj-btn').addEventListener('click',goDashboard);

// ══ PROJECT MODAL ══
function openProjModal(slug){
  activeSlug=slug;const p=getProjects().find(x=>x.slug===slug);if(!p)return;
  const isUpload=p.type==='upload';const fw=FW_DATA.find(f=>f.id===p.fw)||FW_DATA[5];
  const fwBadge=isUpload?`<span class="fw-badge fw-upload">📤 Uploaded</span>`:`<span class="fw-badge ${fw.badge}">${fw.icon} ${fw.label}</span>`;
  const previewUrl=isUpload?'':(p.preview||buildPreview(p.repo,p.branch));
  document.getElementById('modal-ico').innerHTML=`<svg viewBox="0 0 24 24"><use href="${isUpload?'#ico-upload':'#ico-globe'}"/></svg>`;
  document.getElementById('modal-title').textContent=p.slug;
  document.getElementById('modal-sub').textContent=new Date(p.created).toLocaleString();
  document.getElementById('modal-status').innerHTML='<span class="chip ok"><span class="dot"></span>Live</span>';
  document.getElementById('modal-short').href=isUpload?'#':previewUrl;document.getElementById('modal-short').textContent=`usahost.io/${p.slug}`;
  document.getElementById('modal-preview').href=isUpload?'#':previewUrl;document.getElementById('modal-preview').textContent=isUpload?'Uploaded HTML (local)':previewUrl;
  document.getElementById('modal-repo').textContent=p.repo||'—';document.getElementById('modal-repo-row').style.display=isUpload?'none':'';
  document.getElementById('modal-branch').textContent=isUpload?'Manual Upload':p.branch||'—';
  document.getElementById('modal-fw').innerHTML=fwBadge;document.getElementById('modal-date').textContent=new Date(p.created).toLocaleString();
  document.getElementById('proj-modal').classList.add('open');
}
document.getElementById('modal-close-btn').addEventListener('click',()=>document.getElementById('proj-modal').classList.remove('open'));
document.getElementById('proj-modal').addEventListener('click',e=>{if(e.target===e.currentTarget)document.getElementById('proj-modal').classList.remove('open')});
document.querySelector('.modal-box').addEventListener('click',e=>e.stopPropagation());
document.getElementById('modal-visit').addEventListener('click',()=>{const p=getProjects().find(x=>x.slug===activeSlug);if(!p)return;if(p.type==='upload'){try{const win=window.open();win.document.write(atob(p.preview.split(',')[1]));win.document.close()}catch(e){notify('Error','Could not open preview.','error')}}else window.open(p.preview,'_blank')});
document.getElementById('modal-copy-link').addEventListener('click',()=>{const p=getProjects().find(x=>x.slug===activeSlug);if(!p)return;if(p.type==='upload'){notify('Cannot copy','Upload previews are stored locally.','info');return}navigator.clipboard.writeText(p.preview).then(()=>notify('Copied!','Preview URL copied.','success',2000))});
document.getElementById('modal-redeploy').addEventListener('click',async function(){
  this.disabled=true;this.innerHTML='<span class="spinner"></span>';
  await new Promise(r=>setTimeout(r,1400));
  const all=getProjects();const idx=all.findIndex(x=>x.slug===activeSlug);if(idx<0)return;
  all[idx].created=new Date().toISOString();
  if(all[idx].type!=='upload')all[idx].preview=buildPreview(all[idx].repo,all[idx].branch);
  saveProjects(all);this.disabled=false;
  this.innerHTML='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><use href="#ico-refresh"/></svg> Redeploy';
  document.getElementById('modal-sub').textContent=new Date(all[idx].created).toLocaleString();
  logActivity('deploy','Redeployed',`/${activeSlug}`,activeSlug);notify('Redeployed!',`${activeSlug} refreshed.`,'success');renderProjects();
});
document.getElementById('modal-delete').addEventListener('click',()=>{
  if(!confirm(`Delete "${activeSlug}"? This cannot be undone.`))return;
  saveProjects(getProjects().filter(p=>p.slug!==activeSlug));
  document.getElementById('proj-modal').classList.remove('open');
  logActivity('delete','Deleted project',`/${activeSlug}`,activeSlug);
  renderProjects();updateProjBadge();updateStorageInfo();notify('Deleted',`"${activeSlug}" removed.`,'info');
});

// ══ ANALYTICS ══
function goAnalytics(){showPage('analytics');setNav('nav-analytics');closeMobileSidebar();renderAnalytics()}
function renderAnalytics(){
  const projs=getUserProjects(),acts=getActivity();
  const gh=projs.filter(p=>p.type==='github'||!p.type),up=projs.filter(p=>p.type==='upload');
  const fwCounts={};projs.forEach(p=>{fwCounts[p.fw||'vanilla']=(fwCounts[p.fw||'vanilla']||0)+1});
  document.getElementById('analytics-stats').innerHTML=`<div class="stat-card"><div class="stat-card-label">Total Projects</div><div class="stat-card-val">${projs.length}</div><div class="stat-card-sub">${gh.length} GitHub · ${up.length} Upload</div></div><div class="stat-card"><div class="stat-card-label">GitHub Deploys</div><div class="stat-card-val">${gh.length}</div><div class="stat-card-sub">From public repos</div></div><div class="stat-card"><div class="stat-card-label">Manual Uploads</div><div class="stat-card-val">${up.length}</div><div class="stat-card-sub">Local HTML files</div></div><div class="stat-card"><div class="stat-card-label">Activity Events</div><div class="stat-card-val">${acts.length}</div><div class="stat-card-sub">All time</div></div>`;
  const fwHtml=Object.entries(fwCounts).map(([id,cnt])=>{const fw=FW_DATA.find(f=>f.id===id)||FW_DATA[5];const pct=projs.length?Math.round(cnt/projs.length*100):0;return`<div style="margin-bottom:11px"><div style="display:flex;justify-content:space-between;margin-bottom:3px;font-size:12px"><span style="color:var(--text2)">${fw.icon} ${fw.label}</span><span style="color:var(--text3);font-family:var(--mono)">${cnt} (${pct}%)</span></div><div style="height:5px;background:var(--surf3);border-radius:99px;overflow:hidden"><div style="height:100%;width:${pct}%;background:var(--grad);border-radius:99px;transition:width .5s var(--ease)"></div></div></div>`}).join('')||'<div style="font-size:13px;color:var(--text3);text-align:center;padding:16px">No data yet</div>';
  document.getElementById('fw-chart').innerHTML=fwHtml;
  const tot=projs.length||1;const gPct=Math.round(gh.length/tot*100);
  document.getElementById('type-chart').innerHTML=projs.length?`<div style="height:10px;background:var(--surf3);border-radius:99px;overflow:hidden;margin-bottom:14px"><div style="height:100%;width:${gPct}%;background:var(--accent);border-radius:99px"></div></div><div style="display:flex;gap:14px;flex-wrap:wrap"><div style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text2)"><div style="width:9px;height:9px;border-radius:2px;background:var(--accent)"></div>GitHub (${gPct}%)</div><div style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text2)"><div style="width:9px;height:9px;border-radius:2px;background:var(--surf3)"></div>Upload (${100-gPct}%)</div></div>`:'<div style="color:var(--text3);font-size:13px;text-align:center;padding:16px">No projects yet</div>';
  const $log=document.getElementById('activity-log');
  if(!acts.length){$log.innerHTML='<div style="font-size:13px;color:var(--text3);text-align:center;padding:22px">No activity yet</div>';return}
  $log.innerHTML=acts.slice(0,15).map(a=>{const dt=new Date(a.ts),timeStr=dt.toLocaleDateString('en-US',{month:'short',day:'numeric'})+' '+dt.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'});const iconMap={deploy:'ico-rocket',delete:'ico-trash',update:'ico-gear',upload:'ico-upload'};return`<div class="activity-row"><div class="activity-icon ${a.type||'deploy'}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><use href="#${iconMap[a.type]||'ico-rocket'}"/></svg></div><div><div class="activity-title">${a.title}</div><div class="activity-desc">${a.desc}</div></div><div class="activity-time">${timeStr}</div></div>`}).join('');
}

// ══ SETTINGS ══
function goSettings(){showPage('settings');setNav('nav-settings');closeMobileSidebar();updateStorageInfo();if(user)document.getElementById('settings-user').textContent='@'+user.username}
document.getElementById('opt-fw-detect').checked=cfg.fwDetect;
document.getElementById('opt-all-branches').checked=cfg.allBranches;
document.getElementById('opt-confetti').checked=cfg.confetti;
document.getElementById('opt-notifs').checked=cfg.notifs;
document.getElementById('opt-notif-dur').value=cfg.notifDur;
document.getElementById('opt-reduce-motion').checked=cfg.reduceMotion;
['fw-detect','all-branches','confetti','notifs','reduce-motion'].forEach(k=>{document.getElementById(`opt-${k}`).addEventListener('change',function(){const key=k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());cfg[key]=this.checked;saveCfg();if(k==='reduce-motion'){if(this.checked)document.documentElement.style.setProperty('--t','0s');else document.documentElement.style.removeProperty('--t')}})});
document.getElementById('opt-notif-dur').addEventListener('change',function(){cfg.notifDur=parseInt(this.value);saveCfg()});
document.getElementById('test-notif').addEventListener('click',()=>notify('Test notification 🔔','Everything is working!','info'));
document.getElementById('clear-data-btn').addEventListener('click',()=>{if(!confirm('Delete ALL projects and settings? This cannot be undone.'))return;localStorage.removeItem(STORE);localStorage.removeItem(ACT_KEY);sessionStorage.removeItem('usahost_repo_cache');updateProjBadge();updateStorageInfo();notify('Data cleared','All projects removed.','warning')});
document.getElementById('export-data-btn').addEventListener('click',()=>{const data={projects:getUserProjects(),exportedAt:new Date().toISOString(),version:'4.0'};const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`usahost-export-${new Date().toISOString().slice(0,10)}.json`;a.click();notify('Exported','Data saved as JSON.','success')});

// ══ THEME CONTROLS ══
document.getElementById('theme-strip').addEventListener('click',e=>{const td=e.target.closest('.td');if(td){applyTheme(td.dataset.theme);notify('Theme changed','→ '+td.dataset.theme,'info',1600)}});
document.getElementById('settings-theme-grid').addEventListener('click',e=>{const tile=e.target.closest('.theme-tile');if(tile){applyTheme(tile.dataset.theme);notify('Theme changed','→ '+tile.dataset.theme,'info',1600)}});
document.getElementById('tb-theme').addEventListener('click',()=>{const themes=['midnight','cosmic','ember','arctic','forest','dawn','rose'];applyTheme(themes[(themes.indexOf(cfg.theme)+1)%themes.length])});

// ══ NAV WIRING ══
document.getElementById('nav-home').addEventListener('click',e=>{e.preventDefault();showPage('home');setNav('nav-home');closeMobileSidebar()});
document.getElementById('nav-docs').addEventListener('click',e=>{e.preventDefault();showPage('docs');setNav('nav-docs');closeMobileSidebar()});
document.getElementById('nav-github').addEventListener('click',e=>{e.preventDefault();goDashboard()});
document.getElementById('nav-upload').addEventListener('click',e=>{e.preventDefault();goUpload()});
document.getElementById('nav-projects').addEventListener('click',e=>{e.preventDefault();goProjects()});
document.getElementById('nav-analytics').addEventListener('click',e=>{e.preventDefault();goAnalytics()});
document.getElementById('nav-settings').addEventListener('click',e=>{e.preventDefault();goSettings()});

// ══ HOME NAV ══
document.getElementById('hn-features').addEventListener('click',e=>{e.preventDefault();document.getElementById('features-section')?.scrollIntoView({behavior:'smooth'})});
document.getElementById('hn-how').addEventListener('click',e=>{e.preventDefault();document.getElementById('how-section')?.scrollIntoView({behavior:'smooth'})});
document.getElementById('hn-docs').addEventListener('click',e=>{e.preventDefault();showPage('docs');setNav('nav-docs')});
document.getElementById('fl-features').addEventListener('click',e=>{e.preventDefault();document.getElementById('features-section')?.scrollIntoView({behavior:'smooth'})});
document.getElementById('fl-docs').addEventListener('click',e=>{e.preventDefault();showPage('docs');setNav('nav-docs')});
document.getElementById('fl-privacy').addEventListener('click',e=>{e.preventDefault();notify('Privacy','GitHub OAuth only. No credentials ever stored. Tokens live in httpOnly cookies.','info')});
document.getElementById('hero-github-btn').addEventListener('click',()=>{if(user)goDashboard();else redirectToGitHubLogin()});
document.getElementById('hero-upload-btn').addEventListener('click',()=>{if(user)goUpload();else redirectToGitHubLogin()});

// ══ KEYBOARD ══
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.getElementById('proj-modal').classList.remove('open');if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();document.getElementById('search-repo')?.focus()}});

// ══════════════════════════════════════════════════════════════════════════════
//  INIT — Check for existing session on every page load.
//  Also handles the post-OAuth redirect (?auth=success or ?auth_error=...).
// ══════════════════════════════════════════════════════════════════════════════
if(cfg.reduceMotion)document.documentElement.style.setProperty('--t','0s');

async function init(){
  // Check for OAuth callback query params
  const params=new URLSearchParams(window.location.search);
  const authResult=params.get('auth');
  const authError=params.get('auth_error');

  // Clean up URL without reloading (removes ?auth=success from address bar)
  if(authResult||authError){
    const cleanUrl=window.location.pathname;
    history.replaceState({},'',cleanUrl);
  }

  if(authError){
    const messages={
      'no_code':'GitHub did not return an auth code.',
      'token_exchange_failed':'Could not exchange auth code — try again.',
      'user_fetch_failed':'Could not load your GitHub profile.',
      'server_error':'A server error occurred during login.'
    };
    notify('Login failed',messages[authError]||authError,'error',6000);
    showPage('home');setNav('nav-home');
    document.getElementById('sb-login-btn').classList.remove('hidden');
    document.getElementById('tb-login').classList.remove('hidden');
    return;
  }

  // Try to restore session from the httpOnly cookie via /auth/me
  const me=await fetchCurrentUser();

  if(me){
    user=me;
    showLoggedInUI();

    if(authResult==='success'){
      notify('Welcome!',`Signed in as @${user.username} 🎉`,'success');
    }

    goDashboard();
  } else {
    // No valid session
    showPage('home');setNav('nav-home');
    document.getElementById('sb-login-btn').classList.remove('hidden');
    document.getElementById('tb-login').classList.remove('hidden');
  }

  updateStorageInfo();
}

init();