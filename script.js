const STORAGE_KEY = "sleepfirst_v1";
const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const $ = (id) => document.getElementById(id);
const defaultData = {
  classes: [], subjects: [], sessions: [],
  sleep: { bedtime: "23:00", wake: "07:00" }
};
let data = loadData();

function loadData() {
  try { return { ...structuredClone(defaultData), ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") }; }
  catch { return structuredClone(defaultData); }
}
function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  renderAll();
}
function timeToMinutes(value) {
  const [h,m] = value.split(":").map(Number);
  return h * 60 + m;
}
function minutesToTime(value) {
  const m = ((value % 1440) + 1440) % 1440;
  return `${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
}
function durationLabel(minutes) {
  const h = Math.floor(minutes/60), m = minutes%60;
  return `${h ? h+"h" : ""}${m ? " "+m+"m" : ""}`.trim() || "0m";
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
function showToast(message) {
  const toast = $("toast"); toast.textContent = message; toast.classList.add("show");
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.remove("show"), 2500);
}
function sleepDuration() {
  let bed = timeToMinutes(data.sleep.bedtime), wake = timeToMinutes(data.sleep.wake);
  if (wake <= bed) wake += 1440;
  return wake - bed;
}
function navigate(view) {
  document.querySelectorAll(".view").forEach(el => el.classList.remove("active"));
  document.querySelectorAll(".nav-link").forEach(el => el.classList.toggle("active", el.dataset.view === view));
  $(view + "View").classList.add("active");
  const titles = {dashboard:"Good day ☀️",schedule:"My schedule",subjects:"My subjects",planner:"Revision planner",sleep:"Sleep settings"};
  $("pageTitle").textContent = titles[view];
  $("sidebar").classList.remove("open");
  window.scrollTo({top:0,behavior:"smooth"});
}
document.querySelectorAll("[data-view]").forEach(btn => btn.addEventListener("click", () => navigate(btn.dataset.view)));
document.querySelectorAll("[data-go]").forEach(btn => btn.addEventListener("click", () => navigate(btn.dataset.go)));
$("menuButton").addEventListener("click", () => $("sidebar").classList.toggle("open"));

$("classForm").addEventListener("submit", e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget), start = f.get("start"), end = f.get("end");
  if (timeToMinutes(end) <= timeToMinutes(start)) return showToast("End time must be later than start time.");
  const day = Number(f.get("day"));
  const clash = data.classes.some(c => c.day === day && timeToMinutes(start) < timeToMinutes(c.end) && timeToMinutes(end) > timeToMinutes(c.start));
  if (clash) return showToast("This overlaps another commitment.");
  data.classes.push({id:uid(), title:f.get("title").trim(), day, start, end});
  e.currentTarget.reset(); saveData(); showToast("Commitment added.");
});
$("subjectForm").addEventListener("submit", e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  if (data.subjects.some(s => s.name.toLowerCase() === f.get("name").trim().toLowerCase())) return showToast("This subject already exists.");
  data.subjects.push({id:uid(),name:f.get("name").trim(),exam:f.get("exam"),difficulty:Number(f.get("difficulty")),hours:Number(f.get("hours"))});
  e.currentTarget.reset(); saveData(); showToast("Subject added.");
});
$("sleepForm").addEventListener("submit", e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const duration = (() => { let a=timeToMinutes(f.get("bedtime")), b=timeToMinutes(f.get("wake")); if(b<=a)b+=1440; return b-a; })();
  if (duration < 7*60) return showToast("Choose at least 7 hours for your sleep target.");
  data.sleep = {bedtime:f.get("bedtime"),wake:f.get("wake")};
  saveData(); showToast("Sleep settings saved. Your plan may need regenerating.");
});
$("generateButton").addEventListener("click", generatePlan);

function renderAll() {
  $("classCount").textContent = data.classes.length;
  $("sessionCount").textContent = data.sessions.length;
  $("completedCount").textContent = data.sessions.filter(s=>s.done).length;
  $("sleepTarget").textContent = durationLabel(sleepDuration());
  $("sleepWindow").textContent = `${data.sleep.bedtime} – ${data.sleep.wake}`;
  $("sleepHours").textContent = `${durationLabel(sleepDuration())} protected`;
  $("sleepSummary").textContent = `That's ${durationLabel(sleepDuration())} of protected sleep.`;
  $("commitmentCount").textContent = data.classes.length;
  $("subjectCount").textContent = data.subjects.length;
  $("classList").className = data.classes.length ? "item-list" : "item-list empty-state";
  $("classList").innerHTML = data.classes.length ? [...data.classes].sort((a,b)=>a.day-b.day||a.start.localeCompare(b.start)).map(c=>`
    <div class="item-row"><div><strong>${escapeHTML(c.title)}</strong><small>${DAYS[c.day]} · ${c.start}–${c.end}</small></div><button class="delete-button" data-delete-class="${c.id}" aria-label="Delete commitment">✕</button></div>`).join("") : "No commitments added yet.";
  $("subjectList").className = data.subjects.length ? "item-list" : "item-list empty-state";
  $("subjectList").innerHTML = data.subjects.length ? data.subjects.map(s=>`
    <div class="item-row"><div><strong>${escapeHTML(s.name)}</strong><small>Exam: ${s.exam} · ${["","Easy","Medium","Difficult"][s.difficulty]} · ${s.hours}h requested</small></div><button class="delete-button" data-delete-subject="${s.id}" aria-label="Delete subject">✕</button></div>`).join("") : "No subjects added yet.";
  $("planMeta").textContent = `${data.sessions.length} sessions · ${data.sessions.filter(s=>s.done).length} completed`;
  renderPlan(); renderUpcoming();
}
document.addEventListener("click", e => {
  const c = e.target.closest("[data-delete-class]"); if(c){data.classes=data.classes.filter(x=>x.id!==c.dataset.deleteClass);saveData();showToast("Commitment removed.");}
  const s = e.target.closest("[data-delete-subject]"); if(s){data.subjects=data.subjects.filter(x=>x.id!==s.dataset.deleteSubject);data.sessions=data.sessions.filter(x=>x.subjectId!==s.dataset.deleteSubject);saveData();showToast("Subject removed.");}
  const done = e.target.closest("[data-done]"); if(done){const item=data.sessions.find(x=>x.id===done.dataset.done);if(item){item.done=!item.done;saveData();}}
  const del = e.target.closest("[data-delete-session]"); if(del){data.sessions=data.sessions.filter(x=>x.id!==del.dataset.deleteSession);saveData();showToast("Session deleted.");}
  const edit = e.target.closest("[data-edit-session]"); if(edit) editSession(edit.dataset.editSession);
});
function renderPlan() {
  const target=$("planList");
  if(!data.sessions.length){target.className="plan-grid empty-state";target.textContent="Your timetable will appear here after you generate it.";return;}
  target.className="plan-grid";
  target.innerHTML=[...data.sessions].sort((a,b)=>a.day-b.day||a.start.localeCompare(b.start)).map(s=>`
    <article class="session-card ${s.done?"done":""}">
      <div class="session-top"><strong>${escapeHTML(s.subjectName)}</strong><small>${DAYS[s.day]}</small></div>
      <div>${s.start} – ${s.end} <small>· ${durationLabel(timeToMinutes(s.end)-timeToMinutes(s.start))}</small></div>
      <div class="session-actions"><button class="done-button" data-done="${s.id}">${s.done?"↶ Undo":"✓ Done"}</button><button class="edit-button" data-edit-session="${s.id}">Edit</button><button class="delete-button" data-delete-session="${s.id}">✕</button></div>
    </article>`).join("");
}
function renderUpcoming() {
  const list=[...data.sessions].filter(s=>!s.done).sort((a,b)=>a.day-b.day||a.start.localeCompare(b.start)).slice(0,4);
  $("upcomingList").className=list.length?"item-list":"empty-state";
  $("upcomingList").innerHTML=list.length?list.map(s=>`<div class="item-row"><div><strong>${escapeHTML(s.subjectName)}</strong><small>${DAYS[s.day]} · ${s.start}–${s.end}</small></div><span class="count-badge">${durationLabel(timeToMinutes(s.end)-timeToMinutes(s.start))}</span></div>`).join(""):"No revision sessions yet. Generate your first timetable!";
}
function editSession(id) {
  const s=data.sessions.find(x=>x.id===id); if(!s)return;
  const start=prompt("New start time (HH:MM):",s.start); if(start===null)return;
  const end=prompt("New end time (HH:MM):",s.end); if(end===null)return;
  const dayText=prompt("Day number: 0 Sunday, 1 Monday ... 6 Saturday",String(s.day)); if(dayText===null)return;
  const day=Number(dayText);
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)||timeToMinutes(end)<=timeToMinutes(start)||!Number.isInteger(day)||day<0||day>6)return showToast("Invalid day or time.");
  const conflict=data.classes.some(c=>c.day===day&&start<c.end&&end>c.start);
  const other=data.sessions.some(x=>x.id!==id&&x.day===day&&start<x.end&&end>x.start);
  if(conflict||other)return showToast("That time conflicts with another activity.");
  s.start=start;s.end=end;s.day=day;saveData();showToast("Session updated.");
}

