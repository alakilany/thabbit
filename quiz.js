/* ثبّت — اختبارات المتشابهات. كل البيانات محلية، لا يغادر شيء الجهاز. */
(function(){
"use strict";
var D={meta:QD1.meta,surahNames:QD1.surahNames,sections:QD1.sections,ayahs:QD1.ayahs,groups:QD2.groups,questions:QD3.questions.concat(QD4.questions)};
var $=function(id){return document.getElementById(id);};
var AR=function(n){return String(n).replace(/[0-9]/g,function(c){return "٠١٢٣٤٥٦٧٨٩"[+c];});};
/* خطوط النظام لا تعرض علامات التنوين المفتوحة (ࣰ ࣱ ࣲ) بشكل صحيح — نعرضها كتنوين عادي مع بقاء النص المخزن كما هو */
var FIXG=function(s){return String(s).replace(/[ࣰࣱࣲ]/g,function(c){return c=="ࣰ"?"ً":c=="ࣱ"?"ٌ":"ٍ";});};
var TYPE_NAMES={complete:"أكمل",formula:"اختيار من متعدد",which_surah:"اسم السورة",two_surahs:"السورتان",count:"عد المواضع",truefalse:"صح أم خطأ"};

/* progress store */
var LS="thabbit-quiz-v2";
var store;
try{store=JSON.parse(localStorage.getItem(LS)||"{}");}catch(e){store={};}
function save(){try{localStorage.setItem(LS,JSON.stringify(store));}catch(e){}}
function secProg(sid){return store[sid]||{seen:{}};}
function mark(sid,qid,ok){var p=secProg(sid);p.seen[qid]=ok?1:0;store[sid]=p;save();}
function secStats(sec){
    var p=secProg(sec.id),seen=Object.keys(p.seen),ok=0;
    seen.forEach(function(k){if(p.seen[k])ok++;});
    return {total:sec.q.length,done:seen.length,ok:ok};
}

/* views */
var VIEWS=["homeView","secView","quizView","doneView"];
function show(v){VIEWS.forEach(function(x){$(x).classList.toggle("hidden",x!==v);});window.scrollTo(0,0);}

/* home */
var curTab="surah";
function renderHome(){
    document.querySelectorAll("#tabs button").forEach(function(b){
        b.classList.toggle("sel",b.dataset.tab===curTab);
    });
    var list=$("secList");list.innerHTML="";
    D.sections.filter(function(s){return s.kind===curTab;}).forEach(function(sec){
        var st=secStats(sec);
        var b=document.createElement("button");
        b.className="sec-card";
        var pct=st.total?Math.round(st.done/st.total*100):0;
        b.innerHTML='<span class="t"></span><br><span class="s"></span>'+
            '<span class="prog"><i style="width:'+pct+'%"></i></span>'+
            '<span class="pn"></span>';
        b.querySelector(".t").textContent=sec.title;
        b.querySelector(".s").textContent=sec.subtitle;
        b.querySelector(".pn").textContent=st.done?("تقدمك: "+AR(st.done)+" من "+AR(st.total)+" · صحيح: "+AR(st.ok)):"لم تبدأ بعد";
        b.onclick=function(){openSection(sec);};
        list.appendChild(b);
    });
}
document.querySelectorAll("#tabs button").forEach(function(b){
    b.onclick=function(){curTab=b.dataset.tab;renderHome();};
});

/* section */
var curSec=null,curLen=10;
function openSection(sec){
    curSec=sec;
    $("secTitle").textContent=sec.title;
    $("secSub").textContent=sec.subtitle;
    var st=secStats(sec);
    $("secProg").innerHTML=st.done?
        ('<p class="note">أجبت على '+AR(st.done)+" من "+AR(st.total)+" سؤالًا — صحيح: "+AR(st.ok)+" ("+(st.done?Math.round(st.ok/st.done*100):0)+"٪)</p>"):"";
    var lp=$("lenPick");lp.innerHTML="";
    [[5,"٥"],[10,"١٠"],[20,"٢٠"],[0,"الكل"]].forEach(function(pair){
        var b=document.createElement("button");
        b.className="btn"+((pair[0]===curLen||(pair[0]===0&&curLen===0))?" sel":"");
        b.textContent=pair[1];
        b.onclick=function(){curLen=pair[0];openSection(sec);};
        lp.appendChild(b);
    });
    $("groupList").innerHTML="";
    show("secView");
}
$("backHome").onclick=function(){renderHome();show("homeView");};
$("reviewBtn").onclick=function(){
    var box=$("groupList");
    if(box.innerHTML){box.innerHTML="";$("reviewBtn").textContent="عرض المراجعة";return;}
    var gids={};
    curSec.q.forEach(function(qid){gids[D.questions[qid].g]=1;});
    Object.keys(gids).map(Number).sort(function(a,b){return a-b;}).forEach(function(gid){
        box.appendChild(groupCard(gid));
    });
    $("reviewBtn").textContent="إخفاء المراجعة";
};

/* review card for a group: ayahs side by side with differences marked */
function groupCard(gid){
    var g=D.groups[gid];
    var card=document.createElement("div");
    card.className="review";
    g.m.forEach(function(key){
        var ref=document.createElement("div");ref.className="ref";
        var parts=key.split(":");
        ref.textContent="سورة "+D.surahNames[parts[0]]+" · آية "+AR(parts[1]);
        card.appendChild(ref);
        var ay=document.createElement("div");ay.className="ayah";
        var words=D.ayahs[key].split(" ");
        var marks={};(g.marks[key]||[]).forEach(function(i){marks[i]=1;});
        words.forEach(function(w,i){
            var sp=document.createElement("span");
            sp.className="w"+(marks[i]?" d":"");
            sp.textContent=FIXG(w);
            ay.appendChild(sp);
            ay.appendChild(document.createTextNode(" "));
        });
        card.appendChild(ay);
    });
    if(g.note){
        var d=document.createElement("div");d.className="dabit";
        var b=document.createElement("b");b.textContent="الضابط: ";
        d.appendChild(b);d.appendChild(document.createTextNode(FIXG(g.note)));
        card.appendChild(d);
    }
    return card;
}

/* session */
var sess=null;
function pickQuestions(sec,n){
    var p=secProg(sec.id);
    var unseen=sec.q.filter(function(id){return !(id in p.seen);});
    var wrong=sec.q.filter(function(id){return p.seen[id]===0;});
    var okd=sec.q.filter(function(id){return p.seen[id]===1;});
    function sh(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
    var pool=sh(unseen).concat(sh(wrong)).concat(sh(okd));
    return (n>0?pool.slice(0,n):pool);
}
$("startBtn").onclick=function(){
    var ids=pickQuestions(curSec,curLen);
    if(!ids.length)return;
    sess={sec:curSec,ids:ids,i:0,score:0,wrong:[]};
    show("quizView");renderQ();
};
function renderQ(){
    var q=D.questions[sess.ids[sess.i]];
    $("qNum").textContent="سؤال "+AR(sess.i+1)+" من "+AR(sess.ids.length);
    $("qBarFill").style.width=Math.round(sess.i/sess.ids.length*100)+"%";
    $("qScore").textContent="صحيح: "+AR(sess.score);
    $("qType").textContent=TYPE_NAMES[q.t]||"سؤال";
    $("qPrompt").textContent=FIXG(q.p);
    $("qFb").className="fb hidden";
    $("qAfter").className="row hidden";
    $("qReviewBox").innerHTML="";
    var box=$("qOpts");box.innerHTML="";
    q.o.forEach(function(opt,oi){
        var b=document.createElement("button");
        b.className="opt";b.textContent=FIXG(opt);
        b.onclick=function(){answer(q,oi,b);};
        box.appendChild(b);
    });
}
function answer(q,oi,btn){
    if(btn.disabled)return;
    var ok=oi===q.a;
    if(ok)sess.score++;else sess.wrong.push(sess.ids[sess.i]);
    mark(sess.sec.id,sess.ids[sess.i],ok);
    var btns=$("qOpts").querySelectorAll(".opt");
    btns.forEach(function(b,j){
        b.disabled=true;
        if(j===q.a)b.classList.add("correct");
        else if(j===oi)b.classList.add("wrong");
        else b.classList.add("dim");
    });
    var fb=$("qFb");
    fb.className="fb "+(ok?"ok":"bad");
    fb.textContent=ok?"أحسنت، إجابة صحيحة ✓":"إجابة غير صحيحة. الصحيح: "+FIXG(q.o[q.a]);
    $("qAfter").className="row";
    $("qScore").textContent="صحيح: "+AR(sess.score);
}
$("qReview").onclick=function(){
    var box=$("qReviewBox");
    if(box.innerHTML){box.innerHTML="";$("qReview").textContent="عرض المواضع والضابط";return;}
    box.innerHTML="";
    box.appendChild(groupCard(D.questions[sess.ids[sess.i]].g));
    $("qReview").textContent="إخفاء المواضع";
};
$("qNext").onclick=function(){
    sess.i++;
    if(sess.i>=sess.ids.length){finish();}else renderQ();
};
function finish(){
    var n=sess.ids.length;
    $("doneScore").textContent=AR(sess.score)+" من "+AR(n);
    var pct=n?sess.score/n:0;
    $("doneNote").textContent=pct>=0.9?"ممتاز، ثبات قوي.":pct>=0.7?"جيد جدًا، راجع المواضع التي أخطأت فيها.":"راجع المتشابهات من صفحة القسم ثم أعد المحاولة.";
    $("retryWrong").disabled=!sess.wrong.length;
    if(window.ThabbitStats)window.ThabbitStats.recordScore(sess.score,n,sess.sec.title);
    show("doneView");
}
$("retryWrong").onclick=function(){
    sess={sec:sess.sec,ids:sess.wrong.slice(),i:0,score:0,wrong:[]};
    show("quizView");renderQ();
};
$("doneHome").onclick=function(){renderHome();show("homeView");};

/* about + footer with real counts */
$("aboutNote").innerHTML="<b>ما هي المتشابهات؟</b>آيات أو عبارات تتشابه في ألفاظها وتختلف في مواضعها — وهي أشهر ما يُخطئ فيه الحفاظ. هنا تتدرّب عليها بأسئلة متنوعة: أكمل، اختيار من متعدد، اسم السورة، وأسئلة مسابقات.";
$("foot").innerHTML=
    "نص المصحف: مصحف حفص النصي (إصدار مجمع الملك فهد لطباعة المصحف الشريف) عبر الموسوعة القرآنية quranpedia.net."+
    "<br>المتشابهات والضوابط: خدمة «المتشابهات» في الموسوعة القرآنية."+
    "<br>التغطية: "+AR(D.meta.groups)+" مجموعة متشابهة مسجلة في المصدر، تولّد منها "+AR(D.meta.questions)+" سؤالًا في "+AR(D.meta.sections)+" قسمًا. لا تغطي كل متشابهات القرآن."+
    "<br>الاختبارات وتقدمك وأفضل نتائجك محفوظة على جهازك فقط ولا تُرسل لأي جهة. الشيء الوحيد المشترك هو عدد الزيارات: يُحسب عبر خدمة عدّ خارجية (countapi) بزيارة واحدة لكل جهاز يوميًا — لا يُرسل معها اسم أو نتيجة أو أي شيء من محتوى جهازك.";

renderHome();
})();
