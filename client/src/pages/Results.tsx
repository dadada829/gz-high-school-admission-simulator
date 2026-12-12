import { useState } from "react";
import { Logs, Plans, Table, percent } from "../components/common";
import type { Run } from "../api";
import { batches } from "../../../shared/model";
/** 按录取目标过滤历史名单，并可查看未录取者的逐轮原因。 */
export function Results({ r }: { r: Run }) {
  const [tab, set] = useState(0);
  const [student, choose] = useState("");
  const [search, query] = useState("");
  const [filters, change] = useState(["", "", "", ""]);
  const [batch, school, middle, plan] = filters;
  const list = r.results.filter(
    (s) =>
      (s.id + s.name).toLowerCase().includes(search.toLowerCase()) &&
      (!batch ||
        (batch === "未录取"
          ? !s.admission
          : String(s.admission?.batch) === batch)) &&
      (!school || s.admission?.school === school) &&
      (!middle || s.middle === middle) &&
      (!plan || s.admission?.plan === plan),
  );
  const info = r.summary;
  const selected = r.results.find((s) => s.id === student);
  return (
    <>
      <div className="metrics">
        {[
          ["总计划", info.total],
          ["录取人数", info.count],
          ["尚未录取", info.pending],
          ["计划完成率", percent(info.rate)],
        ].map(([name, n]) => (
          <div key={name}>
            {name}
            <b>{n}</b>
          </div>
        ))}
      </div>
      <div className="bar result-tools">
        <div className="tabs">
          {["录取名单", "计划统计与结转", "投档日志"].map((t, i) => (
            <button
              key={t}
              className={tab === i ? "active" : ""}
              onClick={() => set(i)}
            >
              {t}
            </button>
          ))}
        </div>
        <a className="push" href={"/api/simulations/" + r.id + "/export.csv"}>
          导出全部 CSV ↓
        </a>
      </div>
      <div className="result-panel" key={tab}>
        {tab === 1 ? (
          <>
            <h2>已运行批次</h2>
            <Table
              head={[
                "批次",
                "有效计划",
                "参与投档",
                "录取",
                "本批落选",
                "完成率",
                "结转前余额",
              ]}
              rows={r.batchStats.map((s) => [
                s.batch,
                s.quota,
                s.processed,
                s.count,
                s.processed - s.count,
                percent(s.rate),
                s.balance,
              ])}
            />
            <h2>考生成绩分布</h2>
            <div className="bar">
              {info.distribution.map(([level, n]) => (
                <span className="tag" key={level}>
                  {level ? "第 " + level + " 梯度" : "低于 L"} · {n} 人
                </span>
              ))}
            </div>
            <Plans r={r} />
          </>
        ) : tab === 2 ? (
          <Logs r={r} />
        ) : (
          <>
            <div className="filters">
              <input
                placeholder="搜索考号或姓名"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
              {["批次", "高中", "初中", "计划"].map((title, i) => (
                <select
                  key={title}
                  aria-label={title}
                  value={filters[i]}
                  onChange={(e) =>
                    change(
                      filters.map((f, j) => (i === j ? e.target.value : f)),
                    )
                  }
                >
                  <option value="">全部{title}</option>
                  {[
                    ...[
                      batches
                        .map((n) => ({
                          id: String(n),
                          name: "第 " + n + " 批",
                        }))
                        .concat({ id: "未录取", name: "未录取" }),
                      r.data.schools,
                      r.data.middles,
                      r.plans.map((p) => ({ id: p.id, name: p.id })),
                    ][i],
                  ].map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              ))}
              <button
                onClick={() => {
                  query("");
                  change(["", "", "", ""]);
                  choose("");
                }}
              >
                清除筛选
              </button>
              <small>共 {list.length} 人</small>
            </div>
            {selected && (
              <section className="inset">
                <div className="bar">
                  <h2>
                    {student} · {selected.name} · {selected.score} 分 →{" "}
                    {selected.destination}
                  </h2>
                  <button className="push" onClick={() => choose("")}>
                    收起
                  </button>
                </div>
                <Logs r={r} student={student} />
              </section>
            )}
            <Table
              key={search + filters.join("/")}
              head={[
                "考号",
                "姓名",
                "初中",
                "总分",
                "同分序号",
                "梯度",
                "去向",
                "批次",
                "计划",
                "志愿",
                "操作",
              ]}
              rows={list.map((s) => [
                s.id,
                s.name,
                s.middleName,
                s.score,
                s.tie,
                s.level,
                <strong>{s.destination}</strong>,
                s.admission?.batch,
                s.admission?.plan,
                s.admission?.choice,
                <button
                  className="link"
                  onClick={() => {
                    choose(s.id);
                    window.scrollTo(0, 0);
                  }}
                >
                  查看原因
                </button>,
              ])}
            />
          </>
        )}
      </div>
    </>
  );
}
