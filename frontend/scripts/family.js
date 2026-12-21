/* 가족 관계 파싱·관계 그래프 */
'use strict';

function familyItems(family) {
  return String(family || '').split(/[,、\/·]+/).map(function (s) { return s.trim(); }).filter(Boolean);
}

/* ── 가족 관계 파싱 & 그래프 ─────────────────── */
// 관계 키워드 → 표준 관계 {label, cat}
var REL_WORDS = {
  '남편': { label: '남편', cat: 'spouse' },
  '남편분': { label: '남편', cat: 'spouse' },
  '아내': { label: '아내', cat: 'spouse' },
  '부인': { label: '아내', cat: 'spouse' },
  '배우자': { label: '배우자', cat: 'spouse' },
  '부부': { label: '배우자', cat: 'spouse' },
  '아버지': { label: '아버지', cat: 'parent' },
  '아빠': { label: '아버지', cat: 'parent' },
  '부': { label: '아버지', cat: 'parent' },
  '아버님': { label: '아버지', cat: 'parent' },
  '어머니': { label: '어머니', cat: 'parent' },
  '엄마': { label: '어머니', cat: 'parent' },
  '모': { label: '어머니', cat: 'parent' },
  '어머님': { label: '어머니', cat: 'parent' },
  '부모': { label: '부모', cat: 'parent' },
  '부모님': { label: '부모', cat: 'parent' },
  '아들': { label: '아들', cat: 'child' },
  '아드님': { label: '아들', cat: 'child' },
  '딸': { label: '딸', cat: 'child' },
  '따님': { label: '딸', cat: 'child' },
  '자녀': { label: '자녀', cat: 'child' },
  '자식': { label: '자녀', cat: 'child' },
  '형': { label: '형제·자매', cat: 'sibling' },
  '오빠': { label: '형제·자매', cat: 'sibling' },
  '누나': { label: '형제·자매', cat: 'sibling' },
  '언니': { label: '형제·자매', cat: 'sibling' },
  '동생': { label: '형제·자매', cat: 'sibling' },
  '남동생': { label: '형제·자매', cat: 'sibling' },
  '여동생': { label: '형제·자매', cat: 'sibling' },
  '형제': { label: '형제·자매', cat: 'sibling' },
  '자매': { label: '형제·자매', cat: 'sibling' },
  '남매': { label: '형제·자매', cat: 'sibling' },
  '장인': { label: '장인', cat: 'inlaw' },
  '장모': { label: '장모', cat: 'inlaw' },
  '시아버지': { label: '시아버지', cat: 'inlaw' },
  '시어머니': { label: '시어머니', cat: 'inlaw' },
  '사위': { label: '사위', cat: 'inlaw' },
  '며느리': { label: '며느리', cat: 'inlaw' },
  '조부': { label: '조부', cat: 'grandparent' },
  '조모': { label: '조모', cat: 'grandparent' },
  '조부모': { label: '조부모', cat: 'grandparent' },
  '할아버지': { label: '조부', cat: 'grandparent' },
  '할머니': { label: '조모', cat: 'grandparent' },
  '외조부': { label: '외조부', cat: 'grandparent' },
  '외할아버지': { label: '외조부', cat: 'grandparent' },
  '외조모': { label: '외조모', cat: 'grandparent' },
  '외할머니': { label: '외조모', cat: 'grandparent' },
  '손자': { label: '손자', cat: 'grandchild' },
  '손녀': { label: '손녀', cat: 'grandchild' },
  '손주': { label: '손주', cat: 'grandchild' },
  '가족': { label: '가족', cat: 'family' }
};
var REL_LONG_KEYS = Object.keys(REL_WORDS).filter(function (k) { return k.length > 1; })
  .sort(function (a, b) { return b.length - a.length; });

// 괄호 안 글자가 관계 키워드인지 판별합니다. (파트 약어 (S)/(A)/(T)/(B) 등은 관계가 아닙니다)
function parseRelationWord(word) {
  var w = String(word || '').replace(/\s+/g, '');
  if (!w) return null;
  if (REL_WORDS[w]) return REL_WORDS[w];
  if (w.length === 1) return null;   // '부'·'모'·'형' 같은 한 글자는 정확히 일치할 때만
  for (var i = 0; i < REL_LONG_KEYS.length; i++) {
    if (w.indexOf(REL_LONG_KEYS[i]) >= 0) return REL_WORDS[REL_LONG_KEYS[i]];
  }
  return null;
}