function generatePlan() {
  const warnings=[];
  if(!data.subjects.length){$("plannerWarnings").innerHTML='<div class="warning">Add at least one subject and its exam date before generating your timetable.</div>';return navigate("subjects");}
  const now=new Date(); const today=now.getDay();
  const bed=timeToMinutes(data.sleep.bedtime), wake=timeToMinutes(data.sleep.wake);
  const sleepStart=bed, sleepEnd=(wake<=bed?wake+1440:wake);
  const occupied=Array.from({length:7},()=>[]);
  data.classes.forEach(c=>occupied[c.day].push({start:timeToMinutes(c.start),end:timeToMinutes(c.end)}));
  // Reserve the sleep window, including windows that cross midnight.
  for(let d=0;d<7;d++){
    if(sleepEnd>1440){occupied[d].push({start:sleepStart,end:1440});occupied[(d+1)%7].push({start:0,end:sleepEnd-1440});}
    else occupied[d].push({start:sleepStart,end:sleepEnd});
  }
  const tasks=data.subjects.map(s=>{
    const daysUntil=Math.max(0,Math.ceil((new Date(s.exam+"T12:00:00")-new Date(now.getFullYear(),now.getMonth(),now.getDate(),12))/(86400000)));
    return {...s,remaining:s.hours,priority:(s.difficulty*2)+(daysUntil<=2?8:daysUntil<=5?5:daysUntil<=10?3:1),daysUntil};
  }).sort((a,b)=>b.priority-a.priority);
  const generated=[];
  // Generate from today through the next 6 days, in 30-minute increments.
  for(let offset=0;offset<7;offset++){
    const day=(today+offset)%7;
    const startAt=offset===0?Math.ceil((now.getHours()*60+now.getMinutes()+30)/30)*30:8*60;
    const endAt=22*60;
    let cursor=startAt;
    while(cursor+60<=endAt){
      const block=occupied[day].find(b=>cursor<b.end&&cursor+60>b.start);
      if(block){cursor=Math.max(cursor+30,block.end);continue;}
      const task=tasks.find(t=>t.remaining>=1);
      if(!task)break;
      const sessionEnd=cursor+60;
      generated.push({id:uid(),subjectId:task.id,subjectName:task.name,day,start:minutesToTime(cursor),end:minutesToTime(sessionEnd),done:false});
      task.remaining-=1;
      occupied[day].push({start:cursor,end:sessionEnd});
      cursor=sessionEnd+30; // 30-minute break
    }
  }
  tasks.forEach(t=>{if(t.remaining>0)warnings.push(`${t.name}: ${t.remaining} hour(s) could not be scheduled.`);});
  data.sessions=generated;
  saveData();
  $("plannerWarnings").innerHTML=warnings.length?`<div class="warning"><strong>Not everything fitted into this week's available time.</strong><br>${warnings.map(escapeHTML).join("<br>")} Your sleep and fixed commitments were kept protected. Consider reducing the requested revision hours or adding availability.</div>`:'<div class="planner-note"><span>✓</span><div><strong>Your timetable is ready!</strong><p>All requested revision hours were placed in available slots without overlapping your fixed commitments or protected sleep.</p></div></div>';
  showToast("Your revision timetable is ready.");
}
function init() {
  const now=new Date();
  $("datePill").textContent=now.toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short"});
  $("todayLabel").textContent=now.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}).toUpperCase();
  $("subjectForm").elements.exam.min=new Date().toISOString().slice(0,10);
  $("sleepForm").elements.bedtime.value=data.sleep.bedtime;
  $("sleepForm").elements.wake.value=data.sleep.wake;
  renderAll();
}
init();
