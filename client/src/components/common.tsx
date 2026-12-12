import { useState, type ReactNode } from "react";
import { batches, titles, type Data } from "../../../shared/model";
import type { Run } from "../api";
/** 统一空值、分页和窄屏表格滚动，输入为列标题及渲染后的行。 */
export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  const [index, set] = useState(0);
  const size = 25;
  const pages = Math.ceil(rows.length / size);
  const page = Math.max(0, Math.min(index, pages - 1));
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * size, (page + 1) * size).map((row, i) => (
              <tr key={i}>
                {row.map((v, j) => (
                  <td key={j}>{v ?? "无"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="empty">无</p>}
      </div>
      {pages > 1 && (
        <div className="bar end">
          <button disabled={!page} onClick={() => set(page - 1)}>
            上一页
          </button>
          {page + 1} / {pages} · 共 {rows.length} 条
          <button disabled={page + 1 === pages} onClick={() => set(page + 1)}>
            下一页
          </button>
        </div>
      )}
    </>
  );
}
/** 将比例转换成百分数，零计划时不计算。 */
export function percent(rate: number | null) {
  return rate === null ? "无" : (rate * 100).toFixed(1) + "%";
}
/** 展示当前数据或快照参数。 */
export function Rules({ rules: r }: { rules: Data["rules"] }) {
  return (
    <div className="rules">
      <span>{r.year} 模拟年度</span>
      <span>
        最低控制线 L <b>{r.L}</b>
      </span>
      <span>
        第一梯度线 G1 <b>{r.G1}</b>
      </span>
      <span>
        梯度间隔 Δ <b>{r.delta}</b>
      </span>
    </div>
  );
}
/** 使用快照内名称展示计划统计和结转来源。 */
export function Plans({ r }: { r: Run }) {
  return (
    <>
      <h2>计划余额与录取统计</h2>
      <Table
        head={[
          "计划",
          "批次",
          "高中",
          "生源初中",
          "初始",
          "转入",
          "转出",
          "录取",
          "余额",
          "完成率",
          "最低分",
          "末位考生 · 分数 / 志愿 / 同分序号",
        ]}
        rows={r.statistics.map((p) => [
          p.id,
          p.batch,
          r.data.schools.find((s) => s.id === p.school)?.name,
          r.data.middles.find((m) => m.id === p.middle)?.name,
          p.quota,
          p.incoming,
          p.outgoing,
          p.count,
          <strong>{p.remaining}</strong>,
          percent(p.rate),
          p.minimum,
          p.last &&
            [
              p.last.student,
              p.last.score,
              "第" + p.last.choice + "志愿",
              p.last.tie,
            ].join(" / "),
        ])}
      />
      <p>
        完成率按录取人数除以初始名额与转入之和计算。末位按实际录取顺序确定。
      </p>
      <h2>结转流水</h2>
      <Table
        head={[
          "顺序",
          "高中",
          "来源批次",
          "来源计划及余量",
          "目标批次",
          "目标计划",
          "转入名额",
        ]}
        rows={r.carries.map((c) => [
          c.sequence,
          r.data.schools.find((s) => s.id === c.school)?.name,
          c.batch,
          c.sources.map((s) => s.id + " × " + s.amount).join("、"),
          3,
          c.target,
          c.amount,
        ])}
      />
    </>
  );
}
/** 按处理顺序展示某位考生或全体考生的日志。 */
export function Logs({ r, student }: { r: Run; student?: string }) {
  const logs = r.logs.filter((l) => !student || l.student === student);
  return (
    <>
      {student && (
        <div className="choices">
          {batches.map((b) => (
            <div key={b}>
              <b>
                {b} · {titles[b]}
              </b>
              <p>
                {r.data.preferences
                  .find((p) => p.batch === b && p.student === student)
                  ?.choices.map(
                    (id) => r.data.schools.find((s) => s.id === id)?.name,
                  )
                  .join(" → ") || "未填报"}
              </p>
            </div>
          ))}
        </div>
      )}
      <Table
        head={[
          "顺序",
          "考号",
          "批次",
          "梯度",
          "志愿",
          "高中",
          "计划",
          "分数",
          "控制线",
          "考核排名",
          "处理原因",
          "余额变化",
        ]}
        rows={logs.map((l) => [
          l.sequence,
          l.student,
          l.batch,
          l.batch === 1 ? "—" : l.tier,
          l.choice,
          r.data.schools.find((s) => s.id === l.school)?.name,
          l.plan,
          l.score,
          r.plans.find((p) => p.id === l.plan)?.line ?? r.data.rules.L,
          l.batch === 1
            ? r.data.qualifications.find(
                (q) => q.student === l.student && q.school === l.school,
              )?.rank
            : "—",
          <strong>{l.reason}</strong>,
          l.plan ? l.before + " → " + l.after : null,
        ])}
      />
    </>
  );
}