// 파트 힌트 → 파트 코드. 한글 파트명·영문 약어(SOP/ALTO/ALT/TEN/BASS/ORCH)와
// 옛 수첩 표기 '이름직분(파트약어)'의 한 글자 괄호 약어(S/A/T/B/O)를 모두 받습니다.
var PART_HINT_CODE = {
  '소프라노': 'SOP', '엘토': 'ALTO', '앨토': 'ALTO', '알토': 'ALTO', '테너': 'TEN', '베이스': 'BASS', '오케스트라': 'ORCH', '관현악': 'ORCH',
  'SOP': 'SOP', 'ALTO': 'ALTO', 'ALT': 'ALTO', 'TEN': 'TEN', 'BASS': 'BASS', 'ORCH': 'ORCH',
  'S': 'SOP', 'A': 'ALTO', 'T': 'TEN', 'B': 'BASS', 'O': 'ORCH'
};
var PART_GROUP_WORDS = { 'SOP': ['소프라노'], 'ALTO': ['엘토', '앨토', '알토'], 'TEN': ['테너'], 'BASS': ['베이스'], 'ORCH': ['오케스트라', '관현악'] };
function partHintCode(hint) {
  hint = String(hint || '').trim();
  if (!hint) return '';
  return PART_HINT_CODE[hint] || PART_HINT_CODE[hint.toUpperCase()] || '';
}
function isPartHint(s) {
  return !!partHintCode(s);
}

function memberMatchesPartCode(m, code) {
  var g = String(m.group || '');
  var p = String(m.part || '').toUpperCase();
  var words = PART_GROUP_WORDS[code] || [];
  for (var i = 0; i < words.length; i++) { if (g.indexOf(words[i]) >= 0) return true; }
  // 오케스트라 단원의 part는 Vn1·Hn 같은 악기 코드라서 그룹 이름(오케스트라)으로 판별합니다.
  if (code === 'ORCH') return false;
  return p.indexOf(code) >= 0;
}

function matchesPartHint(member, hint) {
  hint = String(hint || '').trim();
  if (!hint) return true;
  var code = partHintCode(hint);
  if (!code) {
    // 알 수 없는 힌트: 기존처럼 그룹·파트 문자열에서 찾습니다.
    var g0 = String(member.group || '');
    var p0 = String(member.part || '').toUpperCase();
    return g0.indexOf(hint) >= 0 || p0.indexOf(hint.toUpperCase()) >= 0;
  }
  // 같은 사람의 중복 레코드(예: 운영위원 + 오케스트라)의 그룹·파트까지 함께 봅니다.
  var recs = (typeof MEMBERS_BY_KEY !== 'undefined' && MEMBERS_BY_KEY[memberUniqueKey(member)]) || [member];
  for (var i = 0; i < recs.length; i++) { if (memberMatchesPartCode(recs[i], code)) return true; }
  return false;
}

// '김철수(남편)' / '이순신-소프라노(어머니)' / 기존 '신순남권사(S)' 표기를 모두 읽습니다.
function parseFamilyEntry(item) {
  var raw = String(item || '').trim();
  if (!raw) return null;
  var relWord = '';
  var cm = raw.match(/\(([^)]*)\)/);
  if (cm) relWord = cm[1].trim();
  var base = raw.replace(/\([^)]*\)/g, '').replace(/[\s·ㆍ]/g, '').trim();
  if (!base) return null;
  var name = base, partHint = '';
  var dash = base.lastIndexOf('-');
  if (dash > 0) {
    var tail = base.slice(dash + 1);
    if (isPartHint(tail)) { name = base.slice(0, dash); partHint = tail; }
  }
  var rel = parseRelationWord(relWord);
  if (rel) return { raw: raw, name: name, partHint: partHint, rel: rel.label, cat: rel.cat };
  // 괄호 안이 관계 단어가 아니고 파트 힌트면 파트 힌트로 씁니다. (옛 표기 '김혜령권사(A)', '이순신(소프라노)' 등)
  if (!partHint && isPartHint(relWord)) partHint = relWord;
  // 그래도 관계 키워드가 아니면(직분 등) 기존처럼 '가족'으로 처리합니다.
  return { raw: raw, name: name, partHint: partHint, rel: '가족', cat: 'family' };
}

// 이름으로 전체 단원(유니크 키)을 찾습니다. '신순남권사'처럼 직분이 붙은 옛 표기도 접두어로 찾습니다.
function matchMemberKeysByName(name) {
  var names = [];
  if (MEMBERS_BY_NAME[name]) names = [name];
  else {
    var best = 0;
    Object.keys(MEMBERS_BY_NAME).forEach(function (n) {
      if (n && name.indexOf(n) === 0) {
        if (n.length > best) { best = n.length; names = [n]; }
        else if (n.length === best && names.indexOf(n) < 0) names.push(n);
      }
    });
  }
  var out = [];
  var seen = {};
  names.forEach(function (n) {
    (MEMBERS_BY_NAME[n] || []).forEach(function (m) {
      var k = memberUniqueKey(m);
      if (seen[k]) return;
      seen[k] = true;
      out.push({ key: k, member: (MEMBERS_BY_KEY[k] && MEMBERS_BY_KEY[k][0]) || m });
    });
  });
  return out;
}

