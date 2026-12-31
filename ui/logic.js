// EVA FLY 時刻表邏輯（純函式，可 node 測試）
// 顯示邏輯照 Muse 版 EVA時刻表：經停同班機合併成一張卡。
// 班數口徑（2026-12-28 稽核）：data.json flights 是航段列（208 列），
// 合併經停後才是顯示卡片數（202 班／122 航線）；兩者不可混用。
(function (root) {
  var REGIONS = ["台灣", "日本", "韓國", "中國大陸", "港澳", "東南亞", "南亞", "北美", "歐洲", "大洋洲", "其他"];
  var ALIASES = {
    "沖繩": ["OKA"], "那霸": ["OKA"], "台北": ["TPE", "TSA"], "臺北": ["TPE", "TSA"],
    "東京": ["NRT", "HND"], "大阪": ["KIX"], "名古屋": ["NGO"], "福岡": ["FUK"],
    "札幌": ["CTS"], "北海道": ["CTS"], "仙台": ["SDJ"], "小松": ["KMQ"], "松山": ["MYJ", "TSA"],
    "首爾": ["ICN"], "釜山": ["PUS"], "濟州": ["CJU"],
    "曼谷": ["BKK"], "清邁": ["CNX"], "新加坡": ["SIN"], "吉隆坡": ["KUL"], "檳城": ["PEN"],
    "雅加達": ["CGK"], "峇里島": ["DPS"], "巴里島": ["DPS"], "馬尼拉": ["MNL"], "宿霧": ["CEB"],
    "克拉克": ["CRK"], "河內": ["HAN"], "胡志明": ["SGN"], "西貢": ["SGN"], "峴港": ["DAD"],
    "金邊": ["PNH"], "仰光": ["RGN"], "德里": ["DEL"], "孟買": ["BOM"],
    "香港": ["HKG"], "澳門": ["MFM"],
    "上海": ["PVG"], "北京": ["PEK"], "杭州": ["HGH"], "深圳": ["SZX"], "廣州": ["CAN"],
    "成都": ["TFU"], "廈門": ["XMN"], "福州": ["FOC"], "青島": ["TAO"], "大連": ["DLC"],
    "倫敦": ["LHR"], "巴黎": ["CDG"], "維也納": ["VIE"], "阿姆斯特丹": ["AMS"], "荷蘭": ["AMS"],
    "慕尼黑": ["MUC"], "米蘭": ["MXP"], "布里斯本": ["BNE"], "澳洲": ["BNE"],
    "舊金山": ["SFO"], "洛杉磯": ["LAX"], "LA": ["LAX"], "紐約": ["JFK"], "芝加哥": ["ORD"],
    "休士頓": ["IAH"], "西雅圖": ["SEA"], "溫哥華": ["YVR"], "多倫多": ["YYZ"],
    "高雄": ["KHH"], "桃園": ["TPE"]
  };
  function airportMap(data) {
    var m = {};
    (data.timetable.destinations || []).forEach(function (d) { m[d.iata] = d; });
    return m;
  }
  function routeKey(o, d) { return o + "-" + d; }
  function clockMinutes(hhmm) {
    var p = String(hhmm || "0:0").split(":");
    return (+p[0] || 0) * 60 + (+p[1] || 0);
  }
  function flightWeekdays(f) {
    var days = [];
    (f.times || []).forEach(function (t) {
      (t.weekdays || []).forEach(function (d) {
        if (days.indexOf(d) === -1) days.push(d);
      });
    });
    return days;
  }
  // 後段是否為同班機續飛（照 Muse 版 isContinuation）：同班號、
  // 首尾相接、不是折返原點、經停 20 分鐘～8 小時、飛行日接得上。
  // 只用班號分組合併會把「同班號直飛＋經停」兩種飛法吃成一張卡
  // （例 BR31 JFK→TPE 直飛與 JFK→HND→TPE），直飛那班會消失。
  function isContinuation(a, b) {
    if (a.flightNumber !== b.flightNumber) return false;
    if (a.destination !== b.origin) return false;
    if (a.origin === b.destination) return false;
    var groundOk = (a.times || []).some(function (ta) {
      return (b.times || []).some(function (tb) {
        var diff = (clockMinutes(tb.departureLocal) -
          clockMinutes(ta.arrivalLocal) + 1440) % 1440;
        return diff >= 20 && diff <= 8 * 60;
      });
    });
    if (!groundOk) return false;
    var bDays = flightWeekdays(b);
    return (a.times || []).some(function (ta) {
      return (ta.weekdays || []).some(function (d) {
        var arrivalWeekday = ((d - 1 + (ta.arrivalDayOffset || 0)) % 7) + 1;
        return bDays.indexOf(arrivalWeekday) !== -1 ||
          bDays.indexOf((arrivalWeekday % 7) + 1) !== -1;
      });
    });
  }
  // 經停同班機合併：一條續飛鏈一張卡，其餘航段各自一張卡。
  function mergeFlights(data) {
    var flights = data.timetable.flights || [];
    var by = {};
    flights.forEach(function (f) {
      if (!by[f.flightNumber]) by[f.flightNumber] = [];
      by[f.flightNumber].push(f);
    });
    var successor = new Map(), hasPredecessor = new Set();
    Object.keys(by).forEach(function (n) {
      var group = by[n];
      if (group.length < 2) return;
      group.forEach(function (a) {
        group.forEach(function (b) {
          if (a === b || successor.has(a) || hasPredecessor.has(b)) return;
          if (isContinuation(a, b)) {
            successor.set(a, b);
            hasPredecessor.add(b);
          }
        });
      });
    });
    function toCard(legs) {
      var first = legs[0], last = legs[legs.length - 1];
      var region = first.region;
      legs.forEach(function (l) { if (l.region !== "東南亞" && l.origin !== "TPE" && l.destination !== "TPE") region = l.region; });
      if (legs.length > 1) {
        var nonTw = legs.filter(function (l) { return l.region !== "東南亞"; });
        if (nonTw.length) region = nonTw[0].region;
      }
      var aircraft = [];
      legs.forEach(function (l) {
        (l.aircraftTypes || []).forEach(function (t) {
          if (aircraft.indexOf(t) === -1) aircraft.push(t);
        });
      });
      return {
        flightNumber: first.flightNumber, legs: legs, origin: first.origin,
        destination: last.destination,
        via: legs.length > 1 ? first.destination : null, region: region,
        aircraftTypes: aircraft
      };
    }
    var used = new Set(), cards = [];
    flights.forEach(function (f) {
      if (used.has(f) || hasPredecessor.has(f)) return;
      var legs = [f];
      used.add(f);
      var current = f;
      while (successor.has(current)) {
        var next = successor.get(current);
        if (used.has(next)) break;
        legs.push(next);
        used.add(next);
        current = next;
      }
      cards.push(toCard(legs));
    });
    flights.forEach(function (f) {
      if (!used.has(f)) cards.push(toCard([f]));
    });
    return cards;
  }
  function cardStops(card) {
    var s = [card.legs[0].origin];
    card.legs.forEach(function (l) { s.push(l.destination); });
    return s;
  }
  function canRide(card, origin, dest) {
    var stops = cardStops(card);
    var oi = origin ? stops.indexOf(origin) : 0;
    var di = dest ? stops.indexOf(dest) : stops.length - 1;
    if (origin && oi === -1) return false;
    if (dest && di === -1) return false;
    if (origin && dest && oi >= di) return false;
    return true;
  }
  function resolvePlaces(data, token) {
    token = (token || "").trim();
    if (!token) return [];
    var map = airportMap(data), up = token.toUpperCase(), out = [];
    if (/^[A-Za-z]{3}$/.test(token) && map[up]) return [up];
    if (ALIASES[token]) ALIASES[token].forEach(function (c) { if (map[c] && out.indexOf(c) === -1) out.push(c); });
    if (out.length) return out;
    var low = token.toLowerCase();
    (data.timetable.destinations || []).forEach(function (d) {
      if ((d.cityZh + d.cityEn + d.countryZh).toLowerCase().indexOf(low) !== -1) out.push(d.iata);
    });
    return out;
  }
  // 搜尋：航班號（BR76 或 76）、城市/國家/代碼/別名、兩地航線（台北 沖繩、TPE→OKA）
  function searchCards(data, cards, query) {
    var q = (query || "").trim();
    if (!q) return { cards: cards, routeLabel: null };
    var arrow = q.split(/\s*(?:→|->|>|到|飛)\s*/).filter(Boolean);
    var parts = arrow.length === 2 ? arrow : q.split(/\s+/).filter(Boolean);
    if (parts.length === 2) {
      var os = resolvePlaces(data, parts[0]), ds = resolvePlaces(data, parts[1]);
      if (os.length && ds.length) {
        var map = airportMap(data);
        var hit = cards.filter(function (c) {
          return os.some(function (o) { return ds.some(function (d) { return canRide(c, o, d); }); });
        });
        return { cards: hit, routeLabel: (map[os[0]] ? map[os[0]].cityZh : os[0]) + " → " + (map[ds[0]] ? map[ds[0]].cityZh : ds[0]) };
      }
    }
    var up = q.toUpperCase().replace(/\s/g, "");
    if (/^(BR)?\d{1,4}$/.test(up)) {
      var num = up.replace(/^BR/, "");
      return { cards: cards.filter(function (c) { return c.flightNumber.replace(/^BR/, "") === num; }), routeLabel: null };
    }
    var places = resolvePlaces(data, q);
    if (places.length) {
      return { cards: cards.filter(function (c) {
        return cardStops(c).some(function (s) { return places.indexOf(s) !== -1; });
      }), routeLabel: null };
    }
    var low = q.toLowerCase(), map2 = airportMap(data);
    return { cards: cards.filter(function (c) {
      var hay = [c.flightNumber, c.region];
      cardStops(c).forEach(function (s) {
        var d = map2[s] || {}; hay.push(s, d.cityZh, d.cityEn, d.countryZh);
      });
      return hay.join(" ").toLowerCase().indexOf(low) !== -1;
    }), routeLabel: null };
  }
  function filterFlights(data, origin, dest, query) {
    var cards = mergeFlights(data).filter(function (c) { return canRide(c, origin, dest); });
    if (query && query.trim()) cards = searchCards(data, cards, query).cards;
    return cards;
  }
  function destinationsFrom(data, origin) {
    var seen = {}, out = [], map = airportMap(data);
    mergeFlights(data).forEach(function (c) {
      cardStops(c).forEach(function (s, i) {
        if (i === 0) return;
        if (origin && !canRide(c, origin, s)) return;
        if (!seen[s] && map[s]) { seen[s] = 1; out.push(map[s]); }
      });
    });
    return out;
  }
  function originsTo(data, dest) {
    var seen = {}, out = [], map = airportMap(data);
    mergeFlights(data).forEach(function (c) {
      cardStops(c).forEach(function (s, i, arr) {
        if (i === arr.length - 1) return;
        if (dest && !canRide(c, s, dest)) return;
        if (!seen[s] && map[s]) { seen[s] = 1; out.push(map[s]); }
      });
    });
    return out;
  }
  function suggestions(data, query) {
    var q = (query || "").trim(); if (!q) return [];
    var low = q.toLowerCase(), out = [];
    (data.timetable.destinations || []).forEach(function (d) {
      var aliasHit = Object.keys(ALIASES).some(function (a) {
        return a.toLowerCase().indexOf(low) !== -1 && ALIASES[a].indexOf(d.iata) !== -1;
      });
      if (aliasHit || (d.cityZh + d.cityEn + d.iata + d.countryZh).toLowerCase().indexOf(low) !== -1) out.push(d);
    });
    return out.slice(0, 6);
  }
  var WD = ["", "一", "二", "三", "四", "五", "六", "日"];
  function weekdayText(days) {
    if (!days || days.length === 7) return "每日";
    return "週" + days.map(function (d) { return WD[d]; }).join("、");
  }
  function durationText(min) {
    if (!min) return "";
    return Math.floor(min / 60) + "小時" + (min % 60 ? (min % 60) + "分" : "");
  }
  // 熱門活動：只顯示增班／新增航點（照 Muse 版）；停飛等留在航線公告不重複
  var HOT_CATEGORIES = ["增班", "新航線", "新增航點", "新航點"];
  function isHotAnnouncement(a) {
    return !!a && HOT_CATEGORIES.indexOf(a.category) !== -1;
  }
  function hotAnnouncements(data) {
    return ((data && data.announcements) || []).filter(isHotAnnouncement);
  }
  function otherAnnouncements(data) {
    return ((data && data.announcements) || []).filter(function (a) { return !isHotAnnouncement(a); });
  }
  function isNewerData(remoteUpdatedAt, currentUpdatedAt) {
    return !!remoteUpdatedAt && (!currentUpdatedAt || remoteUpdatedAt > currentUpdatedAt);
  }
  var api = { REGIONS: REGIONS, airportMap: airportMap, routeKey: routeKey, mergeFlights: mergeFlights,
    isContinuation: isContinuation,
    cardStops: cardStops, canRide: canRide, resolvePlaces: resolvePlaces, searchCards: searchCards,
    filterFlights: filterFlights, destinationsFrom: destinationsFrom, originsTo: originsTo,
    suggestions: suggestions, weekdayText: weekdayText, durationText: durationText, isNewerData: isNewerData,
    isHotAnnouncement: isHotAnnouncement, hotAnnouncements: hotAnnouncements, otherAnnouncements: otherAnnouncements };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.EvaLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
