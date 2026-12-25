(() => {
  "use strict";

  const imageColors = window.MuseumImageColors || window.VERIFIED_WING_COLORS;
  const groups = [
    ["red", "红", "#a63b32"], ["orange", "橙", "#d77d2f"],
    ["yellow", "黄", "#d8bd42"], ["green", "绿", "#69894e"],
    ["cyan", "青", "#208e92"], ["gray", "灰", "#858484"], ["blue", "蓝", "#547caa"], ["violet", "紫", "#80649a"],
    ["pink", "粉", "#c77c91"], ["brown", "褐", "#79563d"],
    ["black", "黑", "#292725"], ["white", "白", "#f4f0e8"]
  ];
  // ISO dates identify accessions independently of the wall order.
  const latest = (window.MUSEUM_DATA?.records || []).reduce(
    (date, record) => record.batch > date ? record.batch : date, "");

  function collectionTerms(record) {
    return [record.category || "动物 蝴蝶 蝴蝶标本", record.batch, latest && record.batch === latest ? "新入藏" : "",
      record.institution, record.locality, record.sex, record.observation, record.keywords]
      .filter(Boolean).join(" ");
  }

  window.MuseumColorDirectory = {
    collectionTerms,
    groups: groups.filter(([id]) => Object.values(imageColors || {}).some(colors => colors.includes(id))),
  };
})();