// 직접 적힌 관계의 반대편 관계 (예: 아내 ↔ 남편, 어머니 → 자녀, 장인 → 사위·며느리)
function inverseRelation(rel, cat) {
  switch (rel) {
    case '남편': return { label: '아내', cat: 'spouse' };
    case '아내': return { label: '남편', cat: 'spouse' };
    case '배우자': return { label: '배우자', cat: 'spouse' };
    case '아버지': case '어머니': case '부모': return { label: '자녀', cat: 'child' };
    case '아들': case '딸': case '자녀': return { label: '부모', cat: 'parent' };
    case '형제·자매': return { label: '형제·자매', cat: 'sibling' };
    case '장인': case '장모': return { label: '사위·며느리', cat: 'inlaw' };
    case '시아버지': case '시어머니': return { label: '며느리', cat: 'inlaw' };
    case '사위': return { label: '장인·장모', cat: 'inlaw' };
    case '며느리': return { label: '시부모', cat: 'inlaw' };
    case '조부': case '조모': case '조부모': case '외조부': case '외조모': return { label: '손주', cat: 'grandchild' };
    case '손자': case '손녀': case '손주': return { label: '조부모', cat: 'grandparent' };
    case '가족': return { label: '가족', cat: 'family' };
    default: return null;
  }
}

var FAMILY_GRAPH = { edges: {}, externals: {}, ambiguous: {} };

// 같은 대상에게는 우선순위가 높은(숫자가 작은) 관계 하나만 남깁니다.
// 1 = 직접 기재, 2 = 양방향 역추론, 3 = 1촌 간접 확장
function addFamilyEdge(G, fromKey, toKey, rel, cat, priority) {
  if (!fromKey || !toKey || fromKey === toKey) return;
  if (!G.edges[fromKey]) G.edges[fromKey] = {};
  var cur = G.edges[fromKey][toKey];
  if (!cur || priority < cur.priority) G.edges[fromKey][toKey] = { rel: rel, cat: cat, priority: priority };
}

