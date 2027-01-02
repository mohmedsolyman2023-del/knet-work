/* Local OCR. Image bytes stay inside this page and its same-origin worker. */
(function () {
  'use strict';
  var ROOT = new URL('./ocr/v7/', document.baseURI).href;
  var lib;
  var labels = {
    'fault no': 'faultNo', 'fault number': 'faultNo', 'ref no': 'faultNo', 'reference': 'faultNo', 'reference no': 'faultNo',
    'fault description': 'faultDesc', 'date reported': 'dateReported', 'terminal id': 'terminalId', 'terminal ids':'terminalId', 'old terminal id':'oldTerminalId','old terminal ids':'oldTerminalId','old terminal':'oldTerminalId','old tid':'oldTerminalId',
    'terminal id s':'terminalId','terminal no':'terminalId','terminal no s':'terminalId','terminal number':'terminalId','terminal numbers':'terminalId','tids':'terminalId', 'tid':'terminalId',
    'merchant name': 'merchantName', 'merchant': 'merchantName', 'merchant location': 'merchantLocation',
    'merchant english name':'merchantName', 'merchant name english':'merchantName', 'merchant name en':'merchantName', 'merchant name eng':'merchantName',
    'english merchant name':'merchantName','merchant name in english':'merchantName','company name':'merchantName', 'trade name':'merchantName',
    'name english':'printedName','name arabic':'merchantNameAr', 'sponsoring bank':'sponsorBank','type of terminal':'terminalType',
    'address english':'merchantLocation','address arabic':'merchantLocationAr','contact no':'contactNumber','secondary contact no':'ignore',
    'existing knet merchant no':'ignore','bank comment':'ignore','device type':'ignore','no of terminal request':'terminalQty', 'no of terminals':'terminalQty','number of terminals':'terminalQty',
    'merchant arabic name':'merchantNameAr','merchant name arabic':'merchantNameAr','merchant name ar':'merchantNameAr','merchant name in arabic':'merchantNameAr',
    'اسم التاجر بالانجليزي':'merchantName','اسم الشركة بالانجليزي':'merchantName','اسم التاجر بالعربي':'merchantNameAr','اسم الشركة بالعربي':'merchantNameAr',
    'contact number': 'contactNumber', 'sponsor bank': 'sponsorBank', 'bank':'sponsorBank', 'bank name':'sponsorBank', 'البنك':'sponsorBank', 'ref':'faultNo', 'ref number':'faultNo', 'operation status': 'opStatus',
    'technician': 'technician', 'merchant id': 'merchantId', 'terminal type': 'terminalType', 'fault type': 'faultType',
    'sponsoring tank': 'sponsorBank', 'sponsor tank': 'sponsorBank', 'sponsoring barik': 'sponsorBank', 'sponsoring': 'sponsorBank',
    'spare parts': 'spareParts', 'contact name': 'contactName', 'request type':'requestType', 'service type':'requestType',
    'رقم البلاغ':'faultNo', 'رقم الفولت':'faultNo', 'فولت نمبر':'faultNo', 'وصف العطل':'faultDesc', 'تاريخ البلاغ':'dateReported', 'رقم الجهاز':'terminalId', 'أرقام الأجهزة':'terminalId',
    'اسم التاجر':'merchantName', 'اسم الشركة':'merchantName', 'موقع التاجر':'merchantLocation', 'رقم الاتصال':'contactNumber',
    'البنك الراعي':'sponsorBank', 'حالة العملية':'opStatus', 'الفني':'technician', 'رقم التاجر':'merchantId', 'نوع الجهاز':'terminalType',
    'نوع العطل':'faultType','قطع الغيار':'spareParts','اسم المتصل':'contactName','نوع الطلب':'requestType',
    'new fault':'faultNo', 'fault ref':'faultNo', 'fault reference':'faultNo',
    'volt no':'faultNo', 'volt number':'faultNo', 'volt ref':'faultNo', 'volt reference':'faultNo', 'volt':'faultNo', 'fault':'faultDesc', 'fault details':'faultDesc',
    'merchant name and location':'merchantNameLoc', 'merchant name & location':'merchantNameLoc', 'name and location':'merchantNameLoc',
    'tel':'contactNumber', 'tel no':'contactNumber', 'telephone':'contactNumber', 'mobile':'contactNumber',
    'date and time':'dateReported',
    'status':'ignore', 'terminal location':'ignore', 'maintenance company':'ignore', 'merchant language':'ignore', 'email address':'ignore',
    'action taken':'ignore', 'completed by':'completedBy', 'language':'language', 'from':'ignore', 'to':'ignore', 'cc':'ignore', 'subject':'ignore', 'sent':'ignore', 'regards':'ignore',
    'created by':'ignore','serial number':'ignore','quantity':'ignore','sic':'ignore','ticket no':'ignore','installation details':'ignore'
  };
  var keys = Object.keys(labels).sort(function(a,b){return b.length-a.length;});
  function clean(s) { return String(s || '').replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim(); }
  function digits(s) {
    return s.replace(/[٠-٩۰-۹]/g,function(c){var n=c.charCodeAt(0);return String(n-(n>=1776?1776:1632));});
  }
  // علامات ترقيم معلقة في أول أو آخر القيمة (زي «, Printer Problem»)
  function trimPunct(s) {
    return String(s == null ? '' : s)
      .replace(/^[\s:：,،;；\-–—|·•*_]+/, '')
      .replace(/[\s:：,،;；\-–—|·•*_]+$/, '')
      .trim();
  }
  // رقم الفولت بييجي في سطر الموضوع: «Subject: New Fault: 26009508K»
  function faultFromSubject(s) {
    var m = String(s || '').match(/(?:new\s*fault|fault\s*(?:no\.?|ref(?:erence)?|number)|volt\s*(?:no\.?|ref(?:erence)?|number)|رقم\s*(?:البلاغ|الفولت)|فولت\s*نمبر)\s*[:：]?\s*([A-Za-z0-9][A-Za-z0-9\- ]{2,23})/i);
    if (!m) return '';
    var v = digits(m[1]).replace(/[^A-Za-z0-9\- ]+$/g, '').trim();
    if (/^\d{8}[1lI]$/.test(v)) v = v.slice(0, -1) + 'I';
    return /^[A-Za-z0-9][A-Za-z0-9\- ]{2,23}$/.test(v) ? v : '';
  }
  function label(s) {
    var original = clean(s);
    var norm = original.toLowerCase().replace(/[.()]/g,' ').replace(/\s+/g,' ').trim();
    for (var i=0;i<keys.length;i++) {
      var k=keys[i];
      if (norm===k || norm===k+':' || norm===k+' :') return {key:labels[k],inline:'',plural:/^(?:terminal (?:ids|id s|no s|numbers)|tids)$/.test(k)};
      var sep=norm.slice(k.length).match(/^\s*[:：]\s*/);
      if (norm.indexOf(k)===0 && sep) return {key:labels[k],inline:clean(original.slice(Math.max(original.indexOf(':'),original.indexOf('：'))+1))};
      // الليبل والقيمة في سطر واحد من غير نقطتين (الـOCR لزق السطرين): «Ref No. 015801»
      if (norm.indexOf(k)===0 && norm.charAt(k.length)===' ') {
        var rest = trimPunct(original.slice(k.length).replace(/^[\s:：.\-]+/,''));
        var kk = labels[k];
        if (rest && !looksLikeLabel(rest)) {
          var inlineOk = ((kk==='faultNo'||kk==='merchantId'||kk==='terminalQty') && /^[A-Za-z0-9][A-Za-z0-9\-\/ ]{0,22}$/.test(rest) && /\d/.test(rest))
            || (kk==='sponsorBank' && /^[A-Za-z][A-Za-z&.\-]{1,12}$/.test(rest));
          if (inlineOk) return {key:kk, inline:rest};
        }
      }
    }
    return null;
  }
  // قيمة شكلها اسم خانة (Label) مش بيانات — زي «Contact Name» — ممنوع تتحسب قيمة
  // أكواد بنوك الكويت اللي بتتكتب على الفورمات — OCR بيغلط حرف (CHK بدل CBK)
  var BANKS = ['CBK','KFH','NBK','AHLI','ABK','GBK','BBYN','WRBA','KIB','BOUBYAN','WARBA'];
  var BANK_ALIAS = { 'CHK':'CBK','C8K':'CBK','CBX':'CBK','CBR':'CBK','KPH':'KFH','KFHH':'KFH','KEH':'KFH','HEH':'KFH','KFM':'KFH','N8K':'NBK','NBX':'NBK','AHLY':'AHLI','ALAHI':'AHLI','BBYAN':'BBYN','BOUBYAN':'BBYN','WARBA':'WRBA' };
  function normBank(v) {
    var raw = String(v == null ? '' : v).toUpperCase().replace(/[^A-Z]/g, '');
    if (!raw) return { code:'', guessed:false };
    if (BANK_ALIAS[raw]) return { code:BANK_ALIAS[raw], guessed:true };
    if (BANKS.indexOf(raw) >= 0) return { code:raw, guessed:false };
    for (var i = 0; i < BANKS.length; i++) {
      var b = BANKS[i];
      if (Math.abs(b.length - raw.length) <= 1 && editDist(raw, b) <= 1) return { code:b, guessed:true };
    }
    return { code:'', guessed:false };
  }
  function looksLikeLabel(v) {
    var n = String(v == null ? '' : v).toLowerCase().replace(/[.():،]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!n) return false;
    if (labels[n]) return true;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (n === k) return true;
      if (n.indexOf(k) === 0 && n.length <= k.length + 3) return true;
    }
    return false;
  }
  function linesFromBlocks(blocks) {
    var out=[];
    (blocks || []).forEach(function(b){(b.paragraphs||[]).forEach(function(p){(p.lines||[]).forEach(function(l){
      var words=(l.words||[]).slice().sort(function(a,b){return a.bbox.x0-b.bbox.x0;});
      var separated=[];
      words.forEach(function(w){
        var last=separated[separated.length-1];
        if(!last || w.bbox.x0-last[last.length-1].bbox.x1 > Math.max(26,(l.bbox.y1-l.bbox.y0)*1.35)) separated.push([w]);
        else last.push(w);
      });
      if(separated.length<2 || /[\u0600-\u06ff]/.test(l.text)) out.push({s:clean(l.text),b:l.bbox,c:l.confidence});
      else separated.forEach(function(g){
        var first=g[0],last=g[g.length-1];
        out.push({s:clean(g.map(function(w){return w.text;}).join(' ')),b:{x0:first.bbox.x0,y0:l.bbox.y0,x1:last.bbox.x1,y1:l.bbox.y1},c:Math.min.apply(null,g.map(function(w){return w.confidence;}))});
      });
    });});});
    return out.filter(function(l){return l.s;}).sort(function(a,b){return a.b.y0-b.b.y0 || a.b.x0-b.b.x0;});
  }
  function parse(blocks, width, recovered) {
    var lines=linesFromBlocks(blocks), f={}, allTerms=[], low=false, bankGuessed=false, faultGuessed=false, conf={};
    var anchors=lines.filter(function(l){l.label=label(l.s);return l.label;});
    var printed=[];
    var maxX=Math.max(24,width*.065);
    function unique(xs) {return xs.filter(function(x,i){return xs.indexOf(x)===i;});}
    anchors.forEach(function(a){
      var key=a.label.key;
      if (key==='printedName') { printed.push(a); key='merchantName'; }
      if(key==='ignore') {
        // سطر الموضوع/المرسل بيتجاهل، بس لو فيه رقم فولت لازم يتقرا
        var subj = clean(a.s);
        if (/^(?:subject|from|to|cc|sent|regards)\b/i.test(subj)) {
          var fv = faultFromSubject(a.label.inline || subj);
          if (fv) (f.faultNo || (f.faultNo = [])).push(fv);
        }
        return;
      }
      var h=Math.max(10,a.b.y1-a.b.y0);
      var next=anchors.find(function(n){return n.b.y0>a.b.y0+h*.6 && Math.abs(n.b.x0-a.b.x0)<maxX;});
      var candidates=a.label.inline?[{s:a.label.inline,c:a.c}]:lines.filter(function(v){
        return !v.label && Math.abs(v.b.x0-a.b.x0)<maxX && v.b.y0>=a.b.y1-2 && v.b.y0<Math.min(next?next.b.y0:Infinity,a.b.y0+h*(key==='terminalId'?11:5));
      });
      if(key==='terminalId') {
        for(var i=0;i<candidates.length;i++) {
          var row=digits(candidates[i].s).split(/\s*[,،;/|]\s*|\s+/).filter(Boolean);
          if(!row.length || !row.every(function(x){return /^\d{6,12}$/.test(x);})) break;
          row.forEach(function(x){allTerms.push(x);});
          if (a.label.plural && i===0 && candidates[i].b) {
            lines.forEach(function(v){
              if (!v.label && v.b.x0>=candidates[i].b.x1 && v.b.x0-candidates[i].b.x1<width*.17 && Math.abs(v.b.y0-candidates[i].b.y0)<h*.45 && /^\d{6,12}$/.test(digits(v.s))) {
                allTerms.push(digits(v.s)); if (v.c<85) low=true;
              }
            });
          }
          if(candidates[i].c<85) low=true;
        }
        return;
      }
      if (!candidates.length && (key === 'merchantName' || key === 'merchantNameAr')) {
        // A single horizontal label/value row can be split into two OCR boxes.
        // Use it only when there is no competing label sharing the row in that direction.
        var rtl=/[\u0600-\u06ff]/.test(a.s);
        var sameRow=function(v){return Math.abs(v.b.y0-a.b.y0) < h*.40;};
        var beside=function(v){return rtl ? v.b.x1<a.b.x0 && a.b.x0-v.b.x1<width*.22 : v.b.x0>a.b.x1 && v.b.x0-a.b.x1<width*.22;};
        if (!anchors.some(function(v){return v!==a && sameRow(v) && beside(v);})) {
          var row=lines.filter(function(v){return !v.label && sameRow(v) && beside(v);});
          if(row.length===1) candidates=row;
        }
      }
      if(!candidates.length) return;
      var value=candidates[0].s;
      if(key==='merchantLocation'||key==='merchantNameLoc') value=candidates.slice(0,3).map(function(l){return l.s;}).join('، ');
      if(key==='merchantNameLoc' && a.label.inline) {
        var cont=lines.filter(function(v){return !v.label && Math.abs(v.b.x0-a.b.x0)<maxX && v.b.y0>=a.b.y1-2 && v.b.y0<a.b.y0+h*5;});
        value=[a.label.inline].concat(cont.slice(0,2).map(function(l){return l.s;})).join('، ');
      }
      if(!/[\p{L}\p{N}]/u.test(value)) return;
      if(key==='contactName') {
        value=value.replace(/\s+(?:tel(?:ephone)?|language|english|arabic|email|mobile)\b.*$/i,'').replace(/[+\d][\d \-]{5,}/g,'').trim();
        var contName=lines.filter(function(v){return !v.label && Math.abs(v.b.x0-a.b.x0)<maxX && v.b.y0>=a.b.y1-2 && v.b.y0<a.b.y0+h*5;});
        if (contName.length && value.split(/\s+/).length<4) {
          for (var ci2=0; ci2<Math.min(3,contName.length); ci2++) {
            var firstWord=String(contName[ci2].s||'').split(/\s+/)[0];
            if (!firstWord || value.toLowerCase().split(/\s+/).indexOf(firstWord.toLowerCase())>=0) continue;
            if (/^[A-Za-z][A-Za-z.'\-]{1,14}$/.test(firstWord)) { value=(value+' '+firstWord).replace(/\s+/g,' ').trim(); break; }
          }
        }
      }
      if ((key==='merchantLocation'||key==='merchantLocationAr') && value.length<4) return;
      if (key==='merchantLocation' || key==='merchantLocationAr') {
        // العنوان ما يتاخدش من سطر ليبل تاني ولا من بقايا حروف
        if (/contact|secondary|terminal|merchant|address|bank|email|name|sic|type|date|ref/i.test(value)) return;
        if (key==='merchantLocationAr') {
          if (!/[\u0600-\u06ff]/.test(value)) return;
          if ((value.match(/[\u0600-\u06ff]/g) || []).length < 4) return;
        } else if (value.replace(/[^A-Za-z]/g, '').length < 5) return;
      }
      if((key==='merchantName'||key==='merchantNameAr') && value.replace(/[^\p{L}]/gu,'').length<4) return;
      if((key==='merchantName'||key==='merchantNameAr') && (!/\p{L}/u.test(value) || /^(?:n\/?a|none|null|any|name|company|merchant|unknown|not available)$/i.test(value) || candidates[0].c<45)) return;
      if((key==='merchantName'||key==='merchantNameAr') && looksLikeLabel(value)) return;
      if(key==='faultNo') value=digits(value).replace(/[^A-Za-z0-9\- ]+$/,'').trim();
      if(key==='faultNo' && /^\d{8}[1lI]$/.test(value)) value=value.slice(0,-1)+'I';
      if(key==='faultNo' && !/^[A-Z0-9][A-Z0-9\- ]{2,23}$/i.test(value)) return;
      if(key==='contactNumber' && !/^\+?\d[\d -]{6,18}$/.test(digits(value))) return;
      if(key==='terminalQty' && !/^[1-9]\d?$/.test(digits(value))) return;
      if(key==='merchantId' && !/^\d{5,16}$/.test(digits(value))) return;
      if(key==='sponsorBank') {
        var okBank=function(v){return /^[A-Za-z][A-Za-z&.\- ]{1,15}$/.test(String(v||'').trim()) || !!normBank(v).code;};
        if(!okBank(value)) {
          var alt=null;
          for(var ci=0;ci<candidates.length;ci++) if(okBank(candidates[ci].s)) { alt=candidates[ci]; break; }
          if(!alt) return;
          value=alt.s; candidates=[alt].concat(candidates.filter(function(c){return c!==alt;}));
          bankGuessed=true;
        }
      }
      if(key==='oldTerminalId' && !/^\d{6,12}$/.test(digits(value))) return;
      if(key==='sponsorBank') {
        var nbk = normBank(value);
        if (nbk.code) { if (nbk.code !== String(value).trim()) bankGuessed = true; value = nbk.code; }
      }
      value = trimPunct(value);
      if(['faultNo','merchantId','contactNumber','dateReported','oldTerminalId'].indexOf(key)>=0) value=digits(value);
      (f[key] || (f[key]=[])).push(value);
      conf[key]=Math.max(Number(conf[key])||0, Number(candidates[0]&&candidates[0].c)||0);
      if(['faultNo','merchantName'].indexOf(key)>=0 && candidates[0].c<75) low=true;
    });
    if (recovered && recovered.length && !(f.merchantName && f.merchantName.length)) f.merchantName=recovered.slice();
    var names=distinctNames((f.merchantName||[]));
    var refs=distinctNames((f.faultNo||[]));
    var ambiguous=false;
    var fields={};
    Object.keys(f).forEach(function(k){fields[k]=f[k][0];});
    if (fields.merchantNameLoc) {
      var dedupeWords=function(x){var w=String(x||'').split(/\s+/),o=[];w.forEach(function(t){if(t&&(!o.length||o[o.length-1].toLowerCase()!==t.toLowerCase()))o.push(t);});return o.join(' ');};
      var mlParts=String(fields.merchantNameLoc).split(/\s+in\s+/i);
      var mlName=clean(mlParts[0].replace(/[،,]/g,' '));
      var mlLoc=mlParts[1]?dedupeWords(clean(mlParts[1].replace(/[،,]/g,' '))):'';
      if(!fields.merchantName && mlName.replace(/[^\p{L}]/gu,'').length>=4) fields.merchantName=mlName;
      if(!fields.merchantLocation && mlLoc) fields.merchantLocation=mlLoc;
      delete fields.merchantNameLoc;
    }
    // شبكة أمان: لو الليبل اتقرا غلط أو النقطتين ضاعوا في الـOCR، دوّر على رقم الفولت في أي سطر
    if (!fields.faultNo) {
      for (var li=0; li<lines.length; li++) {
        var gf = faultFromSubject(lines[li].s);
        if (gf) { fields.faultNo = gf; faultGuessed = true; break; }
      }
    }
    var terminalExclusions=(f.faultNo||[]).concat(f.merchantId||[]).concat(f.oldTerminalId||[]).map(function(x){return digits(x).replace(/\s+/g,'');});
    // صف الجدول اللي فيه رقم التاجر ورقم الجهاز جنب بعض: الليبل بيتقرا مكسور (Terminal!ID) فبناخد الرقم التاني
    if (!fields.terminalId && fields.merchantId) {
      var midDigits = digits(fields.merchantId).replace(/\s+/g,'');
      for (var li3=0; li3<lines.length; li3++) {
        var rowNums = digits(lines[li3].s).match(/\b\d{6,12}\b/g) || [];
        if (rowNums.indexOf(midDigits) < 0) continue;
        var otherNums = rowNums.filter(function(n){
          return n !== midDigits && terminalExclusions.indexOf(n) < 0 && n !== digits(fields.contactNumber||'').replace(/\s+/g,'');
        });
        if (otherNums.length) { fields.terminalId = otherNums[0]; if (allTerms.indexOf(otherNums[0]) < 0) allTerms.push(otherNums[0]); break; }
      }
    }
    var terminals = unique(allTerms).filter(function(n){return terminalExclusions.indexOf(n)<0;});
    var arNames=distinctNames((f.merchantNameAr||[]));
    if (!fields.merchantName && arNames.length===1) fields.merchantName=fields.merchantNameAr;
    if (!fields.merchantLocation && fields.merchantLocationAr) fields.merchantLocation=fields.merchantLocationAr;
    // شركتين مختلفين فعلاً؟ نشيل الأسماء اللي هي في الحقيقة ليبل أو عنوان أو اسم بنك
    var locs=[fields.merchantLocation, fields.merchantLocationAr].filter(Boolean);
    var bankish=/^(?:cbk|kfh|nbk|ahli|burgan|boubyan|bbyan|gbk|warba|kuwait finance|gulf bank|commercial bank|national bank|al ahli|abk)$/i;
    var realNames=names.filter(function(v){
      var letters=String(v).replace(/[^\p{L}]/gu,'');
      if(letters.length<4) return false;
      if(looksLikeLabel(v)) return false;
      if(bankish.test(String(v).trim())) return false;
      return !locs.some(function(L){ var ln=normName(L), vn=normName(v); return vn && (ln.indexOf(vn)>=0 || sameName(v,L)); });
    });
    var refKey=function(x){ return digits(String(x||'')).replace(/[^0-9A-Za-z]/g,'').toUpperCase().replace(/[A-Z]$/,'').replace(/^0+/,''); };
    var realRefs=[];
    refs.forEach(function(v){ var k=refKey(v); if(!k) return; if(!realRefs.some(function(o){return refKey(o)===k;})) realRefs.push(v); });
    var realAr=arNames.filter(function(v){ return !looksLikeLabel(v) && String(v).replace(/[^\p{L}]/gu,'').length>=4; });
    if (realNames.length>1 || realRefs.length>1 || realAr.length>1) ambiguous=true;
    if (terminals.length>1 && !fields.merchantName) ambiguous=true;
    var termHeads = anchors.filter(function(l){return l.label.key==='terminalId' && !l.label.inline;});
    lines.forEach(function(l){
      if (l.label || l.s.length>16 || !/^terminal\b/i.test(l.s)) return;
      if (termHeads.some(function(h){return Math.abs(h.b.y0-l.b.y0)<8 && Math.abs(h.b.x0-l.b.x0)<50;})) return;
      termHeads.push(l);
    });
    var printedTerm = printed.length && anchors.some(function(l){return l.label.key==='terminalQty';}) && lines.find(function(l){return /^terminal\s+(?:a|l[do]s?|1[do]s?)$/i.test(l.s);});
    if (!termHeads.length && printedTerm) termHeads.push(printedTerm);
    return { fields:fields, terminals:terminals, ambiguous:ambiguous, uncertain:low, printed:printed, termHeads:termHeads, terminalExclusions:terminalExclusions,
      bankGuessed:bankGuessed, faultGuessed:faultGuessed, conf:conf };
  }
  function normName(x) {
    return String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  function editDist(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m || !n) return Math.max(m, n);
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur.slice();
    }
    return prev[n];
  }
  // نفس الاسم مكتوب مرتين في الطلب (Name + Merchant Name) مش يعتبر شركتين
  function sameName(a, b) {
    var x = normName(a), y = normName(b);
    if (!x || !y) return false;
    if (x === y) return true;
    var long = x.length >= y.length ? x : y, short = x.length >= y.length ? y : x;
    if (long.indexOf(short) >= 0 && short.length / long.length >= 0.6) return true;
    return editDist(x, y) <= Math.max(2, Math.round(long.length * 0.12));
  }
  function distinctNames(list) {
    var out = [];
    list.forEach(function (v) {
      if (!v) return;
      if (!out.some(function (o) { return sameName(o, v); })) out.push(v);
    });
    return out;
  }
  function nameOk(val,conf) {
    if (conf<78) return false;
    if (!/^[A-Za-z][A-Za-z0-9 '&().,\-]{3,79}$/.test(val)) return false;
    if (label(val) || looksLikeLabel(val)) return false;
    if (/^(?:name|company|merchant|unknown|none|any|n\/?a)$/i.test(val)) return false;
    if (val.replace(/[^A-Za-z]/g,'').length<5) return false;
    if (!/\s/.test(val.trim()) && val.trim().length<7) return false;
    return true;
  }
  async function printedNames(w,t,canvas,heads) {
    var names=[];
    await w.reinitialize('eng',t.OEM.LSTM_ONLY);
    await w.setParameters({tessedit_pageseg_mode:t.PSM.SINGLE_LINE});
    function grab(x,y,width,hh,shifts) {
      return (async function(){
        var readings=[];
        for (var j=0;j<shifts.length;j++) {
          var top=Math.max(0,y+shifts[j]);
          var crop=document.createElement('canvas');
          crop.width=width*2;crop.height=Math.min(canvas.height-top,hh)*2;
          if (crop.height<20) continue;
          var g=crop.getContext('2d');g.imageSmoothingQuality='high';
          g.drawImage(canvas,x,top,width,Math.min(canvas.height-top,hh),0,0,crop.width,crop.height);
          var r=await w.recognize(crop);
          crop.width=crop.height=1;
          var val=clean(r.data.text);
          if (nameOk(val,r.data.confidence)) readings.push({name:val,confidence:r.data.confidence});
          if (readings.length===2 && readings[0].name.toLowerCase()===readings[1].name.toLowerCase()) break;
        }
        readings.sort(function(a,b){return b.confidence-a.confidence;});
        return readings.length && readings[0].confidence>=80 && (!readings[1] || readings[0].name.toLowerCase()===readings[1].name.toLowerCase() || readings[0].confidence-readings[1].confidence>=12) ? readings[0].name : '';
      })();
    }
    for (var i=0;i<Math.min(3,heads.length);i++) {
      var h=heads[i].b, height=Math.max(12,h.y1-h.y0);
      // same row, right of the label
      var rx=Math.min(canvas.width-40,Math.round(h.x1+height*.4));
      var rw=Math.min(canvas.width-rx,Math.round(canvas.width*.55));
      var ry=Math.max(0,Math.round(h.y0-height*.35));
      var rh=Math.max(26,Math.round(height*1.7));
      var side=rw>60 ? await grab(rx,ry,rw,rh,[0,-3,3]) : '';
      if (side) { names.push(side); continue; }
      // below the label
      var x=Math.max(0,Math.floor(h.x0-height*.75)), y=Math.max(0,Math.floor(h.y1));
      var width=Math.min(canvas.width-x,Math.round(canvas.width*.26));
      var hh=Math.min(canvas.height-y, Math.max(43,Math.round(height*3.7)));
      if (width<70 || hh<20) continue;
      var shift=Math.max(3,Math.round(height*.32));
      var below=await grab(x,y,width,hh,[shift,-shift,0]);
      if (below) names.push(below);
    }
    return names;
  }
  async function recoverTerminalRow(w,t,canvas,head,expected,portal) {
    await w.setParameters({tessedit_char_whitelist:'0123456789 ,'});
    try { return await recoverTerminalRow2(w,t,canvas,head,expected,portal); }
    finally { await w.setParameters({tessedit_char_whitelist:''}); }
  }
  async function recoverTerminalRow2(w,t,canvas,head,expected,portal) {
    var h=head.b;
    var x=Math.max(0,Math.round(h.x0-12));
    var y0=Math.max(0,Math.round(h.y0-12));
    var width=Math.min(canvas.width-x,Math.round(canvas.width*.45));
    var hh=Math.min(canvas.height-y0,Math.max(80,Math.round((h.y1-h.y0)*7)));
    if (width<90 || hh<45) return [];
    await w.setParameters({tessedit_pageseg_mode:t.PSM.SPARSE_TEXT});
    var passes=[];
    for (var i=0;i<3;i++) {
      var top=Math.max(0,y0+[0,-5,5][i]);
      var ch=Math.min(canvas.height-top,hh);
      var crop=document.createElement('canvas');crop.width=width*3;crop.height=ch*3;
      var g=crop.getContext('2d');g.imageSmoothingQuality='high';
      g.drawImage(canvas,x,top,width,ch,0,0,crop.width,crop.height);
      var r=await w.recognize(crop);crop.width=crop.height=1;
      var vals=(clean(r.data.text).match(/\d{6,12}/g)||[]).filter(function(v,k,arr){return arr.indexOf(v)===k;});
      passes.push({vals:vals,conf:r.data.confidence});
    }
    if (!passes.length) return [];
    var best=passes[0].vals.filter(function(v){return passes[1].vals.indexOf(v)>=0 && passes[2].vals.indexOf(v)>=0;});
    if (!best.length) return [];
    if (expected && best.length!==expected) return [];
    return best.slice(0,8);
  }
  function loadLibrary() {
    if(!lib) lib=new Promise(function(resolve,reject){
      var s=document.createElement('script'); s.src=ROOT+'tesseract.min.js';
      s.onload=function(){if(window.Tesseract) resolve(window.Tesseract);else {lib=null;reject(Error('ocr library'));}};
      s.onerror=function(){lib=null;reject(Error('ocr library'));}; document.head.appendChild(s);
    });
    return lib;
  }
  // نسخة عالية التباين من نفس الصورة للصور الضعيفة/المغمقة
  // ---------- تحسين الصور الضعيفة (ضل/لمعة/خط صغير) ----------
  // CLAHE مبسّط: تقسيم الصورة لمربعات، معادلة هستوجرام لكل مربع بحد للقص،
  // وبعدها دمج ثنائي الخطية بين المربعات — بيطلع تفاصيل الخط الغامق في الضل.
  function claheCanvas(src, tiles, clip) {
    tiles = tiles || 8; clip = clip || 2.6;
    var c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    var g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    var id = g.getImageData(0, 0, c.width, c.height), px = id.data;
    var W = c.width, H = c.height;
    var gray = new Uint8ClampedArray(W * H);
    for (var i = 0, j = 0; i < px.length; i += 4, j++) {
      gray[j] = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0;
    }
    var tw = Math.max(1, Math.ceil(W / tiles)), th = Math.max(1, Math.ceil(H / tiles));
    var nx = Math.ceil(W / tw), ny = Math.ceil(H / th);
    var luts = new Array(nx * ny);
    for (var ty = 0; ty < ny; ty++) {
      for (var tx = 0; tx < nx; tx++) {
        var hist = new Uint32Array(256), count = 0;
        var x0 = tx * tw, y0 = ty * th, x1 = Math.min(W, x0 + tw), y1 = Math.min(H, y0 + th);
        for (var yy = y0; yy < y1; yy++) {
          var row = yy * W;
          for (var xx = x0; xx < x1; xx++) { hist[gray[row + xx]]++; count++; }
        }
        var limit = Math.max(1, Math.floor(count / 256 * clip));
        var excess = 0;
        for (var b = 0; b < 256; b++) { if (hist[b] > limit) { excess += hist[b] - limit; hist[b] = limit; } }
        var share = Math.floor(excess / 256), rem = excess - share * 256;
        for (var b2 = 0; b2 < 256; b2++) hist[b2] += share;
        for (var b3 = 0; b3 < rem; b3++) hist[b3 % 256]++;
        var lut = new Uint8ClampedArray(256), acc = 0;
        for (var b4 = 0; b4 < 256; b4++) { acc += hist[b4]; lut[b4] = Math.round(acc * 255 / Math.max(1, count)); }
        luts[ty * nx + tx] = lut;
      }
    }
    for (var y2 = 0; y2 < H; y2++) {
      var fy = y2 / th - 0.5, ty0 = Math.max(0, Math.floor(fy)), ty1 = Math.min(ny - 1, ty0 + 1), wy = Math.max(0, Math.min(1, fy - ty0));
      for (var x2 = 0; x2 < W; x2++) {
        var fx = x2 / tw - 0.5, tx0 = Math.max(0, Math.floor(fx)), tx1 = Math.min(nx - 1, tx0 + 1), wx = Math.max(0, Math.min(1, fx - tx0));
        var v = gray[y2 * W + x2];
        var a = luts[ty0 * nx + tx0][v], bb = luts[ty0 * nx + tx1][v], cc2 = luts[ty1 * nx + tx0][v], dd = luts[ty1 * nx + tx1][v];
        var top = a + (bb - a) * wx, bot = cc2 + (dd - cc2) * wx;
        var out = (top + (bot - top) * wy) | 0;
        var o = (y2 * W + x2) * 4;
        px[o] = px[o + 1] = px[o + 2] = out; px[o + 3] = 255;
      }
    }
    g.putImageData(id, 0, 0);
    return c;
  }
  // عتبة محلية (متوسط الجوار) — بتفصل الخط عن خلفية فيها ضل أو لمعة
  function localThresholdCanvas(src, blockFrac, k) {
    blockFrac = blockFrac || 24; k = k == null ? 0.12 : k;
    var c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    var g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    var id = g.getImageData(0, 0, c.width, c.height), px = id.data;
    var W = c.width, H = c.height;
    var gray = new Float32Array(W * H);
    for (var i = 0, j = 0; i < px.length; i += 4, j++) gray[j] = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
    var bs = Math.max(8, Math.round(Math.min(W, H) / blockFrac));
    var ii = new Float64Array((W + 1) * (H + 1));
    for (var y = 0; y < H; y++) {
      var rs = 0;
      for (var x = 0; x < W; x++) {
        rs += gray[y * W + x];
        ii[(y + 1) * (W + 1) + (x + 1)] = ii[y * (W + 1) + (x + 1)] + rs;
      }
    }
    for (var y2 = 0; y2 < H; y2++) {
      var y0 = Math.max(0, y2 - bs), y1 = Math.min(H - 1, y2 + bs);
      for (var x2 = 0; x2 < W; x2++) {
        var x0 = Math.max(0, x2 - bs), x1 = Math.min(W - 1, x2 + bs);
        var area = (x1 - x0 + 1) * (y1 - y0 + 1);
        var sum = ii[(y1 + 1) * (W + 1) + (x1 + 1)] - ii[y0 * (W + 1) + (x1 + 1)] - ii[(y1 + 1) * (W + 1) + x0] + ii[y0 * (W + 1) + x0];
        var mean = sum / area;
        var v2 = gray[y2 * W + x2];
        var o = (y2 * W + x2) * 4;
        var bin = v2 < mean * (1 - k) ? 0 : 255;
        px[o] = px[o + 1] = px[o + 2] = bin; px[o + 3] = 255;
      }
    }
    g.putImageData(id, 0, 0);
    return c;
  }

  function boostCanvas(src) {
    var c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    var g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.filter = 'grayscale(1) contrast(1.9) brightness(1.06)';
    g.drawImage(src, 0, 0);
    g.filter = 'none';
    return c;
  }
  // صور الوضع الليلي (نص أبيض على خلفية سوداء) القارئ بيقراها غلط — بنعكسها لخلفية بيضا ونص غامق
  function invertCanvas(src) {
    var c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    var g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    var id = g.getImageData(0, 0, c.width, c.height), px = id.data;
    for (var j = 0; j < px.length; j += 4) { px[j] = 255 - px[j]; px[j + 1] = 255 - px[j + 1]; px[j + 2] = 255 - px[j + 2]; }
    g.putImageData(id, 0, 0);
    return c;
  }
  function invertIfDark(c, ctx) {
    try {
      var sm = document.createElement('canvas');
      sm.width = 80; sm.height = Math.max(1, Math.round(80 * c.height / c.width));
      var sg = sm.getContext('2d');
      sg.drawImage(c, 0, 0, sm.width, sm.height);
      var d = sg.getImageData(0, 0, sm.width, sm.height).data, sum = 0, n = d.length / 4;
      for (var i = 0; i < d.length; i += 4) sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      sm.width = sm.height = 1;
      if (sum / n >= 120) return false;
      var id = ctx.getImageData(0, 0, c.width, c.height), px = id.data;
      for (var j = 0; j < px.length; j += 4) { px[j] = 255 - px[j]; px[j + 1] = 255 - px[j + 1]; px[j + 2] = 255 - px[j + 2]; }
      ctx.putImageData(id, 0, 0);
      return true;
    } catch (e) { return false; }
  }
  function imageCanvas(file) {
    return new Promise(function(resolve,reject){
      var url=URL.createObjectURL(file), img=new Image();
      img.onload=function(){
        try {
          var maxW = (navigator.deviceMemory && navigator.deviceMemory <= 2) ? 1200 : 1600;
          var ratio=Math.min(2,maxW/img.naturalWidth,(maxW*2.1)/img.naturalHeight), c=document.createElement('canvas');
          c.width=Math.round(img.naturalWidth*ratio); c.height=Math.round(img.naturalHeight*ratio);
          if(!c.width||!c.height) throw Error('image size');
          var ctx=c.getContext('2d'); ctx.imageSmoothingQuality='high'; ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
          invertIfDark(c, ctx);
          resolve(c);
        }catch(e){reject(e);}finally{URL.revokeObjectURL(url);}
      };
      img.onerror=function(){URL.revokeObjectURL(url);reject(Error('image decode'));};img.src=url;
    });
  }
  var warmState='idle', warmP=null, warmErr='';
  window.knetOcrState=function(){ return warmState; };
  window.knetOcrError=function(){ return warmErr; };
  // تحميل مسبق للمحرك (سكربت + worker + لغات) عشان يبقى جاهز وأوفلاين بعد أول مرة
  window.knetOcrWarm=function(){
    if (warmState==='ready') return Promise.resolve(true);
    if (warmP) return warmP;
    warmState='loading';
    warmP=(async function(){
      var t=await loadLibrary();
      var w=await t.createWorker('eng+ara',t.OEM.LSTM_ONLY,{workerPath:ROOT+'worker.min.js',corePath:ROOT+'tesseract-core-lstm.wasm.js',langPath:ROOT,workerBlobURL:false});
      await w.terminate();
      warmState='ready';
      return true;
    })().catch(function(e){ warmState='error'; warmP=null; warmErr=String((e && e.message) || e || 'load'); throw e; });
    return warmP;
  };
  function bandCanvas(src, y0f, y1f, scale) {
    var sw = Math.round(src.width * scale), sh = Math.round(src.height * scale);
    var y0 = Math.round(sh * y0f), y1 = Math.round(sh * y1f);
    var c = document.createElement('canvas');
    c.width = sw; c.height = Math.max(40, y1 - y0);
    var g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(src, 0, -y0, sw, sh);
    return c;
  }
  function mergeParsed(base, extra) {
    if (!extra) return;
    Object.keys(extra.fields || {}).forEach(function (k) { if (!base.fields[k]) base.fields[k] = extra.fields[k]; });
    if (!base.terminals.length && (extra.terminals || []).length) base.terminals = extra.terminals;
    if (extra.raw) base.raw = String(base.raw || '') + '\n' + String(extra.raw || '');
    // التمريرات الإضافية (شريط مقصوص/معكوس) بتبقى مشوّشة — ما تورّثش حكم «أكتر من شركة»
    // من تمريرة ثانوية؛ الحكم بيتاخد من القراءة الأساسية بس.
    if (extra.conf) {
      base.conf = base.conf || {};
      Object.keys(extra.conf).forEach(function (k) {
        base.conf[k] = Math.max(Number(base.conf[k]) || 0, Number(extra.conf[k]) || 0);
      });
    }
    if (extra.bankGuessed) base.bankGuessed = true;
    if (extra.faultGuessed) base.faultGuessed = true;
    if (extra.uncertain) base.uncertain = true;
  }
  function needsMore(p) {
    return !p.terminals.length || !p.fields.faultNo || !p.fields.sponsorBank || !p.fields.contactNumber || !p.fields.merchantName;
  }

  window.readKnetPhoto = async function(file, report) {
    if(!file || file.size>25*1024*1024 || (file.type && !/^image\//.test(file.type))) throw Error('image size or type');
    var t=await loadLibrary(), c, w;
    try {
      try {
        w=await t.createWorker('eng+ara',t.OEM.LSTM_ONLY,{workerPath:ROOT+'worker.min.js',corePath:ROOT+'tesseract-core-lstm.wasm.js',langPath:ROOT,workerBlobURL:false,
          logger:function(x){if(x.status==='recognizing text' && report)report(x.progress);}});
      } catch (eLang) {
        // موبايل بذاكرة ضيقة: نجرّب الإنجليزي لوحده
        warmErr = 'eng+ara: ' + String((eLang && eLang.message) || eLang);
        w=await t.createWorker('eng',t.OEM.LSTM_ONLY,{workerPath:ROOT+'worker.min.js',corePath:ROOT+'tesseract-core-lstm.wasm.js',langPath:ROOT,workerBlobURL:false,
          logger:function(x){if(x.status==='recognizing text' && report)report(x.progress);}});
      }
      // الصورة بتترسم بعد ما العامل يجهز: الرسم قبل كده كان بيخلي صفوف الجداول الصغيرة (إيميلات KNET) تضيع
      c=await imageCanvas(file);
      await w.setParameters({tessedit_pageseg_mode:t.PSM.SPARSE_TEXT});
      var r=await w.recognize(c,{}, {blocks:true});
      var parsed=parse(r.data.blocks,c.width);
      parsed.raw=String((r.data&&r.data.text)||'');
      if (parsed.printed.length) {
        var names=await printedNames(w,t,c,parsed.printed);
        if (names.length) { parsed=parse(r.data.blocks,c.width,names); parsed.uncertain=true; }
      }
      if (needsMore(parsed)) {
        // محاولة تانية: نرسم الصورة من جديد ونقراها بوضع تاني (جداول الإيميل بتسقط في المرور الأول)
        try {
          var c2=await imageCanvas(file);
          await w.setParameters({tessedit_pageseg_mode:t.PSM.AUTO});
          var r2=await w.recognize(c2,{}, {blocks:true});
          var p2=parse(r2.data.blocks,c2.width);
          p2.raw=String((r2.data&&r2.data.text)||'');
          mergeParsed(parsed,p2);
          // محاولة تالتة: نقصّ شريط الجدول ونكبّره ونقراه لوحده
          if (needsMore(parsed)) {
            var bands=[[0.16,0.64],[0.26,0.98],[0.10,0.80]];
            for (var bi=0; bi<bands.length && needsMore(parsed); bi++) {
              try {
                var bc=bandCanvas(c2,bands[bi][0],bands[bi][1],2.0);
                await w.setParameters({tessedit_pageseg_mode:t.PSM.SINGLE_BLOCK});
                var rb=await w.recognize(bc,{}, {blocks:true});
                var pb=parse(rb.data.blocks,bc.width);
                pb.raw=String((rb.data&&rb.data.text)||'');
                mergeParsed(parsed,pb);
                bc.width=bc.height=1;
              } catch(eb) {}
            }
          }
          // محاولة رابعة: صورة معكوسة — خلايا الجدول الغامقة (نص أبيض) بتتقرا كده
          if (needsMore(parsed)) {
            try {
              var ic = invertCanvas(c2);
              await w.setParameters({tessedit_pageseg_mode:t.PSM.SINGLE_BLOCK});
              var ri = await w.recognize(ic, {}, {blocks:true});
              var pi = parse(ri.data.blocks, ic.width);
              pi.raw = String((ri.data && ri.data.text) || '');
              mergeParsed(parsed, pi);
              ic.width = ic.height = 1;
            } catch (ei) {}
          }
          c2.width=c2.height=1;
          await w.setParameters({tessedit_pageseg_mode:t.PSM.SPARSE_TEXT});
        } catch(e2) {}
      }
      if (needsMore(parsed)) {
        // تحسين تكيفي: CLAHE + عتبة محلية — للصور اللي فيها ضل أو لمعة أو خط صغير
        try {
          var variantsV = [];
          // CLAHE بس على الصفحة الكاملة (العتبة المحلية على الصفحة بطيئة جداً على الموبايل)
          try { variantsV.push(claheCanvas(c)); } catch (eC1) {}
          for (var vv = 0; vv < variantsV.length; vv++) {
            if (!needsMore(parsed)) break;
            var cvv = variantsV[vv];
            try {
              await w.setParameters({ tessedit_pageseg_mode: t.PSM.SPARSE_TEXT });
              var rvv = await w.recognize(cvv, {}, { blocks: true });
              var pvv = parse(rvv.data.blocks, cvv.width);
              pvv.raw = String((rvv.data && rvv.data.text) || '');
              if (pvv.printed && pvv.printed.length) {
                try {
                  var nvv = await printedNames(w, t, cvv, pvv.printed);
                  if (nvv.length) { pvv = parse(rvv.data.blocks, cvv.width, nvv); pvv.uncertain = true; }
                } catch (eNV) {}
              }
              mergeParsed(parsed, pvv);
              // قيم قرأها التحسين بس تتحسب «محتاجة مراجعة»
              if (pvv.fields && Object.keys(pvv.fields).length) parsed.uncertain = true;
              parsed.enhanced = true;
            } catch (eV) {}
            cvv.width = cvv.height = 1;
          }
        } catch (eEnh) {}
      }
      if (!parsed.fields.merchantName && !parsed.terminals.length) {
        // صورة مغمقة أو ضعيفة: محاولة تانية بتباين أعلى للحقول بس.
        // الأرقام ما تتاخدش من المحاولة دي عشان ما نتخمّنش رقم جهاز.
        var bc = boostCanvas(c);
        try {
          var rb = await w.recognize(bc, {}, {blocks:true});
          var pb = parse(rb.data.blocks, bc.width);
          if (pb.printed.length) {
            var nb = await printedNames(w,t,bc,pb.printed);
            if (nb.length) { pb = parse(rb.data.blocks, bc.width, nb); pb.uncertain = true; }
          }
          Object.keys(pb.fields).forEach(function (k) {
            if (k === 'oldTerminalId') return;
            if (!parsed.fields[k]) { parsed.fields[k] = pb.fields[k]; parsed.uncertain = true; }
          });
          if (!parsed.terminals.length && pb.ambiguous) parsed.uncertain = true;
        } finally { bc.width = bc.height = 1; }
      }
      // خانة Tel ضيقة والقيمة ممكن تنزل سطر تحتها — نلقطها من النص الكامل
      if (!parsed.fields.contactNumber && parsed.raw) {
        var mt=parsed.raw.match(/tel(?:ephone)?\s*[:：]?\s*([+(]?\d[\d\s\-()]{5,15})/i);
        if (mt) {
          var cand=mt[1].replace(/[^\d]/g,'');
          var taken=parsed.terminals.concat([String(parsed.fields.merchantId||''),String(parsed.fields.faultNo||''),String(parsed.fields.terminalId||'')]);
          if (cand.length>=7 && cand.length<=12 && taken.indexOf(cand)<0 && /^[569]\d{7}$/.test(cand)) parsed.fields.contactNumber=cand;
        }
      }
      var expected=Number(parsed.fields.terminalQty)||0;
      if (parsed.termHeads.length && (!parsed.terminals.length || (expected>parsed.terminals.length && expected<=8))) {
        if (!parsed.printed.length) await w.reinitialize('eng',t.OEM.LSTM_ONLY);
        for(var j=0;j<Math.min(2,parsed.termHeads.length);j++) {
          var fromRow=await recoverTerminalRow(w,t,c,parsed.termHeads[j],expected, !parsed.printed.length);
          fromRow=fromRow.filter(function(n,i){return parsed.terminalExclusions.indexOf(n)===-1 && fromRow.indexOf(n)===i;});
          if (fromRow.length > parsed.terminals.length && parsed.terminals.every(function(n){ return fromRow.indexOf(n)>=0; })) {
            parsed.terminals=fromRow; parsed.uncertain=true;
          }
        }
      }
      if (parsed.terminals.length>1 && !parsed.fields.merchantName) parsed.ambiguous=true;
      // آخر شبكة أمان: صف فيه رقم التاجر ورقم الجهاز جنب بعض (الليبل بيتقرا مكسور في الصور الغامقة)
      if (!parsed.terminals.length && parsed.fields.merchantId) {
        var midD = digits(String(parsed.fields.merchantId || '')).replace(/\s+/g, '');
        var rawLines = String(parsed.raw || '').split('\n');
        for (var rl = 0; rl < rawLines.length && midD; rl++) {
          var rowNums = digits(rawLines[rl]).match(/\b\d{6,12}\b/g) || [];
          if (rowNums.indexOf(midD) < 0) continue;
          var otherNums2 = rowNums.filter(function (n) {
            return n !== midD && parsed.terminalExclusions.indexOf(n) < 0 && n !== digits(String(parsed.fields.contactNumber || ''));
          });
          if (otherNums2.length) {
            parsed.fields.terminalId = otherNums2[0];
            parsed.terminals = [otherNums2[0]];
            parsed.uncertain = true;
            break;
          }
        }
      }
      // مرور تاني مقصوص على الخانات اللي فشلت في التحقق (دقة أعلى + تكبير)
      try {
        var L0 = linesFromBlocks(r.data.blocks);
        var cropRead = async function (b, psm) {
          var pad = Math.round((b.y1 - b.y0) * 0.6) + 4;
          var x = Math.max(0, b.x0 - pad), y = Math.max(0, b.y0 - pad);
          var w2 = Math.min(c.width - x, (b.x1 - b.x0) + pad * 2);
          var h2 = Math.min(c.height - y, (b.y1 - b.y0) + pad * 2);
          if (w2 < 20 || h2 < 8) return '';
          var cc = document.createElement('canvas');
          cc.width = Math.round(w2 * 3); cc.height = Math.round(h2 * 3);
          var gg = cc.getContext('2d'); gg.imageSmoothingQuality = 'high';
          gg.fillStyle = '#fff'; gg.fillRect(0, 0, cc.width, cc.height);
          gg.drawImage(c, x, y, w2, h2, 0, 0, cc.width, cc.height);
          await w.setParameters({ tessedit_pageseg_mode: psm || t.PSM.SINGLE_LINE });
          var rr = await w.recognize(cc, {});
          cc.width = cc.height = 1;
          return clean((rr.data && rr.data.text) || '');
        };
        var findLine = function (re) {
          for (var i = 0; i < L0.length; i++) if (re.test(L0[i].s)) return L0[i];
          return null;
        };
        // (أ) حرف آخر رقم الفولت — ممنوع نخترع حرف: بناخده من قراءة مقصوصة بس
        if (parsed.fields.faultNo && /^\d{5,10}$/.test(parsed.fields.faultNo)) {
          var lnF = findLine(new RegExp(parsed.fields.faultNo));
          if (lnF) {
            var tF = await cropRead(lnF.b);
            var mF = digits(tF).match(new RegExp(parsed.fields.faultNo + '\\s*([A-Za-z])\\b'));
            if (mF && mF[1]) parsed.fields.faultNo = parsed.fields.faultNo + (/[1lI]/.test(mF[1]) ? 'I' : mF[1].toUpperCase());
          }
          if (/^\d{5,10}$/.test(parsed.fields.faultNo)) parsed.faultNoNeedsLetter = true;
        }
        // (ب) رقم التاجر: 8 أرقام — لو 9 وفيها صفر متكرر نشيله، وإلا نعيد قراءة الخانة
        if (parsed.fields.merchantId && !/^\d{8,9}$/.test(digits(parsed.fields.merchantId).replace(/\s+/g, ''))) {
          var midRaw = digits(parsed.fields.merchantId).replace(/\s+/g, '');
          if (midRaw.length === 9 && midRaw.indexOf('00') >= 0) midRaw = midRaw.replace('00', '0');
          else {
            var lnM = findLine(new RegExp(String(parsed.fields.merchantId).replace(/\s+/g, '\\s*')));
            if (lnM) {
              var tM = digits(await cropRead(lnM.b));
              var mM = tM.match(/\b(\d{9})\b/) || tM.match(/\b(\d{8})\b/);
              if (mM) midRaw = mM[1];
              else if (tM.length === 9 && tM.indexOf('00') >= 0) midRaw = tM.replace('00', '0');
            }
          }
          if (midRaw && midRaw !== parsed.fields.merchantId) { parsed.fields.merchantId = midRaw; parsed.uncertain = true; }
          if (!/^\d{8,9}$/.test(digits(parsed.fields.merchantId).replace(/\s+/g, ''))) parsed.merchantIdUnclear = true;
        }
        // (ج) «Completed by»: m في الآخر غالبًا rn — نعيد قراءة الخانة ونقارن
        if (parsed.fields.completedBy && /m$/i.test(parsed.fields.completedBy)) {
          var lnB = findLine(new RegExp(String(parsed.fields.completedBy).replace(/[^A-Za-z0-9]/g, '.{0,1}')));
          if (lnB) {
            var tB = await cropRead(lnB.b);
            var mB = tB.match(/([A-Za-z0-9._-]{4,})\s*$/);
            if (mB && /rn$/i.test(mB[1])) { parsed.fields.completedBy = mB[1]; parsed.uncertain = true; }
            else if (/m$/i.test(parsed.fields.completedBy)) parsed.completedByUnclear = true;
          } else parsed.completedByUnclear = true;
        }
        await w.setParameters({ tessedit_pageseg_mode: t.PSM.SPARSE_TEXT });
      } catch (eSL) {}
      // رقم الفولت: لو القارئ شال الحرف اللي في الآخر والحرف باين في النص، نرجّعه
      if (parsed.fields.faultNo && /^\d{8}$/.test(parsed.fields.faultNo)) {
        var fnRe = new RegExp('(?:^|[^0-9])' + parsed.fields.faultNo + '([1I])');
        var fm2 = String(parsed.raw || '').match(fnRe);
        if (fm2) { parsed.fields.faultNo = parsed.fields.faultNo + 'I'; parsed.uncertain = true; }
      }
      // رقم مرجع مقطوع (كله أرقام وأقل من ٦) = قراءة ناقصة: نشيله ونخلي مسار الخانة يشتغل
      if (parsed.fields.faultNo && /^\d{1,5}$/.test(String(parsed.fields.faultNo))) {
        delete parsed.fields.faultNo;
        parsed.faultNoShort = true;
        parsed.uncertain = true;
      }
      // (و) البنك: كود بنك معروف قائم لوحده على سطر — من غير أي تخمين
      if (!parsed.fields.sponsorBank && parsed.raw) {
        var rawLinesB = String(parsed.raw).split('\n');
        for (var rb1 = 0; rb1 < rawLinesB.length && !parsed.fields.sponsorBank; rb1++) {
          var lnB = clean(rawLinesB[rb1]);
          var toksB = lnB.split(/\s+/).filter(Boolean);
          if (!toksB.length || toksB.length > 3) continue;
          if (toksB.length > 1 && !/bank|بنك/i.test(lnB)) continue;
          for (var tk = 0; tk < toksB.length; tk++) {
            var tB = toksB[tk].toUpperCase().replace(/[^A-Z]/g, '');
            if (tB.length < 3 || tB.length > 9) continue;
            var nbB = normBank(tB);
            if (nbB.code) { parsed.fields.sponsorBank = nbB.code; parsed.uncertain = true; break; }
          }
        }
      }
      // (ز) الاسم العربي: سطر عربي نضيف فيه كلمة شركة/مؤسسة — ولا حرف لاتيني ولا أرقام
      if (!parsed.fields.merchantNameAr || /[A-Za-z]/.test(String(parsed.fields.merchantNameAr))) {
        var rawLinesA = String(parsed.raw || '').split('\n');
        for (var ra = 0; ra < rawLinesA.length; ra++) {
          var lnA = trimPunct(clean(rawLinesA[ra]));
          var arC = (lnA.match(/[\u0600-\u06FF]/g) || []).length;
          var laC = (lnA.match(/[A-Za-z]/g) || []).length;
          if (arC < 4 || laC > 0 || /\d/.test(lnA)) continue;
          if (!/(شركة|شركه|مؤسسة|مؤسسه|مطعم|كافيه|بقالة|بقاله|مجمع|مكتب|محل|مخبز|صيدلية|صيدليه)/.test(lnA)) continue;
          parsed.fields.merchantNameAr = lnA;
          parsed.uncertain = true;
          break;
        }
      }
      // (هـ) رقم الفولت (Ref No.): خانة صغيرة على الفورم — نقصّها ونكبّرها ونقراها لوحدها
      if (!parsed.fields.faultNo) {
        try {
          var Lref = linesFromBlocks(r.data.blocks);
          var refLab = null;
          var refRe = /^(?:ref(?:erence)?\.?\s*(?:no\.?|number)?\b|fault\s*(?:no\.?|number|ref)\b|رقم\s*(?:البلاغ|الفولت))/i;
          var notRef = /tel|contact|bank|merchant|terminal|address|email|name|date|sic|comment|mobile|phone/i;
          for (var qr = 0; qr < Lref.length && !refLab; qr++) {
            var sQ = clean(Lref[qr].s);
            var headQ = sQ.slice(0, 12);
            if (notRef.test(headQ)) continue;
            if (refRe.test(sQ) || /^[a-z]{2,4}\s*(?:no\.?|number)\b/i.test(sQ)) refLab = Lref[qr];
          }
          if (refLab) {
            parsed.refLabelBox = refLab.b;
            var hL = Math.max(9, refLab.b.y1 - refLab.b.y0);
            var tryBoxes = [
              { x: Math.max(0, refLab.b.x0 - hL * 0.3), y: Math.max(0, refLab.b.y1 - hL * 0.25), w: Math.min(c.width, Math.max(6 * hL, hL * 7)), h: hL * 2.4 },
              { x: Math.max(0, refLab.b.x0 - hL * 0.8), y: Math.max(0, refLab.b.y1 - hL * 0.4), w: Math.min(c.width, Math.max(9 * hL, (refLab.b.x1 - refLab.b.x0) * 1.4)), h: hL * 3.4 }
            ];
            await w.setParameters({ tessedit_pageseg_mode: t.PSM.SINGLE_LINE, tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-' });
            var bestRef = null;
            for (var tb = 0; tb < tryBoxes.length && !bestRef; tb++) {
              var B = tryBoxes[tb];
              var bw2 = Math.min(c.width - B.x, B.w), bh2 = Math.min(c.height - B.y, B.h);
              if (bw2 < 30 || bh2 < 10) continue;
              var cR = document.createElement('canvas');
              cR.width = Math.round(bw2 * 5); cR.height = Math.round(bh2 * 5);
              var gR = cR.getContext('2d'); gR.imageSmoothingQuality = 'high';
              gR.fillStyle = '#fff'; gR.fillRect(0, 0, cR.width, cR.height);
              gR.drawImage(c, B.x, B.y, bw2, bh2, 0, 0, cR.width, cR.height);
              var rR = await w.recognize(cR, {});
              var txtR = digits(clean((rR.data && rR.data.text) || '')).replace(/\s+/g, '')
                .replace(/[OoQ]/g, '0').replace(/[Il|]/g, '1');
              var confR = Number((rR.data && rR.data.confidence) || 0);
              var mR = txtR.match(/(\d{5,10})\s*([A-Za-z])?/);
              var vPlain = mR ? (mR[1] + (mR[2] ? (/[1lI]/.test(mR[2]) ? 'I' : mR[2].toUpperCase()) : '')) : '';
              // نسخة أبيض/أسود من نفس القصّة: الخط الرمادي الخفيف بيتقرا أوضح بعد التحديد
              var vBin = '', confBin = 0;
              try {
                var imgR = gR.getImageData(0, 0, cR.width, cR.height), dR = imgR.data;
                for (var piR = 0; piR < dR.length; piR += 4) {
                  var lumR = dR[piR] * 0.299 + dR[piR + 1] * 0.587 + dR[piR + 2] * 0.114;
                  var bR = lumR < 150 ? 0 : 255;
                  dR[piR] = dR[piR + 1] = dR[piR + 2] = bR; dR[piR + 3] = 255;
                }
                gR.putImageData(imgR, 0, 0);
                var rR2 = await w.recognize(cR, {});
                var txtR2 = digits(clean((rR2.data && rR2.data.text) || '')).replace(/\s+/g, '')
                  .replace(/[OoQ]/g, '0').replace(/[Il|]/g, '1');
                confBin = Number((rR2.data && rR2.data.confidence) || 0);
                var mR2 = txtR2.match(/(\d{5,10})\s*([A-Za-z])?/);
                if (mR2) vBin = mR2[1] + (mR2[2] ? (/[1lI]/.test(mR2[2]) ? 'I' : mR2[2].toUpperCase()) : '');
              } catch (eBin) {}
              cR.width = cR.height = 1;
              if (vPlain && vBin && vPlain === vBin) bestRef = { v: vPlain, conf: Math.max(confR, confBin), agree: true };
              else if (vBin && (!vPlain || vBin.length > vPlain.length)) bestRef = { v: vBin, conf: confBin, agree: false };
              else if (vPlain) bestRef = { v: vPlain, conf: confR, agree: false };
            }
            if (bestRef && bestRef.v) {
              parsed.fields.faultNo = bestRef.v;
              parsed.faultNoRef = (bestRef.conf >= 65 && bestRef.agree !== false) ? 'read' : 'low';
              if (parsed.faultNoRef === 'low') parsed.uncertain = true;
            }
            await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: t.PSM.SPARSE_TEXT });
          }
          // لو الليبل نفسه مش مقروء في المرور الأساسي: نكبّر شريط الهيدر ونقراه لوحده
          if (!parsed.fields.faultNo) {
            var taken = [parsed.fields.merchantId, parsed.fields.contactNumber, parsed.fields.terminalId, parsed.fields.oldTerminalId, parsed.fields.terminalQty]
              .concat(parsed.terminals || []).map(function(x){ return digits(String(x || '')).replace(/\s+/g, ''); }).filter(Boolean);
            var bands = [[0.24, 0.42], [0.32, 0.50], [0.40, 0.58]];
            await w.setParameters({ tessedit_pageseg_mode: t.PSM.SINGLE_BLOCK, tessedit_char_whitelist: '' });
            for (var bq = 0; bq < bands.length && !parsed.fields.faultNo; bq++) {
              await w.setParameters({ tessedit_pageseg_mode: t.PSM.SINGLE_BLOCK, tessedit_char_whitelist: '' });
              var y0S = Math.round(c.height * bands[bq][0]), y1S = Math.round(c.height * bands[bq][1]);
              var stripW = Math.round(c.width * 0.34), stripH = Math.max(40, y1S - y0S);
              var cS = document.createElement('canvas');
              cS.width = stripW * 6; cS.height = stripH * 6;
              var gS = cS.getContext('2d'); gS.imageSmoothingQuality = 'high';
              gS.fillStyle = '#fff'; gS.fillRect(0, 0, cS.width, cS.height);
              gS.drawImage(c, 0, y0S, stripW, stripH, 0, 0, cS.width, cS.height);
              var rS = await w.recognize(cS, {}, {blocks:true});
              var linesS = [];
              try {
                (rS.data.blocks || []).forEach(function(bl){ (bl.paragraphs||[]).forEach(function(pp){ (pp.lines||[]).forEach(function(ln){ linesS.push({ text: String(ln.text || ''), words: (ln.words || []) }); }); }); });
              } catch (eW) {}
              cS.width = cS.height = 1;
              var txtS = String((rS.data && rS.data.text) || '');
              var confS = Number((rS.data && rS.data.confidence) || 0);
              // نلاقي الرقم جنب كلمة no/ref في نفس السطر، ونقصّه لوحده ونقراه بتكبير 6x
              // الرقم بيكون في نفس سطر الليبل (Ref No. / Sponsoring Bank ...): نلاقي السطر وناخد أول رقم فيه
              // نلاقي سطر الليبل (Ref No. / Fault No.) ونقصّ الخانة اللي تحته بالظبط
              var refLine = null;
              for (var li2 = 0; li2 < linesS.length && !refLine; li2++) {
                if (!/(?:no\b|ref|fault|\bرقم)/i.test(linesS[li2].text)) continue;
                if (!linesS[li2].words.length) continue;
                refLine = linesS[li2];
              }
              if (!refLine) {
                // مفيش ليبل مقروء: نستخدم سطر عنوان الفورم ونقصّ اللي تحته (مكان رقم الفولت المعتاد)
                for (var lh2 = 0; lh2 < linesS.length && !refLine; lh2++) {
                  if (!/(?:installation|request|reguest|فولت|بلاغ)/i.test(linesS[lh2].text)) continue;
                  if (!linesS[lh2].words.length) continue;
                  refLine = linesS[lh2];
                }
              }
              if (refLine) {
                var lw = refLine.words, lb = lw[0].bbox;
                var bx0 = lb.x0, bx1 = lb.x1, by0 = lb.y0, by1 = lb.y1;
                for (var lwi = 1; lwi < lw.length; lwi++) {
                  bx0 = Math.min(bx0, lw[lwi].bbox.x0); bx1 = Math.max(bx1, lw[lwi].bbox.x1);
                  by0 = Math.min(by0, lw[lwi].bbox.y0); by1 = Math.max(by1, lw[lwi].bbox.y1);
                }
                var lh = Math.max(6, (by1 - by0) / 6);
                var padW2 = Math.round(lh * 0.8);
                var ox = Math.max(0, Math.floor(bx0 / 6) - padW2);
                var oy = Math.max(0, Math.floor(by1 / 6) + y0S + 1);
                var ow = Math.min(c.width - ox, Math.max(Math.round(lh * 4), Math.ceil((bx1 - bx0) / 6 * 1.15) + padW2));
                var oh = Math.min(c.height - oy, Math.round(lh * 2.2));
                if (ow > 10 && oh > 8) {
                  var cW = document.createElement('canvas');
                  cW.width = Math.round(ow * 8); cW.height = Math.round(oh * 8);
                  var gW = cW.getContext('2d'); gW.imageSmoothingQuality = 'high';
                  gW.fillStyle = '#fff'; gW.fillRect(0, 0, cW.width, cW.height);
                  gW.drawImage(c, ox, oy, ow, oh, 0, 0, cW.width, cW.height);
                  await w.setParameters({ tessedit_pageseg_mode: t.PSM.SINGLE_LINE, tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-' });
                  var rW = await w.recognize(cW, {});
                  var vWa = digits(clean((rW.data && rW.data.text) || '')).replace(/\s+/g, '').replace(/[OoQ]/g, '0').replace(/[Il|]/g, '1');
                  var confWa = Number((rW.data && rW.data.confidence) || 0);
                  await w.setParameters({ tessedit_char_whitelist: '0123456789' });
                  var rW2 = await w.recognize(cW, {});
                  cW.width = cW.height = 1;
                  var vWb = digits(clean((rW2.data && rW2.data.text) || '')).replace(/\s+/g, '').replace(/[OoQ]/g, '0').replace(/[Il|]/g, '1');
                  var confWb = Number((rW2.data && rW2.data.confidence) || 0);
                  // لازم القراءتين يتفقوا وثقة عالية — غير كده الخانة تفضل فاضية
                  var mW = vWa.match(/^(\d{5,10})([A-Za-z])?$/);
                  var agree = vWb && vWb === vWa && confWa >= 80 && confWb >= 80;
                  if (mW && agree && taken.indexOf(mW[1]) < 0) {
                    parsed.fields.faultNo = mW[1] + (mW[2] ? (/[1lI]/.test(mW[2]) ? 'I' : mW[2].toUpperCase()) : '');
                    parsed.faultNoRef = 'read';
                  }
                }
              }
              var mS = txtS.match(/(?:ref(?:erence)?|re[fг]|fault)\s*(?:no\.?|number)?\s*[:.\-]?\s*([0-9OoIl]{5,10})\s*([A-Za-z])?/i);
              if (mS && !parsed.fields.faultNo) {
                var vS = digits(mS[1]).replace(/[OoQ]/g, '0').replace(/[Il|]/g, '1').replace(/\s+/g, '');
                if (/^\d{5,10}$/.test(vS) && taken.indexOf(vS) < 0 && confS >= 78) {
                  parsed.fields.faultNo = vS + (mS[2] ? (/[1lI]/.test(mS[2]) ? 'I' : mS[2].toUpperCase()) : '');
                  parsed.faultNoRef = 'read';
                }
              }
            }
            await w.setParameters({ tessedit_pageseg_mode: t.PSM.SPARSE_TEXT });
          }
        } catch (eRef) {}
      }
      // (ز) لو خانة الـRef لسه فاضية: مسح متعدد (أبيض/أسود) حول الليبل ونقبل بس اتفاق قيمتين
      if (!parsed.fields.faultNo && parsed.refLabelBox) {
        try {
          var rb = parsed.refLabelBox;
          var hh = Math.max(9, rb.y1 - rb.y0);
          await w.setParameters({ tessedit_pageseg_mode: t.PSM.SINGLE_LINE, tessedit_char_whitelist: '0123456789' });
          var votes = {};
          for (var vy = 0; vy < 4; vy++) {
            for (var vx = 0; vx < 2; vx++) {
              var qx = Math.max(0, rb.x0 - hh * (0.2 + vx * 0.5));
              var qy = Math.max(0, rb.y1 + hh * (-0.2 + vy * 0.7));
              var qw = Math.min(c.width - qx, Math.max(hh * 5, hh * 7));
              var qh = Math.min(c.height - qy, hh * 1.6);
              if (qw < 30 || qh < 8) continue;
              var cQ = document.createElement('canvas');
              cQ.width = Math.round(qw * 8); cQ.height = Math.round(qh * 8);
              var gQ = cQ.getContext('2d'); gQ.imageSmoothingQuality = 'high';
              gQ.fillStyle = '#fff'; gQ.fillRect(0, 0, cQ.width, cQ.height);
              gQ.drawImage(c, qx, qy, qw, qh, 0, 0, cQ.width, cQ.height);
              var imgQ = gQ.getImageData(0, 0, cQ.width, cQ.height), dQ = imgQ.data;
              for (var piQ = 0; piQ < dQ.length; piQ += 4) {
                var lumQ = dQ[piQ] * 0.299 + dQ[piQ + 1] * 0.587 + dQ[piQ + 2] * 0.114;
                var bQ = lumQ < 150 ? 0 : 255;
                dQ[piQ] = dQ[piQ + 1] = dQ[piQ + 2] = bQ; dQ[piQ + 3] = 255;
              }
              gQ.putImageData(imgQ, 0, 0);
              var rQ = await w.recognize(cQ, {});
              var tQ = digits(String((rQ.data && rQ.data.text) || '')).replace(/\s+/g, '');
              var mQ = tQ.match(/^0\d{5}$/);
              if (mQ) votes[mQ[0]] = (votes[mQ[0]] || 0) + 1;
              // نفس القصّة بعتبة محلية (بتشيل الضل واللمعة)
              try {
                var cL = localThresholdCanvas(cQ, 12, 0.08);
                var rQ2 = await w.recognize(cL, {});
                var tQ2 = digits(String((rQ2.data && rQ2.data.text) || '')).replace(/\s+/g, '');
                var mQ2 = tQ2.match(/^0\d{5}$/);
                if (mQ2) votes[mQ2[0]] = (votes[mQ2[0]] || 0) + 1;
                cL.width = cL.height = 1;
              } catch (eL2) {}
              cQ.width = cQ.height = 1;
            }
          }
          var winRef = '', winN = 0;
          Object.keys(votes).forEach(function (k2) { if (votes[k2] > winN) { winN = votes[k2]; winRef = k2; } });
          if (winRef && winN >= 2) { parsed.fields.faultNo = winRef; parsed.faultNoRef = 'read'; }
          await w.setParameters({ tessedit_pageseg_mode: t.PSM.SPARSE_TEXT, tessedit_char_whitelist: '' });
        } catch (eScan) {}
      }
      // (و) صف أرقام الأجهزة: لو الطلب أكتر من جهاز واتقرا واحد بس، نقرا الشريط كله كمجموعة
      try {
        var qtyN = Number(digits(String(parsed.fields.terminalQty || ''))) || 0;
        if ((qtyN > 1 || (parsed.termHeads || []).length) && (parsed.terminals || []).length < Math.max(qtyN, 1) + 2) {
          var headT = (parsed.termHeads || [])[0];
          if (headT && headT.b) {
            var rowHT = Math.max(12, headT.b.y1 - headT.b.y0);
            var bxT = Math.max(0, headT.b.x0 + (headT.b.x1 - headT.b.x0) * 0.3);
            var byT = Math.max(0, headT.b.y0 - rowHT * 0.6);
            var bwT = Math.min(c.width - bxT, Math.max(c.width * 0.3, rowHT * 14));
            var bhT = Math.min(c.height - byT, rowHT * 4.5);
            if (bwT > 40 && bhT > 20) {
              var cT = document.createElement('canvas');
              cT.width = Math.round(bwT * 6); cT.height = Math.round(bhT * 6);
              var gT = cT.getContext('2d'); gT.imageSmoothingQuality = 'high';
              gT.fillStyle = '#fff'; gT.fillRect(0, 0, cT.width, cT.height);
              gT.drawImage(c, bxT, byT, bwT, bhT, 0, 0, cT.width, cT.height);
              var imgT = gT.getImageData(0, 0, cT.width, cT.height), dT = imgT.data;
              for (var piT = 0; piT < dT.length; piT += 4) {
                var lumT = dT[piT] * 0.299 + dT[piT + 1] * 0.587 + dT[piT + 2] * 0.114;
                var bT = lumT < 150 ? 0 : 255;
                dT[piT] = dT[piT + 1] = dT[piT + 2] = bT; dT[piT + 3] = 255;
              }
              gT.putImageData(imgT, 0, 0);
              await w.setParameters({ tessedit_pageseg_mode: t.PSM.SPARSE_TEXT, tessedit_char_whitelist: '0123456789 ' });
              var rT = await w.recognize(cT, {});
              cT.width = cT.height = 1;
              await w.setParameters({ tessedit_pageseg_mode: t.PSM.SPARSE_TEXT, tessedit_char_whitelist: '' });
              var numsT = String((rT.data && rT.data.text) || '').match(/\d{6,12}/g) || [];
              var exclT = (parsed.terminalExclusions || []).concat([parsed.fields.merchantId, parsed.fields.contactNumber, parsed.fields.faultNo])
                .map(function (x) { return digits(String(x || '')).replace(/\s+/g, ''); }).filter(Boolean);
              numsT.forEach(function (n) {
                // رقم الجهاز الكويتي ٨ أرقام — الأقصر من كده قراءة مقطوعة
                if (!/^\d{8}$/.test(n)) return;
                if (exclT.indexOf(n) >= 0) return;
                if ((parsed.terminals || []).indexOf(n) >= 0) return;
                parsed.terminals.push(n);
                parsed.uncertain = true;
              });
            }
          }
        }
      } catch (eT) {}
      // (ح) شبكة أمان أخيرة للصور الضعيفة: أنماط الأرقام الكويتية من النص الخام
      try {
        var rawAll = String(parsed.raw || '') + '\n' + String((r.data && r.data.text) || '');
        var numsAll = (rawAll.match(/\b\d{6,12}\b/g) || []);
        var uniqNums = numsAll.filter(function (x, i) { return numsAll.indexOf(x) === i; });
        if (!parsed.fields.faultNo) {
          var mRef6 = uniqNums.filter(function (n) { return /^0\d{5}$/.test(n); });
          if (mRef6.length === 1) { parsed.fields.faultNo = mRef6[0]; parsed.faultNoRef = 'low'; parsed.uncertain = true; }
        }
        if (!parsed.fields.merchantId) {
          var mMid = uniqNums.filter(function (n) { return /^[1-9]\d{8}$/.test(n); });
          if (mMid.length === 1) { parsed.fields.merchantId = mMid[0]; parsed.merchantIdUnclear = true; parsed.uncertain = true; }
        }
        if (!parsed.fields.contactNumber) {
          var mTel = uniqNums.filter(function (n) { return /^[569]\d{7}$/.test(n); });
          if (mTel.length === 1) { parsed.fields.contactNumber = mTel[0]; parsed.uncertain = true; }
        }
        if (!parsed.terminals.length) {
          var takenR = [parsed.fields.merchantId, parsed.fields.contactNumber, parsed.fields.faultNo]
            .map(function (x) { return digits(String(x || '')).replace(/\s+/g, ''); }).filter(Boolean);
          var mTerm = uniqNums.filter(function (n) { return /^[23]\d{7}$/.test(n) && takenR.indexOf(n) < 0; });
          if (mTerm.length && mTerm.length <= 4) { parsed.terminals = mTerm.slice(0, 4); parsed.uncertain = true; }
        }
      } catch (eRawF) {}
      // K في آخر رقم الفولت = نفس الرقم من غيرها (26009528K ≡ 26009528)
      if (parsed.fields.faultNo) parsed.fields.faultNo = String(parsed.fields.faultNo).replace(/\s+/g, '').toUpperCase();
      warmState='ready';
      if (!parsed.raw) parsed.raw = String((r.data && r.data.text) || '');
      return parsed;
    } finally { if(w) await w.terminate(); if(c) c.width=c.height=1; }
  };
})();
