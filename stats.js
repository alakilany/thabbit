/* ثبّت — عداد الزيارات المشترك ولوحة المتصدرين المشتركة */
(function(){
"use strict";
var AR=function(n){return String(n).replace(/[0-9]/g,function(c){return "٠١٢٣٤٥٦٧٨٩"[+c];});};

/* ===== عداد الزيارات: رقم مشترك بين كل الزوار عبر خدمة countapi المجانية.
   لا يُرسل معه اسم أو نتيجة أو محتوى. زيارة واحدة لكل جهاز في اليوم. ===== */
var CKEY="thabbit-alakilany-visits-v1";
var CAPI="https://countapi.mileshilliard.com/api/v1/";
(function(){
    var el=document.getElementById("visitsNum");
    if(!el)return;
    var today=new Date().toISOString().slice(0,10);
    var last=null;
    try{last=localStorage.getItem("thabbit-last-visit-day");}catch(e){}
    var counted=(last===today);
    var url=CAPI+(counted?"get/":"hit/")+CKEY;
    fetch(url,{referrerPolicy:"no-referrer"}).then(function(r){return r.json();}).then(function(d){
        if(d&&d.value!=null){
            el.textContent="الزيارات: "+AR(d.value);
            if(!counted){try{localStorage.setItem("thabbit-last-visit-day",today);}catch(e){}}
        }else{
            el.textContent="الزيارات: غير متاح";
        }
    }).catch(function(){
        el.textContent="الزيارات: غير متاح";
    });
})();

/* ===== لوحة المتصدرين: مشتركة بين كل الزوار عبر قاعدة بيانات Supabase المجانية.
   المخزَّن فقط: الاسم المستعار الذي يكتبه الزائر + نتيجته. القراءة والإضافة متاحان
   للجميع بمفتاح عام مخصص للمتصفحات؛ التعديل والحذف مغلقان تمامًا من المتصفح. ===== */
var SUPA_URL="https://pkaabkrcvygnjjsmivso.supabase.co";
var SUPA_KEY="sb_publishable_8MobYk0rRav6ynSS2ITs4g_C3L27URT";
var LBLS="thabbit-top-scores-v1";
var NICKLS="thabbit-nick";

function readLocal(){try{return JSON.parse(localStorage.getItem(LBLS)||"[]");}catch(e){return [];}}
function writeLocal(a){try{localStorage.setItem(LBLS,JSON.stringify(a));}catch(e){}}
function rankSort(a){
    return a.sort(function(x,y){
        var rx=x.s/x.t, ry=y.s/y.t;
        return ry-rx || y.s-x.s || (x.d||0)-(y.d||0);
    });
}
function fmtDate(d){
    try{return new Date(d).toLocaleDateString("ar-EG",{day:"numeric",month:"long"});}
    catch(e){return "";}
}

/* عرض اللوحة */
function renderRows(box,rows,shared){
    box.innerHTML="";
    if(!rows.length){
        var p=document.createElement("p");
        p.className="lb-empty";
        p.textContent=shared?"لا توجد نتائج مسجلة بعد — كن أول المتصدرين.":"تعذر تحميل اللوحة المشتركة. نتائجك على هذا الجهاز:";
        box.appendChild(p);
        return;
    }
    rows.forEach(function(r,i){
        var row=document.createElement("div");
        row.className="lb-row";
        var sc=document.createElement("span");
        sc.className="sc";
        sc.textContent=AR(i+1)+". "+(r.name?r.name+" — ":"")+AR(r.s)+" من "+AR(r.t);
        var mt=document.createElement("span");
        mt.className="mt";
        mt.textContent=(r.sec?r.sec+" · ":"")+fmtDate(r.d);
        row.appendChild(sc);
        row.appendChild(mt);
        box.appendChild(row);
    });
}
function loadBoard(){
    var box=document.getElementById("lbList");
    if(!box)return;
    box.innerHTML='<p class="lb-empty">جارٍ التحميل…</p>';
    fetch(SUPA_URL+"/rest/v1/scores?select=name,score,total,section,created_at&order=created_at.desc&limit=200",{
        headers:{apikey:SUPA_KEY,Authorization:"Bearer "+SUPA_KEY},
        referrerPolicy:"no-referrer"
    }).then(function(r){
        if(!r.ok)throw new Error("bad");
        return r.json();
    }).then(function(rows){
        var mapped=rows.map(function(r){return {name:r.name,s:r.score,t:r.total,sec:r.section,d:r.created_at};});
        renderRows(box,rankSort(mapped).slice(0,10),true);
    }).catch(function(){
        renderRows(box,rankSort(readLocal()).slice(0,10),false);
    });
}

/* بعد كل اختبار: حفظ محلي + إظهار نموذج التسجيل في اللوحة المشتركة */
var pending=null;
window.ThabbitStats={
    recordScore:function(score,total,secTitle){
        if(!total)return;
        var a=readLocal();
        a.push({s:score,t:total,sec:secTitle||"",d:Date.now()});
        writeLocal(rankSort(a).slice(0,10));
        pending={s:score,t:total,sec:secTitle||""};
        var row=document.getElementById("lbSubmitRow");
        var note=document.getElementById("lbSubmitNote");
        if(row){
            row.classList.remove("hidden");
            if(note){note.classList.add("hidden");note.textContent="";}
            var inp=document.getElementById("lbName");
            if(inp&&!inp.value){try{inp.value=localStorage.getItem(NICKLS)||"";}catch(e){}}
        }
    }
};
function submitScore(){
    if(!pending)return;
    var inp=document.getElementById("lbName");
    var note=document.getElementById("lbSubmitNote");
    var btn=document.getElementById("lbSubmit");
    var name=(inp?inp.value:"").replace(/\s+/g," ").trim().slice(0,24);
    if(!name){
        if(note){note.textContent="اكتب اسمًا مستعارًا أولًا.";note.classList.remove("hidden");}
        return;
    }
    if(btn)btn.disabled=true;
    fetch(SUPA_URL+"/rest/v1/scores",{
        method:"POST",
        headers:{apikey:SUPA_KEY,Authorization:"Bearer "+SUPA_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},
        referrerPolicy:"no-referrer",
        body:JSON.stringify({name:name,score:pending.s,total:pending.t,section:pending.sec})
    }).then(function(r){
        if(!r.ok)throw new Error("bad");
        try{localStorage.setItem(NICKLS,name);}catch(e){}
        if(note){note.textContent="تم تسجيل نتيجتك في لوحة المتصدرين ✓";note.classList.remove("hidden");}
        var row=document.getElementById("lbSubmitRow");
        if(row)row.classList.add("hidden");
        pending=null;
    }).catch(function(){
        if(note){note.textContent="تعذر التسجيل الآن — أعد المحاولة لاحقًا.";note.classList.remove("hidden");}
    }).then(function(){
        if(btn)btn.disabled=false;
    });
}

var lbBtn=document.getElementById("lbBtn");
var lbOverlay=document.getElementById("lbOverlay");
var lbClose=document.getElementById("lbClose");
var lbSubmit=document.getElementById("lbSubmit");
if(lbBtn&&lbOverlay){
    lbBtn.onclick=function(){loadBoard();lbOverlay.classList.remove("hidden");};
    lbClose.onclick=function(){lbOverlay.classList.add("hidden");};
    lbOverlay.onclick=function(e){if(e.target===lbOverlay)lbOverlay.classList.add("hidden");};
}
if(lbSubmit)lbSubmit.onclick=submitScore;
})();