function buildFamilyGraph() {
  var G = { edges: {}, externals: {}, ambiguous: {} };
  var keys = Object.keys(MEMBERS_BY_KEY);

  // 1) 직접 기재 (우선순위 1) — 같은 사람의 중복 레코드에 적힌 가족도 함께 모읍니다.
  keys.forEach(function (key) {
    var recs = MEMBERS_BY_KEY[key] || [];
    var seenItem = {};
    recs.forEach(function (r) {
      var selfName = String(r.name || '').trim();
      familyItems(r.family).forEach(function (item) {
        var p = parseFamilyEntry(item);
        if (!p || !p.name) return;
        var uniq = p.name + '|' + p.partHint + '|' + p.rel;
        if (seenItem[uniq]) return;
        seenItem[uniq] = true;
        var cands = matchMemberKeysByName(p.name);
        // 파트 힌트(괄호 약어 S/A/T/B/O 포함)가 있으면 동명이인 중 해당 파트 단원을 우선합니다.
        if (p.partHint && cands.length) {
          var filtered = cands.filter(function (c) { return matchesPartHint(c.member, p.partHint); });
          if (filtered.length) cands = filtered;
        }
        var matchedSelf = false;
        var others = [];
        cands.forEach(function (c) { if (c.key === key) matchedSelf = true; else others.push(c); });
        if (!others.length) {
          if (!matchedSelf && p.name !== selfName) {
            if (!G.externals[key]) G.externals[key] = [];
            var dupExt = G.externals[key].some(function (x) { return x.name === p.name && x.rel === p.rel; });
            if (!dupExt) G.externals[key].push({ name: p.name, rel: p.rel, cat: p.cat, raw: p.raw });
          }
          return;
        }
        if (others.length > 1) {
          // 힌트로도 한 명으로 좁혀지지 않으면 두 명 다 잇지 않고 '동명이인 후보'로 남깁니다.
          if (!G.ambiguous[key]) G.ambiguous[key] = [];
          var candKeys = others.map(function (c) { return c.key; });
          var dupAmb = G.ambiguous[key].some(function (x) {
            return x.name === p.name && x.rel === p.rel && x.candidates.join('|') === candKeys.join('|');
          });
          if (!dupAmb) G.ambiguous[key].push({ name: p.name, rel: p.rel, cat: p.cat, raw: p.raw, candidates: candKeys });
          return;
        }
        addFamilyEdge(G, key, others[0].key, p.rel, p.cat, 1);
      });
    });
  });

  // 2) 양방향 역추론 (우선순위 2) — 직접 기재를 바탕으로 한 번만 계산합니다.
  var direct = [];
  Object.keys(G.edges).forEach(function (a) {
    Object.keys(G.edges[a]).forEach(function (b) { direct.push([a, b, G.edges[a][b]]); });
  });
  direct.forEach(function (e) {
    var inv = inverseRelation(e[2].rel, e[2].cat);
    if (inv) addFamilyEdge(G, e[1], e[0], inv.label, inv.cat, 2);
  });

  // 3) 1촌 간접 확장 (우선순위 3) — 역추론까지 끝난 그래프를 스냅숏으로 떠서 계산합니다.
  var snap = {};
  Object.keys(G.edges).forEach(function (a) {
    snap[a] = {};
    Object.keys(G.edges[a]).forEach(function (b) { snap[a][b] = G.edges[a][b]; });
  });
  function targetsOf(a, cats) {
    var out = [];
    var mm = snap[a] || {};
    Object.keys(mm).forEach(function (b) { if (cats.indexOf(mm[b].cat) >= 0) out.push(b); });
    return out;
  }
  Object.keys(snap).forEach(function (a) {
    // ③-1 배우자의 부모 → 장인/시어버지·장모/시어머니, 배우자의 자녀 → 자녀
    targetsOf(a, ['spouse']).forEach(function (sp) {
      targetsOf(sp, ['parent']).forEach(function (p) {
        var e = snap[sp][p];
        var lab = e.rel === '아버지' ? '장인/시아버지' : (e.rel === '어머니' ? '장모/시어머니' : '처가·시가');
        addFamilyEdge(G, a, p, lab, 'inlaw', 3);
        addFamilyEdge(G, p, a, '사위·며느리', 'inlaw', 3);
      });
      targetsOf(sp, ['child']).forEach(function (ch) {
        addFamilyEdge(G, a, ch, '자녀', 'child', 3);
        addFamilyEdge(G, ch, a, '부모', 'parent', 3);
      });
    });
  });
  // ③-2 같은 부모를 둔 자녀끼리 → 형제·자매
  var childrenOf = {};
  Object.keys(snap).forEach(function (a) {
    Object.keys(snap[a]).forEach(function (b) {
      var e = snap[a][b];
      var parent = null, child = null;
      if (e.cat === 'child') { parent = a; child = b; }
      else if (e.cat === 'parent') { parent = b; child = a; }
      if (!parent || !child) return;
      if (!childrenOf[parent]) childrenOf[parent] = [];
      if (childrenOf[parent].indexOf(child) < 0) childrenOf[parent].push(child);
    });
  });
  Object.keys(childrenOf).forEach(function (p) {
    var ch = childrenOf[p];
    for (var i = 0; i < ch.length; i++) {
      for (var j = i + 1; j < ch.length; j++) {
        addFamilyEdge(G, ch[i], ch[j], '형제·자매', 'sibling', 3);
        addFamilyEdge(G, ch[j], ch[i], '형제·자매', 'sibling', 3);
      }
    }
  });
  // ③-3 부모의 부모 → 조부모, 손주 (배우자 자녀 확장까지 반영한 최종 그래프 기준)
  Object.keys(G.edges).forEach(function (a) {
    Object.keys(G.edges[a]).forEach(function (p) {
      if (G.edges[a][p].cat !== 'parent') return;
      var pm = G.edges[p] || {};
      Object.keys(pm).forEach(function (g) {
        if (pm[g].cat !== 'parent') return;
        addFamilyEdge(G, a, g, '조부모', 'grandparent', 3);
        addFamilyEdge(G, g, a, '손주', 'grandchild', 3);
      });
    });
  });

  FAMILY_GRAPH = G;
  return G;
}

var REL_ORDER = { spouse: 0, parent: 1, child: 2, sibling: 3, inlaw: 4, grandparent: 5, grandchild: 6, family: 7 };

