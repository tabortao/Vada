/**
 * Hash 路由：Tab 切换 / 项目详情 / 搜索 / 垃圾桶 / 任务详情深链
 *
 * 典型路径：
 *   #/today
 *   #/tasks?view=inbox&group=none
 *   #/projects
 *   #/projects/<id>
 *   #/me
 *   #/search
 *   #/trash
 *   任务详情：在任意任务列表路径追加 &task=<id>
 */
const TABS = ["today", "tasks", "projects", "me"];

export function parse(hash = location.hash) {
  const raw = String(hash || "").replace(/^#\/?/, "");
  const [pathPart, queryPart] = raw.split("?");
  const segments = pathPart.split("/").filter(Boolean);
  const page = segments[0] || "today";
  const params = new URLSearchParams(queryPart || "");
  let tab = page;
  if (!TABS.includes(page)) {
    if (page === "search") tab = "tasks";
    else if (page === "trash") tab = "me";
    else tab = "today";
  }
  return {
    page,
    tab,
    id: page === "projects" ? segments[1] || "" : "",
    params,
    raw,
  };
}

export function navigate(path, { replace = false } = {}) {
  const clean = String(path || "today").replace(/^#?\/?/, "");
  const target = `#/${clean}`;
  if (replace) {
    history.replaceState(null, "", target);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    location.hash = target;
  }
}

export function current() {
  return parse();
}

export function onChange(fn) {
  const handler = () => fn(parse());
  window.addEventListener("hashchange", handler);
  return () => window.removeEventListener("hashchange", handler);
}

/** 生成带查询串的路径（自动过滤空值） */
export function path(page, query = {}) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") params.set(k, v);
  });
  const s = params.toString();
  return s ? `${page}?${s}` : page;
}
