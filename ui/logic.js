// EVA時刻表邏輯（純函式，可 node 測試）
(function (root) {
  function airportMap(data) {
    var m = {};
    (data.timetable.destinations || []).forEach(function (d) { m[d.iata] = d; });
    return m;
  }
  function routeKey(o, d) { return o + "-" + d; }
  function filterFlights(data, origin, dest, query) {
    var q = (query || "").trim().toLowerCase();
    var map = airportMap(data);
    return (data.timetable.flights || []).filter(function (f) {
      if (origin && f.origin !== origin) return false;
      if (dest && f.destination !== dest) return false;
      if (!q) return true;
      var o = map[f.origin] || {}, d = map[f.destination] || {};
      var hay = [f.flightNumber, f.origin, f.destination, o.cityZh, d.cityZh,
        o.cityEn, d.cityEn, o.countryZh, d.countryZh].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }
  function destinationsFrom(data, origin) {
    var seen = {}, out = [], map = airportMap(data);
    (data.timetable.flights || []).forEach(function (f) {
      if (origin && f.origin !== origin) return;
      if (!seen[f.destination] && map[f.destination]) {
        seen[f.destination] = 1; out.push(map[f.destination]);
      }
    });
    return out;
  }
  function originsTo(data, dest) {
    var seen = {}, out = [], map = airportMap(data);
    (data.timetable.flights || []).forEach(function (f) {
      if (dest && f.destination !== dest) return;
      if (!seen[f.origin] && map[f.origin]) {
        seen[f.origin] = 1; out.push(map[f.origin]);
      }
    });
    return out;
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
  function isNewerData(remoteUpdatedAt, currentUpdatedAt) {
    return !!remoteUpdatedAt && (!currentUpdatedAt || remoteUpdatedAt > currentUpdatedAt);
  }
  var api = { airportMap: airportMap, routeKey: routeKey, filterFlights: filterFlights,
    destinationsFrom: destinationsFrom, originsTo: originsTo,
    weekdayText: weekdayText, durationText: durationText, isNewerData: isNewerData };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.EvaLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
