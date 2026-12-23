'use strict';

// 模板编号永久不变。同次数时，稳定排序保留原始推荐顺序。
function createRanking(original, onChange, initialCounts = null) {
  const counts = Array(original.length).fill(0);
  const storageKey = 'doutu-counts-v1';
  const endpoint = '/api/counts';
  let local = location.protocol === 'file:';
  let pageOrder;
  const sortByCount = () => original.slice().sort((a,b) => counts[b] - counts[a]);
  if (initialCounts !== null) {
    merge(initialCounts);
    pageOrder = sortByCount();
  }

  function merge(values) {
    let changed = false;
    for (const id of original) {
      const value = values?.[id];
      // 计数只增不减，避免较早发出的请求晚到时覆盖新值。
      if (Number.isSafeInteger(value) && value > counts[id]) {
        counts[id] = value;
        changed = true;
      }
    }
    if (changed && pageOrder) onChange();
  }

  function readLocal() {
    try { merge(JSON.parse(localStorage.getItem(storageKey))); } catch {}
  }

  async function refresh() {
    try {
      if (local) return readLocal();
      const response = await fetch(endpoint, {cache:'no-store', signal:AbortSignal.timeout(2500)});
      if (response.status === 404 || response.status === 405) {
        local = true;
        return readLocal();
      }
      if (response.ok) merge(await response.json());
    } catch {} // 热度服务不可用时仍可浏览和制图。
    finally {
      // 只在页面首次加载时排序。后续同步和生成仅更新卡片数字。
      if (!pageOrder) {
        pageOrder = sortByCount();
        onChange(true);
      }
    }
  }

  async function record(id) {
    if (!Number.isInteger(id) || id < 0 || id >= counts.length) return;
    // 首次请求较慢时，保留用户开始制图时看到的顺序。
    pageOrder ??= original;
    if (local) {
      readLocal();
      counts[id]++;
      try { localStorage.setItem(storageKey, JSON.stringify(counts)); } catch {}
      onChange();
      return;
    }
    try {
      const response = await fetch(endpoint, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id}), keepalive:true
      });
      if (!response.ok) return;
      const result = await response.json();
      if (result.id === id) merge({[id]:result.count});
    } catch {} // 不重试不确定的写入，以免重复计数。
  }

  return {
    refresh, record,
    count: id => counts[id],
    sorted: () => pageOrder ?? original
  };
}
