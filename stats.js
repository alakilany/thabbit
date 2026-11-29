/* ثبّت — عداد الزيارات المشترك وأفضل النتائج المحلية */
(function(){
"use strict";
var AR=function(n){return String(n).replace(/[0-9]/g,function(c){return "٠١٢٣٤٥٦٧٨٩"[+c];});};

/* عداد الزيارات: عداد رقمي مشترك بين كل زوار الموقع عبر خدمة countapi المجانية.
   لا يُرسل أي بيانات شخصية — مجرد زيادة رقم. تُحسب زيارة واحدة لكل جهاز في اليوم. */
var CKEY="thabbit-alakilany-visits-v1";
var API="https://countapi.mileshilliard.com/api/v1/";
(function(){
    var el=document.getElementById("visitsNum");
    if(!el)return;
    var today=new Date().toISOString().slice(0,10);
    var last=null;
    try{last=localStorage.getItem("thabbit-last-visit-day");}catch(e){}
    var counted=(last===today);
    var url=API+(counted?"get/":"hit/")+CKEY;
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

/* أفضل النتائج: قائمة محلية على جهاز المستخدم فقط (لا تُشارك مع أحد). */
var LBLS="thabbit-top-scores-v1";
function readLB(){try{return JSON.parse(localStorage.getItem(LBLS)||"[]");}catch(e){return [];}}
function writeLB(a){try{localStorage.setItem(LBLS,JSON.stringify(a));}catch(e){}}
window.ThabbitStats={
    recordScore:function(score,total,secTitle){
        if(!total)return;
        var a=readLB();
        a.push({s:score,t:total,sec:secTitle||"",d:Date.now()});
        a.sort(function(x,y){return (y.s/y.t)-(x.s/x.t)||y.s-x.s||y.d-x.d;});
        writeLB(a.slice(0,10));
    }
};

function fmtDate(d){
    try{return new Date(d).toLocaleDateString("ar-EG",{day:"numeric",month:"long"});}
    catch(e){return "";}
}
function renderLB(){
    var box=document.getElementById("lbList");
    if(!box)return;
    var a=readLB();
    box.innerHTML="";
    if(!a.length){
        var p=document.createElement("p");
        p.className="lb-empty";
        p.textContent="لا توجد نتائج محفوظة بعد — أكمل أي اختبار وستظهر نتيجتك هنا.";
        box.appendChild(p);
        return;
    }
    a.forEach(function(r,i){
        var row=document.createElement("div");
        row.className="lb-row";
        var sc=document.createElement("span");
        sc.className="sc";
        sc.textContent=AR(i+1)+". "+AR(r.s)+" من "+AR(r.t);
        var mt=document.createElement("span");
        mt.className="mt";
        mt.textContent=(r.sec?r.sec+" · ":"")+fmtDate(r.d);
        row.appendChild(sc);
        row.appendChild(mt);
        box.appendChild(row);
    });
}
var lbBtn=document.getElementById("lbBtn");
var lbOverlay=document.getElementById("lbOverlay");
var lbClose=document.getElementById("lbClose");
if(lbBtn&&lbOverlay){
    lbBtn.onclick=function(){renderLB();lbOverlay.classList.remove("hidden");};
    lbClose.onclick=function(){lbOverlay.classList.add("hidden");};
    lbOverlay.onclick=function(e){if(e.target===lbOverlay)lbOverlay.classList.add("hidden");};
}
})();