function familyEdgesFor(m) {
  var key = memberUniqueKey(m);
  var edges = (FAMILY_GRAPH.edges || {})[key] || {};
  var list = [];
  Object.keys(edges).forEach(function (tk) {
    var recs = MEMBERS_BY_KEY[tk];
    if (!recs || !recs.length) return;
    list.push({ key: tk, member: recs[0], rel: edges[tk].rel, cat: edges[tk].cat });
  });
  list.sort(function (a, b) {
    var ao = REL_ORDER.hasOwnProperty(a.cat) ? REL_ORDER[a.cat] : 9;
    var bo = REL_ORDER.hasOwnProperty(b.cat) ? REL_ORDER[b.cat] : 9;
    if (ao !== bo) return ao - bo;
    return String(a.member.name || '').localeCompare(String(b.member.name || ''), 'ko');
  });
  return list;
}

function modalFamilyHTML(m) {
  var edges = familyEdgesFor(m);
  var exts = (FAMILY_GRAPH.externals || {})[memberUniqueKey(m)] || [];
  var ambs = (FAMILY_GRAPH.ambiguous || {})[memberUniqueKey(m)] || [];
  if (!edges.length && !exts.length && !ambs.length) return '';
  var html = '<div class="mm-sec">' +
    '<p class="mm-sec-h"><svg class="ic" aria-hidden="true"><use href="#i-users"/></svg>가족</p>';
  if (edges.length) {
    html += '<div class="mm-fams">';
    edges.forEach(function (e) {
      var disp = mergeDuplicateMember(e.member);
      var ph = disp.photo ? thumbUrl(disp.photo) : '';
      var role = memberRoleLine(disp);
      html += '<button type="button" class="mm-fam" data-mm-go="' + esc(disp._id) + '" data-rel="' + esc(e.rel) + '" aria-label="' + esc(disp.name) + ' 가족 상세 보기">' +
          '<span class="mm-fam-ava">' +
            '<span aria-hidden="true">' + esc(initial(disp.name)) + '</span>' +
            (ph ? '<img src="' + esc(ph) + '" alt="" loading="lazy" decoding="async">' : '') +
          '</span>' +
          '<span class="mm-fam-t">' +
            '<span class="mm-fam-nm"><b>' + esc(disp.name) + '</b><span class="mm-rel mm-rel-family">가족</span></span>' +
            '<span class="mm-fam-sub">' + esc([disp.group, role].filter(Boolean).join(' · ')) + '</span>' +
          '</span>' +
          '<svg class="ic" aria-hidden="true"><use href="#i-up"/></svg>' +
        '</button>';
    });
    html += '</div><p class="mm-fam-note">성가대 단원으로 연결되어 있어요. 누르면 바로 상세 정보로 이동합니다.</p>';
  }
  if (ambs.length) {
    html += '<div class="mm-amb">' +
      '<p class="mm-amb-h">동명이인 후보</p>' +
      '<div class="mm-fams">';
    ambs.forEach(function (a) {
      (a.candidates || []).forEach(function (ck) {
        var recs = MEMBERS_BY_KEY[ck];
        if (!recs || !recs.length) return;
        var disp = mergeDuplicateMember(recs[0]);
        var ph = disp.photo ? thumbUrl(disp.photo) : '';
        var sub = [memberGroupsLabel(recs[0]), disp.duty].filter(Boolean).join(' · ');
        html += '<button type="button" class="mm-fam mm-fam-amb" data-mm-go="' + esc(disp._id) + '" data-amb="' + esc(a.name) + '" data-rel="' + esc(a.rel) + '" aria-label="' + esc(disp.name) + ' 가족 후보 상세 보기">' +
            '<span class="mm-fam-ava">' +
              '<span aria-hidden="true">' + esc(initial(disp.name)) + '</span>' +
              (ph ? '<img src="' + esc(ph) + '" alt="" loading="lazy" decoding="async">' : '') +
            '</span>' +
            '<span class="mm-fam-t">' +
              '<span class="mm-fam-nm"><b>' + esc(disp.name) + '</b><span class="mm-rel mm-rel-family">가족</span></span>' +
              '<span class="mm-fam-sub">' + esc(sub) + '</span>' +
            '</span>' +
            '<svg class="ic" aria-hidden="true"><use href="#i-up"/></svg>' +
          '</button>';
      });
    });
    html += '</div><p class="mm-fam-note">이름이 같은 단원이 여러 명이에요. 가족 칸에 이름-파트(관계)처럼 파트를 적으면 정확히 연결돼요.</p></div>';
  }
  if (exts.length) {
    html += '<div class="mm-exts">';
    exts.forEach(function (x) {
      html += '<span class="mm-ext mm-ext-' + esc(x.cat) + '" data-ext="' + esc(x.name) + '" data-rel="' + esc(x.rel) + '"><span class="mm-rel mm-rel-family">가족</span>' + esc(x.name) + ' <small>(미등록)</small></span>';
    });
    html += '</div>';
  }
  return html + '</div>';
}
